/* PASS FIRE - डेटा: प्रोफ़ाइल, Prime, Luck Royale, एडमिन कॉन्फ़िग */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const PRIME_ADS = [0, 5, 10, 17, 25, 33, 42, 50]; // लेवल 1..8 के लिए कुल ऐड
  const DECAY_MS = 2 * DAY;

  const CHARACTERS = [
    { id: 'dj', name: 'DJ आरव', icon: '🎧', active: true, desc: 'स्किल: 8 सेकंड हीलिंग और तेज़ रफ़्तार', luck: true },
    { id: 'neha', name: 'नेहा', icon: '🛡️', desc: '20% कम डैमेज' },
    { id: 'vikram', name: 'विक्रम', icon: '💥', desc: '15% ज़्यादा डैमेज' },
    { id: 'tara', name: 'तारा', icon: '⚡', desc: 'तेज़ रीलोड' },
    { id: 'kabir', name: 'कबीर', icon: '🎒', desc: '50% ज़्यादा गोलियाँ' },
    { id: 'meera', name: 'मीरा', icon: '🦘', desc: 'ऊँची छलांग' },
    { id: 'zoya', name: 'ज़ोया', icon: '📡', desc: 'मिनीमैप पर दुश्मन' }
  ];
  const EMOTES = [
    { id: 'wave', icon: '👋', name: 'नमस्ते', motion: 'wave' },
    { id: 'laugh', icon: '😂', name: 'हँसी', motion: 'bow' },
    { id: 'gg', icon: '🏆', name: 'GG', motion: 'jump' },
    { id: 'dance', icon: '💃', name: 'भांगड़ा', luck: true, motion: 'dance' },
    { id: 'flame', icon: '🔥', name: 'आग', luck: true, motion: 'spin' },
    { id: 'spin', icon: '🌀', name: 'चक्कर', motion: 'spin', price: 150 },
    { id: 'jump', icon: '🤸', name: 'उछल-कूद', motion: 'jump', price: 150 },
    { id: 'bow', icon: '🙇', name: 'प्रणाम', motion: 'bow', price: 100 },
    { id: 'push', icon: '💪', name: 'पुश-अप', motion: 'push', price: 250 }
  ];
  const BUNDLES = [
    { id: 'rookie', name: 'रूकी', shirt: [0.2, 0.45, 0.8], pant: [0.15, 0.15, 0.2] },
    { id: 'redking', name: 'रेड किंग', shirt: [0.85, 0.08, 0.1], pant: [0.08, 0.08, 0.08], luck: true },
    { id: 'goldstar', name: 'गोल्ड स्टार', shirt: [0.95, 0.75, 0.15], pant: [0.1, 0.35, 0.45], luck: true }
  ];
  // Luck Royale: weight ही असली प्रतिशत है
  const LUCK_POOL = [
    { type: 'tokens', amount: 20, weight: 40 },
    { type: 'tokens', amount: 50, weight: 25 },
    { type: 'tokens', amount: 200, weight: 8 },
    { type: 'emote', id: 'dance', weight: 8 },
    { type: 'emote', id: 'flame', weight: 8 },
    { type: 'bundle', id: 'redking', weight: 4 },
    { type: 'bundle', id: 'goldstar', weight: 4 },
    { type: 'character', id: 'dj', weight: 3 }
  ];

  /* ऐप के साथ आने वाले आइटम; बाकी कंट्रोलर से अपलोड होते हैं */
  const BUILTIN = [
    { id: 'sigmax', kind: 'character', name: 'Sigmax', price: 0, file: 'model/sigmax.glb', image: 'img/sigmax.jpg', builtin: true },
    { id: 'robot', kind: 'character', name: 'रोबोट', price: 0, builtin: true },
    { id: 'basic', kind: 'gun', name: 'बेसिक राइफल', price: 0, file: 'model/gun.glb', builtin: true }
  ];
  const PATH = /^config\/(models|news)\/[a-z0-9_-]{1,40}\.(glb|jpg)$/;
  function catalog(config) {
    const extra = ((config && config.items) || []).filter(i => i && /^[a-z0-9_-]{1,40}$/.test(i.id) && (i.kind === 'character' || i.kind === 'gun') &&
      PATH.test(i.file) && PATH.test(i.image) && !BUILTIN.some(b => b.id === i.id));
    return BUILTIN.concat(extra);
  }
  const defaults = () => ({ items: [], look: 'sigmax', gun: 'basic', streak: 0, seenNews: '', claimed: [] });
  const owns = (p, item) => item.price === 0 && item.builtin ? true : p.items.includes(item.id);

  function newUid() { return String(100000000 + Math.floor(Math.random() * 900000000)); }

  function newProfile(email, name, now) {
    return Object.assign(defaults(), {
      uid: newUid(), email: email, name: name, tokens: 100, diamonds: 0,
      primeAds: 0, decayAt: now, totalAds: 0,
      characters: ['neha', 'vikram', 'tara', 'kabir', 'meera'], loadout: ['neha', 'vikram', 'tara'],
      emotes: ['wave', 'laugh', 'gg'], bundles: ['rookie'], bundle: 'rookie',
      friends: [], squad: [], applied: [], rank: 0, kills: 0, matches: 0, wins: 0
    });
  }

  function primeLevel(p) {
    let l = 1;
    for (let i = 1; i < PRIME_ADS.length; i++) if (p.primeAds >= PRIME_ADS[i]) l = i + 1;
    return l;
  }

  /* हर 48 घंटे पर एक लेवल कम। टाइमर Prime 2 मिलने पर शुरू होता है। */
  function applyDecay(p, now) {
    while (primeLevel(p) > 1 && now - p.decayAt >= DECAY_MS) {
      p.primeAds = PRIME_ADS[primeLevel(p) - 2];
      p.decayAt += DECAY_MS;
    }
    if (primeLevel(p) === 1) p.decayAt = now;
    return p;
  }

  function addPrimeAd(p, now) {
    applyDecay(p, now);
    const was = primeLevel(p);
    p.totalAds++;
    p.primeAds = Math.min(p.primeAds + 1, PRIME_ADS[7]);
    if (was === 1 && primeLevel(p) > 1) p.decayAt = now;
  }

  function setPrime(p, level, now) {
    level = Math.max(1, Math.min(8, level | 0));
    p.primeAds = PRIME_ADS[level - 1];
    p.decayAt = now;
  }

  /* पहले कंट्रोलर वाले आइटम (1/N मौका), फिर आम इनाम */
  const spinItems = config => catalog(config).filter(i => i.spin >= 1);
  function rollLuck(rand, config) {
    for (const i of spinItems(config)) if (rand() < 1 / i.spin) return { type: 'item', id: i.id, name: i.name };
    const total = LUCK_POOL.reduce((s, x) => s + x.weight, 0);
    let r = rand() * total;
    for (const item of LUCK_POOL) { r -= item.weight; if (r < 0) return item; }
    return LUCK_POOL[0];
  }

  /* इनाम देता है; पहले से मिली चीज़ के बदले 30 टोकन */
  function grant(p, item) {
    if (item.type === 'tokens') { p.tokens += item.amount; return '🪙 ' + item.amount + ' टोकन'; }
    if (item.type === 'item') {
      if (p.items.includes(item.id)) { p.tokens += 30; return item.name + ' पहले से है → 🪙 30'; }
      p.items.push(item.id);
      return 'नया मिला: ' + item.name;
    }
    const map = { emote: ['emotes', EMOTES], bundle: ['bundles', BUNDLES], character: ['characters', CHARACTERS] };
    const [key, list] = map[item.type];
    const info = list.find(x => x.id === item.id);
    if (p[key].includes(item.id)) { p.tokens += 30; return info.name + ' पहले से है → 🪙 30'; }
    p[key].push(item.id);
    return 'नया मिला: ' + info.name;
  }

  function activeBan(config, uid, now) {
    return ((config && config.bans) || []).find(b => b.uid === uid && (b.until === null || b.until > now)) || null;
  }

  /* कंट्रोलर के टोकन/Prime आदेश: हर id सिर्फ़ एक बार लागू */
  function applyConfig(p, config, now) {
    let changed = false;
    for (const a of (config && config.actions) || []) {
      if ((a.uid !== p.uid && a.uid !== '*') || p.applied.includes(a.id)) continue;
      const n = Math.max(0, Math.floor(Number(a.value) || 0));
      if (a.type === 'add') p.tokens += n;
      else if (a.type === 'deduct') p.tokens = Math.max(0, p.tokens - n);
      else if (a.type === 'set') p.tokens = n;
      else if (a.type === 'prime') setPrime(p, n, now);
      else if (a.type === 'dadd') p.diamonds += n;
      else if (a.type === 'dsub') p.diamonds = Math.max(0, p.diamonds - n);
      else if (a.type === 'item' && /^[a-z0-9_-]{1,40}$/.test(a.value)) { if (!p.items.includes(a.value)) p.items.push(a.value); }
      else if (a.type === 'emote' && EMOTES.some(e => e.id === a.value)) { if (!p.emotes.includes(a.value)) p.emotes.push(a.value); }
      else continue;
      p.applied.push(a.id);
      changed = true;
    }
    return changed;
  }

  const api = { PRIME_ADS, DECAY_MS, CHARACTERS, EMOTES, BUNDLES, LUCK_POOL, newProfile, primeLevel,
    applyDecay, addPrimeAd, setPrime, rollLuck, grant, activeBan, applyConfig,
    BUILTIN, catalog, defaults, owns, spinItems };
  if (typeof module !== 'undefined') module.exports = api; else root.Store = api;
})(this);
