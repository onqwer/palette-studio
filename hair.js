'use strict';
// Pressure controls deformation, elapsed time controls recovery.
const HairLab=(()=>{
 const presets=[
 ['wc-round','물리 둥근붓','round',9,62,56,46,52],
 ['wc-flat','물리 평붓','flat',12,70,77,32,46],
 ['wc-basic','물리 갈라진붓','split',6,39,94,69,18],
 ['oil-round','물리 둥근붓','round',9,58,56,55,58],
 ['oil-flat','물리 평붓','flat',12,67,78,36,37],
 ['oil-filbert','물리 필버트','filbert',10,55,66,54,55],
 ['oil-flat','덧칠 나이프','knife',1,100,0,0,100],
 // The same blade without paint of its own: it scrapes wet paint and drags it along.
 ['oil-flat','긁기 나이프','knife',1,100,0,0,100,'scraper']];
 const fields=[['chaos','불규칙 정도'],['count','붓모 다발 수',3,64],['thick','다발 굵기',1,50],['randomness','난수 강도'],['spread','벌어짐 (필압)'],['clump','뭉침']];
 // Watercolor runs one paint pass per bundle, oil draws them all in one stamp (uCell[64]).
 const limit=(b,k,max)=>k==='count'&&b.oil?64:max;
 // 'own' is the head each brush was designed with; the others replace it.
 const layouts=[['own','브러시 기본'],['round','원형'],['oval','타원형'],['line','일렬'],['split','갈라짐'],['random','불규칙']];
 const native=p=>(p.shape==='split'?.58+p.clump*.012:.68+p.clump*.015)/p.count;
 // The laying knife comes loaded with plenty of stiff paint, so it hides what is below.
 const loaded={medium:{load:80,viscosity:80,thickness:70}};
 function add(list,register){
  for(const [id,name,shape,count,spring,spread,bend,clump,own] of presets){
   const b=list.find(x=>x.id===id);if(!b)continue;
   register({...b,...b._orig,id:'phys-'+id.split('-')[0]+'-'+(own||shape),name,...(shape==='knife'&&!own?{oil0:{...b.oil0,...loaded}}:{}),physics:{enabled:true,shape,count:shape==="knife"?1:64,spring,spread,bend,clump,scrape:own==='scraper'}})
  }
 }
 function config(b){
  const base={enabled:false,shape:b.wc||b.oil,count:64,randomness:25,spring:55,spread:60,bend:50,clump:45,chaos:50,...b.physics},saved=settings.hair?.[b.id];
  const p={...base,...saved,spring:base.spring,bend:base.bend};
  if(!layouts.some(([k])=>k===p.layout))p.layout='own';
  // Up to 0.1.23 clump and count also set the thickness. Keep that look once.
  // Those saves hold every field, so they are recognised by the shape.
  p.turn=b.angle||0;
  if(p.aim!=='auto')p.aim='fixed';
  p.usual=100*native(base);p.rest=base.clump;p.lanes=base.count;
  if(saved?.shape&&saved.thick==null){p.thick=Math.max(3,Math.min(50,100*native(p)));p.clump=base.clump}
  // Until the slider is touched, each arrangement starts from a thickness that suits it.
  if(p.thick!=null)p.thick=Math.max(1,Math.min(50,Number(p.thick)||p.usual));
  p.thick??=p.layout==='own'?p.usual:['line','split'].includes(p.layout)?140/base.count:84/Math.sqrt(base.count);
  for(const [k,,min=0,max=100] of fields)if(k!=='thick'){
   // A damaged save falls back to the brush's own value.
   const v=p[k]==null||p[k]===''?NaN:Number(p[k]);
   p[k]=Math.round(Math.max(min,Math.min(limit(b,k,max),Number.isFinite(v)?v:base[k])))
  }
  return p
 }
 function show(b){
  const host=$('hairMenu');host.classList.toggle('hidden',tool!=='live'||!(b.wc||b.oil));
  if(host.classList.contains('hidden'))return;
  const p=config(b),knife=p.shape==='knife',box=$('hairFields');
  const save=k=>{(settings.hair??={})[b.id]={...settings.hair[b.id],[k]:p[k]};delete settings.hair[b.id].spring;delete settings.hair[b.id].bend;saveSettings()};
  $('hairOn').checked=p.enabled;$('hairOn').onchange=e=>{p.enabled=e.target.checked;save('enabled');buildBrushList()};
  $('hairToggle').hidden=knife;host.querySelector('summary').textContent=knife?(p.scrape?'긁기 나이프':'덧칠 나이프')+' · 안료 혼합':'붓모 물리 · 안료 혼합';
  $('pigmentOn').checked=settings.spectral!==false;
  $('pigmentOn').onchange=e=>{settings.spectral=e.target.checked;saveSettings()};
  box.replaceChildren();
  if(p.scrape){
   const note=document.createElement('p');note.className='hint';
   note.textContent='새 물감 없이 젖은 밑색을 긁어 끌고 갑니다. 세게 누를수록 깊게 긁힙니다. 마른 물감은 그대로 남습니다.';
   box.append(note)
  }
  if(p.enabled&&!knife){
   const row=document.createElement('label'),pick=document.createElement('select');
   row.append('다발 배치 ',pick);pick.id='hair-layout';
   for(const [k,label] of layouts)pick.add(new Option(label,k));
   pick.value=p.layout;pick.onchange=()=>{p.layout=pick.value;save('layout');show(b)};
   box.append(row)
  }
  if(p.enabled){
   if(long(p)){
    const line=document.createElement('label'),aim=document.createElement('select');
    line.append(knife?'날 방향 ':'붓끝 방향 ',aim);aim.id='hair-aim';
    aim.add(new Option('고정','fixed'));aim.add(new Option('자동 회전','auto'));
    aim.value=p.aim;aim.onchange=()=>{p.aim=aim.value;save('aim')};
    box.append(line)
   }
  }
  if(p.enabled&&!knife)for(const [k,label,min=0,max=100] of fields){
   if(k==='randomness'&&p.layout!=='own')continue;
   if(k==='chaos'&&p.layout!=='random')continue;
   const row=document.createElement('label');row.className='paint-range';
   row.innerHTML=label+' <span></span><input type="range" id="hair-'+k+'" min="'+min+'" max="'+limit(b,k,max)+'">';
   const input=row.lastChild;input.value=p[k];const update=()=>row.querySelector('span').textContent=input.value+(k==='count'?'':'%');
   input.oninput=()=>{p[k]=+input.value;update();save(k)};update();box.append(row)
  }
  $('hairReset').onclick=()=>{if(settings.hair)delete settings.hair[b.id];saveSettings();buildBrushList()}
 }
 function advance(state,p,x,y,size,press,time){
  const load=Math.max(0,Math.min(1,press));
  const now=time??((state.time??0)+1000/120);
  const dt=Math.max(0,now-(state.time??now));
  state.time=now;
  // Tunable approximations in ms, independent of event frequency.
  const tau=25+220*(1-p.spring/100);
  const contact=load+Math.max(0,(state.contact??load)-load)*Math.exp(-dt/tau);
  state.contact=contact;
  const dx=x-(state.tx??x),dy=y-(state.ty??y),len=Math.hypot(dx,dy);
  const blade=p.shape==="knife";
  const lag=blade?0:Math.min(len,size*.46*p.bend/100*contact);
  if(len>1e-6){
   const a=Math.atan2(dy,dx),old=state.angle??a;
   const distance=blade?(.012+.23*p.bend/100)*(1.3-p.spring/100):.07;
   const rate=1-Math.exp(-len/Math.max(.3,size*distance));
   state.angle=old+Math.atan2(Math.sin(a-old),Math.cos(a-old))*rate
  }
  state.tx=x-(len?dx/len*lag:0);state.ty=y-(len?dy/len*lag:0);
  const a=state.angle??0,width=.38+.60*p.spread/100*contact;
  return {ux:Math.cos(a),uy:Math.sin(a),width,lag,x:state.tx,y:state.ty,contact}
 }
 // Unit positions of the bundles: u runs forward, v sideways, k scales thickness.
 const spots=new Map();
 function arrange(layout,n,chaos=50){
  const key=layout+n+(layout==='random'?':'+chaos:'');
  if(spots.has(key))return spots.get(key);
  let list;
  if(layout==='round'||layout==='oval'){
   const flat=layout==='oval'?.42:1,edge=1-.6/Math.sqrt(n);
   list=Array.from({length:n},(_,i)=>{
    const r=Math.sqrt((i+.5)/n)*edge,a=i*2.399963;
    return {u:r*Math.cos(a)*flat,v:r*Math.sin(a),k:1}
   })
  }else if(layout==='random'){
   // Fixed seed: the arrangement belongs to the brush and must not change per stroke.
   let s=20011+n;const next=()=>(s=s*48271%2147483647)/2147483647;
   list=[];
   while(list.length<n){
    let best,far=-1;
    for(let c=0;c<4;c++){
     const r=Math.sqrt(next())*.88,a=next()*2*Math.PI,q={u:r*Math.cos(a),v:r*Math.sin(a)};
     const d=Math.min(9,...list.map(o=>Math.hypot(o.u-q.u,o.v-q.v)));
     if(d>far){far=d;best=q}
    }
    list.push({...best,k:.6+.8*next()})
   }
  }else list=Array.from({length:n},(_,i)=>{
   const f=(i+.5)*2/n-1,split=layout==='split',stagger=Math.sin(i*17+1);
   return {u:0,v:f,k:split?(1+.32*stagger)*(.65+.35*Math.sqrt(1-f*f)):1,
    jitter:stagger*(split?.64:.27)/n,gap:split?Math.sign(f)*.10:0,split}
  });
  if(layout==='random'&&chaos!==50){
   // 0 is the even round head, 50 the plain random one, 100 scatters further from there.
   const even=arrange('round',n).slice(),t=Math.abs(chaos-50)/50;
   let s=40009+n;const next=()=>(s=s*48271%2147483647)/2147483647;
   list=list.map(q=>{
    const a=next()*2*Math.PI,far=.35+.4*next(),k=.25+1.5*next();
    let u=q.u+far*Math.cos(a),v=q.v+far*Math.sin(a);
    const out=Math.max(1,Math.hypot(u,v));u/=out;v/=out;
    let goal={u,v,k};
    if(chaos<50){
     even.sort((b,c)=>Math.hypot(b.u-q.u,b.v-q.v)-Math.hypot(c.u-q.u,c.v-q.v));
     goal=even.shift()
    }
    return {u:q.u+(goal.u-q.u)*t,v:q.v+(goal.v-q.v)*t,k:q.k+(goal.k-q.k)*t}
   })
  }
  // Clump draws each bundle towards the middle of its two nearest neighbours.
  const free=new Set(list);
  for(const a of list){
   if(!free.has(a))continue;
   const near=[...free].sort((b,c)=>Math.hypot(a.u-b.u,a.v-b.v)-Math.hypot(a.u-c.u,a.v-c.v)).slice(0,3);
   const gu=near.reduce((s,q)=>s+q.u,0)/near.length,gv=near.reduce((s,q)=>s+q.v,0)/near.length;
   for(const q of near){q.gu=gu;q.gv=gv;free.delete(q)}
  }
  spots.set(key,list);
  return list
 }
 // Clump at its default leaves the bundles where they are; above it they gather.
 const gather=p=>Math.max(0,p.clump-p.rest)/Math.max(1,100-p.rest)*.8;
 // One bundle in units of the brush size: back = behind the handle, d = diameter.
 // turn rotates the head against the stroke; the drag still points backwards.
 function place(p,index,width,lag,turn=0){
  const s=arrange(p.layout,p.count,p.chaos)[index],pull=gather(p);
  const u=width*.5*(s.u+(s.gu-s.u)*pull),v=width*.5*(s.v+(s.gv-s.v)*pull+(s.jitter||0)*(1-p.rest/100)+(s.gap||0));
  const c=Math.cos(turn),n=Math.sin(turn);
  return {back:lag*(1+Math.sin(index*17+1)*.42)-(u*c-v*n),side:u*n+v*c,d:p.thick/100*s.k}
 }
 // Oil draws the whole head in one square, so the bundles are fitted inside it.
 // turn = travel direction seen from the head, when the head keeps its own angle.
 function cells(p,width,lag,turn=0){
  const list=Array.from({length:p.count},(_,i)=>{
   const m=place(p,i,width,0),drag=lag*(1+Math.sin(i*17+1)*.42);
   // A real flat ferrule has some depth: stagger the row slightly.
   if(p.layout==='line'||p.layout==='split')m.back+=width*.075*(i%3-1);
   return {...m,back:m.back+drag*Math.cos(turn),side:m.side-drag*Math.sin(turn)}
  });
  const reach=Math.max(...list.map(c=>Math.max(Math.abs(c.back),Math.abs(c.side))+c.d/2));
  const fit=Math.min(1,.5/reach);
  return list.map(c=>({x:-c.back*fit,y:c.side*fit,r:c.d*fit/2}))
 }
 // Oil stamp spacing is made for a full-width tip. Thin bundles need closer stamps,
 // otherwise each one leaves a dotted line.
 const fill=p=>p.thick===p.usual&&p.count===p.lanes?1:p.thick*p.count/(p.usual*p.lanes);
 // The own oil head is one tip divided into lanes. Lanes thinner than about three pixels
 // cannot be drawn and would only leave gaps, so small brushes merge them. A flat head splits coarser.
 const lanes=(p,size)=>p.layout==='own'?Math.min(p.count,Math.max(3,Math.round(size*.7/(p.shape==='flat'?5:3)))):p.count;
 const stride=p=>!p.enabled||p.shape==='knife'?1:Math.min(1,Math.max(.35,p.layout==='own'?p.thick/p.usual:p.thick/30));
 // Direction the head faces. face is the canvas direction, which only mirrored copies change.
 const facing=(p,ux,uy,face,rot)=>held(p)?face+rot:Math.atan2(uy,ux)+rot;
 // Long heads keep their angle on the canvas, as a hand holds them: strokes across are wide,
 // strokes along are thin. Set to 'auto' they turn with the stroke, as all other heads do.
 const long=p=>p.shape==='knife'||(p.layout==='own'?p.shape==='flat':['line','oval','split'].includes(p.layout));
 const held=p=>long(p)&&p.aim!=='auto';
 // The palette knife is a long blunt triangle. Held in the hand it lies diagonally, its tip
 // up and to the left. half = half length, wide = half width near the handle, in brush sizes.
 const lean=p=>p.shape==='knife'&&held(p)?-Math.PI/4:0;
 const blade=press=>{const half=.26+.19*press;return {half,wide:half*.38}};
 // How far the blade reaches across and along the stroke: middle and half length of each.
 function reach({half,wide},ux,uy,tx,ty,flip=1){
  const out=[];
  for(const [x,y] of [[-ty,tx],[tx,ty]]){
   const s=(-uy*x+ux*y)*flip,f=ux*x+uy*y,at=[[-1,.28],[.7,1],[1,.35]].flatMap(([t,w])=>[t*half*s+w*wide*f,t*half*s-w*wide*f]);
   const lo=Math.min(...at),hi=Math.max(...at);out.push((lo+hi)/2,Math.max(.01,(hi-lo)/2))
  }
  return out
 }
 // Oil: angle of the tip picture. It stays with the pen unless the head is held or turns as a whole.
 const tipAngle=(p,ux,uy,face,az)=>held(p)?face:long(p)?Math.atan2(uy,ux):az;
 const turned=(p,s)=>held(p)?p.turn-s.angle:p.turn;
 function path(o,q,p){
  if(p.layout==='own')return ownPath(o,q,p);
  const c=[],a=q.a.slice(),b=q.b.slice(),s=o.hair,start=s.time??q.time??0;
  for(let i=0;i<4;i++){
   const t=i/3,x=q.c[2*i],y=q.c[2*i+1],size=a[0]*(1-t)+b[0]*t,press=a[1]*(1-t)+b[1]*t;
   if(s.angle==null)s.angle=Math.atan2(q.c[7]-q.c[1],q.c[6]-q.c[0]);
   const load=q.load?q.load[0]*(1-t)+q.load[1]*t:press;
   const {ux,uy,width,x:tx,y:ty}=advance(s,p,x,y,size,load,q.time==null?undefined:start+(q.time-start)*t),lag=0,m=place(p,s.index,width,size?lag/size:0,turned(p,s));
   c.push(tx-ux*m.back*size-uy*m.side*size,ty-uy*m.back*size+ux*m.side*size)
  }
  const d=place(p,s.index,1,0).d;
  a[0]*=d;b[0]*=d;
  return {c,a,b}
 }
 function ownPath(o,q,p){
  const c=[],a=q.a.slice(),b=q.b.slice(),s=o.hair,start=s.time??q.time??0;
  const index=s.index,n=p.count,pull=gather(p),lane=(index+.5)*2/n-1;
  const mid=Math.floor(index/3)*3,size3=Math.min(3,n-mid),f=pull?lane+((mid+size3/2)*2/n-1-lane)*pull:lane;
  const tip=p.shape==='flat'?1:Math.sqrt(1-lane*lane);
  const variation=p.randomness/100,stagger=Math.sin(index*17+1)*variation,loose=1-Math.min(p.clump,p.rest)/100;
  for(let i=0;i<4;i++){
   const t=i/3,x=q.c[2*i],y=q.c[2*i+1],size=a[0]*(1-t)+b[0]*t,press=a[1]*(1-t)+b[1]*t;
   if(s.angle==null)s.angle=Math.atan2(q.c[7]-q.c[1],q.c[6]-q.c[0]);
   const load=q.load?q.load[0]*(1-t)+q.load[1]*t:press;
   const {ux,uy,width,x:tx,y:ty}=advance(s,p,x,y,size,load,q.time==null?undefined:start+(q.time-start)*t),lag=0;
   // Round the leading and trailing caps without breaking joins between curves.
   const endShift=p.shape==='round'?size*.37*(1-tip):0;
   let along=lag*(1+stagger*.42)+endShift-(o.head?2*endShift*(1-t)**3:0);
   let side=size*width*.5*(f+stagger*(p.shape==='split'?.64:.27)/n*loose*(1-pull)+(p.shape==='split'?Math.sign(lane)*.10:0));
   const turn=turned(p,s);
   if(turn){
    const drag=lag*(1+stagger*.42),back=along-drag,c=Math.cos(turn),n=Math.sin(turn);
    along=drag+back*c+side*n;side=side*c-back*n
   }
   c.push(tx-ux*along-uy*side,ty-uy*along+ux*side)
  }
  const radius=p.thick/100*(1+.43*variation*Math.sin(index*23+7))*(p.shape==='split'?1+.32*stagger:1)*(.65+.35*tip);
  a[0]*=radius;b[0]*=radius;
  for(const end of [a,b])end[1]=Math.min(1,end[1]*(1+.45*variation*Math.sin(index*47+3)));
  return {c,a,b}
 }
 // The open settings preview redraws when a bristle option changes.
 let watcher=null;
 const changed=()=>watcher?.();
 return {add,config,show,advance,path,cells,lanes,stride,fill,gather,held,lean,blade,reach,facing,tipAngle,arrange,layouts,changed,watch:f=>{watcher=f}}
})();
