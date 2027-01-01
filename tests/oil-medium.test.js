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
test('Every oil brush hides the paint it crosses, its own included, by its own amount',()=>{
  const kinds=Object.keys(oil.SPECS);
  const list=[...kinds.map(k=>oil.coverOf(k,1)),...['flat','round','filbert'].map(k=>oil.coverOf(k,1,true))];
  // below .7 the older colour broke the later stroke up at the crossing
  for (const [a,b] of list) assert.ok(a>=.7 && a<=b);
  assert.ok(new Set(list.map(v=>v.join())).size>=6);
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','oil.js'),'utf8');
  assert.ok(!/by!=uSelf/.test(src),'a brush must not skip its own older paint');
  const all=[...kinds.map(k=>oil.brushNo(k,null)),...kinds.map(k=>oil.brushNo(k,{shape:'round'})),oil.brushNo('flat',{shape:'knife'}),oil.brushNo('flat',{shape:'knife',scrape:true})];
  assert.equal(new Set(all).size,16); assert.ok(all.every(v=>v>0&&v<32));
});

test('Every oil brush keeps bristle steps of its own',()=>{
  const all=Object.values(oil.SPECS);
  for (const s of all) for (const g of [s.gain,s.gainHair]) {
    assert.equal(g.length,7); assert.equal(oil.gainAt(g,0),1); assert.equal(oil.gainAt(g,50),g[2]); assert.equal(oil.gainAt(g,100),g[6]);
    for (let b=0;b<=100;b++) assert.ok(oil.gainAt(g,b)>=.9&&oil.gainAt(g,b)<=2.2);
  }
  assert.equal(new Set(all.map(s=>s.gain.join())).size,all.length);
  // 50 is the brush as it is, with its own roughness
  for (const k of Object.keys(oil.SPECS)) assert.equal(oil.gainAt(oil.SPECS[k].gain,50),1);
});
