const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, '');
const start = app.indexOf('function mergePlan('), end = app.indexOf("$('lyMerge').onclick");
const from = app.includes('const mergeLocked') ? app.indexOf('const mergeLocked') : start;
// mergePlan and the lock helper just above it (if any), with a document that has one locked group.
const ctx = { doc: { groups: { g1: { name: '그룹 1', locked: true }, g2: { name: '그룹 2' } } } };
vm.runInNewContext('const groupOf = L => (L.gid && doc.groups && doc.groups[L.gid]) || null;\n' + app.slice(from, end) + '\nthis.mergePlan = mergePlan; this.mergeLocked = typeof mergeLocked === "function" ? mergeLocked : null;', ctx);
const L = o => ({ blend: 'source-over', gid: null, ...o });

test('A locked layer is not merged, above or below', () => {
  assert.equal(ctx.mergePlan([L(), L({ locked: true })], 1).ok, false);
  assert.equal(ctx.mergePlan([L({ locked: true }), L()], 1).ok, false);
  assert.match(ctx.mergePlan([L({ locked: true }), L()], 1).reason, /잠긴/);
});

test('A layer in a locked group is not merged with the app lock check', () => {
  assert.ok(ctx.mergeLocked, 'mergeLocked helper');
  assert.equal(ctx.mergePlan([L({ gid: 'g1' }), L({ gid: 'g1' })], 1, ctx.mergeLocked).ok, false);
  assert.equal(ctx.mergePlan([L({ gid: 'g2' }), L({ gid: 'g2' })], 1, ctx.mergeLocked).ok, true);
});

test('Unlocked layers still merge as before', () => {
  assert.deepEqual({ ...ctx.mergePlan([L(), L()], 1) }, { ok: true, kind: 'plain', clip: false, blend: 'source-over' });
  assert.equal(ctx.mergePlan([L(), L({ clip: true })], 1).kind, 'clipped');
  assert.equal(ctx.mergePlan([L()], 0).reason, '아래 레이어가 없어요');
});

test('Group merge and multi-select merge check locks before merging', () => {
  const body = name => { const i = app.indexOf(name); return app.slice(i, app.indexOf('\n  },', i)); };
  const g = body('  merge() {\n    if (!activeLayer().gid)'), m = body("  merge() {\n    const S = this.list();");
  assert.match(g, /G\.locked/);
  assert.ok(g.indexOf('locked') < g.indexOf('liveBake'), 'group lock checked before baking');
  assert.match(m, /this\.locked\(\)/);
  assert.ok(m.indexOf('this.locked()') < m.indexOf('replace('), 'multi lock checked before replacing');
});
