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
 assert.equal(lab.config(list[1]).count,32);
 assert.equal(lab.config(added[0]).count,9);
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
 const a=lab.path({hair:{index:0}},q,p),b=lab.path({hair:{index:8}},q,p);
 assert.ok(a.c[7]<0&&b.c[7]>0);
 assert.equal(q.c[7],0);assert.equal(q.a[0],40);
 assert.ok(a.a[0]<40);
});
