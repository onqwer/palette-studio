const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require.resolve('../app.js'),'utf8');
const source = app.match(/function canvasFits\(w, h\) \{[\s\S]*?\n\}/)[0];
const fits = alpha => vm.runInNewContext(source + '\ncanvasFits(1426, 1796)', {
  mk: (width,height) => ({width,height,getContext:() => alpha === null ? null : {fillRect() {},getImageData:() => ({data:[0,0,0,alpha]})}})
});
test('Canvas size check accepts Safari readback noise',()=>{
  for (const alpha of [255,254,253,252]) assert.equal(fits(alpha),true,String(alpha));
});
test('Canvas size check still rejects a canvas that was not allocated',()=>{
  assert.equal(fits(0),false);
  assert.equal(fits(null),false);
});
test('Canvas size check needs room for every canvas a new drawing makes and gives them all back',()=>{
  const made=[], run = room => vm.runInNewContext(source + '\ncanvasFits(4096, 4096)', {
    mk: (width,height) => { const c={width,height,getContext:() => made.filter(m => m.width>1).length>room ? null : {fillRect() {},getImageData:() => ({data:[0,0,0,255]})}}; made.push(c); return c; }
  });
  assert.equal(run(6),true); assert.equal(made.length,6); assert.ok(made.every(c => c.width===1));
  made.length=0; assert.equal(run(3),false); assert.ok(made.every(c => c.width===1));
});
// The open drawing's work buffers are let go for the size test, and come back at their size when the new one does not fit.
const held = (room, open = true) => {
  const live = [], cv = (width, height) => { const c = {width, height}; live.push(c); return c; };
  const bufs = open ? Array.from({length:5}, () => cv(3000, 2000)) : [], layers = open ? [cv(3000, 2000), cv(3000, 2000)] : [];
  let peak = 0;
  const big = () => live.filter(c => c.width > 1).length;
  const ok = vm.runInNewContext(source + '\n' + app.match(/function newDocFits\(w, h\) \{[\s\S]*?\n\}/)[0] + '\nnewDocFits(4096, 4096)', {
    doc: open ? {w:3000, h:2000} : null, strokeBuf: bufs[0], work: bufs[1], backup: bufs[2], tmpBuf: bufs[3], grpBuf: bufs[4],
    mk: (w, h) => { const c = cv(w, h); c.getContext = () => { peak = Math.max(peak, big()); return big() > room ? null : {fillRect() {}, getImageData:() => ({data:[0,0,0,255]})}; }; return c; }
  });
  return {ok, peak, bufs, layers};
};
test('New canvas check does not count the work buffers of the drawing it replaces',()=>{
  const r = held(8);
  assert.equal(r.ok, true); assert.equal(r.peak, 8);
  assert.ok(r.layers.every(c => c.width === 3000 && c.height === 2000));
});
test('New canvas check gives the work buffers back when the size does not fit',()=>{
  const r = held(7);
  assert.equal(r.ok, false);
  for (const c of [...r.bufs, ...r.layers]) assert.deepEqual([c.width, c.height], [3000, 2000]);
});
test('New canvas check works with no drawing open',()=>{
  assert.equal(held(6, false).ok, true); assert.equal(held(5, false).ok, false);
});
test('New canvas is checked only after the open drawing is settled',()=>{
  const f = app.match(/\$\('galNew'\)\.onclick = async[\s\S]*?\n\};/)[0], at = s => { const i = f.indexOf(s); assert.ok(i >= 0, s); return i; };
  assert.ok(at('await settleSave()') < at('newDocFits(w, h)') && at('newDocFits(w, h)') < at('dirty = false') && at('dirty = false') < at('setupDoc(w, h)'));
});
