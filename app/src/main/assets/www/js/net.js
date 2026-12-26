/* ऑनलाइन रूम: सार्वजनिक MQTT सर्वर (WebSocket) से संदेश। कोई अकाउंट या key नहीं।
   यह निजी चैनल नहीं है, इसलिए आने वाले हर संदेश को भरोसे लायक न मानें। */
(function () {
  'use strict';
  const URL_ = 'wss://broker.emqx.io:8084/mqtt', ROOT = 'passfire/v1/';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(type, body) {
    const len = []; let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
    return new Uint8Array([type, ...len, ...body]);
  }

  let ws = null, ping, beat, buf = new Uint8Array(0), ready = null, me = null, invTopic = '';
  const N = { room: null, onroster: () => {}, onmsg: () => {}, oninvite: () => {}, onclosed: () => {}, onleft: () => {} };

  function connect() {
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      ws = new WebSocket(URL_, 'mqtt'); ws.binaryType = 'arraybuffer';
      const fail = setTimeout(() => ws.close(), 8000);
      ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str('pf' + Math.random().toString(36).slice(2, 12))]));
      ws.onmessage = ev => {
        const add = new Uint8Array(ev.data), all = new Uint8Array(buf.length + add.length);
        all.set(buf); all.set(add, buf.length); buf = all;
        for (;;) {
          let i = 1, len = 0, mul = 1;
          if (buf.length < 2) return;
          for (;;) { if (i >= buf.length) return; const d = buf[i++]; len += (d & 127) * mul; mul *= 128; if (!(d & 128)) break; if (mul > 2097152) return ws.close(); }
          if (len > 65536) return ws.close();
          if (buf.length < i + len) return;
          const type = buf[0] >> 4, body = buf.subarray(i, i + len); buf = buf.slice(i + len);
          if (type === 2) { clearTimeout(fail); ping = setInterval(() => ws.send(new Uint8Array([0xc0, 0])), 20000); resolve(); }
          if (type === 3) {
            const tl = body[0] * 256 + body[1];
            try { receive(dec.decode(body.subarray(2, 2 + tl)), JSON.parse(dec.decode(body.subarray(2 + tl)))); } catch (e) { /* खराब संदेश अनदेखा */ }
          }
        }
      };
      ws.onclose = () => {
        clearTimeout(fail); clearInterval(ping); ready = null; buf = new Uint8Array(0); invTopic = '';
        reject(new Error('सर्वर से कनेक्शन नहीं हुआ। इंटरनेट जाँचें।'));
        if (N.room) closeRoom('सर्वर से कनेक्शन टूट गया');
      };
    });
    return ready;
  }
  const subscribe = t => ws.send(packet(0x82, [0, 1, ...str(t), 0]));
  const unsubscribe = t => ws.send(packet(0xa2, [0, 2, ...str(t)]));
  const publish = (t, m, retain) => { if (ws && ws.readyState === 1) ws.send(packet(retain ? 0x31 : 0x30, [...str(t), ...enc.encode(JSON.stringify(m))])); };
  const clean = m => ({ uid: String(m.uid).slice(0, 9), name: String(m.name || 'खिलाड़ी').slice(0, 14), bundle: String(m.bundle || 'rookie').slice(0, 12),
    look: String(m.look || 'sigmax').slice(0, 40), gun: String(m.gun || 'basic').slice(0, 40), streak: Math.max(0, Math.min(999, m.streak | 0)) });
  /* कंट्रोलर की खिलाड़ी सूची के लिए (सार्वजनिक सर्वर पर सहेजा जाता है) */
  N.report = data => publish(ROOT + 'p/' + data.uid, data, true);

  N.send = (msg, to) => { if (N.room) publish(ROOT + 'r/' + N.room.code, Object.assign({ f: me.uid, to }, msg)); };

  /* कंट्रोलर: सभी खिलाड़ियों की सहेजी हुई जानकारी */
  N.watch = async () => { await connect(); subscribe(ROOT + 'p/+'); };
  function receive(topic, m) {
    if (!m || typeof m !== 'object') return;
    if (topic.startsWith(ROOT + 'p/')) { if (N.onplayer && /^\d{9}$/.test(m.uid) && topic === ROOT + 'p/' + m.uid) N.onplayer(m); return; }
    if (topic === invTopic) { if (m.t === 'invite' && /^\d{6}$/.test(m.code)) N.oninvite(String(m.from), m.code); return; }
    const R = N.room;
    if (!R || topic !== ROOT + 'r/' + R.code || m.f === me.uid || (m.to && m.to !== me.uid) || !/^\d{9}$/.test(m.f)) return;
    const member = R.members.find(x => x.uid === m.f);
    if (member) member.seen = Date.now();
    if (R.isHost) {
      if (m.t === 'join') {
        if (!member) {
          if (R.members.length >= 4 || R.playing) return N.send({ t: 'full' }, m.f);
          R.members.push(Object.assign(clean(Object.assign({}, m, { uid: m.f })), { seen: Date.now() }));
        }
        else Object.assign(member, clean(Object.assign({}, m, { uid: m.f })));
        return roster();
      }
      if (m.t === 'bye' && member) return drop(m.f);
    } else {
      if (m.t === 'roster' && (!R.host || m.f === R.host) && Array.isArray(m.members) && m.members.some(x => x.uid === me.uid)) {
        const before = R.members.map(x => x.uid);
        R.host = m.f; R.seen = Date.now();
        R.members = m.members.slice(0, 4).map(x => Object.assign(clean(x), { seen: Date.now() }));
        before.filter(u => !R.members.some(x => x.uid === u)).forEach(u => N.onleft(u));
        return N.onroster();
      }
      if (m.f === R.host) {
        R.seen = Date.now();
        if (m.t === 'full') return closeRoom('रूम भरा है या मैच चल रहा है');
        if (m.t === 'bye') return closeRoom('होस्ट ने रूम बंद कर दिया');
      }
    }
    if (member || m.f === R.host) N.onmsg(m, m.f, m.f === R.host);
  }
  function roster() {
    N.send({ t: 'roster', members: N.room.members.map(clean) });
    N.onroster();
  }
  function drop(uid) {
    N.room.members = N.room.members.filter(x => x.uid !== uid);
    N.onleft(uid); roster();
  }
  function closeRoom(reason) {
    if (!N.room) return;
    if (ws && ws.readyState === 1) unsubscribe(ROOT + 'r/' + N.room.code);
    N.room = null; clearInterval(beat); N.onclosed(reason);
  }
  function tick() {
    const R = N.room; if (!R) return;
    const now = Date.now();
    if (R.isHost) {
      for (const x of R.members.slice()) if (x.uid !== me.uid && now - x.seen > 12000) drop(x.uid);
      roster();
    } else if (!R.host) {
      if (now - R.since > 9000) closeRoom('रूम नहीं मिला। कोड जाँचें।');
      else N.send(Object.assign({ t: 'join' }, me));
    } else {
      N.send({ t: 'hb' });
      if (now - R.seen > 12000) closeRoom('होस्ट से संपर्क टूट गया');
    }
  }

  async function enter(code, isHost, who) {
    me = clean(who);
    await connect();
    N.leave();
    N.room = { code, isHost, host: isHost ? me.uid : null, members: isHost ? [Object.assign({ seen: Date.now() }, me)] : [], since: Date.now(), seen: Date.now(), playing: false };
    subscribe(ROOT + 'r/' + code);
    beat = setInterval(tick, 2000);
    if (!isHost) N.send(Object.assign({ t: 'join' }, me));
    N.onroster();
  }
  N.create = who => enter(String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000), true, who);
  N.join = (code, who) => enter(code, false, who);
  /* रूम में अपना रूप बदलने पर सबको बताएँ */
  N.update = who => {
    me = clean(who);
    const R = N.room; if (!R) return;
    if (R.isHost) { const i = R.members.findIndex(x => x.uid === me.uid); R.members[i] = Object.assign({ seen: Date.now() }, me); roster(); }
    else N.send(Object.assign({ t: 'join' }, me));
  };
  N.leave = () => { if (N.room) { N.send({ t: 'bye' }); closeRoom(''); } };
  /* लॉबी में निमंत्रण सुनना */
  N.listen = async who => {
    me = clean(who); await connect();
    if (!invTopic) { invTopic = ROOT + 'u/' + me.uid; subscribe(invTopic); }
  };
  N.invite = uid => publish(ROOT + 'u/' + uid, { t: 'invite', from: me.uid, code: N.room.code });
  window.Net = N;
})();
