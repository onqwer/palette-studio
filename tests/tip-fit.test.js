const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../procgen.js'),'utf8');
const code = src.slice(src.indexOf('function fitTip('),src.indexOf('function fitPicker('));
function canvas(width,height) {
  const data = new Uint8ClampedArray(width*height*4);
  const ctx = {
    getImageData: () => ({data:data.slice()}),
    createImageData: () => ({data}),
    putImageData(image) { data.set(image.data); },
    drawImage() {}
  };
  return {width,height,data,getContext:()=>ctx};
}
const square = {};
const fit = new Function('geometry','mk',code+';return fitTip;')(key=>key==='square'?square:null,canvas);
const alpha = c => Array.from(c.data.filter((v,i)=>i%4===3));
test('Switching shapes retains softness for every built-in tip and a shared mask',()=>{
  const gen=new Function('document',src+';return ProcGen;')({
    createElement:()=>({getContext(){return (this.buf ||= canvas(this.width,this.height)).getContext();}})
  });
  const shape=gen.switchTip({key:'original',soft:75},'triangle');
  assert.deepEqual(shape,{key:'triangle',soft:75});
  const retained=gen.switchTip(shape);
  assert.deepEqual(retained,{key:'original',soft:75});
  assert.equal(gen.switchTip({key:'oval',soft:0}),'');
  const shared=canvas(33,15);
  shared.data.fill(210);
  for(const kind of [...gen.TIP_KINDS,'saved:png']){
    const tip=kind==='saved:png'?shared:gen.tip(kind,7);
    const read=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const before=read(tip), after=read(gen.fitTip(retained,tip));
    assert.ok(after.some((a,i)=>i%4===3 && a<before[i]),kind);
    assert.ok(after.some((a,i)=>i%4===3 && a>0),kind);
    assert.deepEqual(read(tip),before,kind);
  }
});
test('Edge softness fades inward without changing the source or filling holes',()=>{
  const c=canvas(11,11);
  c.data.fill(255);
  const render=soft=>fit({key:'original',soft},c);
  assert.equal(render(0),c);
  const half=alpha(render(50)), full=alpha(render(100));
  assert.ok(full[55]<half[55] && half[55]<255);
  assert.ok(full[55]<full[57] && full[57]<full[60]);
  assert.equal(full[60],255);
  assert.equal(full[55],full[65]);
  assert.deepEqual(alpha(render(150)),full);
  assert.ok(alpha(c).every(a=>a===255));
  c.data[60*4+3]=0;
  assert.equal(alpha(render(75))[60],0);
});
test('Mirror preserves every original sample including holes and repeats the edges',()=>{
  const c=canvas(6,2), rows=[10,100,0,30,250,20,20,250,30,0,100,10];
  rows.forEach((a,i)=>c.data[4*i+3]=a);
  const out=alpha(fit('square',c));
  assert.deepEqual(out.slice(12,24),rows);
  assert.deepEqual(out.slice(6,12),rows.slice(0,6));
  assert.deepEqual(out.slice(24,30),rows.slice(6));
  assert.deepEqual(alpha(c),rows);
  assert.equal(fit('square',c,'solid'),square);
  assert.equal(fit('',c),null);
});
test('Transparent import padding is excluded from the repeat',()=>{
  const c=canvas(6,6);
  for(let i=12;i<24;i++) c.data[i*4+3]=123;
  assert.ok(alpha(fit('square',c)).every(a=>a===123));
});

test('Mirror excludes the faded contour of a tapered stamp',()=>{
  const c=canvas(9,9);
  for(let y=0;y<9;y++) for(let x=0;x<9;x++){
    const r=Math.abs(y-4)+Math.abs(x-4);
    c.data[4*(9*y+x)+3]=r<4?180:r===4?1:0;
  }
  assert.ok(alpha(fit('square',c)).every(a=>a===180));
});

const frameCode = src.slice(src.indexOf('const outlines ='),src.indexOf('function geometry(value)'));
const frame = new Function('clamp',frameCode+';return v=>tipFrame(tipSpec(v));')((v,a,b)=>Math.min(b,Math.max(a,v)));
test('Custom tip rotation keeps proportions and fits the stamp',()=>{
  for(let angle=-180;angle<=180;angle+=5){
    const f=frame({key:'square',w:83,h:97,angle});
    const c=Math.abs(Math.cos(f.angle)), s=Math.abs(Math.sin(f.angle));
    assert.ok(c*f.w+s*f.h<=1+1e-12 && s*f.w+c*f.h<=1+1e-12);
    assert.ok(Math.abs(f.w/f.h-83/97)<1e-12);
  }
  assert.equal(frame({key:'circle',w:100,h:100,angle:45}).fit,1);
  for (const key of ['diamond','hexagon']) assert.equal(frame(key).fit,1);
});

test('switchTip retains explicit strength including when soft is zero',()=>{
  const gen=new Function('document',src+';return ProcGen;')({
    createElement:()=>({getContext(){return (this.buf ||= canvas(this.width,this.height)).getContext();}})
  });
  // strength preserved alongside soft > 0
  assert.deepEqual(gen.switchTip({key:'original',soft:60,strength:40},'diamond'),{key:'diamond',soft:60,strength:40});
  // strength preserved when soft=0 (would previously collapse to plain string)
  assert.deepEqual(gen.switchTip({key:'original',soft:0,strength:70},'circle'),{key:'circle',soft:0,strength:70});
  // toggle back retains strength when soft=0
  assert.deepEqual(gen.switchTip({key:'triangle',soft:0,strength:70}),{key:'original',soft:0,strength:70});
  // no explicit strength with soft=0 still returns plain string
  assert.equal(gen.switchTip({key:'oval',soft:0}),'');
});

test('fitTip original soft:100 with strength 0/50/100 interpolates alpha between unchanged and fully softened',()=>{
  const c=canvas(11,11);
  c.data.fill(255);
  const orig=alpha(c);
  const full=alpha(fit({key:'original',soft:100},c));
  // omitting strength defaults to 100 — same result
  assert.deepEqual(alpha(fit({key:'original',soft:100,strength:100},c)),full);
  // strength:0 leaves every alpha pixel unchanged
  assert.deepEqual(alpha(fit({key:'original',soft:100,strength:0},c)),orig);
  // strength:50 is strictly between unchanged and fully softened
  const half=alpha(fit({key:'original',soft:100,strength:50},c));
  assert.ok(half.every((a,i)=>a>=full[i] && a<=orig[i]));
  assert.ok(half.some((a,i)=>a>full[i] && a<orig[i]));
  // source canvas is not modified
  assert.deepEqual(alpha(c),orig);
});
