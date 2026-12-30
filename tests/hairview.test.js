const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = f => fs.readFileSync(require.resolve('../'+f),'utf8');
const settings = {};
const {HairLab,HairView} = new Function('settings',src('hair.js')+src('hairview.js')+';return {HairLab,HairView};')(settings);
const gap = list => {const y=list.map(d=>d.y).sort((a,b)=>a-b);return (y.at(-1)-y[0])/(y.length-1)};
const base = {...HairLab.config({id:'x'}),shape:'round',count:9,layout:'line',spring:62,spread:56,bend:46,clump:10,rest:10,thick:20};
test('Count, spread and thickness are independent of each other',()=>{
  for (const count of [3,9,16]) assert.equal(HairView.section({...base,count},100).length,count);
  const wide=HairView.section({...base,spread:100},100), narrow=HairView.section({...base,spread:0},100);
  assert.ok(gap(wide)>gap(narrow)*2);
  for (const change of [{count:16},{clump:100},{spread:0}])
    assert.equal(HairView.section({...base,...change},100)[1].r,10);
  assert.equal(HairView.section({...base,thick:40},100)[1].r,20);
  assert.ok(gap(HairView.section({...base,count:16},100))<gap(HairView.section({...base,count:3},100))/3);
});
test('Layouts place bundles differently and stay fixed between strokes',()=>{
  const extent=(list,k)=>Math.max(...list.map(d=>d[k]))-Math.min(...list.map(d=>d[k]));
  const at=layout=>HairLab.cells({...base,layout,clump:0,rest:0},.8,0);
  const line=extent(at('line'),'x')/extent(at('line'),'y');
  assert.ok(line>.08 && line<.3);
  assert.ok(extent(at('round'),'x')/extent(at('round'),'y')>.8);
  const oval=extent(at('oval'),'x')/extent(at('oval'),'y');
  assert.ok(oval>.3 && oval<.6);
  assert.deepEqual(at('random'),at('random'));
  for (const [layout] of HairLab.layouts.slice(1)) for (const count of [3,9,16,32,64]) for (const thick of [3,50])
    for (const c of HairLab.cells({...base,layout,count,thick,spread:100},.98,.1))
      assert.ok(Math.max(Math.abs(c.x),Math.abs(c.y))+c.r<=.5001 && c.r>0);
});
test('Clump gathers neighbours and old saved settings keep their thickness',()=>{
  const line=clump=>HairLab.cells({...base,layout:'line',count:9,clump,rest:0},.8,0).map(c=>c.y);
  const loose=line(0),tight=line(100);
  assert.ok(Math.abs(tight[1]-tight[0])<Math.abs(loose[1]-loose[0])*.5);
  assert.ok(Math.abs(tight[3]-tight[2])>Math.abs(loose[3]-loose[2]));
  settings.hair={old:{count:10,clump:40,shape:'flat',enabled:true}};
  const p=HairLab.config({id:'old',oil:'flat'});
  assert.equal(p.thick.toFixed(1),'12.8');assert.equal(p.layout,'own');assert.equal(p.clump,45);
});
test('Untouched brushes keep the head and thickness they shipped with',()=>{
  settings.hair={};
  const list=['wc-basic','wc-round','wc-flat','oil-flat','oil-round','oil-filbert'].map(id=>({id})),added=[];
  HairLab.add(list,b=>added.push(b));
  for (const b of added.filter(b=>b.physics.shape!=='knife')) {
    const p=HairLab.config(b);
    assert.equal(p.layout,'own');assert.equal(HairLab.fill(p),1);assert.equal(HairLab.gather(p),0);assert.equal(HairLab.stride(p),1);
  }
});
test('The laying and the scraping knife are separate brushes',()=>{
  settings.hair={};
  const added=[];HairLab.add([{id:'oil-flat',oil:'flat'}],b=>added.push(b));
  const lay=added.find(b=>b.id==='phys-oil-knife'),scrape=added.find(b=>b.id==='phys-oil-scraper');
  assert.equal(HairLab.config(lay).scrape,false);assert.equal(HairLab.config(scrape).scrape,true);
  assert.equal(HairLab.config(scrape).shape,'knife');
  assert.ok(lay.oil0.medium.load>50&&lay.oil0.medium.viscosity>50);assert.equal(scrape.oil0,undefined);
});
test('A held head turns the drag, not the bundles',()=>{
  const p={...base,layout:'line',clump:0,rest:0};
  const across=HairLab.cells(p,.8,0,Math.PI/2),along=HairLab.cells(p,.8,0,0);
  across.forEach((c,i)=>{assert.ok(Math.abs(c.x-along[i].x)<1e-9);assert.ok(Math.abs(c.y-along[i].y)<1e-9)});
});
test('Irregularity runs from an even head to a scattered one',()=>{
  const at=chaos=>HairLab.arrange('random',9,chaos),even=HairLab.arrange('round',9);
  const spread=list=>Math.max(...list.map(q=>q.k))-Math.min(...list.map(q=>q.k));
  const sorted=list=>list.map(q=>[q.u,q.v].map(x=>x.toFixed(6)).join()).sort();
  assert.deepEqual(sorted(at(0)),sorted(even));
  assert.ok(spread(at(0))<1e-9);
  assert.ok(spread(at(25))<spread(at(50)) && spread(at(50))<spread(at(100)));
  assert.equal(at(50),HairLab.arrange('random',9));
  assert.equal(at(80),at(80));
  for (const n of [3,9,16,32,64]) for (const c of [0,30,70,100]) for (const q of HairLab.arrange('random',n,c))
    assert.ok(Number.isFinite(q.u+q.v+q.k+q.gu+q.gv) && q.k>0 && Math.hypot(q.u,q.v)<=1.0001);
  settings.hair={x:{layout:'random',chaos:250}};
  assert.equal(HairLab.config({id:'x'}).chaos,100);
});
test('Bundle count stops at what each engine can draw',()=>{
  settings.hair={w:{count:999},o:{count:999}};
  const oil=HairLab.config({id:'o',oil:'round'}).count;
  assert.equal(HairLab.config({id:'w',wc:'round'}).count,64);
  assert.equal(oil,64);
  assert.ok(src('oil.js').includes('uCell['+oil+']'));
  settings.hair={};
});
test('Damaged saved values fall back to the brush default',()=>{
  settings.hair={d:{chaos:'abc',count:null,spring:NaN,clump:0}};
  const p=HairLab.config({id:'d',wc:'round',physics:{count:12,spring:70}});
  assert.deepEqual([p.chaos,p.count,p.spring,p.clump],[50,12,70,0]);
  settings.hair={};
});
test('Turning the brush turns every head by that angle',()=>{
  settings.hair={};
  for (const shape of ['round','flat','split']) for (const [layout] of HairLab.layouts) {
    const p={...HairLab.config({id:'t'}),shape,layout,bend:0}, turn=.7;
    const a=HairView.section(p,100), b=HairView.section({...p,turn},100);
    a.forEach((q,i)=>{
      assert.ok(Math.abs(b[i].x-(q.x*Math.cos(turn)-q.y*Math.sin(turn)))<1e-6,shape+layout);
      assert.ok(Math.abs(b[i].y-(q.x*Math.sin(turn)+q.y*Math.cos(turn)))<1e-6,shape+layout);
      assert.equal(b[i].r,q.r);
    });
  }
  assert.equal(HairLab.config({id:'t',angle:.5}).turn,.5);
});
test('A flat head stays put or turns with the stroke, as chosen',()=>{
  const across=(aim,angle)=>{
    const p={...HairLab.config({id:'f'}),shape:'flat',layout:'own',aim,bend:0}, ux=Math.cos(angle), uy=Math.sin(angle);
    const side=Array.from({length:p.count},(_,index)=>{
      const c=[-3,-2,-1,0].flatMap(k=>[k*100*ux,k*100*uy]);
      const r=HairLab.path({hair:{index}},{c,a:[100,.8],b:[100,.8]},p).c;
      return -r[6]*uy+r[7]*ux;
    });
    return Math.max(...side)-Math.min(...side);
  };
  assert.ok(across('fixed',Math.PI/2)<across('fixed',0)*.1);
  assert.ok(Math.abs(across('auto',Math.PI/2)-across('auto',0))<1e-6);
  settings.hair={f:{aim:'?'}};
  assert.equal(HairLab.config({id:'f'}).aim,'fixed');
  settings.hair={};
});
