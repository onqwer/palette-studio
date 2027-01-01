const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const settings={};
const lab = new Function('settings',fs.readFileSync(require.resolve('../hair.js'),'utf8')+';return HairLab;')(settings);
test('8 live presets retain separate ids and independent settings',()=>{
 const list=['wc-basic','wc-round','wc-flat','oil-flat','oil-round','oil-filbert'].map(id=>({id}));
 const added=[];lab.add(list,b=>added.push(b));
 assert.equal(new Set(added.map(b=>b.id)).size,8);
 assert.ok(added.every(b=>lab.config(b).enabled));
 assert.ok(list.every(b=>!lab.config(b).enabled));
 settings.hair={'wc-round':{count:100,enabled:true}};
 assert.equal(lab.config(list[1]).count,64);
 assert.equal(lab.config(added[0]).count,64);
});
test('turn follows short arc and damps with distance',()=>{
 const p=lab.config({id:'x'}),state={};
 lab.advance(state,p,0,0,80,1);
 lab.advance(state,p,10,0,80,1);
 let m=lab.advance(state,p,10,1,80,1);
 assert.ok(m.uy>0&&m.ux>0);
 m=lab.advance(state,p,10,100,80,1);
 assert.ok(m.uy>.99);
});
test('separate bundle paths do not mutate shared geometry',()=>{
 const p={...lab.config({id:'x'}),layout:'line'},q={c:[0,0,10,0,20,0,30,0],a:[40,.5],b:[40,1]};
 const a=lab.path({hair:{index:0}},q,p),b=lab.path({hair:{index:p.count-1}},q,p);
 assert.ok(a.c[7]<0&&b.c[7]>0);
 assert.equal(q.c[7],0);assert.equal(q.a[0],40);
 assert.ok(a.a[0]<40);
});
test('spring changes unloading only, independent of sampling rate',()=>{
 const run=(spring,n)=>{
  const p={...lab.config({id:'x'}),spring},s={};
  lab.advance(s,p,0,0,100,0,0);
  const down=lab.advance(s,p,100,0,100,1,100);
  let up;
  for(let i=1;i<=n;i++)up=lab.advance(s,p,100+i*100/n,0,100,.1,100+i*100/n);
  return {down,up}
 };
 const slow=run(10,12),fast=run(90,12);
 assert.deepEqual(slow.down,fast.down);
 assert.ok(slow.up.lag>fast.up.lag&&slow.up.width>fast.up.width);
 assert.ok(Math.abs(run(10,1).up.contact-slow.up.contact)<1e-9)
});
test('pressure controls independent bend and spread',()=>{
 function pose(bend,spread,press){
  const p={...lab.config({id:'x'}),bend,spread},s={};
  lab.advance(s,p,0,0,100,0,0);
  return lab.advance(s,p,100,0,100,press,10)
 }
 const high=pose(100,100,1),low=pose(100,100,.1);
 assert.ok(high.width>low.width&&high.lag>low.lag);
 assert.equal(pose(0,100,1).lag,0);
 assert.equal(pose(0,100,1).width,high.width);
 assert.equal(pose(100,0,1).lag,high.lag);
 assert.equal(pose(100,0,1).width,pose(100,0,.1).width)
});

test('ignore hidden legacy motion options but keep other overrides',()=>{
 for(const id of ['oil-flat','wc-flat']){
  settings.hair={[id]:{spring:0,bend:99,spread:0,count:8}};
  const p=lab.config({id,physics:{spring:70,bend:32}});
  assert.deepEqual([p.spring,p.bend,p.spread,p.count,p.randomness],[70,32,0,8,25]);
 }
 settings.hair={};
});

test('Small oil heads merge lanes too thin to draw',()=>{
 const p={...lab.config({id:'x'}),layout:'own',count:64};
 assert.equal(lab.lanes(p,70),16);
 assert.equal(lab.lanes(p,400),64);
 assert.equal(lab.lanes({...p,count:9},150),9);
 assert.equal(lab.lanes({...p,layout:'round'},70),64);
 assert.equal(lab.lanes({...p,shape:'flat'},80),11);
});
