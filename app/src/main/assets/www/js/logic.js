/* कंट्रोलर का हर आदेश प्रकाशित कॉन्फ़िग पर एक बदलाव है */
(function (root) {
  'use strict';
  function apply(cfg, op) {
    const c = Object.assign({ version: 1 }, cfg);
    for (const k of ['bans', 'actions', 'items', 'missions']) c[k] = [...(c[k] || [])];
    const d = op.data;
    if (op.kind === 'action') { if (!c.actions.some(a => a.id === d.id)) c.actions.push(d); }
    else if (op.kind === 'ban' || op.kind === 'unban') { c.bans = c.bans.filter(b => b.uid !== d.uid); if (op.kind === 'ban') c.bans.push(d); }
    else if (op.kind === 'addItem') c.items = c.items.filter(i => i.id !== d.id).concat(d);
    else if (op.kind === 'removeItem') { c.items = c.items.filter(i => i.id !== d.id); c.missions = c.missions.filter(m => m.item !== d.id); }
    else if (op.kind === 'addMission') c.missions = c.missions.filter(m => m.id !== d.id).concat(d);
    else if (op.kind === 'removeMission') c.missions = c.missions.filter(m => m.id !== d.id);
    else if (op.kind === 'news') { if (d) c.news = d; else delete c.news; }
    else throw new Error('अनजान आदेश');
    return c;
  }
  const api = { apply };
  if (typeof module !== 'undefined') module.exports = api; else root.Logic = api;
})(this);
