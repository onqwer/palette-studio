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
