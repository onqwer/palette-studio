
















const GLStroke = (() => {
  const FLOATS = 16;
  const CAP = 16384;


  const TEXM = { Drkn: 1, Mltp: 2, Ovrl: 5, Sbtr: 10, CDdg: 11, CBrn: 12, linearBurn: 13, LBrn: 13, hardMix: 14, linearHeight: 15, Hght: 16 };

  const TEXF = `
float texMethod(int m, float a, float g, float D) {
  float r;
  if (m == 1) r = a > 0.0 ? min(a, 1.0 - D * (1.0 - g)) : 0.0;                              
  else if (m == 5) {                                                                           
    float lo = clamp(2.0 * a * g, 0.0, 1.0), hi = clamp(1.0 - 2.0 * (1.0 - g) * (1.0 - a), 0.0, 1.0);
    float ov = a < 0.45 ? lo : (a > 0.55 ? hi : mix(lo, hi, (a - 0.45) * 10.0));
    r = a + D * (ov - a);
  }
  else if (m == 10) r = a - g * D;                                                             
  else if (m == 11) { float w = 1.0 - 0.972549 * g * D; r = a > 0.0 ? (w <= 0.0 ? 1.0 : a / w) : 0.0; }   
  else if (m == 12) { float w = 1.0 - 0.972549 * D * (1.0 - g); r = a >= 1.0 ? 1.0 : (w <= 0.0 ? 0.0 : 1.0 - (1.0 - a) / w); }   
  else if (m == 13) r = a - min(a, (1.0 - g) * D);                                             
  else if (m == 14) r = 4.0 * a + 3.0 * g * D - 3.0;                                           
  else if (m == 15) {                                                                          
    float x = 12.0 * a * D, mm = max(x - 1.0, 0.0);
    r = g <= 0.0 ? min(x, 1.0) : (g >= 1.0 ? min(mm, 1.0) : min(g * (mm - x) + x, 1.0));
  }
  else if (m == 16) r = 12.0 * a * D - g;                                                      
  else r = a + D * (g * a - a);                                                                
  return clamp(r, 0.0, 1.0);
}`;
  let gl = null, prog = null, rprog = null, vao = null, qvao = null, instBuf = null, tipTex = null, dualTipTex = null, texTex = null, resvTex = null, resvSrc = null;
  let tintTex = null, tintFbo = null;
  let strokeTex = null, fbo = null, dualTex = null, dualFbo = null, resTex = null, resFbo = null, keepTex = null, keepFbo = null, keepTint = null, keepTintFbo = null;
  let U = {}, RU = {}, SU = {}, sprog = null, datTex = null, seqA = null, seqB = null;
  const inst = new Float32Array(CAP * FLOATS), dinst = new Float32Array(CAP * FLOATS);
  let n = 0, dn = 0, tipSrc = null, dualSrc = null, tipRule = null, dualRule = null, tipRawSrc = null, dualRawSrc = null, tipXf = null, dualXf = null, texSrc = null, ok = false, W = 0, H = 0;
  let fx = { tex: 0, texMode: 0, texScale: [1, 1], texBC: [0, 0], dual: 0, dualMode: 0, dissolve: 0, invert: 0, texO: [0, 0] };
  let isLost = () => false;
  let onRestore = null, onLost = null;
  let snapCanvas = null, snapCtx = null;
  const dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const fl = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const stats = { flushes: 0, dabs: 0, dual: 0 };

  const VS = `#version 300 es
layout(location=0) in vec2 aQ;      
layout(location=1) in vec4 aA;      
layout(location=2) in vec4 aB;      
layout(location=3) in vec4 aC;      
layout(location=4) in vec4 aD;      
uniform vec2 uRes; uniform int uRawQ;
out vec2 vUV; out vec2 vDim; out float vAlpha; out float vDepth; out vec2 vDoc; out float vF; out float vNz; flat out float vTint; flat out float vK; flat out vec2 vC;
void main() {
  
  vec2 dim = aA.z * abs(aB.zw);
  vec2 q = uRawQ > 0 && aD.w == 0.0 ? aQ : aQ * (dim + 2.0) / max(dim, vec2(1e-3));   
  vec2 p = q * aA.z * aB.zw;
  vec2 r = vec2(p.x * aB.x - p.y * aB.y, p.x * aB.y + p.y * aB.x);
  
  if (aC.y > 0.0 && aC.y != 1.0) r += (aC.y - 1.0) * dot(r, aC.zw) * aC.zw;
  r += aA.xy;
  gl_Position = vec4(r / uRes * 2.0 - 1.0, 0.0, 1.0);      
  vUV = q + 0.5; vDim = dim; vAlpha = aA.w; vDepth = aC.x; vDoc = r; vF = aD.x; vNz = aD.y; vTint = aD.z; vK = aD.w; vC = aA.xy;
}`;

  const DAB_UNI = `uniform sampler2D uTip, uTex, uResv;
uniform int uResvOn;           
uniform float uNoise;          
uniform vec4 uOilTint;
uniform int uTipRaw;           
uniform vec4 uTipM;            
uniform vec2 uTipLim;          
uniform int uFcap;            
uniform int uTexMode;          
uniform vec2 uTexO; uniform vec2 uTexScale; uniform int uTexFr;   
uniform vec2 uTexBC;           
uniform float uInvert;
uniform float uHK;
${TEXF}
`, DAB = `
vec4 dabValue() {
  vec2 px = vUV * vDim;
  vec2 e = clamp(min(px, vDim - px) + 0.5, vec2(0.0), min(vDim, vec2(1.0)));   
  
  if (uTipRaw > 0) e = vec2(1.0);   
  vec4 t; vec2 tc = vUV;
  if (uTipRaw > 0) {
    tc = vUV * uTipM.xy - uTipM.zw;
    t = TIP(tc);
    if (any(lessThan(tc, vec2(0.0))) || any(greaterThan(tc, uTipLim))) t = vec4(0.0);   
  } else t = TIPB(clamp(vUV, 0.0, 1.0));
  float ta = min(t.a, 1.0);
  
  if (vK != 0.0) {
    float d = length(vUV - 0.5) * 2.0, v = (1.0 - d) * abs(vK);
    ta = d >= 1.0 ? 0.0 : v > 1.0 ? 1.0 : exp2(-8.994358 * (1.0 - v) * (1.0 - v));
    if (vK < 0.0) { vec2 c = 1.0 - abs(vDoc - vC); if (c.x > 0.0 && c.y > 0.0) ta = max(ta, c.x * c.y); }   
    t = TIP0(vec2(0.5)); e = vec2(1.0);
  }
  
  if (uNoise > 0.0) {
    vec2 nuv = vK != 0.0 ? vUV * 2.0 - 1.0 : uTipRaw > 0 ? tc / uTipLim : vUV;
    vec2 pp = floor(nuv * 2000.0) * 0.0005 + vNz;
    float h = fract(sin(dot(pp, vec2(12.9898, 78.233))) * 43758.546875) * 2.0 - 1.0;
    ta += h * min(1.0 - ta, ta) * uNoise;
  }
  float a = ta * e.x * e.y;
  vec3 col = uOilTint.a > 0.0 ? uOilTint.rgb : (t.a > 0.0 ? t.rgb / t.a : vec3(0.0));
  if (vTint >= 0.0) {
    highp int rgb = int(vTint);
    col = vec3(rgb >> 16, (rgb >> 8) & 255, rgb & 255) / 255.0;
  }
  
  
  
  float ra = 1.0;
  if (uResvOn > 0) {
    vec4 rv = FLAT(uResv, uTipRaw > 0 && vK == 0.0 ? tc / uTipLim : vUV);
    ra = rv.a; if (uResvOn == 1) col = rv.a > 0.0 ? rv.rgb / rv.a : vec3(0.0);
  }
  if (uTexMode > 0) {
    float g = FLAT(uTex, uTexFr > 0 ? fract((vDoc - uTexO) * uTexScale) : (vDoc - uTexO) * uTexScale).a;   
    
    float C = uTexBC.y, B = uTexBC.x;
    if (uInvert > 0.5) g = 1.0 - g;   
    g = C > 0.0 ? clamp((g + B - 0.5) / max(1.0 - C, 1e-3) + 0.5, 0.0, 1.0) : clamp((g - 0.5) * (1.0 + C) + B + 0.5, 0.0, 1.0);
    if (uInvert > 0.5) g = 1.0 - g;
    a = texMethod(uTexMode, a, g, max(vDepth, 0.0));
  }
  
  a *= ra * vAlpha * (uFcap > 0 ? vF : 1.0);
  return vec4(col, a);
}`;
  const FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vDim; in float vAlpha; in float vDepth; in vec2 vDoc; in float vF; in float vNz; flat in float vTint; flat in float vK; flat in vec2 vC;
${DAB_UNI}out vec4 o;
#define TIP(c) texture(uTip, c)
#define TIP0(c) texture(uTip, c)
#define TIPB(c) texture(uTip, c, -0.5)
#define FLAT(s, c) texture(s, c)
${DAB}
void main() {
  vec4 v = dabValue(); vec3 col = v.rgb; float a = v.a;
  
  
  
  if (uFcap == 2) o = vec4(col * a, min(a / max(vF, 1e-4), 1.0));
  else if (uFcap > 0) o = vec4(a, 0.0, 0.0, min(a / max(vF, 1e-4), 1.0));
  else o = vec4(col * a, a);
}`;


  const SEQ_N = 32, SEQ_CHUNK = 256;
  const SEQ = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
vec2 vUV, vDim, vDoc, vC, gX, gY; float vAlpha, vDepth, vF, vNz, vTint, vK;
uniform sampler2D uPrev, uPrevT, uDat; uniform ivec2 uSpan;
layout(location=0) out vec4 o; layout(location=1) out vec4 oT;
${DAB_UNI}
#define TIP(c) textureGrad(uTip, c, gX * uTipM.xy, gY * uTipM.xy)
#define TIP0(c) textureLod(uTip, c, 0.0)
#define TIPB(c) textureGrad(uTip, c, gX * 0.70710678, gY * 0.70710678)
#define FLAT(s, c) textureLod(s, c, 0.0)
${DAB}
vec2 local(vec2 v, vec4 A, vec4 B, vec4 C) {   
  if (C.y > 0.0 && C.y != 1.0) v += (1.0 / C.y - 1.0) * dot(v, C.zw) * C.zw;
  return vec2(v.x * B.x + v.y * B.y, v.y * B.x - v.x * B.y) / (A.z * B.zw);
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy); float d = texelFetch(uPrev, ip, 0).r; vec3 t = texelFetch(uPrevT, ip, 0).rgb; vDoc = gl_FragCoord.xy;
  for (int i = uSpan.x; i < uSpan.y; i++) {
    ivec2 c = ivec2((i & 255) * 4, i >> 8); vec4 A = texelFetch(uDat, c, 0), B = texelFetch(uDat, c + ivec2(1, 0), 0), C = texelFetch(uDat, c + ivec2(2, 0), 0), D = texelFetch(uDat, c + ivec2(3, 0), 0);
    vec2 r = vDoc - A.xy; vDim = A.z * abs(B.zw); if (vDim.x <= 0.0 || vDim.y <= 0.0) continue;
    vec2 q = local(r, A, B, C), lim = 0.5 * (uTipRaw > 0 && D.w == 0.0 ? vec2(1.0) : (vDim + 2.0) / max(vDim, vec2(1e-3)));
    if (q.x < -lim.x || q.y < -lim.y || q.x >= lim.x || q.y >= lim.y) continue;   
    vUV = q + 0.5; vAlpha = A.w; vDepth = C.x; vF = D.x; vNz = D.y; vTint = D.z; vK = D.w; vC = A.xy; gX = local(vec2(1.0, 0.0), A, B, C); gY = local(vec2(0.0, 1.0), A, B, C);
    vec4 v = dabValue(); float k = 1.0 - min(v.a / max(vF, 1e-4), 1.0), n = roundEven((v.a + d * k) * 255.0) / 255.0;
    if (n >= d) { d = n; t = roundEven((v.rgb * v.a + t * k) * 255.0) / 255.0; }
  }
  o = vec4(d, 0.0, 0.0, 1.0); oT = vec4(t, 1.0);
}`;

  const RVS = `#version 300 es
layout(location=0) in vec2 aQ;
out vec2 vP;
void main() { vP = aQ + 0.5; gl_Position = vec4(aQ * 2.0, 0.0, 1.0); }`;
  const RFS = `#version 300 es
precision highp float;
uniform sampler2D uS, uD, uTex, uTint;
uniform int uDual, uMode, uDissolve, uTexMode, uFcap, uWet;
uniform vec3 uCol;
uniform vec2 uTexO; uniform vec2 uTexScale; uniform int uTexFr;   
uniform float uInvert, uDepth, uHK;
uniform vec2 uTexBC;
uniform float uSeed, uOpA;   
out vec4 o;
${TEXF}


float speck(vec2 uv) { return fract(sin(dot(floor(uv * 2000.0) * 0.0005 + uSeed, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uS, ip, 0);
  float a = uFcap > 0 ? s.r : s.a;   
  vec3 col = uFcap == 2 && a > 0.0 ? clamp(texelFetch(uTint, ip, 0).rgb / a, 0.0, 1.0) : uFcap > 0 ? uCol : (a > 0.0 ? s.rgb / a : vec3(0.0));
  
  
  
  
  
  if (uTexMode > 0 && a > 0.0) {
    float g = texture(uTex, uTexFr > 0 ? fract((gl_FragCoord.xy - uTexO) * uTexScale) : (gl_FragCoord.xy - uTexO) * uTexScale).a;
    float C = uTexBC.y, B = uTexBC.x;
    if (uInvert > 0.5) g = 1.0 - g;   
    g = C > 0.0 ? clamp((g + B - 0.5) / max(1.0 - C, 1e-3) + 0.5, 0.0, 1.0) : clamp((g - 0.5) * (1.0 + C) + B + 0.5, 0.0, 1.0);
    if (uInvert > 0.5) g = 1.0 - g;
    a = texMethod(uTexMode, a, g, max(uDepth, 0.0));
  }
  if (uDual > 0) {
    
    
    
    float d = texelFetch(uD, ip, 0).a;
    float r = texMethod(uMode, a, d, uMode == 15 ? 1.0 / 6.0 : 1.0);
    
    a = r;
  }
  
  if (uWet > 0) a = a < 0.5 ? 1.506 * a : 0.753 - 0.66 * (a - 0.5) * (a - 0.5);
  if (uDissolve > 0) a *= uOpA;
  if (uDissolve > 0) a = a >= 1.0 || (a > 0.0 && speck(gl_FragCoord.xy / vec2(textureSize(uS, 0))) < a) ? 1.0 : 0.0;
  o = vec4(col * a, a);
}`;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('셰이더 컴파일 실패: ' + gl.getShaderInfoLog(s));
    return s;
  }
  function link(vs, fs) {
    const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('셰이더 연결 실패: ' + gl.getProgramInfoLog(p));
    return p;
  }
  function newTex() { const t = gl.createTexture(); return t; }
  const DU = ['uRes', 'uOilTint', 'uTip', 'uTex', 'uTexMode', 'uTexO', 'uTexFr', 'uTexScale', 'uTexBC', 'uInvert', 'uHK', 'uFcap', 'uTipRaw', 'uRawQ', 'uTipM', 'uTipLim', 'uNoise', 'uResv', 'uResvOn'];

  function init(sharedGl, lostFn) {
    gl = sharedGl; isLost = lostFn || (() => gl.isContextLost());
    try {
      prog = link(VS, FS); rprog = link(RVS, RFS);
      for (const k of DU) U[k] = gl.getUniformLocation(prog, k);
      for (const k of ['uS', 'uD', 'uTex', 'uDual', 'uMode', 'uDissolve', 'uTexMode', 'uTexO', 'uTexFr', 'uTexScale', 'uInvert', 'uDepth', 'uHK', 'uTexBC', 'uFcap', 'uCol', 'uTint', 'uWet', 'uSeed', 'uOpA']) RU[k] = gl.getUniformLocation(rprog, k);
      vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      instBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, FLOATS * 4, 16 * i); gl.vertexAttribDivisor(1 + i, 1); }
      gl.bindVertexArray(null);
      qvao = gl.createVertexArray(); gl.bindVertexArray(qvao);
      gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      tipTex = newTex(); dualTipTex = newTex(); texTex = newTex(); resvTex = newTex(); resvSrc = null; tipSrc = dualSrc = texSrc = tipRawSrc = dualRawSrc = null;
      tintTex = tintFbo = strokeTex = fbo = dualTex = dualFbo = resTex = resFbo = keepTex = keepFbo = keepTint = keepTintFbo = sprog = datTex = seqA = seqB = null; W = H = 0; n = dn = 0;
      ok = true;
    } catch (err) { console.error('WebGL2 획 엔진을 켜지 못했어요', err); ok = false; }
    return ok;
  }

  function target(w, h) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
    return [t, f];
  }
  function ensureTarget(w, h) {
    if (strokeTex && w === W && h === H) return;
    for (const t of [strokeTex, dualTex, resTex, tintTex, keepTex, keepTint]) if (t) gl.deleteTexture(t);
    for (const f of [fbo, dualFbo, resFbo, tintFbo, keepFbo, keepTintFbo, seqA, seqB]) if (f) gl.deleteFramebuffer(f);
    seqA = seqB = null;
    dualTex = dualFbo = resTex = resFbo = tintTex = tintFbo = keepTex = keepFbo = keepTint = keepTintFbo = null;
    W = w; H = h;
    [strokeTex, fbo] = target(w, h);
  }

  function ensureExtra() {
    if (fx.fcap === 2 && !tintTex) [tintTex, tintFbo] = target(W, H);
    if (fx.dual && !dualTex) [dualTex, dualFbo] = target(W, H);
    if (!resTex) [resTex, resFbo] = target(W, H);
  }
  const ready = () => ok && !isLost();
  const needResolve = () => fx.dual || fx.dissolve || fx.texStroke || fx.fcap || fx.wet;
  let dsum = 0, dcount = 0;
  function resetDirty() { dirty.x0 = dirty.y0 = Infinity; dirty.x1 = dirty.y1 = -Infinity; }
  function clearFbo(f) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(0, 0, 0, 0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); }


  function upload(tex, src, repeat, premul, stampRule, noMip) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const prevPremul = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), prevFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const pot = v => v > 0 && (v & (v - 1)) === 0, mip = !noMip && (!stampRule || (pot(src.width) && pot(src.height)));
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, prevPremul); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, prevFlip);
  }


  function uploadPx(tex, im) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const P = [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_FLIP_Y_WEBGL], prev = P.map(k => gl.getParameter(k)); P.forEach(k => gl.pixelStorei(k, false));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, im.w, im.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, im.px);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    P.forEach((k, i) => gl.pixelStorei(k, prev[i]));
  }





  function uploadRaw(tex, raw, rgb) {
    const w = raw.w, h = raw.h, p2 = v => { let n = 1; while (n < v) n *= 2; return n; };
    let W = p2(w), H = p2(h);
    if (W * H > 0x400000) { W = w; H = h; }
    const px = new Uint8Array(W * H * 4), [r, g, b] = rgb || [1, 1, 1];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = raw.a[y * w + x], o = (y * W + x) * 4;
      px[o] = Math.round(r * v); px[o + 1] = Math.round(g * v); px[o + 2] = Math.round(b * v); px[o + 3] = v;
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const prevPremul = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), prevFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL), prevAl = gl.getParameter(gl.UNPACK_ALIGNMENT);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const pot = v => (v & (v - 1)) === 0, mip = pot(W) && pot(H);
    if (mip) for (let L = 1, w0 = W, h0 = H, q = px; w0 > 1 || h0 > 1; L++) {
      const w1 = Math.max(1, w0 >> 1), h1 = Math.max(1, h0 >> 1), o = new Uint8Array(w1 * h1 * 4), dx = w0 > 1 ? 4 : 0, dy = h0 > 1 ? w0 * 4 : 0;
      for (let y = 0; y < h1; y++) for (let x = 0; x < w1; x++) for (let c = 0, a = (y * (h0 > 1 ? 2 : 1) * w0 + x * (w0 > 1 ? 2 : 1)) * 4, b = (y * w1 + x) * 4; c < 4; c++)
        o[b + c] = dx && dy ? (q[a + c] + q[a + dx + c] + q[a + dy + c] + q[a + dx + dy + c]) >> 2 : (q[a + c] + q[a + dx + dy + c]) >> 1;
      gl.texImage2D(gl.TEXTURE_2D, L, gl.RGBA, w1, h1, 0, gl.RGBA, gl.UNSIGNED_BYTE, o); q = o; w0 = w1; h0 = h1;
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, prevPremul); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, prevFlip); gl.pixelStorei(gl.UNPACK_ALIGNMENT, prevAl);
    const S = Math.max(w, h);
    return { m: [S / W, S / H, (S - w) / 2 / W, (S - h) / 2 / H], lim: [w / W, h / H], size: [W, H] };
  }




  function begin(w, h, tip, opt = {}) {
    if (!ready()) return false;
    ensureTarget(w, h);
    n = dn = 0;
    fx = {
      tex: opt.tex && TEXM[opt.texMode] ? 1 : 0, texMode: TEXM[opt.texMode] || 0,
      texO: opt.texCenter ? [w / 2, h / 2] : [0, 0], texFr: opt.texCenter ? 1 : 0,
      texScale: [opt.tex?.width || 1, opt.tex?.height || 1].map(n => 1 / Math.max(1e-3, (opt.texScale || 1) * n * api.TS)),
      texBC: [(opt.bright || 0) / 255, Math.min(0.99, (opt.contrast || 0) / 100)], invert: opt.invert ? 1 : 0,
      dual: opt.dualTip ? 1 : 0, dualMode: TEXM[opt.dualMode] || 2, dissolve: opt.dissolve ? 1 : 0, seed: Math.random(), opA: opt.inkA ?? 1, wet: opt.wetEdges ? 1 : 0, depth: 0,
      texStroke: opt.tex && TEXM[opt.texMode] && opt.texStroke ? 1 : 0, strokeDepth: opt.texDepth || 0,
      noise: opt.noise ? 1 : 0, fcap: opt.fcap ? (opt.colorJitter || (opt.resv && !opt.resvAlpha) ? 2 : 1) : 0, resv: opt.resv ? (opt.resvAlpha ? 2 : 1) : 0, col: opt.col || [0, 0, 0],
    };
    dsum = dcount = 0;
    clearFbo(fbo);
    if (needResolve()) { ensureExtra(); if (fx.fcap === 2) clearFbo(tintFbo); if (fx.dual) clearFbo(dualFbo); clearFbo(resFbo); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    resetDirty();
    const sr = !!opt.stampRule;
    const tr = sr && opt.tipRaw || null, dr = sr && opt.dualRaw || null;
    if (tip !== tipSrc || sr !== tipRule || tr !== tipRawSrc) {
      tipXf = tr ? uploadRaw(tipTex, tr, opt.tipRGB) : (upload(tipTex, tip, false, true, sr), null);
      tipSrc = tip; tipRule = sr; tipRawSrc = tr;
    }
    if (fx.resv && opt.resv !== resvSrc) { uploadPx(resvTex, opt.resv); resvSrc = opt.resv; }
    if (fx.tex && opt.tex !== texSrc) { upload(texTex, opt.tex, !opt.texCenter, false, false, !!opt.texCenter); texSrc = opt.tex; }
    if (fx.dual && (opt.dualTip !== dualSrc || sr !== dualRule || dr !== dualRawSrc)) {
      dualXf = dr ? uploadRaw(dualTipTex, dr, null) : (upload(dualTipTex, opt.dualTip, false, true, sr), null);
      dualSrc = opt.dualTip; dualRule = sr; dualRawSrc = dr;
    }
    return true;
  }

  function grow(box, x, y, r) { if (x - r < box.x0) box.x0 = x - r; if (y - r < box.y0) box.y0 = y - r; if (x + r > box.x1) box.x1 = x + r; if (y + r > box.y1) box.y1 = y + r; }
  function put(arr, o, x, y, size, alpha, angle, sx, sy, td, sk, sa, F, nz, tint, calcK) {
    arr[o] = x; arr[o + 1] = y; arr[o + 2] = size; arr[o + 3] = alpha;
    arr[o + 4] = Math.cos(angle); arr[o + 5] = Math.sin(angle); arr[o + 6] = sx; arr[o + 7] = sy;
    arr[o + 8] = td || 0;
    const k = sk && sk !== 1 ? sk : 0;
    arr[o + 9] = k; arr[o + 10] = k ? Math.cos(sa || 0) : 0; arr[o + 11] = k ? Math.sin(sa || 0) : 0;
    arr[o + 12] = F == null ? 1 : F; arr[o + 13] = nz || 0;
    arr[o + 14] = tint ? parseInt(tint.slice(1),16) : -1;
    arr[o + 15] = calcK || 0;

    const r = size * Math.max(Math.abs(sx), Math.abs(sy), 1) * Math.max(1, k) * 0.7072 + 2;
    grow(dirty, x, y, r); grow(fl, x, y, r);
  }
  const growDab = (box, a, o) => grow(box, a[o], a[o + 1], a[o + 2] * Math.max(Math.abs(a[o + 6]), Math.abs(a[o + 7]), 1) * Math.max(1, a[o + 9]) * 0.7072 + 2);
  function add(x, y, size, alpha, angle, sx, sy, texDepth, sk, sa, F, oilColor, nz, tint, calcK) {
    if (!ready()) return;

    if (fx.oilColor !== oilColor) {
      if (n) flush();
      fx.oilColor = oilColor;
      fx.oilTint = oilColor ? parseInt(oilColor.slice(1), 16) : null;
    }
    if (n >= CAP) flush();
    put(inst, n * FLOATS, x, y, size, alpha, angle, sx, sy, texDepth, sk, sa, F, nz, tint, calcK); n++;
    if (fx.tex) { dsum += texDepth || 0; dcount++; }
  }

  function addDual(x, y, size, alpha, angle, sx, sy, calcK, sk, sa) {
    if (!ready() || !fx.dual) return;
    if (dn >= CAP) flush();
    put(dinst, dn * FLOATS, x, y, size, alpha, angle, sx, sy, 0, sk && sk !== 1 ? sk : 0, sa || 0, null, 0, null, calcK); dn++;
  }

  function setDab(U, tip, texOn, fcap) {
    gl.uniform2f(U.uRes, W, H);
    const tint = tip === tipTex ? fx.oilTint : null;
    if (tint == null) gl.uniform4f(U.uOilTint, 0, 0, 0, 0);
    else gl.uniform4f(U.uOilTint, (tint >> 16)/255, ((tint >> 8) & 255)/255, (tint & 255)/255, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tip); gl.uniform1i(U.uTip, 0);
    const xf = tip === tipTex ? tipXf : tip === dualTipTex ? dualXf : null;
    gl.uniform1i(U.uTipRaw, xf ? 1 : 0); gl.uniform1i(U.uRawQ, xf ? 1 : 0);
    if (xf) { gl.uniform4f(U.uTipM, xf.m[0], xf.m[1], xf.m[2], xf.m[3]); gl.uniform2f(U.uTipLim, xf.lim[0], xf.lim[1]); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texTex); gl.uniform1i(U.uTex, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fx.resv ? resvTex : texTex); gl.uniform1i(U.uResv, 2); gl.uniform1i(U.uResvOn, tip === tipTex ? fx.resv : 0);
    gl.uniform1i(U.uTexMode, texOn ? fx.texMode : 0); gl.uniform1f(U.uNoise, tip === tipTex && fx.noise ? 1 : 0); gl.uniform1i(U.uFcap, fcap);
    gl.uniform2fv(U.uTexO, fx.texO); gl.uniform1i(U.uTexFr, fx.texFr); gl.uniform2fv(U.uTexScale, fx.texScale); gl.uniform2f(U.uTexBC, fx.texBC[0], fx.texBC[1]); gl.uniform1f(U.uInvert, fx.invert); gl.uniform1f(U.uHK, api.HK);
  }
  function draw(arr, count, target, tip, texOn) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);


    gl.blendEquation(gl.FUNC_ADD);
    gl.useProgram(prog);
    setDab(U, tip, texOn, target === tintFbo ? 2 : target === fbo && fx.fcap ? 1 : 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, count * FLOATS);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
    gl.activeTexture(gl.TEXTURE0);
  }
  function resolve() {
    if (!isFinite(fl.x0)) return;
    const x0 = Math.max(0, Math.floor(fl.x0)), y0 = Math.max(0, Math.floor(fl.y0));
    const x1 = Math.min(W, Math.ceil(fl.x1)), y1 = Math.min(H, Math.ceil(fl.y1));
    fl.x0 = fl.y0 = Infinity; fl.x1 = fl.y1 = -Infinity;
    if (x1 <= x0 || y1 <= y0) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
    gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
    gl.disable(gl.BLEND);
    gl.useProgram(rprog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, strokeTex); gl.uniform1i(RU.uS, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fx.dual && dualTex ? dualTex : texTex); gl.uniform1i(RU.uD, 1);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, fx.fcap === 2 ? tintTex : strokeTex); gl.uniform1i(RU.uTint, 3);
    gl.uniform1i(RU.uFcap, fx.fcap); gl.uniform3f(RU.uCol, fx.col[0], fx.col[1], fx.col[2]);
    gl.uniform1i(RU.uDual, fx.dual && dualTex ? 1 : 0); gl.uniform1i(RU.uMode, fx.dualMode); gl.uniform1i(RU.uDissolve, fx.dissolve); gl.uniform1f(RU.uSeed, fx.seed); gl.uniform1f(RU.uOpA, fx.opA); gl.uniform1i(RU.uWet, fx.wet);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texTex); gl.uniform1i(RU.uTex, 2);

    if (dcount) { fx.depth = dsum / dcount; dsum = dcount = 0; }
    gl.uniform1i(RU.uTexMode, fx.texStroke ? fx.texMode : 0);
    gl.uniform2fv(RU.uTexO, fx.texO); gl.uniform1i(RU.uTexFr, fx.texFr); gl.uniform2fv(RU.uTexScale, fx.texScale); gl.uniform1f(RU.uInvert, fx.invert);
    gl.uniform1f(RU.uDepth, fx.strokeDepth); gl.uniform1f(RU.uHK, api.HK); gl.uniform2f(RU.uTexBC, fx.texBC[0], fx.texBC[1]);
    gl.bindVertexArray(qvao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0);
  }


  function copyBox(from, to, b) {
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(b[0], b[1], b[2], b[3], b[0], b[1], b[2], b[3], gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  function pair(a, b) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    [a, b].forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return f;
  }
  function sequence(arr, count, texOn) {
    const two = fx.fcap === 2;
    if (!sprog) { sprog = link(RVS, SEQ); SU = {}; for (const k of [...DU, 'uPrev', 'uPrevT', 'uDat', 'uSpan']) SU[k] = gl.getUniformLocation(sprog, k); }
    if (!keepTex) [keepTex, keepFbo] = target(W, H);
    if (two && !keepTint) [keepTint, keepTintFbo] = target(W, H);
    if (two && !seqA) { seqA = pair(strokeTex, tintTex); seqB = pair(keepTex, keepTint); }
    const P = [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_FLIP_Y_WEBGL], prev = P.map(k => gl.getParameter(k)); P.forEach(k => gl.pixelStorei(k, false));
    if (!datTex) {
      datTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, datTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1024, CAP / 256);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    }
    gl.bindTexture(gl.TEXTURE_2D, datTex); const rows = Math.ceil(count / 256);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, rows, gl.RGBA, gl.FLOAT, arr, 0); P.forEach((k, i) => gl.pixelStorei(k, prev[i]));
    gl.disable(gl.BLEND);
    for (let c0 = 0; c0 < count; c0 += SEQ_CHUNK) {
      const c1 = Math.min(count, c0 + SEQ_CHUNK), g = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (let i = c0; i < c1; i++) growDab(g, arr, i * FLOATS);
      const b = [Math.max(0, Math.floor(g.x0)), Math.max(0, Math.floor(g.y0)), Math.min(W, Math.ceil(g.x1)), Math.min(H, Math.ceil(g.y1))]; if (b[2] <= b[0] || b[3] <= b[1]) continue;
      gl.useProgram(sprog); setDab(SU, tipTex, texOn, 1);
      [['uPrev', 3], ['uPrevT', 4], ['uDat', 5]].forEach(([k, u]) => gl.uniform1i(SU[k], u)); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, datTex);
      gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(b[0], b[1], b[2] - b[0], b[3] - b[1]); gl.bindVertexArray(qvao);
      let side = 0;
      for (let i = c0; i < c1; i += SEQ_N, side ^= 1) {
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, side ? keepTex : strokeTex); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, two ? side ? keepTint : tintTex : texTex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, two ? side ? seqA : seqB : side ? fbo : keepFbo);
        gl.uniform2i(SU.uSpan, i, Math.min(c1, i + SEQ_N)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindVertexArray(null); gl.disable(gl.SCISSOR_TEST);
      if (side) { copyBox(keepFbo, fbo, b); if (two) copyBox(keepTintFbo, tintFbo, b); }
    }
    for (const u of [3, 4, 5]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.activeTexture(gl.TEXTURE0);
  }

  function flush() {
    if (!ready() || !fbo) { n = dn = 0; return; }
    if (!n && !dn) return;
    if (dn && dualFbo) { draw(dinst, dn, dualFbo, dualTipTex, false); stats.dual += dn; }

    const tx = !!fx.tex && !fx.texStroke;
    if (n && fx.fcap) sequence(inst, n, tx); else if (n) draw(inst, n, fbo, tipTex, tx);
    if (needResolve() && resFbo) resolve(); else { fl.x0 = fl.y0 = Infinity; fl.x1 = fl.y1 = -Infinity; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    stats.flushes++; stats.dabs += n;
    n = dn = 0;
  }



  function clear(keepDual) {
    if (keepDual && dn && dualFbo && ready()) draw(dinst, dn, dualFbo, dualTipTex, false);
    n = dn = 0;
    if (!ready() || !fbo) return;
    clearFbo(fbo); if (fx.fcap === 2 && tintFbo) clearFbo(tintFbo); if (dualFbo && !keepDual) clearFbo(dualFbo); if (resFbo) clearFbo(resFbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    fl.x0 = fl.y0 = Infinity; fl.x1 = fl.y1 = -Infinity;
    dirty.x0 = 0; dirty.y0 = 0; dirty.x1 = W; dirty.y1 = H;
  }


  function snapshot(r, docW, docH) {
    if (!snapCanvas || snapCanvas.width !== docW || snapCanvas.height !== docH) {
      snapCanvas = document.createElement('canvas'); snapCanvas.width = docW; snapCanvas.height = docH;
      snapCtx = snapCanvas.getContext('2d', { willReadFrequently: true });
    }
    snapCtx.clearRect(r.x, r.y, r.w, r.h);
    if (!ready() || !fbo || r.w <= 0 || r.h <= 0) return snapCanvas;
    flush();
    const px = new Uint8Array(r.w * r.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, needResolve() && resFbo ? resFbo : fbo);
    gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const img = new ImageData(r.w, r.h), d = img.data;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3]; if (!a) continue;
      if (a === 255) { d[i] = px[i]; d[i + 1] = px[i + 1]; d[i + 2] = px[i + 2]; }
      else { const k = 255 / a; d[i] = Math.min(255, px[i] * k + 0.5); d[i + 1] = Math.min(255, px[i + 1] * k + 0.5); d[i + 2] = Math.min(255, px[i + 2] * k + 0.5); }
      d[i + 3] = a;
    }
    snapCtx.putImageData(img, r.x, r.y);
    return snapCanvas;
  }

  function takeDirty() { const d = { ...dirty }; resetDirty(); return d; }

  const api = {
    HK: 12,
    TS: 1,
    TEXF, TEXM, upload, uploadRaw,
    init, begin, add, addDual, flush, clear, snapshot, takeDirty, stats,
    get texture() { return needResolve() && resTex ? resTex : strokeTex; },
    get dualOn() { return !!fx.dual; },
    get ready() { return ready(); },
    get lost() { return ok && isLost(); },
    set onRestore(f) { onRestore = f; }, get onRestore() { return onRestore; },
    set onLost(f) { onLost = f; }, get onLost() { return onLost; },
  };
  return api;
})();
