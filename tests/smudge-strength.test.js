const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require.resolve('../app.js'),'utf8');
const source = app.match(/function dabParams\(st, p, tiltInfo, R\) \{[\s\S]*?\n\}/)[0];
const soft = {id:'soft', hard:0.15, flow:0.25, pSize:0.3, pOpac:0.6};
// fa is the rate the smudge engine drags with.
const fa = (st, p = 1) => vm.runInNewContext(source + '\ndabParams(st, p, null, null)', {
  st:{size:48, ...st}, p, clamp:(v,a,b) => Math.min(b,Math.max(a,v)), curveP:v => v, trueTilt:() => false, tiltSizeK:() => 1, leanOff:() => null
}).fa;
test('Smudge strength reaches plain brushes',()=>{
  for (const flow of [1, 0.5, 0.1, 0]) assert.ok(Math.abs(fa({brush:soft, mode:'smudge', flow}) - flow) < 1e-9, String(flow));
  assert.ok(Math.abs(fa({brush:soft, mode:'smudge', flow:0.5}, 0.5) - 0.5 * 0.7) < 1e-9);
});
test('Smudging without the GPU keeps the brush flow, which its strength scales later',()=>{
  assert.equal(fa({brush:soft, mode:'smudge', flow:null}), 0.25);
});
test('Plain brushes paint and erase with their own flow',()=>{
  for (const mode of ['paint','erase']) assert.equal(fa({brush:soft, mode, flow:0.9}), 0.25);
});
