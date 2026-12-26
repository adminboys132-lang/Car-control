(function () {
  'use strict';
  const RAW = 'https://raw.githubusercontent.com/adminboys132-lang/Car/main/';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  let config = {}, tab = 'players', players = {}, online = false;
  try { players = JSON.parse(localStorage.getItem('pfc_players')) || {}; } catch (e) { /* खाली */ }
  const keep = () => { try { localStorage.setItem('pfc_players', JSON.stringify(players)); } catch (e) { /* खाली */ } };
  const catalog = () => Store.catalog(config);

  function status() { $('status').textContent = (online ? '🟢 खिलाड़ी सूची चालू' : '🔴 खिलाड़ी सूची ऑफ़लाइन') + ' · ' + (GH.hasToken() ? '🔑 token लगा है' : '⚠️ सेटिंग में token डालें'); }
  async function reload() {
    try { config = GH.hasToken() ? (await GH.read()).config : await (await fetch(RAW + 'config/admin.json?t=' + Date.now(), { cache: 'no-store' })).json(); }
    catch (e) { alert('कॉन्फ़िग नहीं पढ़ा: ' + e.message); }
    render();
  }
  async function send(op, done) {
    try { $('status').textContent = '⏳ भेज रहे हैं…'; config = await GH.update(op); alert(done || '✅ भेज दिया। गेम में लगभग 5 मिनट के अंदर पहुँचेगा।'); }
    catch (e) { alert('❌ नहीं भेजा: ' + e.message); }
    status(); render();
  }

  /* ---------- पर्दे ---------- */
  const options = list => list.map(o => '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>').join('');
  const views = {
    players() {
      const list = Object.values(players).sort((a, b) => b.at - a.at);
      return '<button class="green" data-do="open" data-arg="*">🎁 सभी खिलाड़ियों को भेजें</button>' +
        '<div class="row"><input id="manual" inputmode="numeric" maxlength="9" placeholder="UID से खोलें"><button class="small" data-do="manual">खोलें</button></div>' +
        '<small>कुल ' + list.length + ' खिलाड़ी। आँकड़े खिलाड़ी का गेम भेजता है।</small>' +
        list.map(p => {
          const ban = (config.bans || []).find(b => b.uid === p.uid && (b.until === null || b.until > Date.now()));
          return '<button class="player" data-do="open" data-arg="' + p.uid + '"><span><b>' + esc(p.name) + '</b>' + (ban ? ' ⛔' : '') + '<br><small>UID ' + p.uid + ' · Prime ' + (p.prime | 0) + '</small></span><span class="money">💎 ' + (p.diamonds | 0) + '<br>🪙 ' + (p.tokens | 0) + '</span></button>';
        }).join('');
    },
    items() {
      return '<div class="card"><b>नया 3D मॉडल अपलोड करें</b><label>GLB फ़ाइल (10 MB तक)</label><input id="glb" type="file"><label>फ़ोटो (ज़रूरी)</label><input id="img" type="file" accept="image/*">' +
        '<input id="iname" maxlength="24" placeholder="नाम"><select id="ikind"><option value="character">कैरेक्टर / बंडल</option><option value="gun">बंदूक</option></select>' +
        '<div class="row"><input id="iprice" type="number" min="0" placeholder="क़ीमत"><select id="icur"><option value="diamonds">💎 डायमंड</option><option value="tokens">🪙 टोकन</option></select></div>' +
        '<input id="ispin" type="number" min="0" placeholder="स्पिन: औसतन कितने में 1 (जैसे 100, खाली = नहीं)">' +
        '<button data-do="previewFile">👁️ 3D में देखें</button><button class="green" data-do="upload">⬆️ शॉप में डालें</button>' +
        '<small>सिर्फ़ वही मॉडल डालें जो आपने बनाया हो या जिसका इस्तेमाल करने की अनुमति हो। अपलोड की गई फ़ाइल सार्वजनिक होती है।</small></div>' +
        catalog().map(i => '<div class="card row">' + (i.image ? '<img class="thumb" src="' + esc(i.builtin ? i.image : RAW + i.image) + '" alt="">' : '') +
          '<span><b>' + esc(i.name) + '</b><br><small>' + (i.kind === 'gun' ? 'बंदूक' : 'कैरेक्टर') + ' · ' + (i.builtin ? 'सबको फ़्री' : i.price + (i.currency === 'tokens' ? ' टोकन' : ' डायमंड') + (i.spin ? ' · स्पिन 1/' + i.spin : '')) + '</small></span>' +
          (i.file ? '<button class="small" data-do="preview" data-arg="' + i.id + '">👁️</button>' : '') + (i.builtin ? '' : '<button class="small red" data-do="delItem" data-arg="' + i.id + '">🗑️</button>') + '</div>').join('');
    },
    tasks() {
      const list = catalog().filter(i => !i.builtin);
      if (!list.length) return '<small>टास्क का इनाम देने के लिए पहले "3D अपलोड" से कोई आइटम डालें।</small>';
      return '<div class="card"><b>नया टास्क</b><input id="games" type="number" min="1" placeholder="कितने मैच खेलने हैं (जैसे 100)"><select id="reward">' + options(list.map(i => [i.id, i.name])) + '</select><button class="green" data-do="addTask">जोड़ें</button></div>' +
        (config.missions || []).map(m => '<div class="card row"><span>' + (m.games | 0) + ' मैच → ' + esc((catalog().find(i => i.id === m.item) || { name: m.item }).name) + '</span><button class="small red" data-do="delTask" data-arg="' + esc(m.id) + '">🗑️</button></div>').join('');
    },
    news() {
      return '<div class="card"><b>गेम खुलते ही दिखने वाली इमेज</b><input id="nimg" type="file" accept="image/*"><button class="green" data-do="news">📢 सबको दिखाएँ</button>' +
        (config.news ? '<img style="width:100%;border-radius:8px" src="' + esc(RAW + config.news.image) + '" alt=""><button class="red" data-do="newsOff">घोषणा हटाएँ</button>' : '') + '<small>हर खिलाड़ी को नई इमेज एक बार दिखती है, कैंसिल बटन के साथ।</small></div>';
    },
    setup() {
      return '<div class="card"><b>GitHub token</b><input id="token" type="password" placeholder="github_pat_…" autocomplete="off"><button class="green" data-do="token">सेव करें और जाँचें</button>' +
        '<small>github.com → Settings → Developer settings → Fine-grained tokens → Generate new token। Repository access: सिर्फ़ PASS-FIRE। Permissions → Contents: Read and write।<br>यह token किसी को न भेजें, चैट में भी नहीं।</small>' +
        '<button data-do="forget">token हटाएँ</button></div>';
    }
  };
  function render() {
    /* टाइप करते समय सूची दोबारा न बने */
    $('view').innerHTML = views[tab]();
    status();
  }

  function openPlayer(uid) {
    const all = uid === '*', p = players[uid] || { name: 'खिलाड़ी', uid };
    const money = (label, type, cls) => '<button class="' + cls + '" data-do="money" data-arg="' + type + '">' + label + '</button>';
    $('sheetBody').dataset.uid = uid;
    $('sheetBody').innerHTML = '<h3>' + (all ? '🎁 सभी खिलाड़ी' : esc(p.name)) + '</h3>' + (all ? '' : '<small>UID ' + uid + (p.tokens !== undefined ? ' · 💎 ' + (p.diamonds | 0) + ' · 🪙 ' + (p.tokens | 0) : '') + '</small>') +
      '<input id="amount" type="number" min="1" placeholder="कितने">' +
      '<div class="row">' + money('➕ डायमंड', 'dadd', 'green') + money('➖ डायमंड', 'dsub', 'red') + '</div>' +
      '<div class="row">' + money('➕ टोकन', 'add', 'green') + money('➖ टोकन', 'deduct', 'red') + '</div>' +
      '<b>कैरेक्टर / बंदूक भेजें</b><div class="row"><select id="gitem">' + options(catalog().filter(i => !(i.builtin && i.price === 0)).map(i => [i.id, i.name])) + '</select><button class="small" data-do="previewSel">👁️</button></div><button class="green" data-do="giveItem">भेजें</button>' +
      '<b>इमोट भेजें</b><div class="row"><select id="gemote">' + options(Store.EMOTES.map(e => [e.id, e.icon + ' ' + e.name])) + '</select><button class="small" data-do="previewEmote">👁️</button></div><button class="green" data-do="giveEmote">भेजें</button>' +
      (all ? '' : '<b>Prime लेवल</b><div class="row"><select id="prime">' + options([1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, 'Prime ' + n])) + '</select><button class="small" data-do="prime">लगाएँ</button></div>' +
        '<b>बैन</b><select id="days">' + options([[1, '1 दिन'], [2, '2 दिन'], [7, '7 दिन'], [30, '30 दिन'], [0, 'हमेशा के लिए']]) + '</select><input id="reason" maxlength="80" placeholder="कारण (सब देख सकते हैं)">' +
        '<div class="row"><button class="red" data-do="ban">बैन</button><button class="green" data-do="unban">अनबैन</button></div>');
    $('sheet').classList.add('show');
  }
  const action = (type, value) => send({ kind: 'action', data: { id: newId(), uid: $('sheetBody').dataset.uid, type, value } });

  /* ---------- 3D प्रीव्यू ---------- */
  let renderer = null, raf = 0, view = { model: null, gun: false, yaw: 0, zoom: 1, height: 0, motion: null };
  async function preview(parsedPromise, gun, motion) {
    try {
      if (!renderer) renderer = new GL.Renderer($('pv'));
      $('preview').classList.add('show');
      view = { model: null, gun, yaw: 0, zoom: 1, height: 0, motion: motion || null };
      const mine = view, model = await renderer.loadModel(await parsedPromise);
      if (mine !== view) return;
      view.model = model;
      cancelAnimationFrame(raf);
      const loop = now => {
        if (!$('preview').classList.contains('show')) return;
        raf = requestAnimationFrame(loop);
        const t = now / 1000, m = view.motion ? GLB.motion(view.motion, t) : { dy: 0, yaw: 0, roll: 0, pitch: 0, sy: 1 };
        renderer.begin([0, 1.1 + view.height, 3.6 * view.zoom], [0, -0.04, -1], 0.85, 60, 1, [0.08, 0.1, 0.2]);
        renderer.box(0, 0, 0, 0, 0, -0.03, 0, 1.6, 0.05, 1.6, [1, 0.8, 0.2]);
        renderer.model(view.model, { x: 0, y: (view.gun ? 1 : 0) + m.dy, z: 0, yaw: view.yaw + m.yaw, size: view.gun ? 1.4 : 1.9, long: view.gun, pitch: m.pitch, roll: m.roll, sy: m.sy });
      };
      raf = requestAnimationFrame(loop);
    } catch (e) { $('preview').classList.remove('show'); alert('मॉडल नहीं दिखा: ' + e.message); }
  }
  async function bytes(url) { const r = await fetch(url); if (!r.ok) throw new Error('फ़ाइल नहीं मिली (' + r.status + ')'); return r.arrayBuffer(); }
  const previewItem = (i, motion) => preview(bytes(i.builtin ? i.file : RAW + i.file).then(b => GLB.parse(b)), i.kind === 'gun', motion);
  $('pvEmotes').innerHTML = Store.EMOTES.map(e => '<button data-m="' + e.motion + '">' + e.icon + ' ' + e.name + '</button>').join('');
  $('pvEmotes').onclick = e => { const b = e.target.closest('[data-m]'); if (b) view.motion = view.motion === b.dataset.m ? null : b.dataset.m; };
  $('pvTools').onclick = e => {
    const k = e.target.dataset.pv;
    if (k === 'in') view.zoom = Math.max(0.35, view.zoom * 0.8);
    if (k === 'out') view.zoom = Math.min(2.5, view.zoom * 1.25);
    if (k === 'up') view.height += 0.2;
    if (k === 'down') view.height -= 0.2;
    if (k === 'turn') view.yaw += Math.PI / 4;
  };
  let drag = null;
  $('pv').onpointerdown = e => { drag = [e.clientX, e.clientY]; };
  $('pv').onpointermove = e => { if (!drag) return; view.yaw += (e.clientX - drag[0]) * 0.01; view.height += (e.clientY - drag[1]) * 0.004; drag = [e.clientX, e.clientY]; };
  window.addEventListener('pointerup', () => { drag = null; });
  $('pvClose').onclick = () => $('preview').classList.remove('show');

  /* ---------- अपलोड ---------- */
  function jpeg(file, max) {
    return createImageBitmap(file).then(bmp => {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
    }).then(b => b.arrayBuffer());
  }
  async function modelFile() {
    const f = $('glb').files[0];
    if (!f) throw new Error('GLB फ़ाइल चुनें');
    if (f.size > 10e6) throw new Error('फ़ाइल 10 MB से बड़ी है');
    return f.arrayBuffer();
  }

  const DO = {
    open: openPlayer,
    manual: () => { const u = $('manual').value.trim(); if (/^\d{9}$/.test(u)) openPlayer(u); else alert('सही 9 अंकों का UID लिखें'); },
    money: type => { const n = Number($('amount').value); if (!Number.isInteger(n) || n <= 0) return alert('सही संख्या लिखें'); action(type, n); },
    giveItem: () => { if ($('gitem').value) action('item', $('gitem').value); else alert('पहले "3D अपलोड" से कोई आइटम डालें'); },
    giveEmote: () => action('emote', $('gemote').value),
    prime: () => action('prime', Number($('prime').value)),
    ban: () => { const days = Number($('days').value); send({ kind: 'ban', data: { id: newId(), uid: $('sheetBody').dataset.uid, until: days ? Date.now() + days * 86400000 : null, reason: $('reason').value.trim() || 'नियम तोड़ना' } }); },
    unban: () => send({ kind: 'unban', data: { uid: $('sheetBody').dataset.uid } }),
    preview: id => previewItem(catalog().find(i => i.id === id)),
    previewSel: () => { const i = catalog().find(x => x.id === $('gitem').value); if (i) previewItem(i); },
    previewEmote: () => previewItem(catalog().find(i => i.id === 'sigmax'), Store.EMOTES.find(e => e.id === $('gemote').value).motion),
    previewFile: () => preview(modelFile().then(b => GLB.parse(b)), $('ikind').value === 'gun'),
    upload: async (arg, button) => {
      const name = $('iname').value.trim(), img = $('img').files[0], price = Math.floor(Number($('iprice').value)), spin = Math.floor(Number($('ispin').value)) || 0;
      if (!GH.hasToken()) return alert('पहले सेटिंग में GitHub token डालें');
      if (!name || !img || $('iprice').value === '' || !(price >= 0)) return alert('नाम, फ़ोटो और क़ीमत भरें');
      button.disabled = true; button.textContent = '⏳ अपलोड हो रहा है…';
      try {
        const glb = await modelFile(); GLB.parse(glb);
        const id = 'i' + newId(), file = 'config/models/' + id + '.glb', image = 'config/models/' + id + '.jpg';
        await GH.upload(image, await jpeg(img, 512));
        await GH.upload(file, glb);
        await send({ kind: 'addItem', data: { id, kind: $('ikind').value, name, price, currency: $('icur').value, spin, file, image } }, '✅ शॉप में जुड़ गया');
      } catch (e) { alert('❌ अपलोड नहीं हुआ: ' + e.message); render(); }
    },
    delItem: async id => {
      const i = catalog().find(x => x.id === id);
      if (!confirm(i.name + ' को शॉप से हटाएँ?')) return;
      await send({ kind: 'removeItem', data: { id } }, '✅ हटा दिया');
      if (!(config.items || []).some(x => x.id === id)) for (const f of [i.file, i.image]) { try { await GH.remove(f); } catch (e) { /* फ़ाइल पहले से हटी */ } }
    },
    addTask: () => { const games = Math.floor(Number($('games').value)); if (!(games > 0)) return alert('मैच की संख्या लिखें'); send({ kind: 'addMission', data: { id: newId(), games, item: $('reward').value } }, '✅ टास्क जुड़ गया'); },
    delTask: id => send({ kind: 'removeMission', data: { id } }, '✅ हटा दिया'),
    news: async () => {
      const f = $('nimg').files[0];
      if (!f) return alert('इमेज चुनें');
      try { const id = 'n' + newId(), image = 'config/news/' + id + '.jpg'; await GH.upload(image, await jpeg(f, 1280)); await send({ kind: 'news', data: { id, image } }); }
      catch (e) { alert('❌ ' + e.message); }
    },
    newsOff: () => send({ kind: 'news', data: null }, '✅ हटा दिया'),
    token: async () => {
      if (!$('token').value.trim()) return alert('token डालें');
      GH.setToken($('token').value);
      try { await GH.read(); alert('✅ token से पढ़ पा रहे हैं। लिखने की अनुमति पहली बार भेजने पर जाँची जाएगी।'); } catch (e) { alert('❌ ' + e.message); }
      reload();
    },
    forget: () => { GH.setToken(''); render(); }
  };
  document.body.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b.dataset.arg, b); });
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    tab = b.dataset.tab; document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); render();
  });
  $('close').onclick = () => $('sheet').classList.remove('show');
  window.onAndroidBack = () => { for (const id of ['preview', 'sheet']) if ($(id).classList.contains('show')) { $(id).classList.remove('show'); return true; } return false; };

  Net.onplayer = m => {
    players[m.uid] = { uid: m.uid, name: String(m.name).slice(0, 14), tokens: m.tokens | 0, diamonds: m.diamonds | 0, prime: m.prime | 0, at: Number(m.at) || 0 };
    keep();
    if (tab === 'players' && document.activeElement !== $('manual')) render();
  };
  async function watch() {
    try { await Net.watch(); online = true; } catch (e) { online = false; }
    status();
  }
  Net.onclosed = () => {};
  setInterval(watch, 30000);
  render(); reload(); watch();
})();
