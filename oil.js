'use strict';

const Oil = (() => {

  const defaults = Object.freeze({ transparency:0, thickness:50, viscosity:50, load:50, consumption:0, pickup:50, bristles:50, tooth:50, gloss:50, drying:0 });
  function medium(values) {
    const m = {};
    for (const [k,d] of Object.entries(defaults)) m[k] = Number.isFinite(values?.[k]) ? Math.min(100,Math.max(0,values[k])) : d;
    return m;
  }
  // Simulation times for a whole layer, measured from the last committed stroke.
  const drySeconds = speed => speed > 0 ? Math.round(120 * 24 ** (-speed/100)) : 0;
  function wetness(l, now = Date.now()) {
    if (l.oilDry) return 0;
    const clock = l.oilClock;
    return clock?.duration ? Math.min(1,Math.max(0,1-(now-clock.start)/clock.duration)) : 1;
  }
  // The layer's clock after a committed stroke. Moisture belongs to the layer, so a brush
  // with automatic drying off leaves the clock as it was and dried paint stays dry.
  function clockAfter(prior, drying, dry, now = Date.now()) {
    const duration = drySeconds(drying)*1000;
    if (!duration) return prior || null;
    return dry ? null : { start:now, duration };
  }
  // gain = how much higher the whole tip stands at each bristle strength in STEPS, gainHair for a brush with bundles.
  // The hairs lie lower than the smooth body, so a strong setting used to sink some tips away from the canvas. Each
  // brush has values of its own, tuned by eye and by paint left: its pattern and its range stay its own.
  const STEPS = [0, 25, 50, 62.5, 75, 87.5, 100];
  const spec = (name, file, runout, smooth, thick, split, tilt, remap, sizeP, gain, gainHair = gain) => Object.freeze({ name, file, runout, smooth, thick, split, tilt, remap, sizeP, gain, gainHair });
  const SPECS = Object.freeze({
    flat: spec('유화 플랫', 'flat', 0.3, [0.8, 1], [0.2, 1], 0.6, 0.6, [0.035, 0.5], 0.5, [1, 1, 1, 0.95, 0.9, 0.9, 0.98], [1, 1, 1, 0.955, 0.91, 0.92, 1]),
    round: spec('유화 라운드', 'round', 0.275, [0.55, 0.91], [0.2, 0.8], 0.6, 0.6, [0.04, 0.5], 0.3, [1, 1, 1, 1.02, 1.04, 1.14, 1.38], [1, 1, 1, 1.025, 1.05, 1.16, 1.4]),
    filbert: spec('유화 필버트', 'filbert', 0.28, [0.5, 0.54], [0.2, 0.4], 0.5, 0.425, [0.06, 0.25], 0.5, [1, 1, 1, 1.02, 1.16, 1.47, 1.42], [1, 1, 1.04, 1.06, 1.23, 1.5, 1.5]),
    detail: spec('유화 디테일', 'detail', 0.45, [0.55, 0.9], [0.2, 1], 0.6, 0.6, [0.032, 0.5], 0.975, [1, 1, 1, 1.1, 1.2, 1.35, 1.4]),
    glaze: spec('유화 글레이즈', 'glaze', 0.25, [0.68, 0.9], [0.2, 1], 0.7, 0.6, [0.03, 0.5], 0.5, [1, 1, 1, 1.01, 1.02, 1.1, 1.32]),
    chunky: spec('유화 청키', 'blocky', 0.1, [0.61, 1], [0.2, 1], 0.6, 0.85, [0, 0.5], 0.2, [1, 1, 1, 0.99, 0.98, 1.03, 1.2]),
    short: spec('유화 숏', 'slab', 0.1, [0.55, 0.88], [0.2, 0.95], 0.6, 0.85, [0, 0.5], 0.2, [1, 1, 1, 1.06, 1.28, 1.53, 2.12]),
  });
  // How much a later stroke hides the paint it crosses, whichever brush laid it, this one included. What a
  // brush picks up and drags along is a separate matter and stays as strong as it was: the stroke changes
  // colour on its way, and the older paint still tints the crossing, by a different amount per brush.
  // [over other paint, over bristle and knife paint, which lies thicker]. Read off enlarged crossings.
  const COVER = Object.freeze({ flat: [0.75, 0.8], round: [0.7, 0.75], filbert: [1, 1.3], detail: [0.8, 0.85], glaze: [0.7, 0.75], chunky: [0.9, 0.9], short: [0.7, 0.75] });
  // Bristle brushes, by tip shape.
  const HAIR_COVER = Object.freeze({ flat: [1, 1], round: [0.8, 0.8], filbert: [1, 1] });
  const coverOf = (kind, wet, hair = false) => hair ? HAIR_COVER[kind] || HAIR_COVER.round : COVER[kind];
  // 1..16: which kind of oil brush this is, see Makers in app.js.
  const brushNo = (kind, hair) => hair?.shape === 'knife' ? (hair.scrape ? 16 : 15) : Object.keys(SPECS).indexOf(kind) + (hair ? 8 : 1);
  const N = 10, P = 512, SIZE = 130, FLOW = 0.449, MIX = 0.5;

  const RAD = Math.PI / 180, UNIT = [1, 1];
  const TILT = { mode: 0, first: UNIT, domain: [35 * RAD, 20 * RAD], output: [1, 2], limit: 3.4028234663852886e38 };
  const FLOW_CURVE = Object.freeze({ ...TILT, second: [0, 2] });

  // Bristle strength 50 keeps the brush as it is, 0 is fully smooth.
  const smoothness = (own, b) => Math.min(1, Math.max(0, b < 50 ? own + (1 - own) * (50 - b) / 50 : own + (50 - b) / 100));

  const gainAt = (list, b) => { const x = Math.min(100, Math.max(0, b)); let i = 0; while (i < STEPS.length - 2 && x > STEPS[i + 1]) i++; return list[i] + (list[i + 1] - list[i]) * (x - STEPS[i]) / (STEPS[i + 1] - STEPS[i]); };

  function pose(kind, size, p, pen, altDeg, az, v = 0, R = null) {
    const s = SPECS[kind], q = evaluateOilPoint([size, pen || R ? p : 1, pen ? v : -1, altDeg == null ? Math.PI / 2 : altDeg * RAD, altDeg == null || az == null ? 100 : az], 0,
      R ? { width: { ...TILT, first: R.W.slice(0, 2), second: R.W.slice(2) }, flow: { ...TILT, first: R.F.slice(0, 2), second: R.F.slice(2) }, angle: 0 }
        : { width: { ...TILT, second: [1 - s.sizeP, 1] }, flow: FLOW_CURVE, angle: 0 });
    return { size: q[0], press: Math.pow(Math.min(1, Math.max(s.remap[0], q[1])), s.remap[1]), alt: q[2], az: q[3] };
  }

  const spacing = size => stampOilStrokeSpacing({ size, curveIndex: size < 100 ? 0 : size < 200 ? 1 : 2 }).spacingRatio;

  const FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;

  const MIXF = `
uniform vec4 uM[48];
float sat(float x) { return clamp(x, 0.0, 1.0); }
float sm(float x) { return x * x * (3.0 - 2.0 * x); }
float dens(float a) { return -log2(max(1.0 - 0.9816843867301941 * a, 1e-6)) * 0.6931471805599453; }
vec3 pigment(vec3 a, vec3 b) {
  vec4 rg = vec4((1.0 - a.x) * (1.0 - a.y), a.x * (1.0 - a.y), (1.0 - a.x) * a.y, a.x * a.y), rh = vec4((1.0 - b.x) * (1.0 - b.y), b.x * (1.0 - b.y), (1.0 - b.x) * b.y, b.x * b.y);
  vec4 b0 = rh * (1.0 - b.z), b1 = rh * b.z; vec3 o;
  for (int c = 0; c < 3; c++) { float s = 0.0; for (int i = 0; i < 8; i++) s += rg[i & 3] * (i < 4 ? 1.0 - a.z : a.z) * (dot(uM[c * 16 + i], b0) + dot(uM[c * 16 + 8 + i], b1)); o[c] = s; }
  return o;
}
// a = 깔린 색, b = 얹는 색, k = 얹는 물감의 몫
vec3 mixRGB(vec3 a, vec3 b, float k) {
  vec3 m = pigment(a, b), hi = dot(b, b) < dot(a, a) ? a : b, lo = dot(b, b) < dot(a, a) ? b : a, r = dot(hi, lo) / (dot(hi, hi) + 1e-4) * hi - lo;
  float s = sat(1.05 - 2.0 * dot(r, r)); s *= s; s *= s; m = m * (1.0 - s) + 0.5 * s * (a + b);
  return k > 0.5 ? b * (2.0 * k - 1.0) + m * (2.0 - 2.0 * k) : a * (1.0 - 2.0 * k) + m * 2.0 * k;
}
vec4 q8(vec3 c, float a) { return vec4(roundEven(clamp(c, 0.0, 1.0) * 255.0), min(255.0, roundEven(a * 259.75762939453125))) / 255.0; }
`;
  const STAMP = HEAD + (typeof SpectralGL==='string'?SpectralGL:'vec3 spectral_mix(vec3 a,vec3 b,float t){return mix(a,b,t);}') + `
uniform vec4 uHair; uniform float uTravel; uniform vec3 uCell[64]; uniform vec3 uOwn;
uniform vec4 uBend;
uniform int uSpectral;
uniform sampler2D uFg, uHt, uPick, uLoad, uBase, uTip, uFib;
uniform ivec2 uO, uDoc; uniform vec2 uC, uSm, uTangent, uCenter; uniform float uGain; uniform vec3 uRot;   // uRot = 회전 cos·sin, 뒤집기
uniform float uS, uPress, uSplit, uTilt, uAlt, uAz, uBrush, uThick; uniform int uLock; uniform vec4 uPaint; uniform float uExchange; uniform float uWet; uniform vec2 uCover; uniform float uScrape, uDepth; uniform vec4 uReach; uniform vec3 uBlade, uGrain; uniform float uWay; uniform sampler2D uUnder, uRaw, uBy; uniform ivec3 uSelf;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oH;` + MIXF + `
vec2 tipAt(vec2 p) {
  float e = 1.570796 - uAlt;
  if (uTilt > 1e-4 && e * e > 1e-4) {
    float c = cos(uAz), s = sin(uAz), A = 1.0 + 0.7 * uTilt, B = 1.0 + 1.25 * uTilt * (1.0 - max(sin(uAlt), 0.2));
    vec2 t = vec2(c * p.x - s * p.y, c * p.y + s * p.x) * vec2(A / B, A); p = vec2(c * t.x + s * t.y, c * t.y - s * t.x);
  }
  return vec2((uRot.x * p.x - uRot.y * p.y) * uRot.z, uRot.x * p.y + uRot.y * p.x) + 0.5;
}
float cellNoise(ivec2 p) { uint n = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u; n = (n ^ (n >> 15)) * 2246822519u; return float(n >> 8) / 16777215.0; }
float noise(vec2 p) {
  vec2 c = floor(p), f = p - c; f = f * f * (3.0 - 2.0 * f); ivec2 i = ivec2(c);
  return mix(mix(cellNoise(i), cellNoise(i + ivec2(1, 0)), f.x), mix(cellNoise(i + ivec2(0, 1)), cellNoise(i + 1), f.x), f.y);
}
bool outside(vec2 uv) { return any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))); }
float tipHeight(vec2 uv) { vec3 t = textureLod(uTip, uv, 0.0).rgb; return mix(mix(t.r, t.b, uSplit), t.g, uSm.x); }
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy), d = q + uO; bool on = all(greaterThanEqual(d, ivec2(0))) && all(lessThan(d, uDoc));
  vec4 F = on ? texelFetch(uFg, d, 0) : vec4(0.0); float cA = on ? texelFetch(uHt, d, 0).r : 0.0; oC = F; oH = on ? texelFetch(uHt,d,0) : vec4(0.0);
  vec2 v = (vec2(d) + 0.5 - uC) / uS + 0.5; if (!on || any(lessThan(v, vec2(0.0))) || any(greaterThanEqual(v, vec2(1.0)))) return;
  // 팁 좌표: 기울기로 늘린 뒤 펜이 기운 방향으로 돌린다
  vec2 uv = tipAt(v - 0.5), head = uv; float h = 0.0;
  if (uHair.x <= 0.0 || uOwn.x > 0.0) { if (outside(uv)) return; h = tipHeight(uv); }
  vec2 normal=vec2(-uBend.y,uBend.x);
  float lateral=dot(v-.5,normal), along=dot(v-.5,uBend.xy);
  float groove=1., rim=0., wall=0., plane=1., streak=0., heap=0.; vec2 aside=normal*sign(lateral);
  // The scraping knife carries no paint of its own. uDepth = how deep it digs.
  float hard=uHair.x<0.?uScrape:0.;
  if(uHair.x<0.){
    // A rigid blade, a long blunt triangle: t runs from the tip (-1) to the handle (1).
    float t=lateral*uBlade.z/uBlade.x; if(abs(t)>=1.)return;
    float tip=max(0.,-.85-t)/.15, heel=max(0.,t-.6)/.4;
    float wide=max(uBlade.y*mix(.28,1.,min(1.,(t+1.)/1.7))*sqrt(max(0.,1.-tip*tip-heel*heel)),.8/uS);
    // Paint tears off unevenly at both ends of the blade and is left in flat, tilted planes.
    vec2 T=dot(uTangent,uTangent)>.5?uTangent:uBend.xy, at=v-.5, g=(vec2(d)+.5)*uGrain.z+uGrain.xy;
    float across=(dot(at,vec2(-T.y,T.x))-uReach.x)/uReach.y, ahead=(dot(at,T)-uReach.z)/uReach.w;
    float edge=abs(across)-.05+.24*noise(g*6.)+.10*noise(g*17.);
    // Fine scratches run along the stroke; pushed paint gathers in lumps ahead of the blade.
    plane=(1.+.3*across)*(.7+.6*noise(g*2.2))*(.8+.4*noise(vec2(t*34.+uGrain.y+40.,uWay*.4+uGrain.x)));
    heap=smoothstep(.3,.8,ahead)*(.35+.9*noise(g*8.))*min(1.,uWay*.6);
    aside=vec2(-T.y,T.x)*sign(across);
    streak=smoothstep(.3,.7,noise(vec2(t*5.+uGrain.x+8.,uWay*.5+uGrain.y)));
    h=(1.-smoothstep(.94,1.,edge))*(1.-smoothstep(.8,1.,abs(along)/wide));
    wall=smoothstep(.77,.96,edge);
    rim=wall+max(heap,.45*smoothstep(.55,.9,ahead));
  }else if(uHair.x>0. && uOwn.x>0.){
    // The brush's own head: one tip divided into lanes. uOwn = on, lane fill, clump.
    float width=max(.12,uBend.z), lane=(lateral/width+.5)*uHair.x, open=1.;
    if(uOwn.z>0.){
      float mid=floor(lane/3.)*3.+1.5, far=(lane-mid)/(1.-uOwn.z);
      open=1.-smoothstep(1.3,1.5,abs(far)); lane=mid+clamp(far,-1.49,1.49);
    }
    float offset=sin(floor(lane)*17.+1.)*uHair.z;
    float tip=along+uBend.w*(1.+offset*.42);
    float phase=(fract(lane)-.5+offset*.29)/(1.+.43*uHair.z*sin(floor(lane)*23.+7.));
    groove=1.-smoothstep((.16+.21*uHair.y)*uOwn.y,(.46+.2*uHair.y)*uOwn.y,abs(phase));
    float shape=1.-smoothstep(.23,.43,abs(tip));
    h*=shape*(1.-smoothstep(.45,.5,abs(lateral)/width))*(.68+.32*groove);
    if(uOwn.y<1.)h*=mix(1.,groove,min(1.,(1.-uOwn.y)*2.));
    h*=open*(1.+.45*uHair.z*sin(floor(lane)*47.+3.));
    rim=smoothstep(.33,.47,abs(lateral)/width);
  }else if(uHair.x>0.){
    // Every bundle presses the same tip. uCell = forward, sideways, radius.
    head=v;
    for(int i=0;i<int(uHair.x);i++){
      vec2 rel=vec2(along,lateral)-uCell[i].xy;
      float near=length(rel)/uCell[i].z;
      if(near>=1.)continue;
      vec2 at=tipAt((uBend.xy*rel.x+normal*rel.y)/(2.*uCell[i].z));
      if(outside(at))continue;
      float inner=1.-smoothstep(.35,1.,near), press=tipHeight(at)*(.68+.32*inner);
      if(press>h){h=press;groove=inner;uv=at;}
    }
    rim=smoothstep(.33,.47,abs(lateral)/max(.12,uBend.z));
  }
  if(h<=0.)return;
  // Above the middle, single hairs stand out; below it only the smoothing changes. A blade has none.
  if (uPaint.x > 1.0 && uHair.x >= 0.0) {
    float hair = textureLod(uTip,uv+vec2(0.003,0.0),0.0).r;
    h = sat((h + (uPaint.x-1.0)*(h-hair))*uGain);
  } else if (uHair.x >= 0.0) h = min(h*uGain, max(h,1.0));
  // 붓에 있는 물감: 원래 물감에 묻어 온 물감을 섞은 색과 양
  ivec2 b = ivec2(v * ${P}.0); vec4 K = texelFetch(uPick, b, 0); vec3 L = texelFetch(uLoad, b, 0).xyz;
  float ld = L.z * uBrush, x = L.y - ld, res = x > 0.0 ? ld + x * sat(x) : ld; vec4 ink = texelFetch(uBase,b,0);
  // uSelf = whether the layer has records (y), and what paint without a record counts as (z).
  int by = uSelf.y>0 ? int(texelFetch(uBy,d,0).r*255.+.5) : 0; if(by==0)by=uSelf.z;
  bool older = uCover.y>0. && texelFetch(uRaw,d,0).a>0.;
  float cov = by>7 && by<32?uCover.y:uCover.x;
  ink.rgb = mix(ink.rgb,K.rgb,sat(L.x));
  if(uHair.x<0.){
    // Picked-up colour lies on the blade in uneven streaks, and spreads along the blade.
    // Pass after pass the streaks even out into one mixed colour.
    // A well-loaded laying knife keeps mostly its own paint, however far it is drawn.
    float share=hard>0.?1.:mix(.8,.3,sat(3.*uThick*res));
    if(hard<=0.)ink.rgb=mix(texelFetch(uBase,b,0).rgb,K.rgb,share*sat(L.x*2.*streak));
    vec4 sum=vec4(0.);
    for(int i=-2;i<=2;i++){
      ivec2 s=clamp(ivec2((v+normal*uBlade.x*.32*float(i))*${P}.0),ivec2(0),ivec2(${P-1}));
      vec3 l=texelFetch(uLoad,s,0).xyz; float m=max(l.z,.001);
      sum+=vec4(mix(texelFetch(uBase,s,0).rgb,texelFetch(uPick,s,0).rgb,share*sat(l.x)),1.)*m;
    }
    ink.rgb=mix(ink.rgb,sum.rgb/sum.a,hard>0.?.25+.4*(1.-streak):.25);
  }
  // 붓 끝과 캔버스 사이의 틈, 캔버스 결, 앞서 쌓인 두께로 내려놓는 양을 정한다
  float gap = 1.5 - uPress - h; if (gap < 0.1) { float y = 0.1 - gap; gap = 0.1 - y / (1.0 + 3.0 * y * y); } gap = max(gap, 0.0);
  // Sample fixed canvas coordinates. The built-in weave's red channel spans
  // 81..164 at percentiles 1..99, with median 121 (8-bit).
  float fiber = uSm.y > 0.0 ? textureLod(uFib, (vec2(d)+0.5)/500.0, 0.0).r : 0.5;
  float tooth = uSm.y * uPaint.y * uPaint.y * 0.25;
  float ridge = clamp((fiber-121.0/255.0)*6.0,-1.0,1.0);
  float contact = tooth * ridge * (1.0-smoothstep(0.0,0.8,cA));
  float fib = max(0.0,0.125 + 0.10*contact);
  float T = gap - 0.5*h*sm(sat(uPress*3.3333333));
  float relief = (1.0-sm(sat(cA*4.0)))*fib + 0.15*h*cA*res;
  float dep = sat(uThick*res*(relief-T + 0.26*contact));
  if(uHair.x!=0.)dep*=uHair.x<0.?(.74+.26*rim)*(1.-.8*hard*(1.-wall)):(.52+.48*groove);
  float w = dep*sm(sat(10.0*cA));
  // 색
  float ac = uLock > 0 ? (F.a > 0.0 ? 1.0 : 0.0) : F.a, base = 0.2 * ac + cA, dn = w * dens(ink.a), D = dens(ac) * base + dn;
  float ratio=clamp(dn/(D+1e-6),0.,1.);
  vec3 paintColor=mixRGB(F.rgb,ink.rgb,ratio);
  if(uSpectral>0 && uExchange>0. && F.a>0. && ratio>.001 && ratio<.999 && dot(F.rgb-ink.rgb,F.rgb-ink.rgb)>.0004)
    paintColor=spectral_mix(clamp(F.rgb,0.,1.),clamp(ink.rgb,0.,1.),ratio);
  vec4 o = q8(paintColor, 1.0 - exp2(-1.442695 * D / (w + base + 1e-6)));
  oC = vec4(o.rgb, uLock > 0 ? F.a : max(o.a, F.a));
  // Coverage is independent of drying. Exchange only with paint present before this stroke.
  float under = texelFetch(uUnder,d,0).a;
  if (under > 0.0 && dep > 0.0) {
    float src = dep * ink.a;
    float over = uLock > 0 ? src : src / max(src + F.a * (1.0-src),1e-6);
    vec3 unblended = mix(F.rgb,ink.rgb,over);
    oC.rgb = mix(oC.rgb,unblended,(1.0-uExchange)*smoothstep(0.0,0.85,under));
  }
  // 두께
  float sum = dep + cA, r = length(head - 0.5), cen = 0.7 * (1.0 - sm(sat(4.0 * r - 1.0))), tgt = sum - uPaint.z * cen * max(0.0, sum - gap);
  // Above neutral viscosity, retain a rounded bead swept along the actual path.
  float body = sat((1.0-uPaint.z)/0.4);
  if(body>0.0 && dep>0.0 && dot(uTangent,uTangent)>0.5) {
    vec2 delta = (vec2(d)+0.5-uCenter)/uS;
    float across = dot(delta,vec2(-uTangent.y,uTangent.x));
    float crest = 1.0-smoothstep(0.0,0.38,abs(across));
    float bundle = 0.54*sin(78.0*across)+0.29*sin(139.0*across+0.7)+0.17*sin(205.0*across);
    float bead = sat(uThick*res*1.8)*crest*(0.79+0.20*bundle*uPaint.x);
    tgt = mix(tgt,max(cA,bead),body);
  }
  float speed=h*dep/(sum+1e-6);
  if(uHair.x<0. || uHair.x>0. && dep>0.){
    float resistance=clamp((1.4-uPaint.z)/.8,0.,1.);
    float displaced=min(cA,uPress*dep)*uExchange;
    float side=rim*(.13+.32*resistance)*uPress*(res+displaced);
    // Backtrace moving paint from the previous height and colour buffers.
    vec2 shift=uTangent+aside*rim;
    ivec2 from=clamp(d-ivec2(round(shift*min(3.,1.+.03*uS))),ivec2(0),uDoc-1);
    float incoming=texelFetch(uHt,from,0).r;
    float drag=uTravel*uExchange*uPress*dep*(uHair.x<0.?.65:.25)*(1.-.5*resistance);
    vec4 carried=texelFetch(uFg,from,0);
    oC.rgb=mix(oC.rgb,carried.rgb,drag*carried.a);
    side+=drag*(incoming-cA);
    float center=uHair.x<0.?.22+.17*resistance:.55+.4*groove;
    if(uHair.x<0.){
      // The blade levels wet paint down to a thin film. Paint piles up only beside
      // it, and no higher than one pass can push, so crossing strokes do not add up.
      float bank=4.*(.13+.32*resistance)*uPress*max(res,.3*hard)*(1.+.8*heap*(1.-wall));
      // Hiding power grows with how dense the paint is and how much of it lies there.
      float body=uThick*res*mix(.15,1.85,resistance)*(1.+1.5*min(1.,rim))*(1.+.4*ridge*min(1.,uPaint.y));
      float hide=1.-exp(-14.*body), lay=(1.-hard)*hide, film=bank*mix((.25+.2*lay)*plane,mix(.5,.05,uDepth),hard);
      float level=mix(film,bank,min(1.,rim)), rest=cA-max(0.,cA-level)*sat(2.*uWet*uPress);
      tgt=max(rest,min(max(max(rest,center*tgt),lay*film)+side,level));
      speed=max(speed,h*.35*max(hard,lay));
      // Settle on that opacity over the paint from before this stroke, however many dabs pass.
      vec4 old=texelFetch(uRaw,d,0);
      if(ink.a>0. && res>0.){
        float cover=hide/max(hide+old.a*(1.-hide),1e-6);
        vec3 coat=uSpectral>0?spectral_mix(clamp(old.rgb,0.,1.),clamp(ink.rgb,0.,1.),cover):mixRGB(old.rgb,ink.rgb,cover);
        if(old.a<=0.)coat=ink.rgb;
        oC.rgb=mix(oC.rgb,coat,(1.-hard)*h*.5);
        if(uLock==0)oC.a=min(oC.a,max(F.a,old.a+(1.-old.a)*hide));
      }
      // Scraping takes wet paint off and leaves a stain in the weave. The blade drags
      // what it took along: ink holds that colour and L.z how much is on the blade.
      if(hard>0. && ink.a>0. && res>0.){
        vec3 smear=old.a>0.?mixRGB(old.rgb,ink.rgb,.85*(.45+.55*streak)*uWet*L.z):ink.rgb;
        oC.rgb=mix(oC.rgb,smear,hard*h*.5);
      }
      // Dry paint stays as it is; only what is still wet comes off.
      float weave=mix(.75,.2,.5+.5*ridge), pulled=min(1.,weave+.25*sat(L.x))*L.z;
      float stain=max(heap*L.z,max(mix(old.a,min(old.a,mix(1.,weave,uDepth)),uWet),pulled));
      if(uLock==0){
        float gain=ink.a>0. && res>0.?max(0.,stain-oC.a):0.;
        oC.a+=(gain-max(0.,oC.a-stain))*hard*(1.-wall)*h*.5;
      }
    }else{
      tgt=max(cA-displaced*.42,center*tgt)+side;
      // How much of the older paint still shows depends on how dense the new paint is and how
      // much of it lies there, not on how many dabs pass. Strengths are tuned by eye.
      vec4 old=texelFetch(uRaw,d,0);
      if(older && ink.a>0. && res>0.){
        float body=uThick*res*mix(.3,1.7,resistance)*(.35+.65*groove);
        float cover=min(1.,cov*(1.-exp(-84.*body)));
        // The new paint lies on top: where it is thin the older colour shines through it.
        // Only the paint mixing setting blends the two as pigments.
        vec3 veil=mix(old.rgb,ink.rgb,cover);
        vec3 blend=uSpectral>0?spectral_mix(clamp(old.rgb,0.,1.),clamp(ink.rgb,0.,1.),cover):mixRGB(old.rgb,ink.rgb,cover);
        vec3 coat=mix(veil,blend,uExchange);
        // Where the same touch would meet bare canvas: a split stroke stays split over thick paint, thin or not.
        float bare=tooth*ridge, touch=max(0.,max(0.,.125+.10*bare)-T+.26*bare)*(.52+.48*groove);
        oC.rgb=mix(oC.rgb,coat,h*.5*sat(touch*3.));
      }
    }
  }else if(uCover.y>0. && uHair.x==0.){
    // Older paint. The amount follows what the same touch would lay on bare canvas,
    // so a grainy or thin stroke keeps its grain over thick paint.
    vec4 old=texelFetch(uRaw,d,0);
    float bare=tooth*ridge, laid=sat(uThick*res*(max(0.,.125+.10*bare)-T+.26*bare));
    if(older && ink.a>0. && laid>0.){
      float hide=min(1.,cov*(1.-exp(-84.*uThick*res*mix(.3,1.7,clamp((1.4-uPaint.z)/.8,0.,1.)))));
      vec3 veil=mix(old.rgb,ink.rgb,hide);
      vec3 blend=uSpectral>0?spectral_mix(clamp(old.rgb,0.,1.),clamp(ink.rgb,0.,1.),hide):mixRGB(old.rgb,ink.rgb,hide);
      // Strength tuned by eye.
      vec3 coat=mix(veil,blend,uExchange);
      if(distance(coat,ink.rgb)<distance(oC.rgb,ink.rgb))oC.rgb=mix(oC.rgb,coat,h*sat(laid*12.));
    }
  }
  oH.r = clamp(mix(cA, tgt, speed), 0.0, 1.0);
  if (dep > 0.0 && ink.a > 0.0) oH.g = uPaint.w;
}`;
  const PICK = HEAD + `
uniform sampler2D uFg, uHt, uPick, uLoad, uBase; uniform ivec2 uDoc; uniform vec2 uC; uniform float uS, uPress, uRate, uRunout, uBrush, uConsume, uFade, uDrain; uniform int uLock;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oL; layout(location=2) out vec4 oB;` + MIXF + `
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy), d = ivec2(floor((gl_FragCoord.xy / ${P}.0 - 0.5) * uS + uC)); bool on = all(greaterThanEqual(d, ivec2(0))) && all(lessThan(d, uDoc));
  vec4 K = texelFetch(uPick, q, 0), B = texelFetch(uBase, q, 0), F = on ? texelFetch(uFg, d, 0) : vec4(0.0); vec3 L = texelFetch(uLoad, q, 0).xyz; float cA = on ? texelFetch(uHt, d, 0).r : 0.0;
  float ac = uLock > 0 ? (F.a > 0.0 ? 1.0 : 0.0) : F.a, av = sat(ac * (cA + 0.2)), st = min(sqrt(uPress), 1.0);
  float w = (av < 0.1 ? 10.0 * av * av : 0.9 * sqrt((av - 0.1) * 1.111111) + 0.1) * st * uRate;
  // 통(L.z)이 덜 찬 붓은 캔버스의 물감이 통부터 채운다: 마른 붓은 빈 통으로 시작한다. 가득 찬 뒤에는 '묻어 온 물감'이 바뀐다 (셰이더 124 의 두 갈래)
  // The scraping blade drains, so the colour it just took becomes its load.
  if (uDrain < 1.0 && L.z < 1.0 && L.x > 0.0) B = vec4(mixRGB(B.rgb, K.rgb, sat(L.x)), max(B.a, K.a));
  if (L.z < 1.0) {
    if (w > 1e-4 && ac > 1e-4) { float dn = w * dens(ac), D = dens(B.a) * L.z + dn; B = q8(mixRGB(B.rgb, F.rgb, dn / (D + 1e-6)), 1.0 - exp2(-1.442695 * D / (L.z + w + 1e-6))); L.z += w; }
    L.xy = vec2(0.0);
  } else if (w > 1e-4 && ac > 1e-4) {
    float dn = w * dens(ac), D = dens(K.a) * L.x + dn;
    vec4 o = q8(mixRGB(K.rgb, F.rgb, dn / (D + 1e-6)), 1.0 - exp2(-1.442695 * D / (L.x + w + 1e-6)));
    if (o.a < B.a) o.a += 0.2 * B.a * (B.a - o.a);
    K = o; L.x = sat(L.x - 0.05 * uRunout * uRate) + w; L.y += 0.2 * st * sqrt(av); if (L.y > uBrush) L.y = 0.5 * (L.y + uBrush);
  }
  if (ac == 0.0) { L.x *= uFade; L.z *= uDrain; }
  // Deplete both the reservoir and picked-up paint once per pickup batch.
  if (uConsume > 0.0 && on) {
    float left = max(0.0,1.0-uConsume*st*uRunout);
    L *= left;
  }
  oP = K; oL = vec4(clamp(L, 0.0, 1.0), 1.0); oB = B;
}`;

  const LIT = `
vec4 lit(vec4 F, float l, float r, float u, float d, float h, float finishCode) {
  vec3 a = F.rgb, n = normalize(vec3(-0.5 * (r - l), 0.5 * (d - u), 0.4)), dir = normalize(vec3(-0.36, 0.44, 0.9)), c = a * 0.9; float nl = max(dot(dir, n), 0.0);
  if (nl > 0.0) {
    vec3 f0 = a * 0.8 + 0.18, H = normalize(dir + vec3(0.0, 0.0, 1.0)); float vh = max(H.z, 0.0), nh = max(dot(n, H), 0.0), nv = max(n.z, 0.0);
    float g = nh * nh * (0.0625 - 1.0) + 1.0, D = 0.0625 / (g * g * 3.141593), k = 1.75 * 1.75 * 0.125, G = nl / (nl * (1.0 - k) + k) * nv / (nv * (1.0 - k) + k);
    vec3 f = f0 + (1.0 - f0) * exp2(vh * (-5.55473 * vh - 6.98316)); float m = max(f.x, max(f.y, f.z));
    float s = D * G / (4.0 * nl * nv + 1e-6) + (m > 0.3 ? -0.4 : -(m * 2.666667 - 0.4)); float sheen = finishCode == 0.0 ? 1.0 : (finishCode-1.0)/50.0; c += (f * s * sheen + 0.2 * a * 0.31831) * nl * 0.5;
  }
  float w = clamp(h * 100.0, 0.0, 1.0); w = w * w * (3.0 - 2.0 * w); return vec4(clamp(a + w * (c - a), 0.0, 1.0), F.a);
}
`;
  const at = (n, x, y) => `texelFetch(${n}, clamp(p + ivec2(${x}, ${y}), ivec2(0), uDoc - 1), 0)`;
  const litOf = (c, h, gloss) => `lit(texelFetch(${c}, p, 0), ${h(-1, 0)}, ${h(1, 0)}, ${h(0, -1)}, ${h(0, 1)}, ${h(0, 0)}, ${gloss})`;

  const SHOW = HEAD + 'uniform sampler2D uFg, uHt, uOrg, uSel; uniform ivec2 uDoc, uO; uniform int uUse, uPre; uniform float uCoat; out vec4 o;' + LIT + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy) + uO; vec4 a = ${litOf('uFg', (x, y) => at('uHt', x, y) + '.r','texelFetch(uHt,p,0).g')}; if (uPre == 0) { o = a; return; }
  vec4 b = texelFetch(uOrg, p, 0); a.rgb *= a.a; b.rgb *= b.a; o = mix(b,a,uCoat*(uUse>0 ? texelFetch(uSel,p,0).a : 1.0)); }`;

  const hx = (x, y) => `ht(${at('uSh', x, y)})`;
  const START = HEAD + 'uniform sampler2D uOrg, uSc, uSh, uFinish; uniform ivec2 uDoc; uniform int uHas, uHasFinish; layout(location=0) out vec4 oC; layout(location=1) out vec4 oH;\nfloat ht(vec4 v) { return (v.r + v.g * 256.0) * 255.0 / 65535.0; }' + LIT + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 o = texelFetch(uOrg, p, 0); oC = o; oH = vec4(0.0); if (uHas == 0) return;
  float code = uHasFinish != 0 ? round(texelFetch(uFinish,p,0).r*255.0) : 0.0;
  vec4 a = ${litOf('uSc', hx,'code')}; if (abs(a.a - o.a) < 1.5 / 255.0 && all(lessThan(abs(a.rgb - o.rgb) * o.a, vec3(2.5 / 255.0)))) { oC = texelFetch(uSc, p, 0); oH = vec4(${hx(0, 0)},code,0.0,0.0); } }`;
  const PACK = HEAD + `uniform sampler2D uHt; uniform ivec2 uO; out vec4 o;
void main() { float v = floor(clamp(texelFetch(uHt, ivec2(gl_FragCoord.xy) + uO, 0).r, 0.0, 1.0) * 65535.0 + 0.5), hi = floor(v / 256.0); o = vec4(v - hi * 256.0, hi, texelFetch(uHt,ivec2(gl_FragCoord.xy)+uO,0).g, 255.0) / 255.0; }`;

  let gl = null, ok = false, pr = {}, vao = null, W = 0, H = 0, T = {}, fb = {}, S = 0, cell = null;
  let layer = null, sel = false, lock = false, sp = null, fx = {}, queue = [], fresh = true, brushes = [], tips = {}, fiber = null, M = null, sideKey = null;
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, hit = { ...box };
  const wide = (b, x0, y0, x1, y1) => { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); }, none = b => { b.x0 = b.y0 = Infinity; b.x1 = b.y1 = -Infinity; };
  function link(src) {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); return h; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, FULL)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const m of src.matchAll(/uniform\s+\w+\s+([^;]+);/g)) for (const n of m[1].split(',')) { const k = n.trim().replace(/\[.*/, ''); u[k] = gl.getUniformLocation(p, k); }
    return { p, u };
  }
  function image(w, h, fmt = gl.RGBA8, linear = false, wrap = gl.CLAMP_TO_EDGE) {
    gl.activeTexture(gl.TEXTURE0); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (fmt) gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, linear ? gl.LINEAR : gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap); return t;
  }
  function target(...tex) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) { gl.deleteFramebuffer(f); throw new Error('유화 버퍼를 만들 수 없어요: 0x' + st.toString(16)); } return f;
  }
  const bind = (u, t, loc) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, u); };
  const done = () => { gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); };
  const alive = () => ok && !gl.isContextLost();
  const plain = fn => {
    const a = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), f = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL), k = gl.getParameter(gl.UNPACK_ALIGNMENT);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.activeTexture(gl.TEXTURE0);
    try { fn(); } finally { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, a); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, f); gl.pixelStorei(gl.UNPACK_ALIGNMENT, k); }
  };
  function init(shared) {
    gl = shared; ok = false; W = H = S = 0; T = {}; fb = {}; cell = layer = fiber = sideKey = null; brushes = []; tips = {}; queue = [];
    try {
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('16비트 실수 텍스처를 쓸 수 없어요');
      M = packOilRgbPairs(ATELIER_RGB_PAIRS); pr = { stamp: link(STAMP), pick: link(PICK), show: link(SHOW), start: link(START), pack: link(PACK) }; vao = gl.createVertexArray(); ok = true;
    } catch (err) { console.error('유화 엔진을 켜지 못했어요', err); }
    return ok;
  }

  const files = {}, src = n => 'assets/studio/oil/' + n + '.png';
  const load = n => files[n] ||= new Promise((res, rej) => { const i = new Image(); i.onload = () => { files[n].img = i; res(i); }; i.onerror = () => { delete files[n]; rej(new Error('유화 붓 그림을 불러오지 못했어요: ' + n)); }; BrushPack.image(i, src(n)); });
  const prepare = kind => Promise.all([load('oil_' + SPECS[kind].file), load('mat-iris-canvas-1')]);
  const ready = kind => !!(files['oil_' + SPECS[kind].file]?.img && files['mat-iris-canvas-1']?.img);
  function textures(kind, material) {
    plain(() => {
      const tip = material?.tip || files['oil_' + SPECS[kind].file].img;
      const grain = material?.paper || files['mat-iris-canvas-1'].img;
      if (tips[kind] && tips[kind].source !== tip) { gl.deleteTexture(tips[kind]); delete tips[kind]; }
      if (fiber && fiber.source !== grain) { gl.deleteTexture(fiber); fiber = null; }
      if (!tips[kind]) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tips[kind] = image(0, 0, 0, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tip); tips[kind].source = tip; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
      if (!fiber) { fiber = image(0, 0, 0, true, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, grain); fiber.source = grain; }
    });
  }
  const freeBrush = b => { for (const t of [...b.p, ...b.l, ...b.c, ...(b.s || [])]) gl.deleteTexture(t); b.f.forEach(f => gl.deleteFramebuffer(f)); if (b.sf) gl.deleteFramebuffer(b.sf); };

  function copyBrush(from, to) { gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.activeTexture(gl.TEXTURE0); to.forEach((t, k) => { gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, P, P); }); gl.readBuffer(gl.COLOR_ATTACHMENT0); }
  function keepBrush(b) { if (!b.s) { b.s = [0, 1, 2].map(() => image(P, P, gl.RGBA16F)); b.sf = target(...b.s); } copyBrush(b.f[b.i], b.s); }
  function backBrush(b) { copyBrush(b.sf, [b.p[0], b.l[0], b.c[0]]); b.i = 0; b.n = 0; }
  function newBrush() { const two = f => [image(P, P, f), image(P, P, f)], b = { p: two(gl.RGBA16F), l: two(gl.RGBA16F), c: two(gl.RGBA16F), i: 0, n: 0 }; b.f = [0, 1].map(k => target(b.p[k], b.l[k], b.c[k])); return b; }
  function wash(b) { gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f[0]); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, fx.dry ? 0 : Math.min(1,fx.m.load/50), 1]); gl.clearBufferfv(gl.COLOR, 2, fx.dry ? [0, 0, 0, 0] : [...fx.col, fx.inkA]);
    if (fx.swt && !fx.dry) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, b.c[0]); plain(() => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, P, P, gl.RGBA, gl.FLOAT, fx.swt.f || (fx.swt.f = Float32Array.from(fx.swt.px, v => v / 255)))); }
    b.i = 0; b.n = 0; }

  // Pen pressure to scraping depth. A finger or mouse has no pressure and digs at a middle depth.
  const dig = force => { const e = Math.min(1,Math.max(0,((force ?? .55)-.1)/.7)); return e*e*(3-2*e); };
  function begin(l, w, h, opt) {
    if (!alive() || !ready(opt.kind)) return false;
    if (opt.hair?.enabled && opt.hair.scrape) opt = { ...opt, dry: true };
    try {
      if (w !== W || h !== H || !T.fg) {
        for (const t of Object.values(T)) gl.deleteTexture(t); for (const f of Object.values(fb)) gl.deleteFramebuffer(f);
        T = {}; fb = {}; W = w; H = h; sideKey = null; T.fg = image(w, h); T.ht = image(w, h, gl.RG16F); T.org = image(w, h); T.out = image(w, h); T.sel = image(w, h);
        fb.cur = target(T.fg, T.ht); fb.fg = target(T.fg); fb.org = target(T.org); fb.out = target(T.out); fb.sel = target(T.sel);
      }
      textures(opt.kind,opt.material); const o = l.oil && l.oil.w === w && l.oil.h === h ? l.oil : null; if (!o) l.oil = null;
      plain(() => {
        gl.bindTexture(gl.TEXTURE_2D, T.org); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.canvas);
        if (opt.sel) { gl.bindTexture(gl.TEXTURE_2D, T.sel); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, opt.sel); }
        if (opt.by) {
          T.by ||= image(w,h,gl.R8);
          gl.bindTexture(gl.TEXTURE_2D,T.by);
          gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RED,gl.UNSIGNED_BYTE,opt.by);
        }
        if (o && sideKey !== o.key) {
          if (!T.sc) { T.sc = image(w, h); T.sh = image(w, h, gl.RG8); }
          gl.bindTexture(gl.TEXTURE_2D, T.sc); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o.c);
          gl.bindTexture(gl.TEXTURE_2D, T.sh); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(o.z.buffer));
          if (o.gloss) {
            T.finish ||= image(w,h,gl.R8);
            gl.bindTexture(gl.TEXTURE_2D,T.finish);
            gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RED,gl.UNSIGNED_BYTE,o.gloss);
          }
          sideKey = o.key;
        }
      });
      layer = l; sel = !!opt.sel; lock = !!opt.lock; sp = SPECS[opt.kind]; queue = [];
      const f = Math.fround(opt.flow), mix = ([a, b]) => (1 - f) * a + f * b;
      const m = medium(opt.medium), wet = wetness(l);
      fx = { m, size:opt.size||SIZE, hair:opt.hair?.enabled?opt.hair:null, spectral:!!opt.spectral, strength:opt.material?.strength??100, soft:opt.material?.soft||0, radius:ProcGen.liveRadius(opt.size||0,opt.material?.soft||0), hasFinish:!!o?.gloss, by:!!opt.by, no:opt.who||0, other:opt.other||0, kind: opt.kind, fiber: opt.fiber === false ? 0 : 1, flow: f * Math.max(1,m.load/50), coat: 1-Math.min(1,Math.max(0,m.transparency/100)), exchange: wet*opt.mix, wet, pickup: wet*(m.pickup/100)**3, smooth: smoothness(mix(sp.smooth),m.bristles), thick: mix(sp.thick)*m.thickness/50, col: opt.col, inkA: opt.inkA ?? 1, swt: opt.swt || null, dry: !!opt.dry, has: !!o };
      const tag = [opt.brush, m.load, opt.kind, opt.count, ...opt.col, opt.inkA ?? 1, opt.swt ? opt.swt.key : ''].join(); keep = opt.reload === false && !opt.dry && used === tag && brushes.length === opt.count; used = opt.dry ? null : tag;
      while (brushes.length > opt.count) freeBrush(brushes.pop()); while (brushes.length < opt.count) brushes.push(newBrush());
      if (keep) brushes.forEach(keepBrush);
      restart(); done(); return !gl.isContextLost();
    } catch (err) { console.error(err); done(); layer = null; W = H = 0; return false; }
  }
  let keep = false, used = null;
  function use(p) { gl.useProgram(p.p); return p.u; }
  function restart() {
    queue = []; if (!alive() || !layer) return;
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(vao); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.cur); gl.viewport(0, 0, W, H);
    const u = use(pr.start); bind(0, T.org, u.uOrg); bind(1, fx.has ? T.sc : T.org, u.uSc); bind(2, fx.has ? T.sh : T.org, u.uSh); gl.uniform2i(u.uDoc, W, H); bind(3,fx.hasFinish ? T.finish : T.org,u.uFinish); gl.uniform1i(u.uHasFinish,fx.hasFinish ? 1 : 0); gl.uniform1i(u.uHas, fx.has ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    { // colour before the stroke, without its lighting
      T.raw ||= image(W,H);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb.fg); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,T.raw); gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,W,H);
    }
    brushes.forEach(b=>{b.pathPoint=null;b.motion={}}); brushes.forEach(keep ? backBrush : wash); none(hit); fresh = true; box.x0 = box.y0 = 0; box.x1 = W; box.y1 = H; done();
  }

  function add(d) { if (layer) queue.push(d); }
  const maxSize = () => Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
  function cells(need) {
    if (S >= need) return; S = Math.min(maxSize(), Math.max(need, Math.ceil(S * 1.5))); if (cell) { gl.deleteTexture(cell.c); gl.deleteTexture(cell.h); for (const f of cell.f) gl.deleteFramebuffer(f); }
    const c = image(S, S), h = image(S, S, gl.RG16F); cell = { c, h, f: [target(c, h), target(c), target(h)] };
  }
  function flush() {
    if (!queue.length && !fresh) return; if (!alive() || !layer) { queue = []; return; }
    if (queue.length) cells(Math.ceil(queue.reduce((m, d) => Math.max(m, d.size), 0)) + 2);
    gl.disable(gl.BLEND); gl.bindVertexArray(vao);
    const a = pr.stamp.u, c = pr.pick.u;
    for (const [q, u] of [[pr.pick, c], [pr.stamp, a]]) { gl.useProgram(q.p); gl.uniform4fv(u.uM, M); gl.uniform2i(u.uDoc, W, H); gl.uniform1i(u.uLock, lock ? 1 : 0); gl.uniform1f(u.uBrush, fx.flow); }
    const hair=fx.hair,knife=hair?.shape==='knife',scrape=knife&&!!hair.scrape;
    gl.uniform1f(a.uScrape,scrape?1:0);
    gl.uniform1i(a.uSpectral,fx.spectral?1:0);
    gl.uniform4f(a.uHair,!hair?0:knife?-1:HairLab.lanes(hair,fx.size),hair?Math.min(hair.clump,hair.rest)/100:0,hair?hair.randomness/100:0,hair?hair.spread/100:0);
    gl.uniform3f(a.uOwn,hair&&!knife&&hair.layout==='own'?1:0,hair?HairLab.fill(hair):1,hair?HairLab.gather(hair):0);
    gl.uniform2f(a.uSm, fx.smooth, fx.fiber); gl.uniform1f(a.uGain, knife ? 1 : gainAt(hair ? sp.gainHair : sp.gain, fx.m.bristles));
    gl.uniform4f(a.uPaint,fx.m.bristles/50,fx.m.tooth/50,1.4-0.008*fx.m.viscosity,fx.m.gloss === 50 ? 0 : fx.m.gloss+1);
    gl.uniform1f(a.uExchange,fx.exchange); gl.uniform1f(a.uWet,fx.wet); gl.uniform2fv(a.uCover,!knife&&!fx.dry&&fx.no?coverOf(fx.kind,fx.wet,!!hair):[0,0]); gl.uniform3i(a.uSelf,fx.no,fx.by?1:0,fx.other); gl.uniform1f(a.uThick, fx.thick); gl.uniform1f(a.uSplit, sp.split); gl.uniform1f(a.uTilt, sp.tilt);
    for (let d of queue) {
      const b = brushes[d.b || 0]; if (!b) continue;
      if (fx.soft && !fx.radius) fx.radius=ProcGen.liveRadius(d.size,fx.soft);
      const f=hair?HairLab.advance(b.motion,hair,d.x,d.y,d.size,d.load??d.press,d.time):null;
      if(f&&!knife)d={...d,x:f.x,y:f.y};
      const prev=b.pathPoint||d, dx=d.x-prev.x, dy=d.y-prev.y, len=Math.hypot(dx,dy);
      b.pathPoint=d;
      let tipAz=d.az;
      if(hair){
        gl.useProgram(pr.stamp.p); // the pick-up pass below leaves its own program active
        gl.uniform1f(a.uTravel,Math.min(1,len/Math.max(1,d.size*.08)));
        const lag=0, rot=(d.flip?-1:1)*((d.rot||0)+HairLab.lean(hair)), held=HairLab.held(hair), aim=rot!==0||held;
        tipAz=HairLab.tipAngle(hair,f.ux,f.uy,d.face||0,d.az);
        const own=aim?HairLab.facing(hair,f.ux,f.uy,d.face||0,rot):0, turn=aim?Math.atan2(f.uy,f.ux)-own:0;
        // In the brush's own head the drag runs along the head, so only that share counts.
        gl.uniform4f(a.uBend,aim?Math.cos(own):f.ux,aim?Math.sin(own):f.uy,f.width,hair.layout==='own'?lag*Math.cos(turn):lag);
        if(knife){
          const s=HairLab.blade(d.press), t=len?[dx/len,dy/len]:null, c=aim?Math.cos(own):f.ux, n=aim?Math.sin(own):f.uy;
          b.motion.seed??=[d.x*.37%64,d.y*.37%64];
          gl.uniform3f(a.uBlade,s.half,s.wide,d.flip?-1:1); gl.uniform4f(a.uReach,...HairLab.reach(s,c,n,...(t||[c,n]),d.flip?-1:1));
          gl.uniform3f(a.uGrain,...b.motion.seed,1/Math.max(8,fx.size)); b.motion.way=(b.motion.way||0)+len; gl.uniform1f(a.uWay,b.motion.way/Math.max(8,fx.size));
        }
        if(!knife&&hair.layout!=='own')gl.uniform3fv(a.uCell,HairLab.cells(hair,f.width,lag,turn).flatMap(c=>[c.x,c.y,c.r]))
      }
      // A flat head keeps its angle, so along a nearly level stroke its hairs only move when the stamp does.
      // Snapped to whole pixels they all jumped together and left a joint at every step.
      const free = hair?.shape === 'flat', X = free ? d.x : Math.round(d.x - 0.5) + 0.5, Y = free ? d.y : Math.round(d.y - 0.5) + 0.5;
      const ox = Math.floor(X - d.size / 2), oy = Math.floor(Y - d.size / 2), x0 = Math.max(0, ox), y0 = Math.max(0, oy), x1 = Math.min(W, ox + S, Math.ceil(X + d.size / 2)), y1 = Math.min(H, oy + S, Math.ceil(Y + d.size / 2)), w = x1 - x0, h = y1 - y0;
      if (w > 0 && h > 0) {
        gl.useProgram(pr.stamp.p); gl.bindFramebuffer(gl.FRAMEBUFFER, cell.f[0]); gl.viewport(0, 0, S, S); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
        bind(0, T.fg, a.uFg); bind(1, T.ht, a.uHt); bind(2, b.p[b.i], a.uPick); bind(3, b.l[b.i], a.uLoad); bind(6, b.c[b.i], a.uBase); bind(4, tips[fx.kind], a.uTip); bind(5, fiber, a.uFib); bind(7,T.org,a.uUnder); bind(8,T.raw,a.uRaw); bind(9,fx.by?T.by:T.org,a.uBy);
        const th = (d.flip ? 0 : Math.PI) - tipAz - (d.flip ? -1 : 1) * (d.rot || 0);

        gl.uniform2f(a.uCenter,d.x,d.y); gl.uniform2f(a.uTangent,len?dx/len:0,len?dy/len:0); gl.uniform2i(a.uO, x0, y0); gl.uniform2f(a.uC, X, Y); gl.uniform1f(a.uS, d.size); gl.uniform1f(a.uPress, d.press); gl.uniform1f(a.uDepth, scrape?dig(d.force):0); gl.uniform1f(a.uAlt, d.alt); gl.uniform1f(a.uAz, d.ax ?? d.az);
        gl.uniform3f(a.uRot, Math.cos(th), Math.sin(th), d.flip ? -1 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0);
        for (const [f, t] of [[cell.f[1], T.fg], [cell.f[2], T.ht]]) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, 0, 0, w, h); }
        const pad=fx.radius;
        wide(box, x0-pad, y0-pad, x1+pad, y1+pad); wide(hit, x0-pad, y0-pad, x1+pad, y1+pad);
      }
      // Rubbing back and forth without lifting works on the paint the blade left behind it:
      // once the blade has moved on by its own length, that place counts as canvas again.
      if (knife && w > 0 && h > 0) {
        const m=b.motion, trail=m.trail||=[], last=trail[trail.length-1];
        if (!last || m.way-last.way > d.size*.2) trail.push({way:m.way,x:x0,y:y0,w,h});
        while (trail.length && m.way-trail[0].way > d.size*1.1) {
          const r=trail.shift(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb.fg); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,T.raw);
          gl.copyTexSubImage2D(gl.TEXTURE_2D,0,r.x,r.y,r.x,r.y,r.w,r.h);
        }
      }
      // A scraping knife picks up more, in finer steps, and lets go of it slowly.
      if (++b.n < (scrape ? 4 : N)) continue; b.n = 0;
      gl.useProgram(pr.pick.p); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f[1 - b.i]); gl.viewport(0, 0, P, P); bind(0, knife?T.raw:T.org, c.uFg); bind(1, T.ht, c.uHt); bind(2, b.p[b.i], c.uPick); bind(3, b.l[b.i], c.uLoad); bind(4, b.c[b.i], c.uBase);
      gl.uniform2f(c.uC, X, Y); gl.uniform1f(c.uS, d.size); gl.uniform1f(c.uPress, d.press); gl.uniform1f(c.uRate, scrape?Math.max(.3*fx.wet,fx.pickup):fx.pickup); gl.uniform1f(c.uFade, scrape?.96:Math.fround(.9)); gl.uniform1f(c.uDrain, scrape?.96:1); gl.uniform1f(c.uRunout, sp.runout); gl.uniform1f(c.uConsume,fx.m.consumption/100);
      gl.drawArrays(gl.TRIANGLES, 0, 3); b.i = 1 - b.i;
    }
    queue = []; fresh = false;
    const x = Math.max(0, box.x0 - 1), y = Math.max(0, box.y0 - 1), w = Math.min(W, box.x1 + 1) - x, h = Math.min(H, box.y1 + 1) - y;
    if (w > 0 && h > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); show(fb.out, 0, 0, W, H, 1, [x,y,w,h]); gl.disable(gl.SCISSOR_TEST); }
    done();
  }
  function show(f, x, y, w, h, pre, rect=[x,y,w,h]) {
    if (!fx.radius) return showRaw(f,x,y,w,h,pre);
    if (!pr.feather) pr.feather=ProcGen.liveFeather(gl,fs=>link(HEAD+fs),
      (n,format)=>image(n,n,format),target,true);
    pr.feather({rect,base:T.org,clip:sel?T.sel:null,lock,amount:fx.coat,strength:fx.strength,
      radius:fx.radius,output:f,preview:pre,origin:[x,y],
      input:{width:W,height:H,paint:(...args)=>showRaw(...args,0)}});
  }
  function showRaw(f, x, y, w, h, pre) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); const u = use(pr.show); bind(0, T.fg, u.uFg); bind(1, T.ht, u.uHt); bind(2, T.org, u.uOrg); bind(3, T.sel, u.uSel);
    gl.uniform2i(u.uDoc, W, H); gl.uniform2i(u.uO, x, y); gl.uniform1i(u.uUse, sel ? 1 : 0); gl.uniform1f(u.uCoat,fx.coat); gl.uniform1i(u.uPre, pre); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function result(r, before) {
    if (!alive() || !layer) return null;
    flush();
    // An empty replay must not round-trip the existing 16-bit height through half floats.
    if (!isFinite(hit.x0)) {
      const original = crop(layer.oil,r);
      return {image:before,oil:{before:original,after:original}};
    }
    const n = r.w * r.h, read = (f, x = r.x, y = r.y) => { const b = new Uint8Array(n * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(x, y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    let t = null, f = null, lit, org, col, z8, m = null;
    try {
      t = image(r.w, r.h); f = target(t); gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); show(f, r.x, r.y, r.w, r.h, 0); lit = read(f, 0, 0);
      const u = use(pr.pack); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, r.w, r.h); bind(0, T.ht, u.uHt); gl.uniform2i(u.uO, r.x, r.y); gl.drawArrays(gl.TRIANGLES, 0, 3); z8 = read(f, 0, 0);
      col = read(fb.fg); org = read(fb.org); if (sel) m = read(fb.sel);
    } catch (err) { console.error(err); return null; } finally { if (f) gl.deleteFramebuffer(f); if (t) gl.deleteTexture(t); done(); }
    if (gl.isContextLost()) return null;
    const res = new ImageData(new Uint8ClampedArray(before.data), r.w, r.h), d = res.data, was = crop(layer.oil, r), z = new Uint16Array(n), gloss = was?.gloss || fx.m.gloss !== 50 ? new Uint8Array(n) : null, A = Math.abs;
    // Lighting samples one neighbour. Keep untouched pixels and side data byte-exact.
    const x0 = hit.x0-1-r.x, x1 = hit.x1+1-r.x, y0 = hit.y0-1-r.y, y1 = hit.y1+1-r.y;
    for (let i = 0, k = 0; k < n; k++, i += 4) {
      z[k] = z8[i] | z8[i + 1] << 8; const x = k % r.w, y = Math.floor(k / r.w);
      const q = x<x0 || x>=x1 || y<y0 || y>=y1 ? 0 : fx.coat * (m ? m[i + 3] / 255 : 1);
      if (gloss) gloss[k] = q < 1 ? was?.gloss?.[k] || 0 : z8[i+2];
      if (q < 1) { if (was) { z[k] = was.z[k]; col.set(was.c.subarray(i, i + 4), i); } else { z[k] = 0; col.fill(0, i, i + 4); } if (!q) continue; }

      const a = org[i + 3], g = lit[i + 3]; if (g === a && Math.max(A(lit[i] - org[i]), A(lit[i + 1] - org[i + 1]), A(lit[i + 2] - org[i + 2])) * a <= 382) continue;
      if (q === 1) { d[i] = lit[i]; d[i + 1] = lit[i + 1]; d[i + 2] = lit[i + 2]; d[i + 3] = g; continue; }
      const e = a + (g - a) * q; for (let j = 0; j < 3; j++) d[i + j] = e > 0 ? (org[i + j] * a * (1 - q) + lit[i + j] * g * q) / e : 0; d[i + 3] = e;
    }
    return { image: res, oil: { before: was, after: { c: col, z, gloss } } };
  }

  let keys = 0;
  function crop(o, r) {
    if (!o) return null; const c = new Uint8Array(r.w * r.h * 4), z = new Uint16Array(r.w * r.h), gloss = o.gloss ? new Uint8Array(r.w*r.h) : null;
    for (let y = 0; y < r.h; y++) { const s = (r.y + y) * o.w + r.x; c.set(o.c.subarray(s * 4, (s + r.w) * 4), y * r.w * 4); z.set(o.z.subarray(s, s + r.w), y * r.w); if (gloss) gloss.set(o.gloss.subarray(s,s+r.w),y*r.w); } return { c, z, gloss };
  }
  function patch(l, w, h, r, p) {
    let o = l.oil; if (!o || o.w !== w || o.h !== h) { if (!p) return; o = l.oil = { w, h, c: new Uint8Array(w * h * 4), z: new Uint16Array(w * h) }; }
    for (let y = 0; y < r.h; y++) { const s = (r.y + y) * w + r.x; if (p) { o.c.set(p.c.subarray(y * r.w * 4, (y + 1) * r.w * 4), s * 4); o.z.set(p.z.subarray(y * r.w, (y + 1) * r.w), s); } else { o.c.fill(0, s * 4, (s + r.w) * 4); o.z.fill(0, s, s + r.w); } }
    if (p?.gloss) o.gloss ||= new Uint8Array(w*h);
    if (o.gloss) for (let y=0;y<r.h;y++) {
      const s=(r.y+y)*w+r.x;
      if (p?.gloss) o.gloss.set(p.gloss.subarray(y*r.w,(y+1)*r.w),s);
      else o.gloss.fill(0,s,s+r.w);
    }
    o.key = ++keys;
  }
  function end() { layer = null; queue = []; none(box); }
  function takeDirty() { const d = isFinite(box.x0) ? { x0: box.x0 - 1, y0: box.y0 - 1, x1: box.x1 + 1, y1: box.y1 + 1 } : { ...box }; none(box); return d; }
  return { defaults, medium, drySeconds, wetness, clockAfter, brushNo, coverOf, SPECS, SIZE, FLOW, MIX, pose, smoothness, gainAt, spacing, init, prepare, ready, begin, add, flush, restart, result, patch, end, takeDirty, load,
    get texture() { return T.out; }, get layer() { return layer; }, get ok() { return alive(); } };
})();
