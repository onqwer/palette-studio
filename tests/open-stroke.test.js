const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(require.resolve('../' + f),'utf8').replace(/\r/g,'');
const app = read('app.js'), cut = (a, b) => app.slice(app.indexOf(a), app.indexOf(b));

function held({stroke = null, ext = null, ends = true, bakes = false}) {
  const run = new Function('S', `let stroke = S.stroke; const extActive = S.ext, history = S.history;
    function endStroke() { if (S.ends) history.undo.push('stroke'); stroke = null; } function liveBake() { if (S.bakes) history.undo.push('wash'); }
    ${cut('function historyHeld(', 'function after(')} return historyHeld(S.redo);`);
  return redo => { const S = {stroke, ext, ends, bakes, redo, history: {undo: ['old']}}; return [run(S), S.history.undo]; };
}
test('Undo during a stroke finishes it and takes back that one', () => {
  assert.deepEqual(held({})(false), [false, ['old']]);
  assert.deepEqual(held({stroke: {mode: 'paint'}})(false), [false, ['old', 'stroke']]);
  assert.deepEqual(held({stroke: {mode: 'paint'}, ends: false})(false), [true, ['old']], 'a stroke that left nothing must not cost the one before');
  assert.deepEqual(held({stroke: {mode: 'live'}, bakes: true})(false), [false, ['old', 'stroke', 'wash']]);
  assert.deepEqual(held({stroke: {mode: 'live'}})(false), [true, ['old', 'stroke']]);
});
test('Redo and dragging tools leave the history alone', () => {
  assert.deepEqual(held({stroke: {mode: 'paint'}})(true), [true, ['old']]);
  assert.deepEqual(held({ext: {}})(false), [true, ['old']]);
  assert.deepEqual(held({stroke: {mode: 'paint', kind: 'gradient'}})(false), [true, ['old']]);
});
test('Every wrapper of undo and redo asks first', () => {
  for (const f of ['app.js', 'tools.js', 'liquify.js']) for (const m of read(f).matchAll(/(?:history\.do(?:Undo|Redo) = function \(\)|^  do(?:Undo|Redo)\(\)) \{ (.{12})/gm)) assert.equal(m[1], 'if (historyH', f);
});
test('Autosave waits for wet paint, but not for ever', () => {
  const run = (wet, age) => { let waits = 0, saves = 0; new Function('LiveWC', 'performance', 'saveDoc', 'setTimeout', 'clearTimeout', 'let autosaveT = null; const editAt = 0;' + cut('function autosave()', '// Liquify writes') + 'autosave();')({layer: {}, wet}, {now: () => age}, () => saves++, () => waits++, () => {}); return [waits, saves]; };
  assert.deepEqual(run(true, 4000), [1, 0]); assert.deepEqual(run(false, 6000), [0, 1]); assert.deepEqual(run(true, 10000), [0, 1]);
});
test('A layer command ends the stroke under the pen before the wash dries', () => {
  const run = stroke => { const log = []; new Function('stroke', 'endStroke', 'bakeWet', cut('function liveBake()', 'function bakeWet()') + 'liveBake();')(stroke, () => log.push('stroke'), () => log.push('wash')); return log; };
  assert.deepEqual(run(null), ['wash']); assert.deepEqual(run({pid: 3}), ['stroke', 'wash']);
  assert.deepEqual(run({pid: 3, kind: 'gradient'}), ['wash']); assert.deepEqual(run({kind: 'fill'}), ['wash']);
});
test('Drawing itself never ends the open stroke', () => {
  assert.doesNotMatch(cut('function renderGPU()', "if (st && st.oilr)"), /liveBake/);
  assert.doesNotMatch(cut('function beginStroke(', 'function moveStroke('), /liveBake/);
});
test('Commands that read or change pixels dry the wash first', () => {
  const tools = read('tools.js'), body = (s, a) => { const i = s.indexOf(a); assert.notEqual(i, -1, a); const t = s.slice(i, i + 700), b = t.indexOf('liveBake()'); return b >= 0 && b < Math.min(...['getImageData(', 'sourcePixels(', 'mk(doc'].map(k => t.indexOf(k)).filter(k => k >= 0)); };
  assert.ok(body(app, 'function fullPixelOp('));
  for (const f of ['function layerPixelOp(', 'function selectionToLayer(', 'function fillAt(', 'function liftFloat(']) assert.ok(body(tools, f), f);
  assert.match(app, /\$\('lyAlpha'\)\.onclick = \(\) => \{ liveBake\(\);/);
});
