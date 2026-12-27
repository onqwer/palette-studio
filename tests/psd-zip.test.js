const fs=require('fs'),z=require('zlib'),assert=require('node:assert/strict');
const PSD=new Function('ImageData','document',fs.readFileSync(__dirname+'/../artfile.js','utf8')+';return PSD;')(class {constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}},{createElement:()=>({getContext(){return {putImageData:i=>this.data=i.data}}})});
(async()=>{for(const depth of [8,16])for(const mode of [2,3]){
 const h=Buffer.alloc(40);h.write('8BPS');for(const [off,n] of [[4,1],[12,3],[16,256],[20,256],[22,depth],[24,3],[38,mode]])h.writeUInt16BE(n,off);
 const B=depth/8,N=65536,d=Buffer.alloc(N*3*B),expected=Buffer.alloc(N*4,255);
 for(let c=0;c<3;c++)for(let i=0,prev=0;i<N;i++){
 const x=((1+c*2)*i+231*c)%(2**depth);d.writeUIntBE((mode===3&&i%256?x-prev:x)&(2**depth-1),(c*N+i)*B,B);prev=x;
 expected[i*4+c]=depth===8?x:Math.round(Math.round(x/2)*255/32768)}
 const u=n=>{let b=Buffer.alloc(2);b.writeUInt16BE(n);return b},l=n=>{let b=Buffer.alloc(4);b.writeUInt32BE(n);return b},cat=Buffer.concat;
 const raw=[0,1,2].map(c=>d.subarray(c*N*B,(c+1)*N*B)),compressed=raw.map(p=>z.deflateSync(p));
 function read(mid, merged = z.deflateSync(d)){
 const channels=[compressed[0],mid,compressed[2]].map(v=>cat([u(mode),v]));
 const record=cat([l(0),l(0),l(256),l(256),u(3),...channels.map((a,i)=>cat([u(i),l(a.length)])),Buffer.from('8BIMnorm'),Buffer.from([255,0,0,0]),l(12),l(0),l(0),Buffer.from([2,81,65,0])]);
 let li=cat([u(1),record,...channels]);if(li.length%2)li=cat([li,Buffer.alloc(1)]);
 const lm=cat([l(li.length),li,l(0)]);
 return PSD.read(new File([h.subarray(0,34),l(lm.length),lm,u(mode),merged],'layers.psd'))
 }
 const result=await read(compressed[1]);assert.equal(result.layers.length,1);assert.equal(result.layers[0].name,'QA');
 assert(Buffer.from(result.layers[0].canvas.data).equals(expected));assert(Buffer.from(result.composite.data).equals(expected));
 for(const bad of [compressed[1].subarray(0,-3),z.deflateSync(raw[1].subarray(1)),z.deflateSync(cat([raw[1],Buffer.of(0)]))])await assert.rejects(read(bad));
 for (const bad of [z.deflateSync(d).subarray(0,-3),z.deflateSync(d.subarray(1)),z.deflateSync(cat([d,Buffer.of(0)]))]) {
   const recovered=await read(compressed[1],bad);
   assert.equal(recovered.composite,null);
   assert(recovered.notes.some(n=>n.includes('합성 이미지')));
   assert(Buffer.from(recovered.layers[0].canvas.data).equals(expected));
 }
}})()
