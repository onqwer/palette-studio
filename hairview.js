'use strict';
// Settings preview for bristle brushes. Positions come from the same HairLab and
// WCGen calls as the engine. Only the deposit is redone on a 2D canvas, because
// borrowing the live engine would bake the wet paint on the user's layer.
const HairView=(()=>{
 const STROKE=70, PRESS=.8, FEATHER_PX=2.5;
 // Share of the section picture that one brush size covers.
 const SCALE={wc:.84,oil:.92};
 const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
 const step=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
 const ease=x=>x*x*(3-2*x);

 // Bundle centres relative to the handle for a settled stroke heading right.
 function section(p,size,press=PRESS){
  return Array.from({length:p.count},(_,index)=>{
   const q={c:[-3*size,0,-2*size,0,-size,0,0,0],a:[size,press],b:[size,press]};
   const r=HairLab.path({hair:{index}},q,p);
   return {x:r.c[6],y:r.c[7],r:r.b[0]/2}
  })
 }
 function route(w,h){
  const n=48;
  return Array.from({length:n+1},(_,i)=>{const t=i/n;return {
   x:w*.13+t*w*.74,y:h/2-h*.17*Math.sin(t*Math.PI*2),p:.3+.65*Math.sin(Math.PI*clamp(t*1.1+.05))}})
 }

 function wcSpec(b,custom){
  const s=LiveWC.tuned(WC_SPECS[b.wc]||WC_SPECS.basic,{...b.wcs,angle:b.angle||0});
  return custom?{...s,type:1,spaceX:s.type===1?s.spaceX:WC_SPECS.round.spaceX}:s
 }
 // Pressure and speed influence, as LiveWC and Oil.pose apply it. The sample moves at half speed.
 const SPEED=.5;
 const wcRadius=(s,size,p,R)=>size*.5*(R?DynRange.mul(R.W,SPEED,clamp(p)):1-s.pRadius[0]+s.pRadius[0]*clamp(p)**s.pRadius[1]);
 const wcForce=(p,R)=>R?DynRange.mul(R.F,SPEED,clamp(p)):p;
 function stampAt(ctx,tip,x,y,r,angle){
  const c=Math.cos(angle)*r,s=Math.sin(angle)*r;
  ctx.save();ctx.transform(c,s,s,-c,x,y);
  ctx.beginPath();ctx.arc(0,0,1,0,7);ctx.clip();
  ctx.drawImage(tip,-1,-1,2,2);ctx.restore()
 }
 function wcSection(ctx,w,h,b,p,tip,spec){
  const size=w*SCALE.wc,R=DynRange.of(b),wide=2*wcRadius(spec,size,PRESS,R);
  const list=p.enabled?section(p,wide,wcForce(PRESS,R)):[{x:0,y:0,r:wide/2}];
  for(const d of list){
   const x=w/2+d.x,y=h/2+d.y;
   ctx.globalAlpha=.3;ctx.beginPath();ctx.arc(x,y,d.r,0,7);ctx.fill();
   if(tip)stampAt(ctx,tip,x,y,d.r,spec.angle||0);
   ctx.globalAlpha=.7;ctx.lineWidth=1;
   ctx.beginPath();ctx.arc(x,y,Math.max(1,d.r-.75),0,7);ctx.stroke()
  }
 }
 // Same accumulation as the SWEEP and DEPO shaders: within a tick stamps add up,
 // between ticks the running sum keeps two thirds, and paint keeps the maximum.
 // Water flow, paper contact and grain are left out.
 function wcStroke(ctx,w,h,b,p,mask,spec,flow){
  const R=DynRange.of(b);
  const pts=route(w,h),sum=new Float32Array(w*h),paint=new Float32Array(w*h);
  const wet=settings.water??.6,thin=flow*(1-(settings.wcMedium?.transparency||0)/100)/(1+wet*wet*.43),[pa,pb]=spec.pAlpha;
  const force=v=>clamp(1-pa+pa*Math.max(spec.remapMin,clamp(v))**pb);
  const hairs=Array.from({length:p.count},(_,index)=>({hair:{index},head:true,gen:{d:0,t:0,seed:7919,n:0}}));
  for(let i=1;i<pts.length;i++){
   const A=pts[i-1],B=pts[i],m=t=>[A.x+(B.x-A.x)*t,A.y+(B.y-A.y)*t];
   if(mask)for(let k=0;k<sum.length;k++)sum[k]*=2/3;
   for(const o of hairs){
    const q=HairLab.path(o,{c:[A.x,A.y,...m(1/3),...m(2/3),B.x,B.y],
     a:[2*wcRadius(spec,STROKE,A.p,R),wcForce(A.p,R),i-1,0],b:[2*wcRadius(spec,STROKE,B.p,R),wcForce(B.p,R),i,0]},p);
    if(mask)for(const [x,y,r,v,angle] of WCGen.dabs(q,spec,o.gen,o.head)){
     const c=Math.cos(angle)/r,s=Math.sin(angle)/r,n=mask.n,f=force(v)*thin;
     const x1=Math.min(w-1,Math.floor(x+r)),y1=Math.min(h-1,Math.floor(y+r));
     for(let j=Math.max(0,Math.ceil(y-r));j<=y1;j++)for(let g=Math.max(0,Math.ceil(x-r));g<=x1;g++){
      const dx=g+.5-x,dy=j+.5-y,u=c*dx+s*dy,t=s*dx-c*dy;
      if(u*u+t*t>=1)continue;
      const k=j*w+g,e=((t*.5+.5)*n|0)*n+((u*.5+.5)*n|0);
      const a=sum[k]+=mask.a[e]*v;
      paint[k]=Math.max(paint[k],Math.min(1,a)*f)
     }
    }else{
     const [ax,ay]=q.c,bx=q.c[6],by=q.c[7],ra=q.a[0]/2,rb=q.b[0]/2,ex=bx-ax,ey=by-ay,len=Math.max(1e-6,ex*ex+ey*ey),e=Math.max(ra,rb)*1.3+1;
     const x1=Math.min(w-1,Math.ceil(Math.max(ax,bx)+e)),y1=Math.min(h-1,Math.ceil(Math.max(ay,by)+e));
     for(let j=Math.max(0,Math.floor(Math.min(ay,by)-e));j<=y1;j++)for(let g=Math.max(0,Math.floor(Math.min(ax,bx)-e));g<=x1;g++){
      const u=clamp(((g+.5-ax)*ex+(j+.5-ay)*ey)/len),r=ra+(rb-ra)*u,v=Math.max(spec.remapMin,q.a[1]+(q.b[1]-q.a[1])*u);
      const nx=g+.5-ax-ex*u,ny=j+.5-ay-ey*u,d=Math.sqrt(nx*nx+ny*ny)-r-Math.min(r,40)*v*(wet*wet*.32-.09*(1-wet));
      if(d>0)continue;
      const z=clamp((d+FEATHER_PX)/FEATHER_PX,0,.9999),k=j*w+g;
      paint[k]=Math.max(paint[k],Math.exp(-2*z*z/(1-z*z))*force(v)*thin)
     }
    }
    o.head=false
   }
  }
  putAlpha(ctx,w,h,paint)
 }

 // JavaScript port of the bristle part of the oil STAMP shader (see oil.js).
 // Colour pickup and drag are left out; they do not move the bristles.
 function oilHeight(o,px,py){
  const a=o.ca*px-o.sa*py,c=o.ca*py+o.sa*px,sx=a*o.tiltX,sy=c*o.tiltY;
  const tx=o.ca*sx+o.sa*sy,ty=o.ca*sy-o.sa*sx;
  const u=o.cos*tx-o.sin*ty+.5,v=o.cos*ty+o.sin*tx+.5;
  if(u<0||v<0||u>=1||v>=1)return 0;
  o.u=u;o.v=v;
  const k=((v*o.n|0)*o.n+(u*o.n|0))*3,t=o.tip;
  return (t[k]*(1-o.split)+t[k+2]*o.split)*(1-o.smooth)+t[k+1]*o.smooth
 }
 // Single hairs stand out when the bristle strength is above the middle.
 function oilGrain(o,height,u,v){
  if(height<=0)return height;
  if(!o.grain)return Math.min(height*o.gain,Math.max(height,1));
  const x=Math.min(o.n-1,(u+.003)*o.n|0);
  return clamp((height+o.grain*(height-o.tip[((v*o.n|0)*o.n+x)*3]))*o.gain)
 }
 // Same noise as the oil shader.
 const cell=(x,y)=>{let n=Math.imul(x,1597334677)^Math.imul(y,3812015801);n=Math.imul(n^(n>>>15),2246822519);return (n>>>8)/16777215};
 function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),fx=ease(x-i),fy=ease(y-j),a=cell(i,j),b=cell(i,j+1);
  return (a+(cell(i+1,j)-a)*fx)*(1-fy)+(b+(cell(i+1,j+1)-b)*fx)*fy
 }
 // Calls each(x,y,height,groove,rim,plane) for the pixels one dab touches.
 let high=new Float32Array(0),deep=new Float32Array(0),tipU=new Float32Array(0),tipV=new Float32Array(0);
 function oilDab(o,w,h,x,y,size,each){
  const x0=Math.max(0,Math.floor(x-size/2)),x1=Math.min(w,Math.ceil(x+size/2)),y0=Math.max(0,Math.floor(y-size/2)),y1=Math.min(h,Math.ceil(y+size/2));
  const cols=x1-x0,rows=y1-y0;if(cols<=0||rows<=0)return;
  if(o.knife){
   const blade=HairLab.blade(o.press),span=HairLab.reach(blade,o.ux,o.uy,o.tx,o.ty);
   for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
    const px=(i+.5-x)/size,py=(j+.5-y)/size,lateral=-o.uy*px+o.ux*py,along=o.ux*px+o.uy*py;
    const t=lateral/blade.half;if(Math.abs(t)>=1)continue;
    const tip=Math.max(0,-.85-t)/.15,heel=Math.max(0,t-.6)/.4;
    const along2=o.way*.4+3.1,wide=Math.max(blade.wide*(.28+.72*Math.min(1,(t+1)/1.7))*Math.sqrt(Math.max(0,1-tip*tip-heel*heel)),.8/size),far=Math.abs(along)/wide;
    if(far>=1)continue;
    // The section shows the clean blade, the sample also the torn edges of its paint.
    if(!o.torn){each(i,j,1-step(.8,1,far),1,0,1);continue}
    const across=(-o.ty*px+o.tx*py-span[0])/span[1],ahead=(o.tx*px+o.ty*py-span[2])/span[3],gx=(i+.5)/STROKE+7.3,gy=(j+.5)/STROKE+3.1;
    const edge=Math.abs(across)-.05+.24*noise(gx*6,gy*6)+.10*noise(gx*17,gy*17);
    const heap=step(.3,.8,ahead)*(.35+.9*noise(gx*8,gy*8))*Math.min(1,o.way*.6);
    if(edge<1)each(i,j,(1-step(.94,1,edge))*(1-step(.8,1,far)),1,step(.77,.96,edge)+Math.max(heap,.45*step(.55,.9,ahead)),(1+.3*across)*(.7+.6*noise(gx*2.2,gy*2.2))*(.8+.4*noise(t*34+43.1,along2+4.2)))
   }
   return
  }
  if(o.own){
   const width=Math.max(.12,o.width),{pull,fill,loose,count}=o.own;
   for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
    const px=(i+.5-x)/size,py=(j+.5-y)/size,lateral=-o.uy*px+o.ux*py,along=o.ux*px+o.uy*py,side=Math.abs(lateral)/width;
    if(side>=.5)continue;
    let lane=(lateral/width+.5)*count,open=1;
    if(pull){
     const mid=Math.floor(lane/3)*3+1.5,far=(lane-mid)/(1-pull);
     open=1-step(1.3,1.5,Math.abs(far));if(!open)continue;
     lane=mid+clamp(far,-1.49,1.49)
    }
    const cell=Math.floor(lane),offset=Math.sin(cell*17+1)*o.own.variation,reach=Math.abs(along+o.lag*(1+offset*.42));
    if(reach>=.43)continue;
    const groove=1-step((.16+.21*loose)*fill,(.46+.2*loose)*fill,Math.abs((lane-cell-.5+offset*.29)/(1+.43*o.own.variation*Math.sin(cell*23+7))));
    let v=oilHeight(o,px,py)*(1-step(.23,.43,reach))*(1-step(.45,.5,side))*(.68+.32*groove)*open*(1+.45*o.own.variation*Math.sin(cell*47+3));
    if(fill<1)v*=1+(groove-1)*Math.min(1,(1-fill)*2);
    v=oilGrain(o,v,o.u,o.v);
    if(v>0)each(i,j,v,groove,step(.33,.47,side))
   }
   return
  }
  if(high.length<cols*rows){high=new Float32Array(cols*rows);deep=new Float32Array(cols*rows);tipU=new Float32Array(cols*rows);tipV=new Float32Array(cols*rows)}
  high.fill(0,0,cols*rows);
  for(const c of o.cells){
   const r=c.r*size,cx=x+(o.ux*c.x-o.uy*c.y)*size,cy=y+(o.uy*c.x+o.ux*c.y)*size;
   const right=Math.min(x1,Math.ceil(cx+r)),low=Math.min(y1,Math.ceil(cy+r));
   for(let j=Math.max(y0,Math.floor(cy-r));j<low;j++)for(let i=Math.max(x0,Math.floor(cx-r));i<right;i++){
    const dx=i+.5-cx,dy=j+.5-cy,near=Math.sqrt(dx*dx+dy*dy)/r;
    if(near>=1)continue;
    const inner=1-step(.35,1,near),v=oilHeight(o,dx/(2*r),dy/(2*r))*(.68+.32*inner),k=(j-y0)*cols+i-x0;
    if(v>high[k]){high[k]=v;deep[k]=inner;tipU[k]=o.u;tipV[k]=o.v}
   }
  }
  const width=Math.max(.12,o.width)*size;
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   const v=oilGrain(o,high[k],tipU[k],tipV[k]);
   if(v>0)each(i+x0,j+y0,v,deep[k],step(.33,.47,Math.abs(-o.uy*(i+x0+.5-x)+o.ux*(j+y0+.5-y))/width))
  }
 }
 function oilState(b,p,info,flow,weave){
  const s=Oil.SPECS[b.oil],m=Oil.medium(oilSet(b).medium),mix=([a,c])=>(1-flow)*a+flow*c;
  const grain=oilSet(b).fiber===false?0:m.tooth/50;
  return {own:p.layout==='own'&&p.shape!=='knife'?{pull:HairLab.gather(p),fill:HairLab.fill(p),loose:Math.min(p.clump,p.rest)/100,count:HairLab.lanes(p,STROKE),variation:p.randomness/100}:null,weave:grain?weave:null,tooth:grain*grain*.25,n:info.n,tip:info.rgb,split:s.split,smooth:Oil.smoothness(mix(s.smooth),m.bristles),grain:Math.max(0,m.bristles/50-1),gain:!p.enabled?Oil.gainAt(s.gain,m.bristles):p.shape==='knife'?1:Oil.gainAt(s.gainHair,m.bristles),
   thick:mix(s.thick)*m.thickness/50,load:flow*Math.max(1,m.load/50),knife:p.shape==='knife',scrape:!!p.scrape,
   resist:clamp(m.viscosity/100),fluid:1.4-.008*m.viscosity,exchange:settings.oilMix??Oil.MIX}
 }
 function oilAim(o,b,p,motion,x,y,size,press){
  const R=DynRange.of(b),q=Oil.pose(b.oil,size,press,true,null,null,R?SPEED:0,R),f=HairLab.advance(motion,p,x,y,q.size,press);
  const turn=Math.PI-HairLab.tipAngle(p,f.ux,f.uy,0,q.az)-(b.angle||0),tilt=Oil.SPECS[b.oil].tilt;
  // Without tilt data the engine assumes a pen held at 45 degrees.
  const grow=1+.7*tilt;
  o.ca=Math.cos(q.az);o.sa=Math.sin(q.az);o.tiltY=grow;o.tiltX=grow/(1+1.25*tilt*(1-Math.max(Math.sin(q.alt),.2)));
  const rot=(b.angle||0)+HairLab.lean(p),aim=rot!==0||HairLab.held(p),lag=0;
  const own=aim?HairLab.facing(p,f.ux,f.uy,0,rot):0,off=aim?Math.atan2(f.uy,f.ux)-own:0;
  Object.assign(o,{tx:f.ux,ty:f.uy,ux:aim?Math.cos(own):f.ux,uy:aim?Math.sin(own):f.uy,width:f.width,lag:p.layout==='own'?lag*Math.cos(off):lag,cells:p.shape==='knife'||p.layout==='own'?null:HairLab.cells(p,f.width,lag,off),press:q.press,cos:Math.cos(turn),sin:Math.sin(turn)});
  return q.size
 }
 function putAlpha(ctx,w,h,alpha){
  const img=ctx.createImageData(w,h);
  for(let i=0;i<alpha.length;i++)img.data[4*i+3]=255*clamp(alpha[i]);
  ctx.putImageData(img,0,0)
 }
 function oilSection(ctx,w,h,b,p,info,flow){
  const o=oilState(b,p,info,flow),motion={},size=w*SCALE.oil,a=new Float32Array(w*h);
  oilAim(o,b,p,motion,-3*size,0,size,PRESS);
  // Size influence shows as a smaller or larger head against the untouched brush.
  const real=Math.min(1/SCALE.oil,oilAim(o,b,p,motion,0,0,size,PRESS)/Oil.pose(b.oil,size,PRESS,true).size)*size;
  if(!p.enabled)for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=oilHeight(o,(i+.5-w/2)/real,(j+.5-h/2)/real);a[j*w+i]=oilGrain(o,v,o.u,o.v)}
  else oilDab(o,w,h,w/2,h/2,real,(x,y,v,groove,rim)=>{a[y*w+x]=v*(o.knife?.74+.26*rim:.35+.65*groove)});
  putAlpha(ctx,w,h,a)
 }
 function oilStroke(ctx,w,h,b,p,info,flow,weave){
  const o=Object.assign(oilState(b,p,info,flow,weave),{torn:true}),motion={},height=new Float32Array(w*h),alpha=new Float32Array(w*h);
  const pts=route(w,h),near=HairLab.stride(p);
  const medium=Oil.medium(oilSet(b).medium),use=medium.consumption/100,clear=1-medium.transparency/100;
  let left=0,count=0,held=0;
  // The scraping knife has no paint of its own, so its sample starts with a painted patch.
  const patch=x=>x>w*.2&&x<w*.46;
  if(o.scrape)for(let k=0;k<w*h;k++)if(patch(k%w))alpha[k]=1;
  let gap0=1;
  let from=null;o.way=0;
  const dab=(x,y,press)=>{
   if(from)o.way+=Math.hypot(x-from.x,y-from.y)/STROKE;from={x,y};
   const size=oilAim(o,b,p,motion,x,y,STROKE,press);
   // The brush gives up paint once every ten dabs, as in the PICK shader.
   if(use&&++count%10===0)o.load*=Math.max(0,1-use*Math.min(1,Math.sqrt(o.press))*Oil.SPECS[b.oil].runout);
   gap0=Math.max(near<1?.5:1,size*Oil.spacing(STROKE)*near);
   if(o.scrape){
    held=patch(x)?Math.min(1,held+.05):held*.99;
    const e=clamp((press-.1)/.7),depth=e*e*(3-2*e);
    oilDab(o,w,h,p.enabled?motion.tx:x,p.enabled?motion.ty:y,size,(i,j,hgt)=>{
     const k=j*w+i,n=o.weave?.n,q=n?((j+.5)*n/500|0)%n*n+((i+.5)*n/500|0)%n:0;
     const weave=.75-.55*(.5+.5*(n?clamp((o.weave.rgb[3*q]-121/255)*6,-1,1):0));
     const stain=Math.max((patch(i)?1:0)*(1-depth+depth*weave),weave*held);
     alpha[k]+=(stain-alpha[k])*hgt*.5
    });
    return
   }
   oilDab(o,w,h,p.enabled?motion.tx:x,p.enabled?motion.ty:y,size,(i,j,hgt,groove,rim,plane=1)=>{
    const vx=(i+.5-x)/size+.5,vy=(j+.5-y)/size+.5;
    const k=j*w+i,old=height[k];
    let gap=1.5-o.press-hgt;
    if(gap<.1){const z=.1-gap;gap=Math.max(0,.1-z/(1+3*z*z))}
    const T=gap-.5*hgt*ease(clamp(o.press*3.3333333));
    let contact=0;
    if(o.weave){
     const n=o.weave.n,e=((j+.5)*n/500|0)%n*n+((i+.5)*n/500|0)%n;
     contact=o.tooth*clamp((o.weave.rgb[3*e]-121/255)*6,-1,1)*(1-step(0,.8,old))
    }
    const relief=(1-ease(clamp(old*4)))*Math.max(0,.125+.1*contact)+.15*hgt*old*o.load;
    let dep=clamp(o.thick*o.load*(relief-T+.26*contact));
    if(!dep)return;
    dep*=o.knife?.74+.26*rim:.52+.48*groove;
    const wet=dep*ease(clamp(10*old)),fa=alpha[k],base=.2*fa+old;
    const dens=-Math.log(Math.max(1-.9816843867301941*fa,1e-6));
    const D=dens*base+wet*3.999;
    alpha[k]=Math.max(fa,Math.min(1,(1-Math.exp(-D/(wet+base+1e-6)))*1.01866));
    const sum=dep+old,cen=.7*(1-ease(clamp(4*Math.sqrt((vx-.5)**2+(vy-.5)**2)-1)));
    let target=sum-o.fluid*cen*Math.max(0,sum-gap);
    const moved=Math.min(old,o.press*dep)*o.exchange;
    const side=rim*(.13+.32*o.resist)*o.press*(o.load+moved);
    let speed=hgt*dep/(sum+1e-6);
    if(o.knife){
     const bank=4*(.13+.32*o.resist)*o.press*o.load,body=o.thick*o.load*(.15+1.7*o.resist)*(1+1.5*Math.min(1,rim)),lay=1-Math.exp(-14*body),film=bank*(.25+.2*lay)*plane;
     const level=film+(bank-film)*Math.min(1,rim),rest=old-Math.max(0,old-level)*clamp(2*o.press);
     target=Math.max(rest,Math.min(Math.max(rest,(.22+.17*o.resist)*target,lay*film)+side,level));
     speed=Math.max(speed,hgt*.35*lay);
     alpha[k]=Math.min(alpha[k],Math.max(fa,lay))
    }else target=Math.max(old-moved*.42,(.55+.4*groove)*target)+side;
    height[k]=clamp(old+(target-old)*speed)
   })
  };
  dab(pts[0].x,pts[0].y,pts[0].p);
  for(let i=1;i<pts.length;i++){
   const A=pts[i-1],B=pts[i],len=Math.hypot(B.x-A.x,B.y-A.y);
   for(left+=len;left>=gap0;){left-=gap0;const t=1-left/len;dab(A.x+(B.x-A.x)*t,A.y+(B.y-A.y)*t,A.p+(B.p-A.p)*t)}
  }
  putAlpha(ctx,w,h,clear<1?alpha.map(v=>v*clear):alpha)
 }

 // Keep the file's own resolution: the engines sample it without mipmaps.
 function pixels(image){
  const n=Math.max(image.width,image.height),c=document.createElement('canvas');c.width=c.height=n;
  const x=c.getContext('2d',{willReadFrequently:true});
  x.fillStyle='#000';x.fillRect(0,0,n,n);x.imageSmoothingEnabled=false;x.drawImage(image,0,0,n,n);
  const d=x.getImageData(0,0,n,n).data,rgb=new Float32Array(n*n*3);
  for(let i=0;i<n*n;i++)for(let k=0;k<3;k++)rgb[3*i+k]=d[4*i+k]/255;
  return {n,rgb,a:Float32Array.from({length:n*n},(_,i)=>Math.min(1,rgb[3*i]+rgb[3*i+1]+rgb[3*i+2]))}
 }
 const native={};
 async function prepare(b,ownTip){
  if(!(b.wc||b.oil))return null;
  const load=async(key,path)=>{
   if(native[key])return native[key];
   const r=await BrushPack.asset('assets/studio/'+path+'.png');
   if(!r.ok)throw Error('missing '+path);
   return native[key]=pixels(await createImageBitmap(await r.blob()))
  };
  if(b.oil)await Promise.all([load(b.oil,'oil/oil_'+Oil.SPECS[b.oil].file),load('weave','oil/mat-iris-canvas-1')]);
  const stampName=b.wc&&(WC_SPECS[b.wc]||WC_SPECS.basic).stamp;
  const own=stampName?await load('wc:'+b.wc,'stamp/'+stampName):null;
  if(own){
   ownTip=document.createElement('canvas');ownTip.width=ownTip.height=own.n;
   putAlpha(ownTip.getContext('2d'),own.n,own.n,own.a)
  }
  let last,info,paper,sheet;
  return {
   active:()=>HairLab.config(b).enabled,
   caption:()=>{const p=HairLab.config(b);return p.shape==='knife'?'나이프 날':'다발 배치 · '+p.count+'개'},
   // stamp is null while the brush uses its own tip.
   paint(ctx,w,h,part,stamp){
    const p=HairLab.config(b);
    ctx.fillStyle=ctx.strokeStyle='#000';
    if(stamp&&stamp!==last){last=stamp;info=pixels(stamp)}
    if(b.wc){
     const spec=wcSpec(b,!!stamp),tip=spec.type===1?stamp||ownTip:null;
     return part==='section'?wcSection(ctx,w,h,b,p,tip,spec):wcStroke(ctx,w,h,b,p,tip?stamp?info:own:null,spec,strokeLevels('live',b,T()).opacity)
    }
    const custom=BrushShelf.live(b).paper;
    if(custom&&custom!==paper){paper=custom;sheet=pixels(custom)}
    const flow=strokeLevels('live',b,T()).opacity;
    (part==='section'?oilSection:oilStroke)(ctx,w,h,b,p,stamp?info:native[b.oil],flow,custom?sheet:native.weave)
   }
  }
 }
 return {prepare,section,SCALE}
})();
