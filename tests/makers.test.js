const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'),'utf8');
const src = app.slice(app.indexOf('const Makers = '), app.indexOf('function pixelEntry('));
const make = () => new Function('HairLab','Oil',src+';return Makers;')({config:b=>b.hair||null},{brushNo:()=>3});
const layer = (w=4,h=2) => ({canvas:{width:w,height:h}});
const img = (w,h,f) => { const data=new Uint8ClampedArray(w*h*4); for(let i=0;i<w*h;i++) data.set(f(i),i*4); return {data}; };
const r = {x:0,y:0,w:4,h:2}, blank = img(4,2,()=>[0,0,0,0]);

test('A live stroke marks only the pixels it changed, with undo and redo',()=>{
  const M=make(), L=layer(), a=img(4,2,i=>i<2?[200,0,0,255]:[0,0,0,0]), e=M.note(L,r,blank,a,3);
  assert.deepEqual([...L.by],[3,3,0,0,0,0,0,0]);
  e.undo(); assert.ok(L.by.every(v=>!v)); e.redo(); assert.equal(L.by[1],3);
});
test('Pixel brushes, filters and erasing update a record, but never start one',()=>{
  const M=make(), L=layer(), a=img(4,2,()=>[200,0,0,255]), b=img(4,2,i=>i?[200,0,0,255]:[0,90,0,255]);
  assert.equal(M.note(L,r,blank,a,M.OTHER),null); assert.equal(L.by,undefined);
  M.note(L,r,blank,a,3); M.note(L,r,a,b,M.OTHER); assert.deepEqual([...L.by.slice(0,2)],[M.OTHER,3]);
  M.note(L,r,b,blank,M.LEFT); assert.ok(L.by.every(v=>!v));
});
test('A wash that is only still spreading keeps the earlier record',()=>{
  const M=make(), L=layer(), a=img(4,2,()=>[200,0,0,100]), b=img(4,2,i=>i?[200,0,0,104]:[200,0,0,160]);
  M.note(L,r,blank,a,40); M.note(L,r,a,b,41); assert.deepEqual([...L.by.slice(0,2)],[41,40]);
  const next=M.ahead(L,r,b,blank,41); assert.ok(next.every(v=>!v)); assert.equal(L.by[0],41);
});
test('Masks have no record; copies and turned canvases carry it',()=>{
  const M=make(), a=img(4,2,i=>i?[0,0,0,0]:[9,9,9,255]), mask={...layer(),isMask:true};
  assert.equal(M.note(mask,r,blank,a,3),null);
  const L=layer(); M.note(L,r,blank,a,3); const C=layer(); M.copy(L,C); assert.deepEqual(C.by,L.by); assert.notEqual(C.by,L.by);
  const small=layer(2,2); M.copy(L,small); assert.equal(small.unsure,true); assert.equal(M.other(small),M.LEFT); assert.equal(M.other(L),M.OTHER);
  assert.deepEqual([...M.move(L.by,4,2,{w:4,h:2,m:[-1,0,0,1,4,0]})],[0,0,0,3,0,0,0,0]);
});
test('Each kind of watercolour brush has its own number',()=>{
  const M=make(), a=M.of({wc:'soft'}), b=M.of({wc:'flat'}), c=M.of({wc:'flat',hair:{enabled:true,shape:'flat',layout:'own'}});
  assert.equal(M.of({wc:'soft'}),a); assert.equal(new Set([a,b,c]).size,3); assert.ok([a,b,c].every(v=>v>=32&&v<M.LEFT)); assert.equal(M.of({oil:'flat'}),3);
});
test('The record survives saving, also when washes got other numbers in the next session',async()=>{
  const M=make(), L=layer(), a=img(4,2,i=>i<3?[200,0,0,255]:[0,0,0,0]), b=img(4,2,i=>i?a.data.slice(i*4,i*4+4):[0,0,200,255]);
  M.of({wc:'soft'}); const flat=M.of({wc:'flat'}); M.note(L,r,blank,a,flat); M.note(L,r,a,b,3);
  const p=await M.pack(L), N=make(); N.of({wc:'round'}); const got=await N.unpack(p,4,2);
  const now=N.of({wc:'flat'}); assert.notEqual(now,flat); assert.deepEqual([...got.by],[3,now,now,0,0,0,0,0]); assert.equal(got.unsure,false);
  const e=M.note(L,r,b,blank,M.LEFT); assert.ok((await N.unpack(await M.pack(L),4,2)).by.every(v=>!v));
  e.undo(); assert.equal((await N.unpack(await M.pack(L),4,2)).by[0],3);
});
test('Older, damaged or resized records open as a layer in doubt',async()=>{
  const M=make(), L=layer(); assert.deepEqual(await M.unpack(await M.pack(L),4,2),{unsure:false});
  assert.equal(M.pack({...layer(),unsure:true}),null); assert.equal(M.pack({...layer(),fresh:true}),null);
  M.note(L,r,blank,img(4,2,()=>[9,9,9,255]),3); const p=await M.pack(L), w=console.warn; console.warn=()=>{};
  for (const q of [null,{...p,v:2},{...p,w:5},{...p,data:p.data.slice(0,4)},{...p,data:new Uint8Array(3)},{...p,washes:null}]) assert.equal(await M.unpack(q,4,2),null);
  console.warn=w;
});
