'use strict';
// Stateful bundles follow the handle with distance-based relaxation, independent of timestamps.
const HairLab=(()=>{
 const presets=[
 ['wc-round','물리 둥근붓','round',9,62,56,46,52],
 ['wc-flat','물리 평붓','flat',12,70,77,32,46],
 ['wc-basic','물리 갈라진붓','split',6,39,94,69,18],
 ['oil-round','물리 둥근붓','round',9,58,56,55,58],
 ['oil-flat','물리 평붓','flat',12,67,78,36,37],
 ['oil-filbert','물리 필버트','filbert',10,55,66,54,55],
 ['oil-flat','팔레트 나이프','knife',1,100,0,0,100]];
 const fields=[['count','붓모 다발 수',3,16],['spring','탄성'],['spread','벌어짐'],['bend','휘어짐'],['clump','뭉침']];
 function add(list,register){
  for(const [id,name,shape,count,spring,spread,bend,clump] of presets){
   const b=list.find(x=>x.id===id);if(!b)continue;
   register({...b,...b._orig,id:'phys-'+id.split('-')[0]+'-'+shape,name,physics:{enabled:true,shape,count,spring,spread,bend,clump}})
  }
 }
 function config(b){
  const p={enabled:false,shape:b.wc||b.oil,count:9,spring:55,spread:60,bend:50,clump:45,...b.physics,...settings.hair?.[b.id]};
  for(const [k,,min=0,max=100] of fields)p[k]=Math.round(Math.max(min,Math.min(max,Number(p[k])||0)));
  return p
 }
 function show(b){
  const host=$('hairMenu');host.classList.toggle('hidden',tool!=='live'||!(b.wc||b.oil));
  if(host.classList.contains('hidden'))return;
  const p=config(b),knife=p.shape==='knife',box=$('hairFields');
  const save=()=>{(settings.hair??={})[b.id]={...p};saveSettings()};
  $('hairOn').checked=p.enabled;$('hairOn').onchange=e=>{p.enabled=e.target.checked;save();show(b)};
  $('hairToggle').hidden=knife;host.querySelector('summary').textContent=knife?'나이프 · 안료 혼합':'붓모 물리 · 안료 혼합';
  $('pigmentOn').checked=settings.spectral!==false;
  $('pigmentOn').onchange=e=>{settings.spectral=e.target.checked;saveSettings()};
  box.replaceChildren();
  if(p.enabled&&!knife)for(const [k,label,min=0,max=100] of fields){
   const row=document.createElement('label');row.className='paint-range';
   row.innerHTML=label+' <span></span><input type="range" id="hair-'+k+'" min="'+min+'" max="'+max+'">';
   const input=row.lastChild;input.value=p[k];const update=()=>row.querySelector('span').textContent=input.value+(k==='count'?'':'%');
   input.oninput=()=>{p[k]=+input.value;update();save()};update();box.append(row)
  }
  $('hairReset').onclick=()=>{if(settings.hair)delete settings.hair[b.id];saveSettings();show(b)}
 }
 function advance(state,p,x,y,size,press){
  const dx=x-(state.x??x),dy=y-(state.y??y),len=Math.hypot(dx,dy);
  state.x=x;state.y=y;
  const rate=1-Math.exp(-len/Math.max(.3,size*(.012+.23*p.bend/100)*(1.3-p.spring/100)));
  if(len>.00001){
   const a=Math.atan2(dy,dx),old=state.angle??a;
   state.angle=old+Math.atan2(Math.sin(a-old),Math.cos(a-old))*rate
  }
  const a=state.angle??0,ux=Math.cos(a),uy=Math.sin(a);
  const width=(.38+.6*p.spread/100)*(.58+.42*press);
  const lag=size*.13*p.bend/100*(1-.6*p.spring/100)*press;
  return {ux,uy,width,lag}
 }
 function path(o,q,p){
  const c=[],a=q.a.slice(),b=q.b.slice(),s=o.hair;
  const index=s.index,n=p.count,f=(index+.5)*2/n-1;
  const tip=p.shape==='flat'?1:Math.sqrt(1-f*f);
  const stagger=Math.sin(index*17+1);
  for(let i=0;i<4;i++){
   const t=i/3,x=q.c[2*i],y=q.c[2*i+1],size=a[0]*(1-t)+b[0]*t,press=a[1]*(1-t)+b[1]*t;
   if(s.angle==null)s.angle=Math.atan2(q.c[7]-q.c[1],q.c[6]-q.c[0]);
   const {ux,uy,width,lag}=advance(s,p,x,y,size,press);
   // Round the leading and trailing caps without breaking joins between curves.
   const endShift=p.shape==='round'?size*.37*(1-tip):0;
   const along=lag*(1+stagger*.42)+endShift-(o.head?2*endShift*(1-t)**3:0);
   const side=size*width*.5*(f+stagger*(p.shape==='split'?.64:.27)/n*(1-p.clump/100)+(p.shape==='split'?Math.sign(f)*.10:0));
   c.push(x-ux*along-uy*side,y-uy*along+ux*side)
  }
  const radius=(p.shape==='split'?(.58+p.clump*.012)*(1+.32*stagger):.68+p.clump*.015)*(.65+.35*tip)/n;
  a[0]*=radius;b[0]*=radius;
  return {c,a,b}
 }
 return {add,config,show,advance,path}
})();
