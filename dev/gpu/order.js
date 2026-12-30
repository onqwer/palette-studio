// 겹침 순서 시험: 나중에 그은 획이 먼저 그은 획 위에 있는 것처럼 보이는가. 앱을 띄운 창에서 불러온 뒤
// X.run('a',async()=>JSON.stringify(await X.cond(Object.keys(X.conds)))) 를 부르고 X.poll() 로 결과를 받는다.
// 섞어 쓰기 시험 (앱 코드는 바꾸지 않는다). 가상 시계로 돌려 같은 입력이면 같은 그림이 나오게 한다.
window.X=(()=>{
const S={vt:1e6,q:[],errs:[]};
const realNow=Performance.prototype.now.bind(performance),realDate=Date.now;
performance.now=()=>S.vt;Date.now=()=>1.8e12+Math.round(S.vt);
window.requestAnimationFrame=f=>{S.q.push(f);return S.q.length};
addEventListener('error',e=>S.errs.push(e.message));addEventListener('unhandledrejection',e=>S.errs.push('rej '+(e.reason&&e.reason.message||e.reason)));
const ce=console.error;console.error=(...a)=>{S.errs.push(a.map(x=>x&&x.message||String(x)).join(' ').slice(0,200));ce(...a)};
const frame=()=>{S.vt+=1000/60;const q=S.q;S.q=[];for(const f of q)f(S.vt)};
const wait=n=>{for(let i=0;i<n;i++){requestRender();frame()}};
const seed=n=>{let a=n>>>0;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const WN=['wc-basic','wc-round','wc-flat','wc-soft','wc-splatter'],WP=['phys-wc-round','phys-wc-flat','phys-wc-split'];
const ON=['oil-flat','oil-round','oil-filbert','oil-detail','oil-glaze','oil-chunky','oil-short'],OP=['phys-oil-round','phys-oil-flat','phys-oil-filbert','phys-oil-knife','phys-oil-scraper'];
const pick=(id,size)=>{const b=brushById(id);if(b.id!==id)throw Error('no '+id);tool='live';if(T().brushId!==id)rememberBrush();T().brushId=id;applyBrushDefaults(b);if(size)T().size=size;return b};
const prep=async ids=>{for(const id of ids){const b=brushById(id);if(b.oil)await Oil.prepare(b.oil);else if(b.wc)await LiveWC.prepare(b.wc)}};
const line=(x0,y0,x1,y1,w=0)=>t=>({x:x0+(x1-x0)*t,y:y0+(y1-y0)*t+w*Math.sin(t*6)});
const draw=(id,color,f,o={})=>{pick(id,o.size||70);settings.color=color;seed(o.seed||5);const n=o.n||30,p=o.p||(()=>.6);
 beginStroke(31,'pen',f(0),p(0),null,S.vt);if(!stroke)throw Error('stroke '+id);for(let i=1;i<=n;i++){S.vt+=1000/120;moveStroke(f(i/n),p(i/n),null,f(i/n),S.vt);if(i%2===0){requestRender();const q=S.q;S.q=[];for(const g of q)g(S.vt)}if(o.stop===i)return}
 endStroke()};
// 지금 보이는 활성 레이어의 화소(젖은 물감 포함)
const px=(w=doc.w,h=doc.h)=>{const c=exportSrcOf()(activeLayer());return c.getContext('2d').getImageData(0,0,w,h).data};
const cmp=(a,b,box)=>{let n=0,m=0;const W=doc.w;for(let i=0;i<a.length;i+=4){if(box){const k=i/4,x=k%W,y=k/W|0;if(x<box[0]||y<box[1]||x>=box[2]||y>=box[3])continue}const pa=a[i+3],pb=b[i+3];let d=Math.abs(pa-pb);for(let j=0;j<3;j++)d=Math.max(d,Math.abs(a[i+j]*pa-b[i+j]*pb)/255);if(d>0){n++;if(d>m)m=d}}return [n,Math.round(m)]};
const oilState=()=>{const o=activeLayer().oil;return o?{c:o.c.slice(),z:o.z.slice(),g:o.gloss?o.gloss.slice():null}:null};
const sameArr=(a,b)=>{if(!a||!b){const z=a||b;return !z||z.every(v=>v===0)}for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true};
const oilSame=(a,b)=>{a=a||{};b=b||{};return sameArr(a.c,b.c)&&sameArr(a.z,b.z)&&sameArr(a.g,b.g)};
const doc0=(w=600,h=300)=>{liveBake();S.q=[];renderQueued=false;setupDoc(w,h,'mix');clearTimeout(autosaveT);frame()};
const reset=()=>{settings.hair={};settings.oilSet={};settings.brushMem={};settings.wcMedium=undefined;settings.symmetry='off';settings.spectral=true;settings.brushPreview=0;for(const k in brushOverrides)delete brushOverrides[k];for(const b of BRUSHES)if(b.wc||b.oil)applyBrushValues(b)};
const save=async(c,name)=>{const b=await new Promise(r=>c.toBlob(r));const q=await fetch('/__save/'+name+'.png',{method:'POST',body:b});if(!q.ok)throw Error('save')};
return{S,frame,wait,seed,nap,WN,WP,ON,OP,pick,prep,line,draw,px,cmp,oilState,oilSame,doc0,reset,save,realNow,realDate}})();
X.run=(name,f)=>{X.job={name};f().then(r=>{X.job.ok=r},e=>{X.job.err=e.message+' '+(e.stack||'').slice(0,400)});return 'started'};

// A. 상태 새어나감: X만 그린 그림 = 다른 계열 Y를 먼저 쓴 뒤 새 문서에 그린 X
X.leak=async()=>{const{WN,WP,ON,OP,doc0,draw,line,px,cmp,wait,prep}=X;X.reset();await prep([...WN,...WP,...ON,...OP]);const out={repeat:[],bad:[],pairs:0};
 const one=id=>{doc0(420,200);X.S.vt=Math.ceil(X.S.vt/1000)*1000;draw(id,'#1f66c4',line(80,100,340,100,20),{size:60});if(id.includes('wc-'))wait(20);return px().slice()};
 for(const [A,B] of [[WN,WP],[ON,OP]]){const ref={};for(const id of [...A,...B]){const a=one(id),b=one(id);ref[id]=b;out.repeat.push([id,...cmp(a,b),a.some((v,i)=>i%4===3&&v>0)])}
  for(const x of [...A,...B])for(const y of A.includes(x)?B:A){doc0(420,200);draw(y,'#c8264f',line(60,60,360,140,10),{size:80});if(y.includes('wc-'))wait(5);const d=cmp(ref[x],one(x));out.pairs++;if(d[0])out.bad.push([y,'>',x,...d]);await X.nap(0)}}
 out.errs=X.S.errs.slice();return out};
X.ALL=[...X.WN,...X.WP,...X.ON,...X.OP.filter(i=>!i.includes('scraper'))];
X.white=d=>{const o=new Float32Array(d.length/4*3);for(let i=0,j=0;i<d.length;i+=4){const a=d[i+3]/255;for(let k=0;k<3;k++)o[j++]=d[i+k]*a+255*(1-a)}return o};
X.dryNow=()=>{if(LiveWC.layer)X.wait(320);liveBake();const L=activeLayer();if(LiveWC.waterOf(L))changeMoisture(false,true);if(!L.oilDry)changeMoisture(true,true)};
X.sz=id=>id.includes('splatter')?150:id.includes('detail')?60:80;
// 사용자 화면 재현: 초록을 넓게 왕복해 칠한 뒤 보라를 세로로 왕복
X.zig=(x0,y0,x1,y1,n,dx,dy)=>t=>{const k=Math.min(n-1e-9,t*n),i=Math.floor(k),f=k-i,u=i%2?1-f:f;return {x:x0+(x1-x0)*u+dx*k,y:y0+(y1-y0)*u+dy*k}};
X.tl=()=>({alt:60,azF:.8,az:.8,mag:30});
X.go=(id,color,f,o={})=>{X.pick(id);T().size=o.size||130;settings.color=color;X.seed(o.seed||5);const n=o.n||160,p=o.p??.5;beginStroke(31,'pen',f(0),p,X.tl(),X.S.vt);if(!stroke)throw Error('stroke '+id);for(let i=1;i<=n;i++){X.S.vt+=1000/120;moveStroke(f(i/n),p,X.tl(),f(i/n),X.S.vt);if(i%2===0){requestRender();const q=X.S.q;X.S.q=[];for(const g of q)g(X.S.vt)}}endStroke()};
X.scene=(base,top,o={})=>{X.doc0(760,900);if(base)X.go(base,'#3f9a5c',X.zig(80,330,680,200,7,0,55),{n:420,seed:3});if(o.dry)X.dryNow();if(top)X.go(top,'#95318d',X.zig(200,40,200,860,o.n||3,120,0),{n:(o.n||3)*110});return activeLayer().canvas};
// 획 길이를 따라 중심선에서 보라 비율: 0=초록, 1=보라
X.along=(base,top,o={})=>{const g=mk(760,900);g.getContext('2d').drawImage(X.scene(base,null,o),0,0);const c=X.scene(base,top,o),d=c.getContext('2d').getImageData(0,0,760,900).data,G=g.getContext('2d').getImageData(0,0,760,900).data,f=X.zig(200,40,200,860,o.n||3,120,0),V=[149,49,141],out=[];
 for(let k=0;k<(o.n||3)*8;k++){let s=0,n=0,on=0;for(let j=0;j<10;j++){const p=f((k+j/10)/((o.n||3)*8));for(let x=-14;x<=14;x+=2){const i=((Math.round(p.y))*760+Math.round(p.x+x))*4;if(d[i+3]<150)continue;const q=[63,154,92];if(G[i+3]>150)on++;let a=0,e=0;for(let z=0;z<3;z++){const v=V[z]-q[z];a+=v*v;e+=v*(d[i+z]-q[z])}s+=e/a;n++}}out.push((on>n/2?'g':'')+(n?(s/n).toFixed(2):'-'))}return out.join(' ')};
X.ip=async tag=>{X.reset();await X.prep(X.ALL);const r={};for(const t of [...X.ON,'phys-oil-flat','phys-oil-round','phys-oil-knife'])r[t]=X.along('phys-oil-flat',t);r['마른 밑색 oil-flat']=X.along('phys-oil-flat','oil-flat',{dry:true});r['밑 oil-flat 위 phys-flat']=X.along('oil-flat','phys-oil-flat');
 const Q=[['phys-oil-flat','oil-flat'],['phys-oil-flat','oil-round'],['phys-oil-flat','phys-oil-flat'],['oil-flat','phys-oil-flat']],c=document.createElement('canvas');c.width=Q.length*382;c.height=480;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,480);Q.forEach(([b,t],i)=>{x.drawImage(X.scene(b,t),i*382,28,380,450);x.fillStyle='#000';x.font='bold 14px "Malgun Gothic"';const N=id=>(id.includes('phys')?'':'')+brushById(id).name;x.fillText('초록 '+N(b)+' → 보라 '+N(t),i*382+6,18)});await X.save(c,'ip-'+tag);return r};
// 앞뒤 순서 판정: 겹친 곳에서 윗획 옆선의 대비 T, 밑획 가장자리가 윗획 안에서 끊는 대비 B, 붓결 상관
X.lab=(r,g,b)=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4},R=f(r),G=f(g),B=f(b),l=Math.cbrt(.4122*R+.5363*G+.0515*B),m=Math.cbrt(.2119*R+.6807*G+.1074*B),s=Math.cbrt(.0883*R+.2817*G+.63*B);return [.2105*l+.7936*m-.0041*s,1.978*l-2.4286*m+.4506*s,.026*l+.7828*m-.8087*s]};
X.front=(base,top,o={})=>{const W=760,H=900,get=c=>c.getContext('2d').getImageData(0,0,W,H).data.slice(),g=get(X.scene(base,null,o)),a=get(X.scene(null,top,o)),r=get(X.scene(base,top,o));
 const f=X.zig(200,40,200,860,3,120,0),avg=(d,x,y,on=false,R=5)=>{let s=[0,0,0],n=0;for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const X0=Math.round(x+i),Y0=Math.round(y+j);if(X0<0||Y0<0||X0>=W||Y0>=H)continue;const k=(Y0*W+X0)*4,q=d[k+3]/255;if(on&&a[k+3]<190)continue;for(let z=0;z<3;z++)s[z]+=d[k+z]*q+255*(1-q);n++}return n<8?null:X.lab(...s.map(v=>v/n))},D=(p,q)=>!p||!q?NaN:Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
 const cov=(d,x,y)=>{let n=0;for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++)if(d[((Math.round(y+j))*W+Math.round(x+i))*4+3]>150)n++;return n>90};
 // 윗획의 반폭
 let hw=0;for(let x=0;x<90;x++){const p=f(.17);if(a[(Math.round(p.y)*W+Math.round(p.x+x))*4+3]>120)hw=x}
 const Ts=[],Bs=[];let ok=0,all=0;const N=600;let prev=null;const edges=[];for(let i=0;i<N;i++){const t=(i+.5)/N,p=f(t);if(p.y<20||p.y>880)continue;const on=cov(g,p.x,p.y);if(on){for(const s of [-1,1]){const x=p.x+s*(hw+12);if(cov(g,x,p.y)&&!(a[(Math.round(p.y)*W+Math.round(x))*4+3]>20)){Ts.push([t,D(avg(r,p.x,p.y,true),avg(r,x,p.y))])}}}
  if(prev!=null&&prev!==on)edges.push(t);prev=on}
 for(const t of edges){const dt=16/820/3,p=f(Math.max(0,t-dt)),q=f(Math.min(.9999,t+dt));if(Math.floor(t*3-.03)!==Math.floor(t*3+.03))continue;if(cov(g,p.x,p.y)===cov(g,q.x,q.y))continue;const b=D(avg(r,p.x,p.y,true),avg(r,q.x,q.y,true));if(!(b>=0))continue;const near=Ts.filter(v=>v[1]>=0&&Math.abs(v[0]-t)<.03).map(v=>v[1]).sort((x,y)=>x-y);if(!near.length)continue;const T=near[near.length>>1];Bs.push(b);all++;if(T>b)ok++}
 // 붓결: 밝기에서 큰 흐름을 뺀 잔무늬의 상관
 const L=d=>{const o=new Float32Array(W*H);for(let i=0;i<W*H;i++){const q=d[i*4+3]/255;o[i]=(.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2])*q+255*(1-q)}return o},lg=L(g),la=L(a),lr=L(r),hp=(l,x,y)=>{let s=0;for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)s+=l[(y+j)*W+x+i];return l[y*W+x]-s/49};
 let S=[0,0,0,0,0],n=0;for(let y=10;y<H-10;y+=2)for(let x=10;x<W-10;x+=2){const i=(y*W+x)*4;let in1=true;for(const [u,v] of [[0,0],[4,0],[-4,0],[0,4],[0,-4]]){const k=((y+v)*W+x+u)*4+3;if(g[k]<240||a[k]<240)in1=false}if(!in1)continue;const G=hp(lg,x,y),A=hp(la,x,y),R=hp(lr,x,y);S[0]+=R*G;S[1]+=R*A;S[2]+=G*G;S[3]+=A*A;S[4]+=R*R;n++}
 const md=v=>{v=v.filter(z=>z>=0).sort((x,y)=>x-y);return v.length?+v[v.length>>1].toFixed(3):null},lo=v=>{v=v.filter(z=>z>=0).sort((x,y)=>x-y);return v.length?+v[Math.floor(v.length*.1)].toFixed(3):null};
 return {T:md(Ts.map(v=>v[1])),Tlow:lo(Ts.map(v=>v[1])),B:md(Bs),front:all?ok+'/'+all:null,결밑:+(S[0]/Math.sqrt(S[2]*S[4]||1)).toFixed(2),결위:+(S[1]/Math.sqrt(S[3]*S[4]||1)).toFixed(2)}};
X.vars=async(list,name,base='phys-oil-flat',tops=['oil-flat','oil-glaze','oil-filbert'])=>{const c=document.createElement('canvas');c.width=list.length*300;c.height=tops.length*330;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);const out={};for(const [j,t] of tops.entries())for(const [i,[A,p,n]] of list.entries()){globalThis.__A=A;globalThis.__p=p;out[t+' '+n]=X.front(base,t);x.drawImage(X.scene(base,t),120,190,480,520,i*300,j*330+22,298,306);x.fillStyle='#000';x.font='bold 14px "Malgun Gothic"';x.fillText(brushById(t).name+' '+n,i*300+4,j*330+16)}delete globalThis.__A;delete globalThis.__p;await X.save(c,name);return out};
X.grid=async(bases,tops,o={})=>{X.reset();await X.prep(X.ALL);const out=[];for(const b of bases)for(const t of tops){const r=X.front(b,t,o);out.push([b,t,r.T,r.Tlow,r.B,r.front]);await X.nap(0)}return out};
X.FB=['oil-flat','oil-chunky','phys-oil-round','phys-oil-flat','phys-oil-knife'];X.FP=['phys-oil-flat','phys-oil-round','phys-oil-filbert','phys-oil-knife'];
X.poll=async()=>{for(let i=0;i<76&&!X.job.ok&&!X.job.err;i++)await X.nap(500);return X.job};
X.sum=r=>({fail:r.filter(q=>{const [a,b]=(q[5]||'0/0').split('/').map(Number);return a<b}).map(q=>q.join(' ')),minT:Math.min(...r.map(q=>q[2])),minTlow:Math.min(...r.map(q=>q[3])),n:r.length});
// 조건을 바꿔 순서를 다시 본다: 마른 밑색, 색 뒤집기, 밝은 색/어두운 색, 흐름·혼합 양 끝(기본은 45%·50%)
const go0=X.go;X.colors=null;X.mem=null;
X.go=(id,color,f,o={})=>{if(X.colors)color=color==='#3f9a5c'?X.colors[0]:X.colors[1];if(X.mem)settings.brushMem={...settings.brushMem,['live|'+id]:{size:130,...X.mem}};return go0(id,color,f,o)};
X.conds={기본:[null,null,{}],마른밑색:[null,null,{dry:true}],색뒤집기:[['#95318d','#3f9a5c'],null,{}],어두운위에밝은:[['#1f2f6b','#f0c81e'],null,{}],밝은위에어두운:[['#f0c81e','#1f2f6b'],null,{}],흐름100혼합0:[null,{opacity:1,mix:0},{}],흐름20혼합100:[null,{opacity:.2,mix:1},{}]};
X.cond=async(names,bases=X.FB,tops=[...X.ON,...X.FP])=>{const out={};for(const n of names){const [c,m,o]=X.conds[n];X.colors=c;X.mem=m;try{out[n]=X.sum(await X.grid(bases,tops,o))}finally{X.colors=null;X.mem=null}}return out};
// 조건별 그림: 칸마다 밑색→윗색
X.show=async(name,cond,pairs)=>{const [col,m,o]=X.conds[cond];X.reset();await X.prep(X.ALL);const c=document.createElement('canvas');c.width=Math.min(4,pairs.length)*300;c.height=Math.ceil(pairs.length/4)*330;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);X.colors=col;X.mem=m;try{pairs.forEach(([b,t],k)=>{const i=k%4,j=k/4|0;x.drawImage(X.scene(b,t,o),120,190,480,520,i*300,j*330+22,298,306);x.fillStyle='#000';x.font='bold 13px "Malgun Gothic"';x.fillText(brushById(b).name+' → '+brushById(t).name,i*300+4,j*330+16)})}finally{X.colors=X.mem=null}await X.save(c,name)};
