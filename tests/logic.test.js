const test = require('node:test');
const assert = require('node:assert');
const L = require('../app/src/main/assets/www/js/logic.js');

test('each command changes only its own part of the config', () => {
  let c = { bans: [{ uid: '111111111' }], actions: [] };
  c = L.apply(c, { kind: 'action', data: { id: 'a', uid: '*' } });
  c = L.apply(c, { kind: 'action', data: { id: 'a', uid: '*' } });
  c = L.apply(c, { kind: 'addItem', data: { id: 'x' } });
  c = L.apply(c, { kind: 'addMission', data: { id: 'm', item: 'x' } });
  c = L.apply(c, { kind: 'removeItem', data: { id: 'x' } });
  assert.equal(c.actions.length, 1);
  assert.equal(c.bans.length, 1);
  assert.deepEqual([c.items, c.missions], [[], []]);
});
