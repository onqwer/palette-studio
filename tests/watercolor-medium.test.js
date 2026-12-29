const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../watercolor.js'),'utf8');
const params = new Function(src+';return wcMediumParams;')();

test('Watercolor material defaults preserve the original activity period and mobility',()=>{
  const base={seconds:3,speed:1,mobility:1,transparency:0,sediment:0,backrun:0};
  assert.deepEqual(params(),base);
  assert.deepEqual(params({drying:NaN,viscosity:null,absorb:-1,sediment:Infinity}),base);
});

test('Watercolor controls stay bounded and drying uses whole simulation ticks',()=>{
  assert.equal(params({drying:0}).seconds,6);
  assert.equal(params({drying:100}).seconds,1.5);
  let prev=params({drying:0,viscosity:0});
  for(let i=1;i<=100;i++){
    const v=params({drying:i,viscosity:i});
    assert.ok(v.seconds<=prev.seconds && v.mobility<prev.mobility);
    assert.ok(Math.abs(v.seconds*60-Math.round(v.seconds*60))<1e-9);
    prev=v;
  }
  assert.deepEqual(params({absorb:200,transparency:150,sediment:30,backrun:70}),
    {...params(),transparency:1,sediment:.3,backrun:.7});
});
