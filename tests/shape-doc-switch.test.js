const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../shapes.js'), 'utf8').replace(/\r/g, '');

// Loads the shape tool with a fake page, places a shape on artwork A, then opens artwork B.
function setup() {
  const el = () => ({ classList: { contains: () => true, add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], append() {}, appendChild() {} });
  const log = { baked: 0, painted: 0, toasts: [], bars: 0, timers: [] };
  const A = { w: 1000, h: 800, layers: [] }, B = { w: 400, h: 300, layers: [] };
  const ctx = {
    $: el, settings: {}, saveSettings() {}, requestRender() {}, optsBar() { log.bars++; }, toast: m => log.toasts.push(m),
    extTools: {}, overlayFns: [], tool: 'shape', doc: A, setTimeout: f => log.timers.push(f),
    liveBake() { log.baked++; }, activeLayer() { log.painted++; return { visible: true, ctx: {} }; },
    TouchKey: { first: false, say() {} }, viewM: { a: 1, b: 0 }, console,
  };
  vm.runInNewContext(src + '\nthis.Shapes = Shapes;', ctx);
  const def = { id: 'circle', name: '원', vw: 100, vh: 100, parts: [] };
  ctx.Shapes.place(def);
  ctx.doc = B;
  return { ctx, log, A, B, def };
}

test('Filling after opening another artwork does not paint the unseen shape', () => {
  const { ctx, log, B } = setup();
  assert.equal(ctx.Shapes.current.doc !== B, true);
  ctx.Shapes._paint(false);
  assert.equal(log.baked + log.painted, 0, 'no paint on the stale shape');
  assert.equal(ctx.Shapes.current.doc, B, 'a fresh shape is placed on the open artwork');
  assert.deepEqual([ctx.Shapes.current.cx, ctx.Shapes.current.cy], [200, 150]);
  assert.equal(log.toasts.length, 1);
});

test('Selection and mask from the bar also wait for a shape on this artwork', () => {
  for (const f of ['_toSelection', '_toMask']) {
    const { ctx, B } = setup();
    ctx.Shapes[f]();
    assert.equal(ctx.Shapes.current.doc, B, f);
  }
});

test('Drawing the canvas of the new artwork brings the shape preview back', () => {
  const { ctx, log, B } = setup();
  for (const f of ctx.overlayFns) f({ save() {}, restore() {} }, 1);
  assert.equal(log.timers.length, 1);
  log.timers[0]();
  assert.equal(ctx.Shapes.current.doc, B);
  assert.equal(log.toasts.length, 0, 'quiet when it only redraws');
});

test('A shape on the open artwork still fills', () => {
  const { ctx, log, A } = setup();
  ctx.doc = A;
  try { ctx.Shapes._paint(false); } catch { /* the fake page has no canvas past this point */ }
  assert.equal(log.baked, 1);
  assert.equal(ctx.Shapes.current.doc, A);
});
