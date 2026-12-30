const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../oil.js'),'utf8');
const oil = new Function(src+';return Oil;')();

test('Oil controls preserve brush defaults and clamp imported values',()=>{
  assert.equal(Object.keys(oil.defaults).length,10);
  assert.deepEqual(oil.medium(),oil.defaults);
  assert.deepEqual(oil.medium({thickness:Infinity,transparency:140,load:-5,gloss:110}),{...oil.defaults,transparency:100,load:0,gloss:100});
});

test('Oil layer drying is gradual, optional and subordinate to manual drying',()=>{
  assert.equal(oil.drySeconds(0),0);
  assert.equal(oil.drySeconds(100),5);
  assert.ok(oil.drySeconds(50)>oil.drySeconds(100));
  const l={oilClock:{start:1000,duration:5000}};
  assert.equal(oil.wetness(l,0),1);
  assert.equal(oil.wetness(l,3500),.5);
  assert.equal(oil.wetness(l,6000),0);
  l.oilDry=true;
  assert.equal(oil.wetness(l,1000),0);
  assert.equal(oil.wetness({},999999),1);
});

test('Layer patch restores gloss with color and height and clears it on undo',()=>{
  const l={},r={x:1,y:1,w:2,h:1};
  const paint={c:new Uint8Array(8).fill(15),z:new Uint16Array([30,60]),gloss:new Uint8Array([1,101])};
  oil.patch(l,4,3,r,paint);
  assert.deepEqual([...l.oil.gloss.slice(4,8)],[0,1,101,0]);
  oil.patch(l,4,3,r,null);
  assert.equal(l.oil.gloss.some(Boolean),false);
  oil.patch(l,4,3,r,paint);
  assert.equal(l.oil.z[6],60);
  assert.equal(l.oil.gloss[6],101);
  oil.patch(l,4,3,r,{...paint,gloss:null});
  assert.equal(l.oil.gloss[6],0);
});

test('Bristle strength runs one way and keeps the middle untouched',()=>{
  for (const own of [.05,.3,.623,.89,1]) {
    assert.equal(oil.smoothness(own,50),own);
    assert.equal(oil.smoothness(own,0),1);
    for (let b=1;b<=100;b++) assert.ok(oil.smoothness(own,b)<=oil.smoothness(own,b-1));
  }
  assert.ok(src.includes('uPaint.x > 1.0 && uHair.x >= 0.0'));
});
