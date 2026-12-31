













const GPUView = (() => {
  let canvas = null, gl = null, ok = false, lost = false;
  let P = {};
  let docW = 0, docH = 0, viewW = 0, viewH = 0;
  let A = null, B = null, G = null, G2 = null, LV = null, FL = null, MK = null, MK2 = null, GA = null, GB = null, COMP = null, groups = null, bgClear = null;

  let RS = null, SC = null, spare = null, hiOn = false, VM = null, hiNear = false, hiAt = 0;
  let compLevels = 1, compMipsDirty = true;
  let lutTex = null, lutOf = null;
  // Canvas copies on the GPU. The key keeps its canvas alive too, so copies the last frame did not use go once they pass IDLE.
  const IDLE = 48e6; let tex = new Map(), frame = 0;
  let lastSig = '';
  const region = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  let subRectOK = true;
  let onLost = null, onRestore = null;
  const stats = { frames: 0, composed: 0, uploads: 0, uploadPx: 0, lastMs: 0 };


  const UNBOUNDED_OPS = new Set(['copy', 'source-in', 'source-out', 'destination-in', 'destination-atop']);
  function mark(c, r) {
    const e = tex.get(c);
    if (e) {
      if (!r || e.d === null) e.d = null;
      else if (!e.d) e.d = { ...r };
      else { e.d.x0 = Math.min(e.d.x0, r.x0); e.d.y0 = Math.min(e.d.y0, r.y0); e.d.x1 = Math.max(e.d.x1, r.x1); e.d.y1 = Math.max(e.d.y1, r.y1); }
    }
    grow(r || { x0: 0, y0: 0, x1: c.width, y1: c.height });
  }
  function grow(r) { region.x0 = Math.min(region.x0, r.x0); region.y0 = Math.min(region.y0, r.y0); region.x1 = Math.max(region.x1, r.x1); region.y1 = Math.max(region.y1, r.y1); }
  function rectOf(x, y, w, h) {
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    return { x0: Math.floor(x) - 1, y0: Math.floor(y) - 1, x1: Math.ceil(x + w) + 1, y1: Math.ceil(y + h) + 1 };
  }
  function patch(c) {
    if (c.__gpuPatched) return; c.__gpuPatched = true;
    const x = c.getContext('2d'); if (!x) return;
    const plain = ctx => { const t = ctx.getTransform(); return t.a === 1 && t.b === 0 && t.c === 0 && t.d === 1 && !UNBOUNDED_OPS.has(ctx.globalCompositeOperation); };
    const wrap = (name, area) => {
      const f = x[name]; if (typeof f !== 'function') return;
      x[name] = function (...a) {
        const res = f.apply(this, a);
        let r = null; try { r = area ? area(this, a) : null; } catch { r = null; }
        mark(c, r); return res;
      };
    };
    wrap('drawImage', (ctx, a) => {
      if (!plain(ctx)) return null;
      if (a.length >= 9) return rectOf(a[5], a[6], a[7], a[8]);
      if (a.length >= 5) return rectOf(a[1], a[2], a[3], a[4]);
      const s = a[0]; return rectOf(a[1], a[2], s.width || s.videoWidth || c.width, s.height || s.videoHeight || c.height);
    });
    wrap('putImageData', (ctx, a) => a.length >= 7 ? rectOf(a[1] + a[3], a[2] + a[4], a[5], a[6]) : rectOf(a[1], a[2], a[0].width, a[0].height));
    wrap('fillRect', (ctx, a) => plain(ctx) ? rectOf(a[0], a[1], a[2], a[3]) : null);
    wrap('clearRect', (ctx, a) => { const t = ctx.getTransform(); return (t.a === 1 && t.b === 0 && t.c === 0 && t.d === 1) ? rectOf(a[0], a[1], a[2], a[3]) : null; });
    for (const n of ['fill', 'stroke', 'fillText', 'strokeText']) wrap(n, null);
  }


  const VS_FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const BLEND_LIB = `
vec3 unp(vec4 c) { return c.a > 0.0 ? clamp(c.rgb / c.a, 0.0, 1.0) : vec3(0.0); }
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clipColor(vec3 c) { float l = lum(c), n = min(min(c.r, c.g), c.b), x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + (c - l) * l / max(l - n, 1e-6); if (x > 1.0) c = l + (c - l) * (1.0 - l) / max(x - l, 1e-6); return c; }
vec3 setLum(vec3 c, float l) { return clipColor(c + (l - lum(c))); }
float sat(vec3 c) { return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); }
vec3 setSat(vec3 c, float s) { float mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b); return mx > mn ? (c - mn) * s / (mx - mn) : vec3(0.0); }
float softD(float b) { return b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); }
vec3 B(int m, vec3 b, vec3 s) {
  if (m == 1) return s * b;
  if (m == 2) return b + s - b * s;
  if (m == 3) return vec3(b.r <= 0.5 ? 2.0 * s.r * b.r : 1.0 - 2.0 * (1.0 - s.r) * (1.0 - b.r),
                          b.g <= 0.5 ? 2.0 * s.g * b.g : 1.0 - 2.0 * (1.0 - s.g) * (1.0 - b.g),
                          b.b <= 0.5 ? 2.0 * s.b * b.b : 1.0 - 2.0 * (1.0 - s.b) * (1.0 - b.b));
  if (m == 4) return min(b, s);
  if (m == 5) return max(b, s);
  if (m == 6) { vec3 r; for (int i = 0; i < 3; i++) r[i] = s[i] >= 1.0 ? 1.0 : min(1.0, b[i] / (1.0 - s[i])); return r; }   
  if (m == 7) { vec3 r; for (int i = 0; i < 3; i++) r[i] = s[i] <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b[i]) / s[i]); return r; }
  if (m == 8) return vec3(s.r <= 0.5 ? 2.0 * s.r * b.r : 1.0 - 2.0 * (1.0 - s.r) * (1.0 - b.r),
                          s.g <= 0.5 ? 2.0 * s.g * b.g : 1.0 - 2.0 * (1.0 - s.g) * (1.0 - b.g),
                          s.b <= 0.5 ? 2.0 * s.b * b.b : 1.0 - 2.0 * (1.0 - s.b) * (1.0 - b.b));
  if (m == 9) { vec3 r; for (int i = 0; i < 3; i++) r[i] = s[i] <= 0.5 ? b[i] - (1.0 - 2.0 * s[i]) * b[i] * (1.0 - b[i]) : b[i] + (2.0 * s[i] - 1.0) * (softD(b[i]) - b[i]); return r; }
  if (m == 10) return abs(b - s);
  if (m == 11) return b + s - 2.0 * b * s;
  if (m == 12) return setLum(setSat(s, sat(b)), lum(b));
  if (m == 13) return setLum(setSat(b, sat(s)), lum(b));
  if (m == 14) return setLum(s, lum(b));
  if (m == 15) return setLum(b, lum(s));
  if (m == 16) return min(b + s, 1.0);                                      
  if (m == 17) return max(b + s - 1.0, 0.0);                                
  if (m == 18) return lum(s) < lum(b) ? s : b;                              
  if (m == 19) return lum(b) < lum(s) ? s : b;                              
  if (m == 20) { vec3 r; for (int i = 0; i < 3; i++) r[i] = s[i] < 0.5 ? (s[i] == 0.0 ? 0.0 : 1.0 - (1.0 - b[i]) / (2.0 * s[i])) : s[i] > 0.9999 ? 1.0 : b[i] / (2.0 * (1.0 - s[i])); return clamp(r, 0.0, 1.0); }   
  if (m == 21) return clamp(b + 2.0 * s - 1.0, 0.0, 1.0);                   
  if (m == 22) return clamp(min(2.0 * s, max(b, 2.0 * s - 1.0)), 0.0, 1.0); 
  if (m == 23) { vec3 r; for (int i = 0; i < 3; i++) r[i] = b[i] < 0.001 ? 0.0 : b[i] > 0.999 ? 1.0 : s[i] >= 1.0 - b[i] ? 1.0 : 0.0; return r; }   
  if (m == 24) return max(b - s, 0.0);                                      
  if (m == 25) { vec3 r; for (int i = 0; i < 3; i++) r[i] = s[i] > 0.0 ? min(b[i] / s[i], 1.0) : 1.0; return r; }   
  return s;
}`;

  const FS_BLEND = `#version 300 es
precision highp float;
uniform sampler2D uSrc, uDst; uniform float uOp; uniform int uMode;
out vec4 o;
${BLEND_LIB}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uSrc, p, 0) * uOp, d = texelFetch(uDst, p, 0);
  float sa = s.a, da = d.a;
  vec3 cs = unp(s), cb = unp(d);
  vec3 co = sa * (1.0 - da) * cs + sa * da * B(uMode, cb, cs) + (1.0 - sa) * da * cb;
  o = vec4(co, sa + da - sa * da);
}`;

  const FS_COPY = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform float uOp;
out vec4 o;
uniform bool uOpaqueBase;
uniform float uDens;   
void main() {
  vec4 s = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0);
  if (uOpaqueBase) s = vec4(s.a > 0.0 ? s.rgb / s.a : vec3(0.0), 1.0);
  o = s * uOp;
  if (uDens < 1.0) o = vec4(1.0 - uDens * (1.0 - s.a));
}`;

  const FS_LIVE = `#version 300 es
precision highp float;
uniform sampler2D uLayer, uStroke, uGrain, uSel;
uniform float uOp; uniform int uMode, uBlend; uniform bool uUseGrain, uUseSel, uLock; uniform vec2 uGrainSize; uniform vec4 uRect;
out vec4 o;
${BLEND_LIB}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 L = texelFetch(uLayer, p, 0), s = texelFetch(uStroke, p, 0);
  if (gl_FragCoord.x < uRect.x || gl_FragCoord.y < uRect.y || gl_FragCoord.x > uRect.z || gl_FragCoord.y > uRect.w) s = vec4(0.0);   
  if (uUseGrain) s *= texture(uGrain, gl_FragCoord.xy / uGrainSize).a;   
  if (uUseSel) s *= texelFetch(uSel, p, 0).a;                          
  s *= uOp;
  if (uMode == 2) o = L * (1.0 - s.a);
  else if (uMode == 3) {
    vec3 cs = unp(s), cb = unp(L), m = B(uBlend, cb, cs);
    if (uBlend == 24 && !uLock) o = vec4(s.rgb * (1.0 - L.a) + max(L.rgb * (1.0 - s.a), L.rgb - s.rgb), s.a + L.a - s.a * L.a);   
    else o = uLock ? vec4(L.a * mix(cb, m, s.a), L.a) : vec4(s.a * (1.0 - L.a) * cs + s.a * L.a * m + (1.0 - s.a) * L.rgb, s.a + L.a - s.a * L.a);
  }
  else if (uMode == 4) o = L + s * (1.0 - L.a);
  else if (uMode == 1) o = vec4(s.rgb * L.a + L.rgb * (1.0 - s.a), L.a);
  else o = s + L * (1.0 - s.a);
}`;

  const FS_FLOAT = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform mat3 uInv; uniform vec2 uSize;
out vec4 o;
void main() {
  vec3 r = uInv * vec3(gl_FragCoord.xy, 1.0);
  if (r.z <= 0.0) { o = vec4(0.0); return; }
  vec2 q = r.xy / r.z;
  if (q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y) { o = vec4(0.0); return; }
  o = texture(uSrc, q / uSize);
}`;

  const FS_VIEW = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform mat3 uInv; uniform vec2 uSize;
out vec4 o;
void main() {
  vec2 q = (uInv * vec3(gl_FragCoord.xy, 1.0)).xy;
  if (q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y) { o = vec4(0.0); return; }
  o = texture(uSrc, q / uSize);
}`;

  const FS_PRESENT = `#version 300 es
precision highp float;
uniform sampler2D uComp; uniform bool uHi; uniform mat3 uInv; uniform vec2 uDoc; uniform float uViewH, uScale, uSigma;
uniform vec3 uBg, uFrame; uniform bool uChecker;
uniform sampler2D uPaper; uniform bool uPaperOn; uniform float uPaperStr; uniform vec2 uPaperSize;
out vec4 o;
float F(float t) { 
  float x = t / (uSigma * 1.41421356);
  float z = abs(x), tt = 1.0 / (1.0 + 0.5 * z);
  float r = tt * exp(-z * z - 1.26551223 + tt * (1.00002368 + tt * (0.37409196 + tt * (0.09678418 + tt * (-0.18628806 + tt * (0.27886807 + tt * (-1.13520398 + tt * (1.48851587 + tt * (-0.82215223 + tt * 0.17087277)))))))));
  float erfc = x >= 0.0 ? r : 2.0 - r;
  return 0.5 * erfc;
}
void main() {
  vec2 dev = vec2(gl_FragCoord.x, uViewH - gl_FragCoord.y);
  vec2 d = (uInv * vec3(dev, 1.0)).xy;
  vec3 frame = uFrame;   
  if (d.x < 0.0 || d.y < 0.0 || d.x > uDoc.x || d.y > uDoc.y) {
    float dx = max(-d.x, d.x - uDoc.x) * uScale, dy = max(-d.y, d.y - uDoc.y) * uScale;
    
    float ax = d.x < 0.0 || d.x > uDoc.x ? F(dx) : 1.0 - F(min(d.x, uDoc.x - d.x) * uScale);
    float ay = d.y < 0.0 || d.y > uDoc.y ? F(dy) : 1.0 - F(min(d.y, uDoc.y - d.y) * uScale);
    float sh = 0.18 * ax * ay;
    o = vec4(frame * (1.0 - sh), 1.0); return;
  }
  vec3 bg = uBg;
  if (uChecker) { vec2 c = mod(floor(d / 16.0), 2.0); bg = (c.x == c.y) ? vec3(187.0) / 255.0 : vec3(221.0) / 255.0; }
  vec4 c = uHi ? texelFetch(uComp, ivec2(dev), 0) : texture(uComp, d / uDoc);
  vec3 col = c.rgb + bg * (1.0 - c.a);
  if (uPaperOn) {   
    vec4 pp = texture(uPaper, d / uPaperSize);
    float l = dot(pp.rgb + (1.0 - pp.a), vec3(0.299, 0.587, 0.114));
    col *= 1.0 - uPaperStr * (1.0 - l);
  }
  o = vec4(col, 1.0);
}`;

  function prog(fs, uniforms) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, VS_FULL)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const n of uniforms) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  }
  function setup() {
    P.adjust = prog(`#version 300 es
precision highp float;
uniform sampler2D uDst, uMask;
uniform vec2 uParams;
uniform sampler2D uLut;
uniform float uOp;
uniform bool uMasked, uCurve;
uniform float uDens;
uniform int uKind;
uniform vec3 uColorize;
out vec4 o;
vec4 cell(int i) { return texelFetch(uLut, ivec2(i, 0), 0); }
float ramp(float x) { x = x < 0.0 ? x + 1.0 : x; return clamp((x > 0.5 ? x - 2.0 / 3.0 : 1.0 / 3.0 - x) * 6.0, 0.0, 1.0); }

vec3 hueSat(vec3 c) {
  if (uKind == 4) {
    float H = uColorize.x, L = uColorize.z, k = L / 100.0, u = L > 0.0 ? 1.0 - k : 1.0 + k;
    float y = (max(c.r, max(c.g, c.b)) + min(c.r, min(c.g, c.b))) * 0.5; y = L > 0.0 ? y * u + k : y * u;
    float D = uColorize.y * 0.02 * u * (y > 0.5 ? 1.0 - y : y), h = H / 360.0;
    return clamp(vec3(y - D * 0.5) + D * vec3(clamp((H > 180.0 ? h - 2.0 / 3.0 : 1.0 / 3.0 - h) * 6.0, 0.0, 1.0), ramp(h - 1.0 / 3.0), ramp((h < 1.0 / 3.0 ? h + 2.0 / 3.0 : h - 1.0 / 3.0) - 1.0 / 3.0)), 0.0, 1.0);
  }
  float k = uParams.x / 100.0; c = k > 0.0 ? c * (1.0 - k) + k : c * (1.0 + k);
  float M = max(c.r, max(c.g, c.b)), m = min(c.r, min(c.g, c.b)), d = M - m, s = M + m, h = 0.0;
  if (d > 0.0) { h = M == c.r ? (c.g - c.b) / d : M == c.g ? 2.0 + (c.b - c.r) / d : 4.0 + (c.r - c.g) / d; h = (h < 0.0 ? h + 6.0 : h) / 6.0; }
  float n = h * 1536.0; int i = min(int(n), 1536);
  vec4 q = cell(min(int(h * 1537.0), 1536));
  float dl = q.z * d / 8192.0; d -= abs(dl); s += dl;
  float D = q.y * d / 256.0, v0 = cell(i).x, e = cell((i + 1) % 1537).x - v0;
  if (e > 18432.0) { v0 += 24576.0; e -= 24576.0; } else if (e < -18432.0) e += 24576.0;
  float H = v0 + e * (n - float(i)); if (H < 0.0) H += 24576.0; if (H > 24576.0) H -= 24576.0;
  float w = (s - D) * 0.5, z = H / 4096.0, X = D + w; vec3 r;
  if (z < 1.0) r = vec3(X, w + D * z, w); else if (z < 2.0) r = vec3(w + D * (2.0 - z), X, w);
  else if (z < 3.0) r = vec3(w, X, w + D * (z - 2.0)); else if (z < 4.0) r = vec3(w, w + D * (4.0 - z), X);
  else if (z < 5.0) r = vec3(w + D * (z - 4.0), w, X); else r = vec3(X, w, w + D * (6.0 - z));
  return clamp(r, 0.0, 1.0);
}
float balance(float x, int c) { float i = clamp(x, 0.0, 1.0) * 255.0, k = min(floor(i), 254.0); return mix(cell(int(k))[c], cell(int(k) + 1)[c], i - k); }
float curve(float x) { float i = clamp(x, 0.0, 1.0) * 255.0, k = min(floor(i), 254.0); return mix(texelFetch(uLut, ivec2(int(k), 0), 0).r, texelFetch(uLut, ivec2(int(k) + 1, 0), 0).r, i - k); }
void main() {
  ivec2 xy = ivec2(gl_FragCoord.xy);
  vec4 d = texelFetch(uDst, xy, 0);
  float t = uOp * (uMasked ? 1.0 - uDens * (1.0 - texelFetch(uMask, xy, 0).a) : 1.0);
  vec3 v = clamp(d.rgb * uParams.x + d.a * uParams.y, 0.0, d.a);
  if (uCurve && d.a > 0.0) { vec3 c = d.rgb / d.a; v = vec3(curve(c.r), curve(c.g), curve(c.b)) * d.a; }
  if (uKind > 1) { v = d.rgb; if (d.a > 0.0) { vec3 c = clamp(d.rgb / d.a, 0.0, 1.0); v = (uKind == 3 ? vec3(balance(c.r, 0), balance(c.g, 1), balance(c.b, 2)) : hueSat(c)) * d.a; } }
  o = vec4(mix(d.rgb, v, t), d.a);
}`, ['uKind', 'uColorize', 'uDst', 'uMask', 'uParams', 'uLut', 'uCurve', 'uOp', 'uMasked', 'uDens']);
    P.solid = prog(`#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 o;
void main() { o = uColor; }`, ['uColor']);
    P.blend = prog(FS_BLEND, ['uSrc', 'uDst', 'uOp', 'uMode']);
    P.copy = prog(FS_COPY, ['uSrc', 'uOp', 'uOpaqueBase', 'uDens']);
    P.live = prog(FS_LIVE, ['uLayer', 'uStroke', 'uGrain', 'uSel', 'uOp', 'uMode', 'uBlend', 'uLock', 'uUseGrain', 'uUseSel', 'uGrainSize', 'uRect']);
    P.float = prog(FS_FLOAT, ['uSrc', 'uInv', 'uSize']);
    P.view = prog(FS_VIEW, ['uSrc', 'uInv', 'uSize']);
    P.present = prog(FS_PRESENT, ['uComp', 'uHi', 'uInv', 'uDoc', 'uViewH', 'uScale', 'uSigma', 'uBg', 'uFrame', 'uChecker', 'uPaper', 'uPaperOn', 'uPaperStr', 'uPaperSize']);
    P.vao = gl.createVertexArray();
    lutTex = lutOf = null; tex = new Map(); A = B = G = G2 = LV = FL = MK = MK2 = GA = GB = RS = COMP = null; spare = SC = null; hiOn = false; docW = docH = 0; lastSig = '';
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    subRectOK = testSubRect();
    if (!GLStroke.init(gl, () => lost || gl.isContextLost())) throw new Error('획 엔진 초기화 실패');
    if (typeof Mixer !== 'undefined') Mixer.init(gl);
    if (typeof Oil !== 'undefined') Oil.init(gl);
    if (typeof Ribbon !== 'undefined') Ribbon.init(gl, { lib: BLEND_LIB, modes: MODES });
    if (typeof LiveWC !== 'undefined') LiveWC.init(gl);
  }

  function testSubRect() {
    try {
      const c = document.createElement('canvas'); c.width = 4; c.height = 4;
      const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 4, 4); x.fillStyle = '#f00'; x.fillRect(2, 1, 1, 1);
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 4, 4);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 2); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
      resetUnpack();
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t);
      return px[0] > 200 && px[1] < 50;
    } catch { resetUnpack(); return false; }
  }
  function resetUnpack() { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); }

  function init(viewCanvas) {
    if (ok) return true;
    try {
      canvas = document.createElement('canvas'); canvas.id = 'glview';
      canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none;';
      gl = canvas.getContext('webgl2', { alpha: false, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) { canvas = null; return false; }
      viewCanvas.parentNode.insertBefore(canvas, viewCanvas);
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (onLost) try { onLost(); } catch (err) { console.error(err); } });
      canvas.addEventListener('webglcontextrestored', () => {
        try { setup(); lost = false; ok = true; if (onRestore) onRestore(); }
        catch (err) { console.error('GPU 화면 복구 실패 — Canvas2D로 그려요', err); ok = false; canvas.style.display = 'none'; if (onRestore) onRestore(); }
      });
      setup(); ok = true;
    } catch (err) {
      console.error('GPU 화면 합성을 켜지 못했어요', err);
      ok = false; if (canvas) canvas.remove(); canvas = null;
    }
    return ok;
  }


  function makeTarget(w, h, levels = 1) {
    gl.activeTexture(gl.TEXTURE7);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const sc = gl.isEnabled(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
    if (sc) gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, f };
  }
  function freeTarget(T) { if (T) { gl.deleteTexture(T.t); gl.deleteFramebuffer(T.f); } }

  function swap() {
    const o = { A, B, G, G2, LV, FL, MK, MK2, GA, GB, RS, COMP, docW, docH, SC }, n = spare || { A: null, B: null, G: null, G2: null, LV: null, FL: null, MK: null, MK2: null, GA: null, GB: null, RS: null, COMP: null, docW: 0, docH: 0, SC: null };
    spare = o; ({ A, B, G, G2, LV, FL, MK, MK2, GA, GB, RS, COMP, docW, docH, SC } = n); if (SC) gl.scissor(...SC);
  }
  function dropHi() { if (!spare) return; for (const k of ['A', 'B', 'G', 'G2', 'LV', 'FL', 'MK', 'MK2', 'GA', 'GB', 'RS', 'COMP']) freeTarget(spare[k]); spare = null; }

  function resolve(s, name) {
    if (s.hi) return texOf(s.hi);
    const T = lazy(name); swap(); const t = sourceTex(s), w = docW, h = docH; swap();
    target(T); gl.disable(gl.BLEND); gl.useProgram(P.view.p); bindTex(0, t, P.view.u.uSrc); const f = hiNear ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.uniformMatrix3fv(P.view.u.uInv, false, VM); gl.uniform2f(P.view.u.uSize, w, h); draw();
    return T.t;
  }
  const src = (s, name) => hiOn ? resolve(s, name) : sourceTex(s);
  function ensureDoc(w, h, one) {
    if (w === docW && h === docH && A) return;
    for (const T of [A, B, G, G2, LV, FL, MK, MK2, GA, GB, RS, COMP]) freeTarget(T);
    G = G2 = LV = FL = MK = MK2 = GA = GB = RS = null;
    docW = w; docH = h;
    A = makeTarget(w, h); B = makeTarget(w, h);
    compLevels = one ? 1 : Math.floor(Math.log2(Math.max(w, h))) + 1;
    COMP = makeTarget(w, h, compLevels); compMipsDirty = true;
    lastSig = '';
  }
  const lazy = name => { if (name === 'G') return G ||= makeTarget(docW, docH); if (name === 'G2') return G2 ||= makeTarget(docW, docH);
    if (name === 'LV') return LV ||= makeTarget(docW, docH); if (name === 'MK') return MK ||= makeTarget(docW, docH);
    if (name === 'MK2') return MK2 ||= makeTarget(docW, docH); if (name === 'GA') return GA ||= makeTarget(docW, docH);
    if (name === 'GB') return GB ||= makeTarget(docW, docH); if (name === 'RS') return RS ||= makeTarget(docW, docH); return FL ||= makeTarget(docW, docH); };


  function texOf(c, filter) {
    patch(c);
    gl.activeTexture(gl.TEXTURE7);
    let e = tex.get(c);
    if (!e || e.w !== c.width || e.h !== c.height) {
      if (e) gl.deleteTexture(e.t);
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      const levels = c.__gpuMips ? Math.floor(Math.log2(Math.max(c.width, c.height))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, c.width, c.height);
      e = { t, w: c.width, h: c.height, d: null, mips: levels > 1 }; tex.set(c, e);
    }
    e.f = frame;
    gl.bindTexture(gl.TEXTURE_2D, e.t);
    const f = filter || gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, e.mips && f === gl.LINEAR ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    const wrap = filter === gl.LINEAR && c.__gpuRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (e.d === undefined) return e.t;
    let x0 = 0, y0 = 0, x1 = e.w, y1 = e.h;
    if (e.d) { x0 = Math.max(0, e.d.x0); y0 = Math.max(0, e.d.y0); x1 = Math.min(e.w, e.d.x1); y1 = Math.min(e.h, e.d.y1); }
    e.d = undefined;
    if (x1 <= x0 || y1 <= y0) return e.t;
    const full = !subRectOK || (x1 - x0) * (y1 - y0) > e.w * e.h * 0.6;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (full) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, e.w, e.h, gl.RGBA, gl.UNSIGNED_BYTE, c);
    else {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, e.w);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, c);
      resetUnpack();
    }
    if (e.mips) gl.generateMipmap(gl.TEXTURE_2D);
    stats.uploads++; stats.uploadPx += full ? e.w * e.h : (x1 - x0) * (y1 - y0);
    return e.t;
  }
  const texBytes = e => e.w * e.h * (e.mips ? 16 / 3 : 4);
  function trim(limit = IDLE) {
    let sum = 0; const old = []; for (const [c, e] of tex) if (e.f !== frame) { sum += texBytes(e); old.push([c, e]); }
    if (sum <= limit) return;
    old.sort((a, b) => a[1].f - b[1].f);
    for (const [c, e] of old) { if (sum <= limit) break; gl.deleteTexture(e.t); tex.delete(c); sum -= texBytes(e); }
  }
  function forget(c) { const e = tex.get(c); if (e) { gl.deleteTexture(e.t); tex.delete(c); } }


  function target(T) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, docW, docH); }
  function bindTex(unit, t, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }
  function draw() { gl.bindVertexArray(P.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function copyTo(T, srcTex, op, hw, opaqueBase = false, dens = 1) {
    target(T); gl.useProgram(P.copy.p); bindTex(0, srcTex, P.copy.u.uSrc); gl.uniform1f(P.copy.u.uOp, op);
    gl.uniform1i(P.copy.u.uOpaqueBase, opaqueBase ? 1 : 0); gl.uniform1f(P.copy.u.uDens, dens);
    if (hw) { gl.enable(gl.BLEND); gl.blendFuncSeparate(hw[0], hw[1], hw[2], hw[3]); } else gl.disable(gl.BLEND);
    draw(); gl.disable(gl.BLEND);
  }
  const MODES = { 'source-over': 0, multiply: 1, screen: 2, overlay: 3, darken: 4, lighten: 5, 'color-dodge': 6, 'color-burn': 7,
    'hard-light': 8, 'soft-light': 9, difference: 10, exclusion: 11, hue: 12, saturation: 13, color: 14, luminosity: 15, lighter: 16,
    'linear-burn': 17, 'darker-color': 18, 'lighter-color': 19, 'vivid-light': 20, 'linear-light': 21, 'pin-light': 22, 'hard-mix': 23, subtract: 24, divide: 25 };

  function blendInto(cur, other, srcTex, mode, op) {
    const m = MODES[mode] ?? 0;
    if (m === 0) { copyTo(cur, srcTex, op, [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA]); return [cur, other]; }
    target(other); gl.disable(gl.BLEND); gl.useProgram(P.blend.p);
    bindTex(0, srcTex, P.blend.u.uSrc); bindTex(1, cur.t, P.blend.u.uDst);
    gl.uniform1f(P.blend.u.uOp, op); gl.uniform1i(P.blend.u.uMode, m);
    draw();
    return [other, cur];
  }

  function adjustInto(cur, other, s, opacity) {
    if (!s.adjust || s.adjust.idle) return [cur, other];
    const mask = s.mask && src(s.mask, 'RS'), u = P.adjust.u;
    target(other); gl.disable(gl.BLEND); gl.useProgram(P.adjust.p);
    bindTex(0, cur.t, u.uDst); bindTex(1, mask || cur.t, u.uMask);
    gl.uniform1i(u.uMasked, mask ? 1 : 0); gl.uniform1f(u.uDens, s.maskD ?? 1);
    const lut = s.adjust.lut, kind = s.adjust.kind || 1;
    gl.uniform1i(u.uKind, kind); gl.uniform3f(u.uColorize, ...(s.adjust.colorize || [0, 0, 0]));
    if (lut && lutOf !== lut) {
      gl.activeTexture(gl.TEXTURE2); if (!lutTex) lutTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      if (kind > 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, s.adjust.width, 1, 0, gl.RGBA, gl.FLOAT, lut);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 256, 1, 0, gl.RED, gl.FLOAT, lut);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); lutOf = lut;
    }
    bindTex(2, lut ? lutTex : cur.t, u.uLut); gl.uniform1i(u.uCurve, lut && kind === 1 ? 1 : 0);
    gl.uniform2f(u.uParams, ...(kind === 2 ? [s.adjust.light, 0] : lut || kind > 1 ? [1, 0] : s.adjust)); gl.uniform1f(u.uOp, opacity);
    draw();
    return [other, cur];
  }
  function sourceTex(s) {
    if (s.kind === 'canvas') return texOf(s.canvas);
    if (s.kind === 'tex') return s.tex;
    if (s.kind === 'live') {
      const T = lazy('LV'); target(T); gl.disable(gl.BLEND); gl.useProgram(P.live.p); const u = P.live.u;
      bindTex(0, texOf(s.layer), u.uLayer);
      bindTex(1, s.strokeTex || texOf(s.strokeCanvas), u.uStroke);
      gl.uniform1f(u.uOp, s.op); gl.uniform1i(u.uMode, s.mode); gl.uniform1i(u.uBlend, MODES[s.blend] ?? 0); gl.uniform1i(u.uLock, s.lock ? 1 : 0);
      const R = s.rect || { x: 0, y: 0, w: docW, h: docH }; gl.uniform4f(u.uRect, R.x, R.y, R.x + R.w, R.y + R.h);
      gl.uniform1i(u.uUseGrain, s.grain ? 1 : 0); gl.uniform1i(u.uUseSel, s.sel ? 1 : 0);
      if (s.grain) { s.grain.canvas.__gpuRepeat = true; bindTex(2, texOf(s.grain.canvas, gl.LINEAR), u.uGrain); gl.uniform2f(u.uGrainSize, s.grain.canvas.width * s.grain.scale, s.grain.canvas.height * s.grain.scale); }
      else bindTex(2, A.t, u.uGrain);
      bindTex(3, s.sel ? texOf(s.sel) : A.t, u.uSel);
      draw();
      return T.t;
    }
    if (s.kind === 'float') {
      const T = lazy('FL');
      copyTo(T, texOf(s.layer), 1, null);
      target(T); gl.useProgram(P.float.p);
      bindTex(0, texOf(s.canvas, gl.LINEAR), P.float.u.uSrc);
      if (s.inv) gl.uniformMatrix3fv(P.float.u.uInv, false, s.inv);
      else { const m = new DOMMatrix(s.m).inverse(); gl.uniformMatrix3fv(P.float.u.uInv, false, [m.a, m.b, 0, m.c, m.d, 0, m.e, m.f, 1]); }
      gl.uniform2f(P.float.u.uSize, s.canvas.width, s.canvas.height);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      draw(); gl.disable(gl.BLEND);
      return T.t;
    }
    return A.t;
  }



  function masked(s, name) {
    const t = src(s, name);
    if (!s.mask && !s.overlay) return t;
    const T = lazy(name); if (t !== T.t) copyTo(T, t, 1, null);
    if (s.mask) {
      const mt = src(s.mask, 'RS');
      copyTo(T, mt, 1, [gl.ZERO, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA], false, s.maskD ?? 1);
    }
    if (s.overlay) {
      const [r, g, b, a] = s.overlay;
      target(T); gl.useProgram(P.solid.p); gl.uniform4f(P.solid.u.uColor, r * a, g * a, b * a, a);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      draw(); gl.disable(gl.BLEND);
    }
    return T.t;
  }

  function composeLayers(layers, srcOf, accA = A, accB = B, inGroup = false) {
    let cur = accA, other = accB;

    const bg = !inGroup && bgClear;
    target(cur); if (bg) gl.clearColor(bg[0], bg[1], bg[2], 1); else gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const Gp = !inGroup && L.gid && groups && groups[L.gid];
      if (Gp && !(Gp.visible !== false && Gp.blend === 'passthrough' && (Gp.opacity ?? 1) === 1)) {
        let k = i + 1; while (k < layers.length && layers[k].gid === L.gid) k++;
        if (Gp.visible !== false && (Gp.opacity ?? 1) > 0) {
          const res = composeLayers(layers.slice(i, k), srcOf, lazy('GA'), lazy('GB'), true);
          [cur, other] = blendInto(cur, other, res.t, Gp.blend === 'passthrough' ? 'source-over' : Gp.blend || 'source-over', Gp.opacity ?? 1);
        }
        i = k - 1; continue;
      }
      let j = i + 1; while (!L.adjustment && j < layers.length && layers[j].clip && (layers[j].gid ?? null) === (L.gid ?? null)) j++;
      const clips = layers.slice(i + 1, j).filter(c => c.visible && c.opacity > 0);
      const next = j - 1;
      if (!L.visible || L.opacity <= 0) { i = next; continue; }
      if (L.adjustment) {
        [cur, other] = adjustInto(cur, other, srcOf(L), L.opacity);
        i = next; continue;
      }
      const baseTex = masked(srcOf(L), 'MK');
      if (!clips.length) { [cur, other] = blendInto(cur, other, baseTex, L.blend, L.opacity); i = next; continue; }

      let g = lazy('G'), g2 = lazy('G2');
      const special = clips.some(c => (MODES[c.blend] ?? 0) !== 0);
      copyTo(g, baseTex, 1, null, special);
      for (const c of clips) {

        if (c.adjustment) { [g, g2] = adjustInto(g, g2, srcOf(c), c.opacity); continue; }
        const ct = masked(srcOf(c), 'MK2');
        if ((MODES[c.blend] ?? 0) === 0) copyTo(g, ct, c.opacity, [gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE]);
        else [g, g2] = blendInto(g, g2, ct, c.blend, c.opacity);
      }
      if (special) copyTo(g, baseTex, 1, [gl.ZERO, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA]);
      [cur, other] = blendInto(cur, other, g.t, L.blend, L.opacity);
      if (g !== G) { const t = G; G = g; G2 = t; }
      i = next;
    }
    return cur;
  }



  function viewFilter(s, w, h) {
    let n = 1; for (let a = w, b = h; a > 1 && b > 1 && a * b > 589824; n++) { a = Math.max(1, Math.round(a / 2)); b = Math.max(1, Math.round(b / 2)); }
    const level = Math.max(0, Math.min(n - 1, Math.floor(Math.log2(1 / s) + 0.5))), r = 2 ** level * s;
    return { level: Math.min(r < 0.5 ? level + 1 : level, Math.floor(Math.log2(Math.max(w, h)))), near: r >= 2 };
  }




  function render(o) {
    if (!ok || lost) return false;
    const t0 = performance.now();
    const { doc } = o; frame++;
    if (canvas.width !== o.viewW || canvas.height !== o.viewH) { canvas.width = o.viewW; canvas.height = o.viewH; }
    viewW = o.viewW; viewH = o.viewH; groups = o.groups || null; bgClear = o.checker ? null : o.bg;
    ensureDoc(doc.w, doc.h);
    if (o.sig !== lastSig) { lastSig = o.sig; grow({ x0: 0, y0: 0, x1: docW, y1: docH }); }
    if (o.extraDirty) grow(o.extraDirty);

    const up = s => { if (s.kind === 'canvas') texOf(s.canvas); else if (s.layer) texOf(s.layer); };
    for (const L of o.layers) { const s = o.srcOf(L); up(s); if (s.mask) up(s.mask); }
    if (o.maskView) up(o.maskView);
    let x0 = Math.max(0, Math.floor(region.x0)), y0 = Math.max(0, Math.floor(region.y0));
    let x1 = Math.min(docW, Math.ceil(region.x1)), y1 = Math.min(docH, Math.ceil(region.y1));
    region.x0 = region.y0 = Infinity; region.x1 = region.y1 = -Infinity;
    const hi = !!o.hi, inv = new DOMMatrix(o.M).inverse(); VM = [inv.a, inv.b, 0, inv.c, inv.d, 0, inv.e, inv.f, 1]; hiNear = o.devScale >= 2;
    if (hi) {
      hiAt = t0; hiOn = true;
      if (x1 > x0 && y1 > y0) {
        const D = [Math.max(0, x0 - 2), Math.max(0, y0 - 2), Math.min(docW, x1 + 2), Math.min(docH, y1 + 2)], M = o.M, X = [], Y = []; SC = [D[0], D[1], D[2] - D[0], D[3] - D[1]];
        for (const [x, y] of [[D[0], D[1]], [D[2], D[1]], [D[2], D[3]], [D[0], D[3]]]) { X.push(M[0] * x + M[2] * y + M[4]); Y.push(M[1] * x + M[3] * y + M[5]); }
        x0 = Math.max(0, Math.floor(Math.min(...X))); y0 = Math.max(0, Math.floor(Math.min(...Y))); x1 = Math.min(viewW, Math.ceil(Math.max(...X))); y1 = Math.min(viewH, Math.ceil(Math.max(...Y)));
      }
      swap(); SC = null; ensureDoc(viewW, viewH, true); lastSig = o.sig;
    } else if (spare && t0 - hiAt > 10000) dropHi();
    if (x1 > x0 && y1 > y0) {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(...(SC = [x0, y0, x1 - x0, y1 - y0]));
      const res = composeLayers(o.layers, o.srcOf);
      copyTo(COMP, res.t, 1, null);
      if (o.maskView) {
        const T = lazy('MK'), mt = src(o.maskView, 'RS');
        target(T); gl.clearColor(.5, 0, 0, .5); gl.clear(gl.COLOR_BUFFER_BIT);
        copyTo(T, mt, 1, [gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA]);
        copyTo(COMP, T.t, o.maskD ?? 1, [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA]);
      }
      gl.disable(gl.SCISSOR_TEST);
      compMipsDirty = true; stats.composed++;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, viewW, viewH); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(P.present.p); const u = P.present.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, COMP.t); gl.uniform1i(u.uComp, 0);


    const v = hi ? { level: 0, near: true } : viewFilter(o.devScale, docW, docH);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 1000);
    if (v.level && compMipsDirty) { gl.generateMipmap(gl.TEXTURE_2D); compMipsDirty = false; }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, v.level); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, v.level);
    const F = v.near ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, F);
    gl.uniformMatrix3fv(u.uInv, false, VM); gl.uniform1i(u.uHi, hi ? 1 : 0);
    gl.uniform2f(u.uDoc, doc.w, doc.h); gl.uniform1f(u.uViewH, viewH); gl.uniform1f(u.uScale, o.devScale); gl.uniform1f(u.uSigma, o.shadowSigma);
    gl.uniform3f(u.uBg, o.bg[0], o.bg[1], o.bg[2]); { const f = (typeof Look !== 'undefined' && Look.dark ? 37 : 225) / 255; gl.uniform3f(u.uFrame, f, f, f); } gl.uniform1i(u.uChecker, o.checker ? 1 : 0);
    if (o.paper) { const pt = texOf(o.paper.canvas, gl.LINEAR); bindTex(1, pt, u.uPaper); gl.uniform1i(u.uPaperOn, 1); gl.uniform1f(u.uPaperStr, o.paper.strength);
      gl.uniform2f(u.uPaperSize, o.paper.canvas.width * o.paper.scale, o.paper.canvas.height * o.paper.scale); }
    else { bindTex(1, COMP.t, u.uPaper); gl.uniform1i(u.uPaperOn, 0); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, COMP.t);
    draw();
    if (v.level) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    SC = null; if (hi) { swap(); SC = null; hiOn = false; }
    trim(); stats.frames++; stats.lastMs = performance.now() - t0;
    return true;
  }

  return {
    init, render, forget, stats, viewFilter,
    // Another drawing is opened: nothing of the last one is needed.
    clear() { if (ok && !lost) { frame++; trim(0); } },

    touch(c, r) { c.__gpuPatched = true; const e = tex.get(c); if (!e || e.d === null) return; if (!r) e.d = null; else e.d = e.d ? { x0: Math.min(e.d.x0, r.x0), y0: Math.min(e.d.y0, r.y0), x1: Math.max(e.d.x1, r.x1), y1: Math.max(e.d.y1, r.y1) } : { ...r }; },
    get ready() { return ok && !lost; },
    get gl() { return gl; },
    get subRectOK() { return subRectOK; },
    set onLost(f) { onLost = f; }, set onRestore(f) { onRestore = f; },
    simulateLoss(ms = 300) { const ext = gl && gl.getExtension('WEBGL_lose_context'); if (!ext) return false; ext.loseContext(); setTimeout(() => ext.restoreContext(), ms); return true; },
    invalidate() { lastSig = ''; },

    // First pixel of a canvas as [r, g, b, a], or null when the GPU cannot read it.
    pixel(c) {
      let t = null, f = null;
      try {
        gl.activeTexture(gl.TEXTURE7); t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
        f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
        const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
      } catch (err) { console.error('GPU 화소 읽기', err); return null; }
      finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (f) gl.deleteFramebuffer(f); if (t) gl.deleteTexture(t); }
    },

    readComp(x, y, w, h) { const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, COMP.f); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return px; },
  };
})();
