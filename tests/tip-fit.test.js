const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../procgen.js'),'utf8');
const code = src.slice(src.indexOf('function fitTip('),src.indexOf('function fitPicker('));
function canvas(width,height) {
  const data = new Uint8ClampedArray(width*height*4);
  const ctx = {
    getImageData: () => ({data}),
    createImageData: () => ({data}),
    putImageData() {},
    drawImage() {}
  };
  return {width,height,data,getContext:()=>ctx};
}
const square = {};
const fit = new Function('geometry','mk',code+';return fitTip;')(key=>key==='square'?square:null,canvas);
const alpha = c => Array.from(c.data.filter((v,i)=>i%4===3));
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
