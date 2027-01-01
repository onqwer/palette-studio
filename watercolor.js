

const WC_BASE = { type: 0, stamp: null, pAlpha: [0.95, 0.4], pRadius: [0.7, 1], remapMin: 0, spaceX: 50, spaceT: 0.558, jitR: 0, jitA: 0, scatX: 0, scatY: 0,
  edgeF: 0.5, edgeW: 5, water: 0.2, waterRange: 0.5, scatCanvas: 0.3, actCanvas: 0.3, dry: 0.01, dryRand: 0,
  // Mirrored copies flip the tip, its angle offsets and side scatter, so each copy is a true mirror image. 0 keeps the old rotate-only copies.
  mirror: 1 };

const WC_SPECS = {
  basic: { ...WC_BASE, pRadius: [0.5, 1], spaceX: 0.01, spaceT: 0.5 },
  soft: { ...WC_BASE, type: 1, stamp: 'WASH_SOFT', pAlpha: [0.95, 1], remapMin: 0.04, spaceX: 0.08, jitR: 0.13, jitA: 0.2778, edgeF: 0.55, edgeW: 5.397, actCanvas: 0.402, dry: 1.468, dryRand: 0.074 },
  flat: { ...WC_BASE, type: 1, stamp: 'WASH_FLAT', remapMin: 0.03, spaceX: 0.08, edgeF: 0.527, water: 0.201, scatCanvas: 0.301, actCanvas: 0.35 },
  round: { ...WC_BASE, type: 1, stamp: 'ROUND_DETAIL', pAlpha: [0.95, 0.049], pRadius: [1, 1], remapMin: 0.01, spaceX: 0.08, jitR: 0.04, water: 0.181, scatCanvas: 0.201, actCanvas: 0.45 },
  splatter: { ...WC_BASE, type: 1, stamp: 'WET_SPLATTER', pAlpha: [0.949, 0.3], pRadius: [0.966, 1], remapMin: 0.05, spaceX: 0.36, jitR: 1, jitA: 0.8333, scatX: 0.25, scatY: 0.05, edgeF: 0.54, edgeW: 5.385, water: 0.199, scatCanvas: 0.265 },
};

const WCGen = (() => {
  const c1 = v => Math.max(0, Math.min(1, v)), lerp = (a, b, k) => a + (b - a) * k;

  function fit(L) {
    const n = L.length; if (n < 2) return L.slice();
    const f = L[0], e = L[n - 1], c = f.c, d = e.c, g = [c[0], c[1], c[0] + (c[2] - c[0]) * n, c[1] + (c[3] - c[1]) * n, d[6] + (d[4] - d[6]) * n, d[7] + (d[5] - d[7]) * n, d[6], d[7]]; let at = -1, top = 1;
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t], q = L[i], x = k => w[0] * g[k] + w[1] * g[2 + k] + w[2] * g[4 + k] + w[3] * g[6 + k], a = k => Math.abs(lerp(f.a[k], e.b[k], t) - q.a[k]);
      const m = Math.max(Math.abs(x(0) - q.c[0]), Math.abs(x(1) - q.c[1]), a(0), a(1) * 0.1, a(3)); if (m > top) { top = m; at = i; }
    }
    return at < 0 ? [{ c: g, a: f.a, b: e.b }] : [...fit(L.slice(0, at)), ...fit(L.slice(at))];
  }

  function cut(q) {
    const c = q.c, n = Math.max(1, Math.ceil(Math.hypot(c[6] - c[0], c[7] - c[1]) / 200)), out = []; let r = c, a = q.a;
    for (let i = n; i > 1; i--) { const k = 1 / i, m = (i, j) => [lerp(r[i], r[j], k), lerp(r[i + 1], r[j + 1], k)], mm = (p, s) => [lerp(p[0], s[0], k), lerp(p[1], s[1], k)], A = m(0, 2), B = m(2, 4), C = m(4, 6), D = mm(A, B), E = mm(B, C), F = mm(D, E), b = a.map((v, j) => lerp(v, q.b[j], k)); out.push({ c: [r[0], r[1], ...A, ...D, ...F], a, b }); r = [...F, ...E, ...C, r[6], r[7]]; a = b; }
    out.push({ c: r, a, b: q.b }); return out;
  }
  const count = (c, tol) => Math.max(1, Math.min(512, Math.ceil(Math.sqrt(0.75 * Math.max(Math.hypot(c[0] - 2 * c[2] + c[4], c[1] - 2 * c[3] + c[5]), Math.hypot(c[2] - 2 * c[4] + c[6], c[3] - 2 * c[5] + c[7])) / tol))));
  const at = (c, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t; return [a * c[0] + b * c[2] + d * c[4] + e * c[6], a * c[1] + b * c[3] + d * c[5] + e * c[7]]; };
  const ctl = (c, k) => [6 * c[k] - 7 * c[2 + k] + 2 * c[4 + k], 2 * c[2 + k] - c[4 + k], 2 * c[4 + k] - c[2 + k], 2 * c[2 + k] - 7 * c[4 + k] + 6 * c[6 + k]], ext = (a, b) => [2 * a - b, a, b, 2 * b - a];

  const heads = (q, s, n, p, az) => {
    if (s.head === 'pressure') return p.map(v => 2 * Math.PI * v); if (s.head === 'fade') return Array(4).fill(Math.PI * Math.min(1, 24 / n)); if (s.head !== 'dir') return az;
    const c = q.c, V = i => { const a = c[2 + i] - c[i], b = c[4 + i] - c[2 + i], d = c[6 + i] - c[4 + i], h = [a, 0, (a + 2 * b) / 3, 0, (b + 2 * d) / 3, 0, d]; return ctl(h, 0); }, x = V(0), y = V(1); return x.map((v, i) => Math.atan2(y[i], v));
  };

  // mir: the copy's turn t when this copy is a mirror image, else null. Its azimuth and path already arrive mirrored (t - az).
  function dabs(q, s, st, head, mir = null) {
    const X = ctl(q.c, 0), Y = ctl(q.c, 1), z = ext(q.a[0] / 2, q.b[0] / 2), p = ext(q.a[1], q.b[1]), T = ext(q.a[2] / 60, q.b[2] / 60), z0 = heads(q, s, st.n || 0, p, ext(q.a[3], q.b[3])), z4 = mir != null && (s.head === 'pressure' || s.head === 'fade') ? z0.map(v => mir - v) : z0; if (head) { X[0] = X[1]; Y[0] = Y[1]; st.d = st.t = 0; }
    const j = () => { st.seed = st.seed * 48271 % 2147483647; return (st.seed - 1) * 2 / 2147483648 - 1; }, S = (z[1] + z[2]) / 2, gap = Math.max(1, S * s.spaceX), spT = s.spaceT, dt = T[2] - T[1], d = Math.hypot(X[2] - X[1], Y[2] - Y[1]);
    let nt = Math.min(1024, Math.floor((dt - st.t) / spT) + 1), nd = Math.min(1024, Math.floor((d - st.d) / gap) + 1), n = 0, u0 = 0, du = 0;
    if (nt < 1 && nd < 1) { st.t -= dt; st.d -= d; }
    else if (nd < nt) { n = nt; const l = st.t + (n - 1) * spT; u0 = dt ? st.t / dt : 0; du = dt ? spT / dt : spT; st.t = spT - (dt - l); st.d = gap - d * (1 - (dt ? l / dt : 0)); }
    else { n = nd; const l = st.d + (n - 1) * gap; u0 = d ? st.d / d : 0; du = d ? gap / d : gap; st.d = gap - (d - l); st.t = spT - dt * (1 - (d ? l / d : 0)); }
    const turn = s.angle || 0, A = mir == null ? z4.map(v => v + turn + j() * s.jitA) : z4.map(v => v - turn - j() * s.jitA), sn = A.map(Math.sin), cs = A.map(Math.cos), P = p.map(v => Math.max(s.remapMin, c1(v))), out = []; j();
    for (let i = 0; i < n; i++) {
      const u = u0 + i * du, v = 1 - u, w0 = v * v * v / 6, w1 = (3 * u * u * u - 6 * u * u + 4) / 6, w2 = (3 * u * u - 3 * u * u * u + 3 * u + 1) / 6, w3 = u * u * u / 6, W = a => w0 * a[0] + w1 * a[1] + w2 * a[2] + w3 * a[3], G = a => -v * v / 2 * a[0] + (9 * u * u - 12 * u) / 6 * a[1] + (3 + 6 * u - 9 * u * u) / 6 * a[2] + u * u / 2 * a[3];
      let gx = G(X), gy = G(Y); const h = Math.hypot(gx, gy); if (h > 0) { gx /= h; gy /= h; } else { gx = 1; gy = 0; }
      const f = j() * S * s.scatX, e0 = j() * s.scatY * S, e = mir == null ? e0 : -e0; j(); const m = 1 - j() * s.jitR; out.push([W(X) + f * gx - e * gy, W(Y) + f * gy + e * gx, W(z) * (m < 0 ? 0.01 : m), W(P), Math.atan2(W(sn), W(cs)), W(T)]); j(); j(); j(); j();
    }
    return out;
  }

  const tap = (x, y) => { const k = v => [x + v, y + v]; return { c: [...k(-2), ...k(-2 / 3), ...k(2 / 3), ...k(2)] }; };
  return { fit, cut, ctl, count, at, dabs, tap };
})();

const wcSetOf = id => { const s = WC_SPECS[id] || WC_SPECS.basic; return { space: s.spaceX, scat: (s.scatY || 0) * 2, jr: s.jitR || 0, ja: s.jitA || 0, head: 'azTilt' }; };
const WC_MEDIUM_DEFAULTS = { transparency:0, drying:50, viscosity:50, sediment:0, backrun:0 };
function wcMediumParams(values) {
  const level = key => Number.isFinite(values?.[key]) ? Math.max(0,Math.min(100,values[key]))/100 : WC_MEDIUM_DEFAULTS[key]/100;
  // Artistic response curves. Midpoints preserve the 180-tick lifetime and unit mobility.
  const speed = 2 ** (2*level('drying')-1);
  return { seconds: Math.round(180/speed)/60, speed, mobility:2 ** (3-6*level('viscosity')),
    transparency:level('transparency'), sediment:level('sediment'), backrun:level('backrun') };
}

const LiveWC = (() => {
  const TILE = 256, OVER = 16, DEPOSIT = 1.5, FEATHER = 2.5, MAX_STEPS = 3, MAX_TICKS = 8, SAVE_LIMIT = 48 * 1024 * 1024;
  let gl = null, ok = false, W = 0, H = 0, T = null, pr = {}, quad = null, inst = null, vaoFull = null, strip = null, mixTex = null, rndTex = null;
  let layer = null, wet = false, version = 0, clk = 0, tickN = 0, last = 0, lastDep = -1e9, spec = WC_SPECS.basic, tick = 0, shown = false;
  let segs = [], fresh = [], stamps = [], ink = [0, 0, 0], flow = 1, water = 1;
  let studioTip, studioPaper;
  const stampTex = new Map(); let paperTex = null;
  const bbox = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

  const now = () => clk / 60;

  let medium = wcMediumParams(), FREEZE = medium.seconds, LIFE = FREEZE * 60; let tiles = new Map(), gone = new Map(), base = 0, clocks = new WeakMap(), dead = [], born = [], prev = null;
  const eng = () => base + clk;
  function touch(x0, y0, x1, y1) {
    const f = v => Math.floor(v / TILE), nx = Math.ceil(W / TILE), ny = Math.ceil(H / TILE);
    for (let j = Math.max(0, f(y0 - OVER)); j <= Math.min(ny - 1, f(y1 + OVER)); j++) for (let i = Math.max(0, f(x0 - OVER)); i <= Math.min(nx - 1, f(x1 + OVER)); i++) {
      const k = j * 4096 + i, t = tiles.get(k); if (t) { t.last = clk; continue; }

      if (tiles.size >= 128) { let o = null; for (const e of tiles) if (e[1].last < clk && !(o && o[1].last <= e[1].last)) o = e; if (!o) continue; tiles.delete(o[0]); gone.set(o[0], eng()); dead.push(o[1]); }
      const g = gone.get(k); tiles.set(k, { i, j, res: g != null && eng() - g <= LIFE ? 1 : 0, last: clk, cnt: 0 }); born.push([i, j]);
    }
  }
  function age(n) { for (const [k, t] of tiles) { t.res = Math.max(0, t.res - n / LIFE); if (clk - t.last > LIFE) { tiles.delete(k); gone.set(k, eng()); dead.push(t); } } }
  function corners() {
    const nx = Math.ceil(W / TILE), ny = Math.ceil(H / TILE), d = new Float32Array((nx + 1) * (ny + 1) * 2), e = eng();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let acc = 0, res = 0;
      for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const x = i + a, y = j + b; if (x < 0 || y < 0) continue; const k = y * 4096 + x, t = tiles.get(k), g = t ? null : gone.get(k); if (t) res = Math.max(res, t.res); else if (g != null) acc = Math.max(acc, (LIFE - (e - g)) / 60); }
      d[(j * (nx + 1) + i) * 2] = Math.min(FREEZE, acc); d[(j * (nx + 1) + i) * 2 + 1] = res; }
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.TL); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx + 1, ny + 1, gl.RG, gl.FLOAT, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const v = new Uint8Array(nx * ny * 4).fill(255); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!tiles.has(j * 4096 + i)) v[(j * nx + i) * 4] = 0;
    gl.bindTexture(gl.TEXTURE_2D, T.LV); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RGBA, gl.UNSIGNED_BYTE, v);
  }

  function hatch() {
    if (!born.length) return; gl.enable(gl.SCISSOR_TEST);
    for (const [i, j] of born) { gl.scissor(i * TILE, j * TILE, TILE, TILE); for (const f of T.f.wat) wipe(f, [0, 0, 100, 0]); for (const f of [T.f.D1, T.f.D4, T.f.TS, T.f.SW]) wipe(f); }
    born = []; gl.disable(gl.SCISSOR_TEST);
  }

  function park() { if (!layer) return; const live = [...tiles].map(([k, t]) => [k, t.last]); for (const [k] of live) gone.set(k, eng()); clocks.set(layer, { t: eng(), at: performance.now(), gone, live }); tiles = new Map(); gone = new Map(); }
  const since = c => c.at === null ? c.t : c.t + Math.floor((performance.now() - c.at) * 0.06);

  function undone(layerObj) {
    const c = clocks.get(layerObj); if (!c) return; const t = since(c);
    for (const [k, last] of c.live) if (t - last > LIFE) c.gone.set(k, last + LIFE); else c.gone.delete(k);
    c.t = t; c.at = null; c.live = [];
  }
  function unpark() { const c = clocks.get(layer); born = []; dead = []; tiles = new Map(); gone = new Map(); base = 0; if (!c) return; base = since(c); for (const [k, v] of c.gone) if (base - v <= LIFE) gone.set(k, v); }

  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
  const FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

  const VS_STAMP = `#version 300 es
layout(location=0) in vec2 aQ; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; uniform vec2 uRes; out vec2 vT; out vec2 vQ; out float vP;
void main() { float s = sin(aB.x), c = cos(aB.x); vec2 q = aQ * 2.0, g = aB.z > 0.5 ? vec2(q.x, -q.y) : q; vQ = vec2(c * g.x + s * g.y, s * g.x - c * g.y); gl_Position = vec4((aA.xy + vQ * aA.z) / uRes * 2.0 - 1.0, 0.0, 1.0); vT = q * 0.5 + 0.5; vP = aA.w; }`;

  const DISC = `float ring12(vec2 d) { float a = mod(atan(d.y, d.x), 0.5235988) - 0.2617994; return length(d) * cos(a) / 0.9659258; }
`;

  const SWAT = `vec4 swat(sampler2D t, vec2 uv) { ivec2 z = textureSize(t, 0); return texelFetch(t, ((ivec2(floor(uv * vec2(z))) % z) + z) % z, 0); }
`;
  const FS_STAMP = HEAD + DISC + SWAT + `in vec2 vT; in float vP; uniform sampler2D uTip, uSwt; uniform int uSw; out vec4 o; in vec2 vQ;
void main() { if (ring12(vQ) > 1.0) discard; ivec2 z = textureSize(uTip, 0); vec3 t = texelFetch(uTip, ((ivec2(floor(vT * vec2(z))) % z) + z) % z, 0).rgb; float a = min(t.r + t.g + t.b, 1.0) * vP; o = vec4(a);
  if (uSw > 0) { vec4 s = swat(uSwt, vec2(vT.x, 1.0 - vT.y)); a *= s.a; o = vec4(a, s.rgb * a); } }`;

  const VS_SEG = `#version 300 es
layout(location=0) in vec2 aQ; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec2 aC; uniform vec2 uRes; out vec2 vX; flat out vec4 vA; flat out vec4 vB; flat out vec2 vC;
void main() { float m = max(aB.x, aB.y); m += clamp(m, 96.0, 128.0); vec2 a = min(aA.xy, aA.zw) - m, b = max(aA.xy, aA.zw) + m; vX = mix(a, b, aQ + 0.5); vA = aA; vB = aB; vC = aC; gl_Position = vec4(vX / uRes * 2.0 - 1.0, 0.0, 1.0); }`;
  const SEG = `in vec2 vX; flat in vec4 vA; flat in vec4 vB;
vec2 seg(out float k) { vec2 d = vA.zw - vA.xy; k = clamp(dot(vX - vA.xy, d) / max(dot(d, d), 1e-6), 0.0, 1.0); float R = mix(vB.x, vB.y, k), e = distance(vX, vA.xy + d * k); return vec2(e < R ? e / R : 1.0 + (e - R) / clamp(R, 96.0, 128.0), R); }
`;

  const FS_DIST = HEAD + SEG + `
uniform sampler2D uSheet;
uniform float uWetLoad;
float textureAt(vec2 p) {
  ivec2 q=ivec2(floor(p)), sz=textureSize(uSheet,0);
  vec2 f=smoothstep(vec2(0),vec2(1),fract(p));
  return mix(mix(texelFetch(uSheet,q%sz,0).r,texelFetch(uSheet,(q+ivec2(1,0))%sz,0).r,f.x),
    mix(texelFetch(uSheet,(q+ivec2(0,1))%sz,0).r,texelFetch(uSheet,(q+ivec2(1))%sz,0).r,f.x),f.y);
}
flat in vec2 vC; uniform float uNow; out vec4 o; void main() { float k; vec2 r = seg(k); if (r.x > 2.0) discard;
  vec2 d = vA.zw - vA.xy; float w = clamp(dot(vX - vA.xy, d) / max(dot(d, d), 1e-6), -1.0, 2.0); float pressure = mix(vB.z,vB.w,k);
  vec2 pos = gl_FragCoord.xy;
  float tooth=clamp((textureAt(pos/6.0)*0.65+textureAt(pos/2.0)*0.35-0.5)*3.0,-1.0,1.0);
  float fringe = min(r.y,40.0)*pressure*(uWetLoad*uWetLoad*(0.32+0.27*tooth*smoothstep(0.25,0.5,uWetLoad))-0.09*(1.0-uWetLoad));
  float edge=distance(vX,vA.xy+d*k)-r.y-fringe;
  o = vec4(edge,edge>0.0 ? 0.0 : -pressure, uNow - mix(vC.x, vC.y, w), 0.0); }`;

  // A mirrored copy marks its times negative (vC) and reads the swatch the other way across the stroke.
  const FS_UV = HEAD + SEG + `flat in vec2 vC; out vec4 o; void main() { float k; vec2 r = seg(k); if (r.x > 1.0) discard; vec2 e = (vX - mix(vA.xy, vA.zw, k)) / (2.0 * r.y); float a = mix(vB.z, vB.w, k), s = sin(a), c = cos(a), w = s * e.x - c * e.y;
  o = vec4(c * e.x + s * e.y + 0.5, vC.y < 0.0 ? 0.5 + w : 0.5 - w, 0.0, 1.0); gl_FragDepth = r.x; }`;

  const FS_DAB = HEAD + DISC + SEG + `flat in vec2 vC; uniform float uNow; out vec4 o; void main() { float r = ring12((vX - vA.xy) / vB.x); if (r > 1.0) discard; o = vec4((r - 1.0) * vB.x, -vB.z, uNow - vC.x, 0.0); }`;

  const VS_FRESH = `#version 300 es
layout(location=0) in vec3 aM; layout(location=1) in vec4 aX; layout(location=2) in vec4 aY; layout(location=3) in vec4 aT; layout(location=4) in vec2 aR; uniform vec2 uRes; out vec2 vX; out vec2 vS;
void main() { vec2 p0 = vec2(aX.x, aY.x), p1 = vec2(aX.y, aY.y), p2 = vec2(aX.z, aY.z), p3 = vec2(aX.w, aY.w), C = p1, D = p2 - p1; float len = length(D), k = clamp(aM.x, 0.0, 1.0), q = 1.0 - k, r1 = aR.x, r2 = aR.y;
  bool dot1 = len < 0.1 * min(r1, r2); if (dot1) r1 = r2 = max(r1, r2);
  else { C = (q * q * q * p0 + (3.0 * k * k * k - 6.0 * k * k + 4.0) * p1 + (-3.0 * k * k * k + 3.0 * k * k + 3.0 * k + 1.0) * p2 + k * k * k * p3) / 6.0; D = 0.5 * (-q * q * p0 + (3.0 * k * k - 4.0 * k) * p1 + (-3.0 * k * k + 2.0 * k + 1.0) * p2 + k * k * p3); }
  float dl = length(D); vec2 d = dl > 0.0 ? D / dl : vec2(1.0, 0.0), n = vec2(-d.y, d.x), b = clamp(vec2(r1, r2), 96.0, 128.0); float t, e;
  if (aM.x < 0.0) { vec2 v = d * aM.x + n * aM.y; vX = C + v * (aM.z > 1.1 ? 0.5 * (r1 + b.x) : r1); e = distance(p0, p1); t = mix(aT.y, aT.x, dot1 || e <= 0.0 ? 1.0 : clamp(-aM.x * r1 / e, 0.0, 1.0)); }
  else if (aM.x > 1.0) { vec2 v = d * (aM.x - 1.0) + n * aM.y; vX = C + v * (aM.z > 1.1 ? 0.5 * (r2 + b.y) : r2); e = distance(p2, p3); t = mix(aT.z, aT.w, e <= 0.0 ? 1.0 : clamp((aM.x - 1.0) * r2 / e, 0.0, 1.0)); }
  else { float y = clamp(aM.y, -1.0, 1.0); vX = C + n * (y * mix(r1, r2, k) + (aM.y - y) * mix(b.x, b.y, k)); t = mix(aT.y, aT.z, k); }
  vS = vec2(t, aM.z); gl_Position = vec4(vX / uRes * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS_FRESH = HEAD + `in vec2 vX; in vec2 vS; uniform float uNow, uLifetime; uniform sampler2D uTile; out vec4 o;
void main() { vec2 g = vX / ${TILE.toFixed(1)}, t = fract(g); ivec2 i = ivec2(floor(g)), m = textureSize(uTile, 0) - 1;
  #define TV(a, b) texelFetch(uTile, clamp(i + ivec2(a, b), ivec2(0), m), 0).rg
  vec2 q = mix(mix(TV(0, 0), TV(1, 0), t.x), mix(TV(0, 1), TV(1, 1), t.x), t.y);
  o = vec4((1.0 - clamp((uNow - vS.x + q.x) / uLifetime, 0.0, 1.0)) * (1.0 - q.y) * clamp(2.0 - vS.y, 0.0, 1.0)); }`;

  function ribbon() {
    const V = [], I = [], add = (a, b, c) => V.push(a, b, c) / 3 - 1, cell = (a, b, c, d) => I.push(a, b, c, b, d, c);
    let old = null; for (let i = 0; i <= 16; i++) { const row = [-2, -1, 0, 1, 2].map(y => add(i / 16, y, Math.abs(y))); if (old) for (let j = 0; j < 4; j++) cell(old[j], old[j + 1], row[j], row[j + 1]); old = row; }
    for (const side of [-1, 1]) { old = null; const base = side < 0 ? 0 : 1; for (let i = 0; i <= 16; i++) { const a = Math.PI * (i / 16 - 0.5), c = Math.cos(a) * side, y = Math.sin(a), at = (r) => add(i % 16 ? base + c * r : base, i % 16 ? y * r : Math.sign(y) * r, r), row = [add(base, 0, 0), at(1), at(2)]; if (old) for (let j = 0; j < 2; j++) cell(old[j], old[j + 1], row[j], row[j + 1]); old = row; } }
    return [new Float32Array(V), new Uint16Array(I)];
  }

  const FS_MARK = HEAD + SEG + `uniform sampler2D uD1; out vec4 o; void main() { float k; if (seg(k).x > 1.0 || texelFetch(uD1, ivec2(vX), 0).z <= 0.0) discard; o = vec4(1.0); }`;

  const SAME = `uniform sampler2D uV, uC, uR; layout(location=0) out vec4 oV; layout(location=1) out vec4 oC; layout(location=2) out vec4 oR; void put() { ivec2 p = ivec2(gl_FragCoord.xy); oV = texelFetch(uV, p, 0); oC = texelFetch(uC, p, 0); oR = texelFetch(uR, p, 0); }
`, FS_SYNC = HEAD + SEG + SAME + `void main() { float k; if (seg(k).x > 2.0) discard; put(); }`;
  const AGE = `float when() { return uNow - texelFetch(uDist, ivec2(gl_FragCoord.xy), 0).z; }
float age(vec2 t) { return t.y > 0.0 ? mod(when() - (t.x + (t.y - 1.0) / 1024.0) / 32.0 + 1.0, 64.0) - 1.0 : 1e4; }
float keep(vec2 t) { return 1.0 - clamp(age(t) / ${DEPOSIT.toFixed(1)}, 0.0, 1.0); }
`;
  const FS_SWEEP = HEAD + `uniform sampler2D uOld, uNew, uTS, uDist; uniform float uNow, uMany; uniform int uSw; out vec4 o; ` + AGE + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float n = age(texelFetch(uTS, p, 0).xy) * 60.0, w = uMany > 1.0 && n < uMany + 0.5 ? pow(2.0 / 3.0, n) : 1.0 - clamp(n / 3.0, 0.0, 1.0); o = vec4(min(1.0, texelFetch(uOld, p, 0).r * w + texelFetch(uNew, p, 0).r));
  if (uSw > 0) { vec4 q = texelFetch(uOld, p, 0), n = texelFetch(uNew, p, 0); float a = q.r * w + n.r; vec3 c = q.gba * q.r * w + n.gba; o = vec4(min(a, 1.0), a > 0.0 ? min(c / a, 1.0) : vec3(0.0)); } }`;

  const FS_DEPO = HEAD + `uniform sampler2D uOld, uSweep, uDist, uTS; uniform float uNow, uFlow, uInkA; uniform vec2 uPA; uniform int uType; out vec4 o; ` + AGE + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 q = texelFetch(uOld, p, 0); vec2 d = texelFetch(uDist, p, 0).xy; if (d.x > 0.0 || d.y >= 0.0) { o = vec4(q.x, 0.0, q.z, 0.0); return; }
  float k = keep(texelFetch(uTS, p, 0).xy), A = 1.0, E = 1.0;
  if (uType == 1) A = texelFetch(uSweep, p, 0).r;
  else { float t = clamp((d.x + ${FEATHER.toFixed(1)}) / ${FEATHER.toFixed(1)}, 0.0, 0.9999); E = exp(-2.0 * t * t / (1.0 - t * t)); }
  float f = A <= 0.0 ? 0.0 : E * uFlow, a = A * uInkA * uInkA * f * clamp(1.0 - uPA.x + uPA.x * pow(-d.y, uPA.y), 0.0, 1.0);   // 색 불투명도는 여기서 두 번(셰이더 106), 색을 섞을 때 한 번 더(094) 곱해진다
  o = vec4(max(a, k * q.x), max(a - k * q.x, 0.0), max(f, k * q.z), max(f - k * q.z, 0.0)); }`;
  const MIX = `uniform sampler2D uMix;
void cube(vec3 c, out vec4 a, out vec4 b) { vec4 xy = vec4((1.0-c.r)*(1.0-c.g), c.r*(1.0-c.g), (1.0-c.r)*c.g, c.r*c.g); a = xy * (1.0 - c.b); b = xy * c.b; }
float row(int k, vec4 a, vec4 b, vec4 u, vec4 v) { float s = 0.0; for (int i = 0; i < 4; i++) {
  s += a[i] * (dot(texelFetch(uMix, ivec2(k*16 + i, 0), 0), u) + dot(texelFetch(uMix, ivec2(k*16 + 8 + i, 0), 0), v));
  s += b[i] * (dot(texelFetch(uMix, ivec2(k*16 + 4 + i, 0), 0), u) + dot(texelFetch(uMix, ivec2(k*16 + 12 + i, 0), 0), v)); } return s; }
vec3 pigment(vec3 c, vec3 p, float m) { vec4 a, b, u, v; cube(c, a, b); cube(p, u, v); vec3 q = vec3(row(0, a, b, u, v), row(1, a, b, u, v), row(2, a, b, u, v));
  vec3 L = dot(p, p) < dot(c, c) ? c : p, S = dot(p, p) < dot(c, c) ? p : c; vec3 d = dot(L, S) / (dot(L, L) + 1e-4) * L - S;
  float s = clamp(1.05 - 2.0 * dot(d, d), 0.0, 1.0); s *= s; s *= s; q = mix(q, 0.5 * (c + p), s);
  return m > 0.5 ? p * (2.0 * m - 1.0) + q * (2.0 - 2.0 * m) : c * (1.0 - 2.0 * m) + q * 2.0 * m; }
`;

  const FS_UNDER = HEAD + `uniform sampler2D uOld, uC, uTS, uDist; uniform float uNow; out vec4 o; ` + AGE + MIX + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 q = texelFetch(uOld, p, 0), c = texelFetch(uC, p, 0); if (texelFetch(uDist, p, 0).x > 0.0) { o = q; return; }
  float w = keep(texelFetch(uTS, p, 0).xy), a = w * q.a + (1.0 - w) * c.a, f = (1.0 - w) * c.a / max(a, 1e-4); o = vec4(a > 0.0 ? pigment(q.rgb, c.rgb, f) : c.rgb, a); }`;

  const FS_COLOR = HEAD + (typeof SpectralGL==='string'?SpectralGL:'vec3 spectral_mix(vec3 a,vec3 b,float t){return mix(a,b,t);}') + SWAT + `uniform int uSpectral; uniform sampler2D uC, uD1, uD4, uSweep, uTS, uDist, uSwt, uUV, uR, uPaper, uRnd, uBy; uniform int uSelf; uniform vec3 uCoat; uniform vec2 uRelief; uniform vec3 uWash; uniform int uSw; uniform vec4 uInk; uniform float uNow; uniform int uType; out vec4 o; ` + AGE + MIX + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy); if (texelFetch(uDist, p, 0).x > 0.0) discard; vec4 c = texelFetch(uC, p, 0), d = texelFetch(uD1, p, 0); o = c;
  // Estimate the wet front before the deposit accumulator suppresses a lighter second stroke.
  float bloom = 0.0, depth = -texelFetch(uDist,p,0).x;
  float tip = uType == 1 ? texelFetch(uSweep,p,0).r : 1.0;
  if (uWash.y > 0.0 && c.a > 0.0 && tip > 0.0) {
    float old = texelFetch(uR,p,0).r;
    float lag = age(texelFetch(uTS,p,0).xy);
    bloom = uWash.y * tip * smoothstep(0.04,0.22,lag) * smoothstep(0.01,0.18,old)
          * smoothstep(0.0,0.65,uWash.z-old/1.5);
  }
  if (d.y > 0.0) {
  vec4 I = uInk; if (uSw == 1) I.rgb = texelFetch(uSweep, p, 0).gba; else if (uSw == 2) { vec4 s = swat(uSwt, texelFetch(uUV, p, 0).xy); I = vec4(s.rgb, uInk.a * s.a); }
  float w = keep(texelFetch(uTS, p, 0).xy); vec4 u = texelFetch(uD4, p, 0); float a0 = c.a * (1.0 - w) + u.a * w; vec3 b = a0 > 0.0 ? (c.rgb * c.a * (1.0 - w) + u.rgb * u.a * w) / a0 : I.rgb;
  float m = (d.y * (1.0 - w) + d.x * w) * (1.0 - 0.5 * a0), add = I.a * (uType == 1 ? texelFetch(uSweep, p, 0).r : 1.0) * m;
  float wet=uWash.z;
  if(uRelief.y>0.0 && wet<0.5){
    float h=(255.0*texelFetch(uPaper,p%textureSize(uPaper,0),0).r-uRelief.x)/uRelief.y;
    vec2 dist=-texelFetch(uDist,p,0).xy;
    float press=clamp(dist.y,0.,1.)*smoothstep(-1.,12.,dist.x);
    float fill=smoothstep(0.,0.5,wet);
    float contact=smoothstep(-0.42,0.42,h+1.35*press-0.32+fill);
    add*=mix(contact,1.,max(fill,smoothstep(0.,0.4,texelFetch(uR,p,0).r)));
  }
  float pool=wet*wet;
  add /= 1.0+pool*0.43;
  if (uWash.x > 0.0) {
    ivec2 sz = textureSize(uPaper,0);
    float pit = 1.0 - texelFetch(uPaper, p % sz, 0).r;
    float grains = texelFetch(uRnd,(p % ivec2(256))+ivec2(16),0).r;
    float relief = smoothstep(0.23,0.77,mix(pit,grains,0.55));
    add *= mix(1.0,0.12+1.85*relief,uWash.x);
  }
  float a = a0 + add;
  float fraction=clamp(add/(a+1e-6),0.,1.);
  // Over older paint, weigh the new colour as a coat lying on it, so the later stroke reads as the
  // upper one. uBy = who laid what was here before this stroke
  // (0 nothing, 254 nobody knows), uSelf = this brush. uCoat = strength over its own wash, other washes and the rest.
  int by=uSelf>0?int(texelFetch(uBy,p,0).r*255.+.5):0;
  if(by!=0){
    float coat=clamp(add/(1.-.5*a0),0.,1.);
    fraction=mix(fraction,max(fraction,coat/(coat+a0*(1.-coat)+1e-6)),by==uSelf?uCoat.x:by>=32 && by<255?uCoat.y:uCoat.z);
  }
  vec3 color=pigment(b,I.rgb,fraction);
  if(uSpectral>0 && fraction>0.001 && fraction<0.999 && dot(b-I.rgb,b-I.rgb)>.0004)
    color=spectral_mix(clamp(b,0.,1.),clamp(I.rgb,0.,1.),fraction);
  o=vec4(clamp(color,0.,1.),min(a,1.));
  }
  if (bloom > 0.0) {
    // Optical approximation: dilute the interior and concentrate pigment at the advancing rim.
    float pit = texelFetch(uPaper, (p/2)%textureSize(uPaper,0), 0).r;
    float edge = depth - (2.0 + 4.0 * pit);
    float rim = exp(-0.32 * edge * edge) * bloom;
    float lift = smoothstep(0.0,3.5,edge) * bloom;
    o.rgb *= 1.0 - 0.55 * rim;
    o.a += (1.0-o.a) * rim;
    o.rgb = mix(o.rgb,vec3(1.0),0.48*lift);
  }
}`;

  const FS_WATER = HEAD + `uniform sampler2D uV, uR, uD1, uDist, uRnd; uniform vec2 uVel, uOff2; uniform float uWater, uBloom; uniform sampler2D uTS, uSweep; uniform int uType; uniform float uNow; layout(location=0) out vec4 oV; layout(location=1) out vec4 oR;` + AGE + `
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 v = texelFetch(uV, p, 0); float d = texelFetch(uDist, p, 0).x; if (d > 0.0) discard; float m = texelFetch(uD1, p, 0).w;
  vec2 n = textureLod(uRnd, vec2(float(p.x & 255) + 16.5, 271.5 - float(p.y & 255)) / 288.0 + uOff2, 0.0).xy * 2.0 - 1.0, u = v.xy + m * (uVel * 1e-4 * (1.0 + 0.1 * n.x) + uVel / (length(uVel) + 1e-3) * 0.1 * n.y); u *= min(10.0 / (length(u) + 0.001), 1.0); m *= uWater;
  float old = texelFetch(uR,p,0).r;
  if (uBloom > 0.0 && old > 0.0) {
    float tip = uType == 1 ? texelFetch(uSweep,p,0).r : smoothstep(0.0,2.5,-d);
    float later = smoothstep(0.04,0.22,age(texelFetch(uTS,p,0).xy));
    m += uBloom * later * max(0.0,tip*uWater - old/1.5 - m);
  }
  oV = vec4(u, min(d, v.z), v.w + m); oR = vec4(old + 1.5 * m); }`;

  const FS_TIME = HEAD + `uniform sampler2D uTS, uD1, uDist; uniform float uNow; out vec4 o; float when() { return uNow - texelFetch(uDist, ivec2(gl_FragCoord.xy), 0).z; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); o = texelFetch(uDist, p, 0).x <= 0.0 && texelFetch(uD1, p, 0).z > 0.0 ? vec4(mod(floor(when() * 32.0), 2048.0), floor(fract(when() * 32.0) * 1024.0) + 1.0, 0.0, 0.0) : texelFetch(uTS, p, 0); }`;
  const NEAR = `ivec2 S0; ivec2 at(ivec2 p) { return clamp(p, ivec2(0), S0); }
const ivec2 N4[4] = ivec2[4](ivec2(-1, 0), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1));
float pick(float a, float b) { return a * b <= 0.0 ? (abs(b) < abs(a) ? a : b) : 0.5 * (a + b); }
// 난수: 512² 를 288 화소 블록 하나에 펼쳐 보간해 읽는다. 블록 그림의 첫 줄은 아래쪽이다 (정점 셰이더 109: v = 1 − y)
vec4 rnd(ivec2 p, vec2 off) { vec2 t = vec2(p - ((p >> 8) << 8)); return textureLod(uRnd, vec2(t.x + 16.5, 271.5 - t.y) / 288.0 + off, 0.0); }
// 종이 높이: c 의 이웃 n 칸
float fiber(ivec2 c, ivec2 n) { ivec2 s = textureSize(uPaper, 0); vec2 d = vec2(S0 + 1); ivec2 t = ivec2(floor((vec2(float(c.x) + 0.5, d.y - float(c.y) - 0.5) * d / 1024.0 + vec2(n.x, -n.y) * d / 500.0))); return texelFetch(uPaper, ((t % s) + s) % s, 0).r; }
`;

  const FS_STREAM = HEAD + `uniform sampler2D uV, uC, uR, uF, uRnd, uPaper, uTS; uniform vec4 uAct, uSct; uniform vec2 uGravity, uFlowParams; uniform vec2 uEdge; out vec4 o;
` + NEAR + `
float hump(float x) { return abs(x) < 1.0 ? exp(-1.0 / (1.0 - x * x)) : 0.0; }
void main() { ivec2 c = ivec2(gl_FragCoord.xy); S0 = textureSize(uV, 0) - 1; ivec2 q[5]; q[0] = c; for (int i = 0; i < 4; i++) q[i+1] = at(c + N4[i]);
  float z[5], h[5], w[5], r[5]; vec4 k[5]; float lo = 1e9, any = 0.0;
  for (int i = 0; i < 5; i++) { vec4 v = texelFetch(uV, q[i], 0); z[i] = v.z; w[i] = v.w; r[i] = texelFetch(uR, q[i], 0).r; lo = min(lo, z[i]); any += abs(r[i]); }
  o = vec4(0.0); float f = texelFetch(uF, c / 2, 0).r; if (f <= 0.0 || lo > 50.0 || (lo > 5.0 && any == 0.0)) return;
  for (int i = 0; i < 5; i++) { k[i] = texelFetch(uC, q[i], 0); h[i] = fiber(c, i == 0 ? ivec2(0) : N4[i-1]); }
  vec2 gr = vec2(pick(r[0]-r[1], r[2]-r[0]), pick(r[0]-r[3], r[4]-r[0])), gz = vec2(pick(z[0]-z[1], z[2]-z[0]), pick(z[0]-z[3], z[4]-z[0])), cz = 0.5 * vec2(z[2]-z[1], z[4]-z[3]);
  float s = dot(cz, cz); bool inside = z[0] < 0.0 && s > 0.7 && s < 1.4, band = inside && -uEdge.y < z[0];
  // 색이 바뀌는 곳은 더 잘 번진다: 색 기울기의 가장 큰 방향 크기 × 물 높이
  vec3 cx = (k[2].rgb - k[1].rgb) * min(k[1].a, k[2].a), cy = (k[4].rgb - k[3].rgb) * min(k[3].a, k[4].a); float E = dot(cx, cx), G = dot(cy, cy), B = dot(cx, cy), H = 0.5 * sqrt((E - G) * (E - G) + 4.0 * B * B);
  float K = 100.0 * sqrt(0.5 * (E + G) + H + 1e-6);
  float Q[5];
  for (int i = 0; i < 5; i++) {
    float x = (2.0 * (r[i] - uAct.z + 0.5) - 0.6) / (uAct.w + 1.1), g = (5.0 * k[i].a + K * w[i]) * (1.0 - 2.0 * uAct.x * hump(x) * h[i]) / (1.0 + uAct.y * rnd(q[i], vec2(0.2629, 0.7435)).w);
    float u = r[i] * (band ? clamp(-z[i] / uEdge.y, 0.001, 1.0) : 1.0) / 0.1, t = clamp(u, 0.0, 1.0); t = t * t * (3.0 - 2.0 * t); Q[i] = g * t * t; }
  vec2 stamp = vec2(0.0);
  if (uFlowParams.y > 0.0) stamp = texelFetch(uTS,c,0).xy;
  bool rim = -2.0 * uEdge.y < z[0] && inside && uEdge.x > 0.0; float P[4];
  for (int i = 0; i < 4; i++) { float sg = (i & 1) == 0 ? -1.0 : 1.0, dz = i < 2 ? gz.x : gz.y, dr = i < 2 ? gr.x : gr.y;
    float F = 50.0 * uSct.x * min(1.0, 5.0 * (r[0] + r[i+1])) * (Q[0] - Q[i+1]) / (Q[0] + Q[i+1] + 0.01) + (rim ? sg * 10.0 * dz : 0.0) - sg * 10.0 * uSct.w * dr;
    // Bias outgoing wet pigment along each lattice edge before the existing flux limiter.
    F += 10.0 * dot(uGravity, vec2(q[i+1] - c)) * clamp(r[0], 0.0, 1.0);
    // A wetter front pushes pigment into a damp, already painted neighbour.
    if (stamp.y > 0.0 && r[0] > r[i+1] && r[i+1] > 0.02) {
      // TS wraps every 64 seconds, storing 1/32 s units plus a fractional channel.
      vec2 prior = texelFetch(uTS,q[i+1],0).xy;
      float lag = mod(dot(stamp-prior,vec2(1.0,1.0/1024.0))/32.0+32.0,64.0)-32.0;
      float later = prior.y > 0.0 ? smoothstep(1.0/60.0,0.2,lag) : 0.0;
      float front = max(0.0,r[0]-r[i+1]) / (0.01+r[0]+r[i+1]);
      float dampPaint = smoothstep(0.02,0.25,r[i+1]) * (1.0-smoothstep(0.6,1.4,r[i+1])) * k[i+1].a;
      F += 24.0 * uFlowParams.y * front * dampPaint * later;
    }

    float damp = clamp(max(1.0 - uSct.y * (h[0] - h[i+1]) - uSct.z * rnd(q[i+1], vec2(0.2629, 0.7435)).x, 2.0 * r[0]), 0.0, 1.0);
    P[i] = max(0.0, f * F * damp * min(1.0, pow(max(0.6 * (r[0] + r[i+1]), 0.0), 10.0))); }
  o = vec4(P[0], P[1], P[2], P[3]) / max(1.0, max(max(P[0], P[1]), max(P[2], P[3]))); }`;
  const FS_COLLIDE = HEAD + `uniform sampler2D uV, uC, uR, uF, uS, uRnd, uPaper, uLive; uniform vec2 uEdge, uDry; uniform vec4 uOff; uniform vec3 uMedium; uniform float uBackflow;
layout(location=0) out vec4 oV; layout(location=1) out vec4 oC; layout(location=2) out vec4 oR;
` + NEAR + MIX + `
const float DT = 1.0 / 60.0;
void main() { ivec2 c = ivec2(gl_FragCoord.xy); S0 = textureSize(uV, 0) - 1; vec4 V = texelFetch(uV, c, 0), C = texelFetch(uC, c, 0); float R = texelFetch(uR, c, 0).r;
  oV = V; oC = C; oR = vec4(R); if (texelFetch(uLive, c / ${TILE}, 0).r < 0.5) return; float f = texelFetch(uF, c / 2, 0).r;   // 활성도 0 이어도 계산은 이어진다: 이웃 색과 섞이는 일은 멈추지 않고, 가장자리 다듬기만 쉰다 (셰이더 078)
  vec4 v[4]; float r[4]; ivec2 q[4]; float lo = V.z, any = abs(R);
  for (int i = 0; i < 4; i++) { q[i] = at(c + N4[i]); v[i] = texelFetch(uV, q[i], 0); r[i] = texelFetch(uR, q[i], 0).r; lo = min(lo, v[i].z); any += abs(r[i]); }
  if (lo > 50.0 || (lo > 2.0 && any == 0.0)) return;
  vec4 k[4], S = texelFetch(uS, c, 0), I; for (int i = 0; i < 4; i++) k[i] = texelFetch(uC, q[i], 0);
  I = vec4(texelFetch(uS, q[0], 0).y, texelFetch(uS, q[1], 0).x, texelFetch(uS, q[2], 0).w, texelFetch(uS, q[3], 0).z);
  for (int i = 0; i < 4; i++) if (q[i] == c) I[i] = 0.0;
  // 젖은 경계까지의 거리장을 다시 고르게
  float z = V.z == 0.0 ? 0.001 : V.z, sz = sign(z); vec2 bk = vec2(z - v[0].z, z - v[2].z), fw = vec2(v[1].z - z, v[3].z - z), g = vec2(pick(bk.x, fw.x), pick(bk.y, fw.y));
  float gl2 = dot(g, g), m = min(abs(sqrt(gl2) - 1.0) + 0.2, 0.8); vec2 a = sz * g / sqrt(gl2 + 1e-4) * m; a *= min(0.7 / (length(a) + 0.001), 1.0);
  float nz = z + clamp(-(a.x * (a.x > 0.0 ? bk.x : fw.x) + a.y * (a.y > 0.0 ? bk.y : fw.y)) + sz * m, -50.0, 50.0);
  if (R > 0.0 && nz > 0.0) { float s = 0.0; for (int i = 0; i < 4; i++) if (v[i].z < 0.0) s += max(v[i].z, -100.0) - 0.1; nz += min(5.0 * R, 1.0) * s; }
  if (R <= 0.0 && nz <= 0.0) nz = 0.01;
  // 물: 젖은 곳끼리, 마른 종이로, 증발
  float kw = DT * 10.0 * min(pow(max(R, 0.0), 0.6), 1.0), kd = max(1.0 - R, 0.0) * DT, r1 = R;
  for (int i = 0; i < 4; i++) { float d = r[i] - R; if (r[i] > 0.0) r1 += d * kw; r1 += kd * d * (uDry.x + uDry.y * fiber(c, N4[i])); }
  // Pairwise exchange down the water gradient. Thin films wick along paper valleys.
  if(R>0.0 || any>0.0){
    for(int i=0;i<4;i++){
      float wet=max(R,r[i]), thin=min(R,r[i]);
      float channel=1.0-0.5*(fiber(c,ivec2(0))+fiber(q[i],ivec2(0)));
      float cap=smoothstep(0.01,0.20,wet)*(1.0-smoothstep(0.03,0.45,thin));
      r1+=DT*cap*max(0.,channel)*min(1.,uMedium.y)*(r[i]-R);
    }
  }
  // uMedium: drying rate, mobility, sediment retention.
  float tooth = 0.0;
  if (uMedium.z > 0.0) tooth = 1.0 - fiber(c,ivec2(0));

  float r2 = max(r1 / (1.0 + 5.0 * DT * 0.1 * uMedium.x * pow(max(r1 * f, 0.0), 5.0)), 0.0), nr = R + f * (min(r2, 10.0) - R); oR = vec4(nr);
  // 속도
  vec2 d = V.xy * DT; d *= min(0.9 / (length(d) + 0.001), 1.0);
  vec2 u = V.xy - d.x * (d.x > 0.0 ? V.xy - v[0].xy : v[1].xy - V.xy) - d.y * (d.y > 0.0 ? V.xy - v[2].xy : v[3].xy - V.xy);
  u *= clamp(1.0 - 0.1 * (1.0 - R), 0.0, 1.0); u *= min(min(32.0 * clamp(5.0 * R, 0.0, 1.0), f) / (length(u) + 0.001), 1.0); float cap = pow(f, 0.3); u = clamp(u, -cap, cap);
  u += 10.0 * min(nr, 1.0) * vec2((I.x - S.x) - (I.y - S.y), (I.z - S.z) - (I.w - S.w));
  // A wet stroke drives pigment out into a less saturated, still damp wash.
  if(uBackflow>0. && R>0. && C.a>0.){
    vec2 gradient=vec2(r[0]-r[1],r[2]-r[3]);
    float damp=smoothstep(.015,.18,min(R,max(max(r[0],r[1]),max(r[2],r[3]))));
    u+=gradient/(.35+length(gradient))*(.24*uBackflow*damp*f*min(1.,uMedium.y));
  }
  // 물 높이
  float sumOut = dot(S, vec4(1.0)), sumIn = dot(I, vec4(1.0)); vec4 hw = vec4(v[0].w, v[1].w, v[2].w, v[3].w); float hp = dot(I, hw), hi = hp > 0.0 ? dot(I, hw * hw) / hp : 0.0, hr = clamp(V.w - V.w * sumOut, 0.0, 1.0), h = V.w;
  if (hp > 0.0) h = hi + hr > 0.0 ? (hi * hi + hr * hr) / (hi + hr) : hr;
  h = sumIn > sumOut ? h + 0.025 * (sumIn - sumOut) : h / (1.0 + 0.02 * abs(h)); oV = vec4(u, nz, h);
  // 안료: 들어온 것과 남은 것을 합친다
  float D = 0.0; for (int i = 0; i < 4; i++) D += distance(C, k[i]);
  float wet1 = min(r2, 1.0), jk = wet1 * wet1 * 0.1 * 0.002 / (D * D + 0.1); vec4 n2 = rnd(c, uOff.xy), n3 = rnd(c, uOff.zw);
  vec4 So = clamp(S + jk * (n2 - 0.5), 0.0, 100.0), Si = clamp(I + jk * (n3 - 0.5), 0.0, 100.0); float go = dot(So, vec4(1.0)); vec4 ka = vec4(k[0].a, k[1].a, k[2].a, k[3].a); float M = dot(Si, ka), na = C.a; vec3 nc = C.rgb;
  if (M > 0.0) { float av = dot(Si, ka * ka) / M; vec3 ci = (Si.x*ka.x*k[0].rgb + Si.y*ka.y*k[1].rgb + Si.z*ka.z*k[2].rgb + Si.w*ka.w*k[3].rgb) / M;
    float t = f * 0.2 * (0.25 + 0.75 * D), a1 = clamp(C.a - t * C.a * go, 0.0, 1.0), a2 = clamp(C.a - C.a * go, 0.0, 1.0), den = a2 + wet1 * av;
    na = C.a <= 0.0 ? clamp(av * min(r2, 0.5), 0.0, 1.0) : den > 0.0 ? clamp((a1 * a2 + wet1 * av * av + av * f * 0.005 * min(1.0 / (100.0 * t + 1e-4), 1.0)) / den, 0.0, 1.0) : C.a;
    if (av + a2 > 0.0) nc = pigment(ci, C.rgb, a2 / (av + a2)); }
  float ex = wet1 * 0.5 * D * 0.01; for (int i = 0; i < 4; i++) { float t = min(ex * (n3[i] - 0.5), 1.0); if (t > 0.0) nc = mix(nc, k[i].rgb, min(C.r, ka[i]) * t); }
  // 마르며 가장자리가 진해진다
  vec2 cz = 0.5 * vec2(v[1].z - v[0].z, v[3].z - v[2].z); float cc = dot(cz, cz); bool sdf = cc > 0.7 && cc < 1.4, band = sdf && nz < 0.0 && nz > -0.7 * uEdge.y; float ae = na;
  if (uEdge.x > 0.0 && band && f > 0.0 && na > 0.2) ae = min(1.0, na + 3.0 * uEdge.x * (1.0 - f) * clamp(0.5 * max(sumIn - sumOut, 0.0) + 0.001 * na, 0.002, 0.03));
  float lim = 1.0; bool gap = false; for (int i = 0; i < 4; i++) if (ka[i] <= 0.0) { lim -= 0.15; gap = true; }
  if (f > 0.0 && sdf && nz > -1.7 && nz < 4.0) {
    if (!gap && texelFetch(uC, at(c + ivec2(sign(cz))), 0).a <= 0.0) { lim = 0.9; gap = true; }
    if (gap) lim = min(lim, max(-0.555556 * 0.5 * (min(v[0].z, v[1].z) + min(v[2].z, v[3].z)), 0.0)); }
  float ap = clamp(f > 0.0 ? ae * lim : ae, 0.0, 1.0);
  // 속도를 따라 안료가 옮겨간다
  vec2 uc = V.xy * 0.1 * uMedium.y * min(min(clamp(r[0], 0.0, 1.0), clamp(r[1], 0.0, 1.0)), min(clamp(r[2], 0.0, 1.0), clamp(r[3], 0.0, 1.0))); uc *= min(0.7 / (length(uc) + 1e-6), 1.0);
  vec4 p0 = vec4(C.rgb * C.a, C.a), pv[4]; for (int i = 0; i < 4; i++) pv[i] = vec4(k[i].rgb * k[i].a, k[i].a);
  vec4 pm = p0 - uc.x * (uc.x > 0.0 ? p0 - pv[0] : pv[1] - p0) - uc.y * (uc.y > 0.0 ? p0 - pv[2] : pv[3] - p0); float aa = clamp(pm.a, 0.0, 1.0); vec3 ca = pm.a > 0.0 ? pm.rgb / pm.a : nc;
  float s = ap + aa > 0.0 ? aa / (ap + aa) : 0.0; oC = vec4(clamp(mix(nc, ca, s), 0.0, 1.0), clamp(mix(ap, aa, s), 0.0, 1.0));
  // Collect at the actual wet perimeter rather than the ends of individual input segments.
  if (f>0.0 && R>0.25 && oC.a>0.01 && nz> -9.0) {
    float outside = R;
    for (int j=0;j<4;j++) outside=min(outside,texelFetch(uR,at(c+N4[j]*4),0).r);
    float ring = smoothstep(0.28,1.05,R) * (1.0-smoothstep(0.01,0.30,outside));
    float rate=ring*f*0.070;
    oC.a += rate*(1.0-oC.a);
    oC.rgb *= 1.0-rate*0.45;
  }
  // Viscosity controls lateral exchange, independent of evaporation.
  if (uMedium.y < 1.0 && R > 0.0) oC = mix(C,oC,uMedium.y);
  if (uMedium.y > 1.0 && R > 0.0 && f > 0.0) {
    vec4 avg = (pv[0]+pv[1]+pv[2]+pv[3])*0.25;
    float spread = (uMedium.y-1.0)/7.0 * f * min(1.0,R);
    vec4 diff = mix(vec4(oC.rgb*oC.a,oC.a),avg,spread*0.8);
    if (diff.a > 0.0) oC = vec4(diff.rgb/diff.a,diff.a);
  }
  // Keep granular deposits anchored as the wash moves.
  if (uMedium.z > 0.0 && C.a > 0.0 && R > 0.0 && f > 0.0) {
    float soak=smoothstep(0.04,0.8,R);
    float hold=clamp(uMedium.z*(0.60+0.62*tooth)*(1.0-0.48*soak),0.,0.96);
    oC = mix(oC, C, hold);
  }
}`;

  const FS_KEEP = HEAD + `uniform sampler2D uV, uR; uniform ivec2 uAt; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy) + uAt; o = vec4(texelFetch(uV, p, 0).zw, texelFetch(uR, p, 0).r, 1.0); }`;
  const FS_COMBINE = HEAD + `uniform sampler2D uA, uB; uniform ivec2 uA0, uB0; out vec4 o;
vec4 sampleWater(sampler2D t, ivec2 p) {
  if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, textureSize(t, 0)))) return vec4(0.0);
  return texelFetch(t, p, 0);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  o = max(sampleWater(uA, p + uA0), sampleWater(uB, p + uB0));
}`;
  const FS_COVER = HEAD + `uniform sampler2D uW, uM; uniform ivec2 uAt; out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), q = p + uAt; o = texelFetch(uW, p, 0);
  if (all(greaterThanEqual(q, ivec2(0))) && all(lessThan(q, textureSize(uM, 0))) && texelFetch(uM, q, 0).r > 0.5) o = vec4(0.0);
}`;
  const FS_WHO = HEAD + `uniform sampler2D uB, uC; uniform float uOther; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); float b = texelFetch(uB, p, 0).r; o = vec4(b > 0.0 ? b : texelFetch(uC, p, 0).a > 0.0 ? uOther : 0.0); }`;
  const FS_SOAK = HEAD + `uniform sampler2D uW; uniform ivec2 uAt; layout(location=0) out vec4 oV; layout(location=1) out vec4 oR; void main() { vec4 w = texelFetch(uW, ivec2(gl_FragCoord.xy) - uAt, 0); oV = vec4(0.0, 0.0, 100.0, 0.0); oR = vec4(w.z); }`;
  const FS_OUT = HEAD + `uniform sampler2D uC, uOrg, uSel; uniform int uLock, uUse; uniform float uCoat; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = clamp(texelFetch(uC, p, 0), 0.0, 1.0), b = texelFetch(uOrg, p, 0); if (uLock > 0) c.a = b.a; c.rgb *= c.a; b.rgb *= b.a; o = mix(b, c, uCoat * (uUse > 0 ? texelFetch(uSel, p, 0).a : 1.0)); }`;

  function prog(vs, fs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const m of (vs + fs).matchAll(/uniform\s+\w+\s+([^;]+);/g)) for (const n of m[1].split(',')) u[n.trim()] = gl.getUniformLocation(p, n.trim());
    return { p, u };
  }
  function image(internal, w, h, format, type, data, filter = gl.NEAREST, wrap = gl.CLAMP_TO_EDGE) {
    gl.activeTexture(gl.TEXTURE7); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (data) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }
    else gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function init(sharedGl) {
    gl = sharedGl; ok = false; T = null; making = null; W = H = 0; layer = null; wet = false; kept = []; soaked = null; damp = new WeakMap(); dried = new WeakMap(); stampTex.clear(); studioTip = studioPaper = null; paperTex = swt = swTex = swKey = null; pr = {};
    try {
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('실수 버퍼를 지원하지 않아요');
      gl.getExtension('OES_texture_float_linear');
      pr = { stamp: prog(VS_STAMP, FS_STAMP), dist: prog(VS_SEG, FS_DIST), dab: prog(VS_SEG, FS_DAB), fresh: prog(VS_FRESH, FS_FRESH), mark: prog(VS_SEG, FS_MARK), sync: prog(VS_SEG, FS_SYNC), uv: prog(VS_SEG, FS_UV) };
      for (const [k, s] of Object.entries({ sweep: FS_SWEEP, depo: FS_DEPO, under: FS_UNDER, color: FS_COLOR, water: FS_WATER, time: FS_TIME, stream: FS_STREAM, collide: FS_COLLIDE, out: FS_OUT, keep: FS_KEEP, combine: FS_COMBINE, cover: FS_COVER, soak: FS_SOAK, who: FS_WHO })) pr[k] = prog(FULL, s);
      vaoFull = gl.createVertexArray(); quad = gl.createVertexArray(); gl.bindVertexArray(quad);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      for (const [i, n, o] of [[1, 4, 0], [2, 4, 16], [3, 2, 32]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(i, 1); }
      strip = gl.createVertexArray(); gl.bindVertexArray(strip); const [mv, mi] = ribbon(); strip.n = mi.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, mv, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mi, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      for (const [i, n, o] of [[1, 4, 0], [2, 4, 16], [3, 4, 32], [4, 2, 48]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 56, o); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null);
      const px = new Uint8Array(512 * 512 * 4); let s = 0x12345678; for (let i = 0; i < px.length; i++) { s = s * 48271 % 2147483647; px[i] = s & 255; }
      rndTex = image(gl.RGBA8, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px, gl.LINEAR, gl.REPEAT);
      mixTex = image(gl.RGBA32F, 48, 1, gl.RGBA, gl.FLOAT, packOilRgbPairs(ATELIER_RGB_PAIRS));
      paperTex = image(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([147, 147, 147, 255]));
      ok = true;
    } catch (e) { console.error('수채화를 켜지 못했어요', e); ok = false; }
    return ok;
  }

  const loading = new Map();
  function asset(url, done) {
    if (typeof Image === 'undefined') return Promise.resolve();
    if (!loading.has(url)) loading.set(url, new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => { loading.delete(url); rej(new Error('수채 붓 그림을 읽지 못했어요: ' + url)); }; BrushPack.image(im, url); }));
    return loading.get(url).then(done);
  }

  function prepare(id) {
    if (!ok) return Promise.resolve();
    const s = WC_SPECS[id] || WC_SPECS.basic, g = gl, jobs = [];
    if (s.stamp && !stampTex.has(s.stamp)) jobs.push(asset(`assets/studio/stamp/${s.stamp}.png`, im => { if (gl !== g || !ok || stampTex.has(s.stamp)) return; const t = image(gl.RGBA8, im.naturalWidth, im.naturalHeight, gl.RGBA, gl.UNSIGNED_BYTE, im, gl.LINEAR);
      stampTex.set(s.stamp, t); }));
    jobs.push(asset('assets/studio/paper/mat_gem_3.png', im => { if (gl === g && ok && !paperTex.full) { paperTex = image(gl.RGBA8, im.naturalWidth, im.naturalHeight, gl.RGBA, gl.UNSIGNED_BYTE, im); paperTex.full = true; } }));
    return Promise.all(jobs);
  }
  const ready = id => { const s = WC_SPECS[id] || WC_SPECS.basic; return !s.stamp || stampTex.has(s.stamp) || typeof Image === 'undefined'; };

  function fbo(ts) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('수채화 버퍼를 만들 수 없어요'); return f;
  }
  function free() { if (!T) return; for (const t of T.all) gl.deleteTexture(t); for (const f of T.fbos) gl.deleteFramebuffer(f); if (T.zb) gl.deleteRenderbuffer(T.zb); T = null; W = H = 0; }
  // A buffer takes its graphics memory when it is first written, not when it is made, and for a large drawing all of
  // them together held up the first stroke. grow() makes and clears one per call, so an idle screen can spread that out.
  let making = null;
  const fits = (w, h) => !!T && w === W && h === H;
  function unmake() { if (!making) return; for (const t of Object.values(making.t)) gl.deleteTexture(t); making = null; }
  function grow(w, h) {
    if (!ok || layer || gl.isContextLost() || fits(w, h)) return false;
    if (!making || making.w !== w || making.h !== h) { unmake(); free(); making = { w, h, t: {} }; }
    const next = sheets(w, h).find(([k]) => !making.t[k]); if (!next) { ensure(w, h); done(); return false; }
    const [k, fmt, a, b] = next; let f = null;
    try { f = fbo([making.t[k] = image(fmt, a, b)]); gl.disable(gl.SCISSOR_TEST); wipe(f); gl.flush(); return true; }
    catch (err) { unmake(); throw err; } finally { if (f) gl.deleteFramebuffer(f); done(); }
  }
  const sheets = (w, h) => { const F4 = gl.RGBA16F, B4 = gl.RGBA8; return [['V0', F4, w, h], ['V1', F4, w, h], ['C0', B4, w, h], ['C1', B4, w, h], ['R0', gl.R16F, w, h], ['R1', gl.R16F, w, h], ['S', F4, w, h], ['D1', B4, w, h], ['D4', B4, w, h], ['TS', gl.RG16F, w, h], ['SW', gl.R8, w, h], ['NEW', gl.R8, w, h], ['DI', F4, w, h], ['F', gl.R8, Math.ceil(w / 2), Math.ceil(h / 2)], ['O', B4, w, h], ['X', B4, w, h]]; };
  function ensure(w, h) {
    if (fits(w, h)) return;
    free(); if (making && (making.w !== w || making.h !== h)) unmake();
    const fw = Math.ceil(w / 2), fh = Math.ceil(h / 2), had = making ? making.t : {}, m = {}; making = null;
    for (const [k, fmt, a, b] of sheets(w, h)) m[k] = had[k] || image(fmt, a, b);
    const V = [m.V0, m.V1], C = [m.C0, m.C1], R = [m.R0, m.R1], { S, D1, D4, TS, SW, NEW, DI, F, O, X } = m, TL = image(gl.RG32F, Math.ceil(w / TILE) + 1, Math.ceil(h / TILE) + 1), LV = image(gl.RGBA8, Math.ceil(w / TILE), Math.ceil(h / TILE));
    T = { V, C, R, S, D1, D4, TS, SW, NEW, DI, F, O, X, TL, LV, fw, fh, i: { V: 0, C: 0, R: 0 }, all: [...V, ...C, ...R, S, D1, D4, TS, SW, NEW, DI, F, O, X, TL, LV], fbos: [] };
    const mk = (...t) => { const f = fbo(t); T.fbos.push(f); return f; };
    T.f = { sim: [mk(V[0], C[0], R[0]), mk(V[1], C[1], R[1])], C: C.map(t => mk(t)), wat: [mk(V[0], R[0]), mk(V[1], R[1])], D1: mk(D1), D4: mk(D4), TS: mk(TS), SW: mk(SW), S: mk(S), NEW: mk(NEW), DI: mk(DI), F: mk(F), O: mk(O), X: mk(X) };
    W = w; H = h; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function wipe(f, v = [0, 0, 0, 0], k = 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearBufferfv(gl.COLOR, k, v); }
  function clearState() { prev = null;
    if (T) {
      gl.disable(gl.SCISSOR_TEST);
      for (const f of T.f.sim) { wipe(f, [0, 0, 100, 0], 0); wipe(f, [0, 0, 0, 0], 1); wipe(f, [0, 0, 0, 0], 2); }
      for (const f of [T.f.D1, T.f.D4, T.f.TS, T.f.SW, T.f.S, T.f.NEW, T.f.F, T.f.O]) wipe(f);
      wipe(T.f.DI, [1e3, 0, 0, 0]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    bbox.x0 = bbox.y0 = Infinity; bbox.x1 = bbox.y1 = -Infinity; segs = []; fresh = []; stamps = []; held = pend = null; stale = false; ahead = 0; left = [[], []]; shown = true;
  }

  let lock = false, clip = null, selT = null;
  function lay() {
    const pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), put = (t, c = layer.canvas) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); };
    lock = !!layer.alphaLock; for (const [k, on] of [['org', lock || clip || (medium.transparency > 0 || medium.soft > 0)], ['sel', clip]]) if (on && !T[k]) { T[k] = image(gl.RGBA8, W, H); T.all.push(T[k]); }
    gl.activeTexture(gl.TEXTURE7); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); put(T.C[0]); put(T.C[1]); if (lock || clip || (medium.transparency > 0 || medium.soft > 0)) put(T.org); if (clip) put(T.sel, clip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pm);
    soak(); shown = false; show([0, 0, W, H]); done();
  }

  const KEEP_LIMIT = 96 * 1024 * 1024; let kept = [], damp = new WeakMap(), dried = new WeakMap(), soaked = null;
  function keepWater() {
    if (!T || !layer || gl.isContextLost()) return null;
    const b = { ...bbox }; if (soaked) { b.x0 = Math.min(b.x0, soaked.x); b.y0 = Math.min(b.y0, soaked.y); b.x1 = Math.max(b.x1, soaked.x + soaked.w); b.y1 = Math.max(b.y1, soaked.y + soaked.h); }
    const [x, y, w, h] = area(b); if (!(w > 0 && h > 0)) return null;
    const t = image(gl.RGBA16F, w, h), f = fbo([t]); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h);
    pass(pr.keep, f, { uV: cur('V'), uR: cur('R') }, u => gl.uniform2i(u.uAt, x, y)); done(); gl.deleteFramebuffer(f);
    return trackWater({ tex: t, x, y, w, h, canvas: layer.canvas, W, H, bytes: w * h * 8 });
  }
  // Preserve the stronger moisture at overlaps without restoring old color pixels.
  function combineWater(a, b) {
    if (!a || !b) return a || b;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const w = Math.max(a.x+a.w, b.x+b.w)-x, h = Math.max(a.y+a.h, b.y+b.h)-y;
    const tex = image(gl.RGBA16F, w, h);
    let f;
    try {
      f = fbo([tex]);
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h);
      pass(pr.combine, f, {uA:a.tex, uB:b.tex}, u => {
        gl.uniform2i(u.uA0, x-a.x, y-a.y); gl.uniform2i(u.uB0, x-b.x, y-b.y);
      });
    } catch (err) { gl.deleteTexture(tex); throw err; }
    finally { done(); if (f) gl.deleteFramebuffer(f); }
    return trackWater({ tex, x, y, w, h, canvas:a.canvas, W:a.W, H:a.H, bytes:w*h*8 });
  }
  // Oil laid over a wash seals it: the wash must not carry the oil along later.
  // r = { x, y, w, h }, mask = one byte per pixel of r, above zero where oil went down.
  // The wash also dries a little way around the oil, or its water would seep back under.
  function coverWater(k, r, mask, pad = 8) {
    if (!k?.tex || !ok || gl.isContextLost()) return k;
    const w = r.w + 2 * pad, h = r.h + 2 * pad, x = r.x - pad, y = r.y - pad;
    if (x >= k.x + k.w || y >= k.y + k.h || x + w <= k.x || y + h <= k.y) return k;
    // Widen along rows, then along columns.
    const row = new Uint8Array(w * h), px = new Uint8Array(w * h * 4);
    for (let j = 0; j < r.h; j++) for (let i = 0, last = -1e9, o = (j + pad) * w; i < w; i++) { if (i < r.w && mask[j * r.w + i]) last = i; if (i - last <= 2 * pad) row[o + i] = 1; }
    for (let i = 0; i < w; i++) for (let j = 0, last = -1e9; j < h; j++) { if (j + pad < h && row[(j + pad) * w + i]) last = j + pad; if (j - last <= pad) px[(j * w + i) * 4] = 255; }
    const m = image(gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const tex = image(gl.RGBA16F, k.w, k.h); let f;
    try {
      f = fbo([tex]); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, k.w, k.h);
      pass(pr.cover, f, { uW: k.tex, uM: m }, u => gl.uniform2i(u.uAt, k.x - x, k.y - y));
    } catch (err) { gl.deleteTexture(tex); throw err; }
    finally { done(); if (f) gl.deleteFramebuffer(f); gl.deleteTexture(m); }
    return trackWater({ ...k, tex, used: false, dryOwner: null, bytes: k.w * k.h * 8 });
  }
  function trackWater(k) {
    kept.push(k);
    let sum = kept.reduce((s, v) => s + v.bytes, 0);
    for (const v of [...kept]) { if (sum <= KEEP_LIMIT) break; if (v === k || v.used || v.dryOwner?.deref()) continue; gl.deleteTexture(v.tex); v.tex = null; sum -= v.bytes; kept.splice(kept.indexOf(v), 1); }
    return k;
  }
  // Active dry snapshots must survive the eviction of undo textures.
  function setDried(l, k) {
    const old = dried.get(l);
    if (old) old.dryOwner = null;
    if (k?.tex) {
      dried.set(l, k);
      if (typeof WeakRef !== 'undefined') k.dryOwner = new WeakRef(l);
    } else dried.delete(l);
  }
  function driedOf(l) {
    const k = dried.get(l);
    return k?.tex && k.canvas === l.canvas && k.W === l.canvas.width && k.H === l.canvas.height ? k : null;
  }
  function setWater(l, k) { const o = damp.get(l); if (o) o.used = false; if (k && k.tex) { k.used = true; damp.set(l, k); } else damp.delete(l); }
  const waterOf = l => { const k = damp.get(l); return k && k.tex && k.canvas === l.canvas ? k : null; };
  function soak() {
    const k = waterOf(layer); soaked = null; if (!k || k.W !== W || k.H !== H) return;
    gl.disable(gl.BLEND); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(k.x, k.y, k.w, k.h);
    for (const f of T.f.wat) pass(pr.soak, f, { uW: k.tex }, u => gl.uniform2i(u.uAt, k.x, k.y)); gl.disable(gl.SCISSOR_TEST); soaked = k;
  }

  const tuned = (s, o) => o ? { ...s, spaceX: o.space ?? s.spaceX, scatY: o.scat != null ? o.scat / 2 : s.scatY, jitR: o.jr ?? s.jitR, jitA: o.ja ?? s.jitA, angle: o.angle || 0, head: o.head } : s;

  let swt = null, swTex = null, swKey = null, newC = 'NEWc';
  function useSwatch(s, joined) {
    swt = s || null; newC = joined ? 'NEWf' : 'NEWc'; if (!s) return;
    if (swKey !== s.px) { if (swTex) gl.deleteTexture(swTex); swTex = image(gl.RGBA8, s.w, s.h, gl.RGBA, gl.UNSIGNED_BYTE, s.px); swKey = s.px; }
    const add = (k, fmt) => { T[k] = image(fmt, W, H); T.all.push(T[k]); T.f[k] = fbo([T[k]]); T.fbos.push(T.f[k]); };
    if (spec.type === 1) { if (!T.SWc) { add('SWc', gl.RGBA8); add('NEWc', gl.RGBA8); }
      // Mirrored copies add up in one draw. Eight bits stop at 1 there, and every colour turns white where the copies meet.
      if (joined && !T.NEWf) add('NEWf', gl.RGBA16F);
      gl.disable(gl.SCISSOR_TEST); wipe(T.f.SWc); }
    else if (!T.UV) { add('UV', gl.RG16F); T.zb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.zb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, T.f.UV); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.zb); }
  }
  // Cache the median and upper relief range once per paper. A flat sheet has no gaps.
  const reliefCache = new WeakMap();
  function paperRelief(src) {
    if (!src) return paperTex.full ? [196,30] : [0,0];
    if (reliefCache.has(src)) return reliefCache.get(src);
    const tile = document.createElement('canvas');
    tile.width = src.width; tile.height = src.height;
    const ctx = tile.getContext('2d');
    ctx.drawImage(src,0,0);
    const pixels = ctx.getImageData(0,0,tile.width,tile.height).data;
    const hist = new Uint32Array(256);
    for (let i=0;i<pixels.length;i+=4) hist[pixels[i]]++;
    function percentile(q) {
      let n = pixels.length/4*q;
      for (let i=0;i<256;i++) if ((n-=hist[i])<=0) return i;
      return 255;
    }
    const mid = percentile(.5), span = percentile(.95)-mid;
    const range = [mid, span > 0 ? Math.max(span,30) : 0];
    reliefCache.set(src,range);
    return range;
  }

  function begin(layerObj, w, h, specId, maps = [], sel = null, set = null, swatch = null) {
    if (!ok || gl.isContextLost()) return false;
    ensure(w, h);
    if (layer !== layerObj) medium = {...wcMediumParams(set?.medium),soft:set?.material?.soft||0};
    if (layer !== layerObj) { clearState(); layer = layerObj; clip = sel; version++; clk = tickN = 0; lastDep = -1e9; unpark(); lay(); }
    else if (!wet) { flush(); clk += Math.max(0, Math.floor((performance.now() - last) * 0.06)); tickN = clk; }
    last = performance.now();
    if (tickN > clk || pend) paint(false);
    function replaceMaterial(old, src) {
      if (old && old.source === src) return old;
      if (old) gl.deleteTexture(old);
      if (!src) return null;
      const t = image(gl.RGBA8,src.width,src.height,gl.RGBA,gl.UNSIGNED_BYTE,src,gl.LINEAR);
      t.source = src;
      return t;
    }
    studioTip = replaceMaterial(studioTip,set?.material?.tip);
    studioPaper = replaceMaterial(studioPaper,set?.material?.paper);
    // Native splatter stamps contain many drops, each much smaller than the tip.
    medium = {...wcMediumParams(set?.medium), spectral:!!set?.spectral, soft:set?.material?.soft||0, strength:set?.material?.strength??100, radius:0,
      dropScale:specId==='splatter' && !studioTip ? .14 : 1, relief:paperRelief(set?.material?.paper)};
    const excess = Math.max(0,medium.sediment-0.5);
    const limit = 0.34;
    if (excess) medium.sediment=0.5+limit*(1-Math.exp(-excess/limit));
    FREEZE = medium.seconds;
    LIFE = Math.round(FREEZE * 60);
    spec = tuned(WC_SPECS[specId] || WC_SPECS.basic, set);
    if (studioTip) spec = { ...spec, type:1, stamp:'studio', spaceX:spec.type === 1 ? spec.spaceX : WC_SPECS.round.spaceX };
    held = null; const hair=set?.hair?.enabled?set.hair:null; useSwatch(swatch, maps.length > 0 && !hair); const gen = { d: 0, t: 0, seed: 1 + Math.floor(Math.random() * 2147483645), n: -1 };
    copies=[null,...maps].map(m=>({m,id:++ids,head:true,gen:{...gen},profile:hair}));
    return true;
  }

  // Strengths tuned by eye: mixing stays visible.
  const COAT = [0.35, 0.35, 0.6], self = { who: 0, on: false };
  // Which brush laid the paint below (see Makers in app.js), for the stroke that starts now.
  function makers(by, who, other) {
    self.who = who; self.on = false; if (!T) return;
    if (!by || by.length !== W * H) by = null;
    for (const k of ['BY', 'BI']) if (!T[k]) { T[k] = image(gl.R8, W, H); T.all.push(T[k]); T.f[k] = fbo([T[k]]); T.fbos.push(T.f[k]); }
    const al = gl.getParameter(gl.UNPACK_ALIGNMENT), pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.BI); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (by) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.UNSIGNED_BYTE, by); else wipe(T.f.BI);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, al); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pm); gl.activeTexture(gl.TEXTURE0);
    // Paint without a record counts as `other`, bare paper as nothing.
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, W, H);
    pass(pr.who, T.f.BY, { uB: T.BI, uC: cur('C') }, u => gl.uniform1f(u.uOther, other / 255)); done(); self.on = true;
  }

  let piece = 0, held = null, pend = null, copies = [], ids = 0;

  const moved = ({ c, s, flip, cx, cy }, q) => {
    const k = flip ? -1 : 1, o = []; for (let i = 0; i < 8; i += 2) { const x = q.c[i] - cx, y = q.c[i + 1] - cy; o.push(cx + c * x - k * s * y, cy + s * x + k * c * y); }
    // Turn the pen azimuth with the copy, as mirrorPoints does for the other brushes: t + az, or t - az when mirrored.
    const t = Math.atan2(s, c), turn = v => flip ? t - v : t + v, a = q.a.slice(), b = q.b.slice(); a[3] = turn(a[3]); b[3] = turn(b[3]);
    return { c: o, a, b };
  };
  const c01 = v => Math.min(1, Math.max(0, v)), rad = (size, p, R, v) => Math.max(1e-3, size * 0.5 * (R ? DynRange.mul(R.W, v, c01(p)) : 1 - spec.pRadius[0] + spec.pRadius[0] * c01(p) ** spec.pRadius[1])), wet1 = (p, R, v) => R ? DynRange.mul(R.F, v, c01(p)) : p;
  function bundlePath(o,L){
    const path=o.profile?L.map((q,i)=>{
      const paths=o.strands.map(hair=>HairLab.path({hair,head:o.head&&i===0},q,o.profile));
      if(paths.length===1)return paths[0];
      // Combine subpixel footprints, preserving the centroid and total ink width.
      const mid=paths[0];
      for(const other of paths.slice(1)){
        for(let j=0;j<8;j++)mid.c[j]+=other.c[j];
        for(const key of ['a','b'])for(let j=0;j<2;j++)mid[key][j]+=other[key][j];
      }
      for(let j=0;j<8;j++)mid.c[j]/=paths.length;
      for(const key of ['a','b'])mid[key][1]/=paths.length;
      return mid
    }):L;
    return o.m?path.map(q=>moved(o.m,q)):path
  }
  function curve(c, size, p0, p1, az0, az1, rgb, wat, flw = 1, at = null, tail = false, k0 = 1, k1 = 1, R = null, v0 = 0, v1 = 0, time = null) {
    if (!ok || !layer) return;
    if(copies[0]?.profile&&!copies[0].strands){
      const p=copies[0].profile;
      const groups=p.layout!=="own"?p.count:Math.min(p.count,32,Math.max(3,Math.floor(size/(p.shape==='split'?6:3))));
      copies=copies.flatMap(o=>Array.from({length:groups},(_,i)=>{
        const start=Math.round(p.count*i/groups),end=Math.round(p.count*(i+1)/groups);
        return {...o,id:++ids,gen:{...o.gen},strands:Array.from({length:end-start},(_,j)=>({index:start+j,seed:o.gen.seed%65536}))}
      }))
    }
    if (!pend || at == null || pend.at !== at) { flush(); tickN = Math.max(tickN, clk) + 1; pend = { at, tick: tickN, tail, L: [] }; }
    if (medium.soft) medium.radius=ProcGen.liveRadius(size*medium.dropScale,medium.soft);
    held = null; ink = rgb; water = wat ?? 1; flow = flw; wet = true;
    pend.L.push({ c, time, load:[p0,p1], a: [rad(size * k0, p0, R, v0) * 2, wet1(p0, R, v0) * k0, 0, az0], b: [rad(size * k1, p1, R, v1) * 2, wet1(p1, R, v1) * k1, 0, az0 + Math.atan2(Math.sin(az1 - az0), Math.cos(az1 - az0))] });
  }

  function flush() {
    if (!pend) return; const { L, tick, tail } = pend, n = L.length; pend = null; lastDep = tick / 60; for(const o of copies)o.gen.n++;
    L.forEach((q, i) => { q.a[2] = tick - 1 + (tail ? 0 : i / n); q.b[2] = tick - 1 + (tail ? 0 : (i + 1) / n); });
    // One paint step (n) covers the bundles of one brush head, or the mirrored copies of one curve.
    // Copies keep their own region (k). Heads are not joined: thousands of marks in one draw run slower.
    const once = new Map(), curves = new Map(), copyNo = new Map(), idOf = key => { if (!once.has(key)) once.set(key, ++piece); return once.get(key); };
    const tagOf = o => {
      if (!copyNo.has(o.m)) copyNo.set(o.m, copyNo.size); const copy = copyNo.get(o.m), at = curves.get(o) || 0; curves.set(o, at + 1);
      return { n: idOf(o.profile ? 'head' + copy : 'curve' + at), k: copy };
    };
    for (const o of copies) { const mir = spec.mirror && o.m && o.m.flip ? Math.atan2(o.m.s, o.m.c) : null; for (const f of WCGen.fit(bundlePath(o,L))) for (const q of WCGen.cut(f)) {
      const c = q.c, ra = q.a[0] / 2, rb = q.b[0] / 2, ta = q.a[2] / 60, tb = q.b[2] / 60, pv = v => Math.max(spec.remapMin, c01(v)), N = WCGen.count(c, 0.5), X = WCGen.ctl(c, 0), Y = WCGen.ctl(c, 1); let x0 = c[0], y0 = c[1];
      if (o.head) { X[0] = X[1]; Y[0] = Y[1]; }
      segs.push({ id: o.id, tick, v: [X[1], Y[1], X[2], Y[2], ra, rb, tb, ta], b: [X[0], Y[0], 2 * ta - tb], e: [X[3], Y[3], 2 * tb - ta] });

      const D = WCGen.dabs(q, spec, o.gen, o.head, mir), dab = spec.type === 1, tag = { t: tick / 60, ...tagOf(o), mir: mir != null, v: dab ? [0, 0] : [(X[2] - X[1]) / Math.max(tb - ta, 0.001), (Y[2] - Y[1]) / Math.max(tb - ta, 0.001)] };
      if (dab) for (const [x, y, r, p, z, t] of D) { stamps.push(Object.assign([x, y, r, p, z, tick / 60, mir != null ? 1 : 0, 0, 0, 0], tag)); fresh.push(Object.assign([x, y, x, y, r, r, p, p, t, t], tag)); }
      for (let i = 1; i <= N; i++) {
        const k = i / N, h = (i - 1) / N, [x, y] = WCGen.at(c, k), m = (a, b, u) => a + (b - a) * u, r = m(ra, rb, k), e = Math.max(ra, rb) + Math.min(128, Math.max(96, ra, rb)) + 2;
        if (!dab && D.length) fresh.push(Object.assign([x0, y0, x, y, m(ra, rb, h), r, pv(m(q.a[1], q.b[1], h)), pv(m(q.a[1], q.b[1], k)), m(ta, tb, h), m(ta, tb, k)], tag, { z: [m(q.a[3], q.b[3], h), m(q.a[3], q.b[3], k)] }));
        bbox.x0 = Math.min(bbox.x0, x0 - e, x - e); bbox.y0 = Math.min(bbox.y0, y0 - e, y - e); bbox.x1 = Math.max(bbox.x1, x0 + e, x + e); bbox.y1 = Math.max(bbox.y1, y0 + e, y + e); x0 = x; y0 = y;
      }
      o.head = false;
    } }
  }

  function deposit(x, y, size, p, rgb, wat, flw = 1, az = 0, at = null, R = null) { if (ok && layer) held = [x, y, size, p, rgb, wat, flw, az, at, R]; }
  function lift() { if (!held || !layer) return; const [x, y, size, p, rgb, wat, flw, az, , R] = held; curve(WCGen.tap(x, y).c, size, p, p, az, az, rgb, wat, flw, {}, false, 1, 1, R); }

  const area = b => { const x = Math.max(0, Math.floor(b.x0)), y = Math.max(0, Math.floor(b.y0)); return [x, y, Math.min(W, Math.ceil(b.x1)) - x, Math.min(H, Math.ceil(b.y1)) - y]; };
  // rects: draw only there, one after the other; each(uniforms, index) runs before every one.
  function pass(P, f, texs, set, rects, each) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.useProgram(P.p); let i = 0;
    for (const [k, t] of Object.entries(texs)) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[k], i++); }
    if (set) set(P.u);
    gl.bindVertexArray(vaoFull); if (!rects) { gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
    rects.forEach((r, i) => { gl.scissor(...r); if (each) each(P.u, i); gl.drawArrays(gl.TRIANGLES, 0, 3); });
  }
  function batch(P, f, list, eq, set, w = W, h = H) {
    if (!list.length) return; const d = new Float32Array(list.length * 10); list.forEach((v, i) => d.set(v, i * 10));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(P.p); gl.uniform2f(P.u.uRes, W, H); if (set) set(P.u);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); if (eq) { gl.enable(gl.BLEND); gl.blendEquation(eq); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND);
    gl.bindVertexArray(quad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, W, H);
  }

  let stale = false, left = [[], []];
  function sync(w) { const L = left[w]; left[w] = []; if (!L.length) return; gl.disable(gl.SCISSOR_TEST); const P = pr.sync; batch(P, T.f.sim[w], L, null, () => { ['V', 'C', 'R'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[k][1 - w]); gl.uniform1i(P.u['u' + k], i); }); }); }
  const flipAll = () => { flip('V'); flip('C'); flip('R'); };
  const cur = k => T[k][T.i[k]], nxt = k => T.f[k][1 - T.i[k]], flip = k => { T.i[k] = 1 - T.i[k]; };
  function align() { if (T.i.C !== T.i.V) { [T.C[0], T.C[1]] = [T.C[1], T.C[0]]; for (const k of [0, 1]) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.f.sim[k]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, T.C[k], 0); } T.f.C.reverse(); T.i.C = T.i.V; } }
  // ahead: pieces painted since the last collide. After an even number the last piece wrote the older buffer, so
  // settle() copies that piece into the newer buffer and makes it current, like one more empty piece would.
  // Odd counts are left alone. evenFix: false in a WC_SPECS entry turns it off for that brush; window.__evenFix (0/1) overrides.
  let ahead = 0;
  const evenOn = () => typeof window !== 'undefined' && window.__evenFix != null ? !!window.__evenFix : spec.evenFix !== false;
  function settle() { if (ahead && !(ahead & 1) && evenOn()) { align(); sync(1 - T.i.V); flipAll(); ahead++; } }

  function paint(flow = true, cap = Infinity) {
    flush();
    if (tickN <= clk) { fresh = []; stamps = []; return 0; }
    const F = fresh, S = stamps, k = v => Math.round(v * 60), top = Math.min(tickN, clk + cap); let c = 0;
    while (clk < top) {
      const e = ++clk; fresh = F.filter(v => k(v.t) === e); stamps = S.filter(v => k(v[5]) === e); if (flow) age(1);
      for (const v of fresh) { const R = Math.max(v[4], v[5]), x = R + Math.min(128, Math.max(96, 2 * R)); touch(Math.min(v[0], v[2]) - x, Math.min(v[1], v[3]) - x, Math.max(v[0], v[2]) + x, Math.max(v[1], v[3]) + x); }
      hatch(); parts(e / 60, 1); if (flow) tickSim(1); c++;
    }
    fresh = F.filter(v => k(v.t) > clk); stamps = S.filter(v => k(v[5]) > clk); return c;
  }

  function parts(t, many) {
    const steps = new Map(), marks = new Map();
    for (const [list, to] of [[fresh, steps], [stamps, marks]]) for (const v of list) { const l = to.get(v.n); if (l) l.push(v); else to.set(v.n, [v]); }
    for (const [n, list] of steps) { fresh = list; stamps = marks.get(n) || []; paintPart(t, many); }
  }
  // Two regions become one when that leaves fewer pixels to draw than drawing the overlap twice.
  function joinRects(list) {
    const L = list.slice(), size = r => r[2] * r[3];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), u = [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
      if (size(u) <= size(a) + size(b)) { L[i] = u; L.splice(j, 1); i = -1; break; }
    }
    return L;
  }
  function paintPart(t, many) {
    if (!fresh.length) return;
    const own = new Map();
    for (const v of fresh) { let b = own.get(v.k); if (!b) own.set(v.k, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, vel: v.v }); const m = Math.max(v[4], v[5]) * 2.1 + 130; b.x0 = Math.min(b.x0, v[0] - m, v[2] - m); b.x1 = Math.max(b.x1, v[0] + m, v[2] + m); b.y0 = Math.min(b.y0, v[1] - m, v[3] - m); b.y1 = Math.max(b.y1, v[1] + m, v[3] + m); }
    const heads = [...own.values()].map(b => ({ q: area(b), vel: b.vel })).filter(h => h.q[2] > 0 && h.q[3] > 0); if (!heads.length) { fresh = []; stamps = []; return; }
    const rects = joinRects(heads.map(h => h.q)), all = area({ x0: Math.min(...rects.map(r => r[0])), y0: Math.min(...rects.map(r => r[1])), x1: Math.max(...rects.map(r => r[0] + r[2])), y1: Math.max(...rects.map(r => r[1] + r[3])) });
    const clear = (f, v) => { for (const r of rects) { gl.scissor(...r); wipe(f, v); } gl.scissor(...all); };
    gl.disable(gl.BLEND); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST);

    const pull = (f, t) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); for (const q of rects) gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, q[0], q[1], q[0], q[1], q[2], q[3]); };
    clear(T.f.DI, [1e3, 0, 1e3, 0]); batch(spec.type === 1 ? pr.dab : pr.dist, T.f.DI, fresh, spec.type === 1 ? null : gl.MIN, u => {
      gl.uniform1f(u.uNow,t);
      if(spec.type!==1){
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,studioPaper||paperTex);
        gl.uniform1i(u.uSheet,0);gl.uniform1f(u.uWetLoad,water);
      }
    });
    const time = u => gl.uniform1f(u.uNow, t), step = (k, P, tx, set) => { const f = k === 'TS' ? T.f.S : T.f.X; pass(pr[P], f, tx, u => { time(u); if (set) set(u); }, rects); gl.scissor(...all); pull(f, T[k]); };
    const SW = swt && spec.type === 1 ? 'SWc' : 'SW', NW = swt && spec.type === 1 ? newC : 'NEW';
    if (spec.type === 1) {
      clear(T.f[NW]); const tip = studioTip || stampTex.get(spec.stamp);
      if (tip) batch(pr.stamp, T.f[NW], stamps, gl.FUNC_ADD, u => { [tip, swt ? swTex : tip].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.uniform1i(u.uTip, 0); gl.uniform1i(u.uSwt, 1); gl.uniform1i(u.uSw, swt ? 1 : 0); });
      step(SW, 'sweep', { uOld: T[SW], uNew: T[NW], uTS: T.TS, uDist: T.DI }, u => { gl.uniform1f(u.uMany, many); gl.uniform1i(u.uSw, swt ? 1 : 0); });
    } else if (swt) {
      clear(T.f.UV); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      batch(pr.uv, T.f.UV, fresh.map(v => { const c = v.slice(0, 10); c[6] = v.z[0]; c[7] = v.z[1]; if (v.mir) c[8] = c[9] = -1; return c; }), null); gl.disable(gl.DEPTH_TEST);
    }
    step('D1', 'depo', { uOld: T.D1, uSweep: T[SW], uDist: T.DI, uTS: T.TS }, u => { gl.uniform1f(u.uFlow, flow); gl.uniform1f(u.uInkA, ink[3] ?? 1); gl.uniform2f(u.uPA, ...spec.pAlpha); gl.uniform1i(u.uType, spec.type); });
    step('D4', 'under', { uOld: T.D4, uC: cur('C'), uTS: T.TS, uDist: T.DI, uMix: mixTex });
    align(); if (stale) { flipAll(); stale = false; } ahead++; const w = 1 - T.i.V; sync(w); gl.enable(gl.SCISSOR_TEST);
    pass(pr.color, T.f.C[w], { uC: cur('C'), uR: cur('R'), uPaper: studioPaper || paperTex, uRnd: rndTex, uD1: T.D1, uD4: T.D4, uSweep: T[SW], uTS: T.TS, uDist: T.DI, uMix: mixTex, uSwt: swt ? swTex : mixTex, uUV: swt && spec.type !== 1 ? T.UV : T.DI, uBy: self.on && T.BY ? T.BY : T.DI }, u => { time(u); gl.uniform1i(u.uSelf, self.on && T.BY ? self.who : 0); gl.uniform3f(u.uCoat, ...COAT); gl.uniform1i(u.uSpectral,medium.spectral?1:0); gl.uniform2f(u.uRelief,...medium.relief); gl.uniform3f(u.uWash,medium.sediment,medium.backrun,water); gl.uniform1i(u.uSw, swt ? (spec.type === 1 ? 1 : 2) : 0); gl.uniform4f(u.uInk, ink[0], ink[1], ink[2], ink[3] ?? 1); gl.uniform1i(u.uType, spec.type); }, rects);
    pass(pr.water, T.f.wat[w], { uV: cur('V'), uR: cur('R'), uD1: T.D1, uDist: T.DI, uRnd: rndTex, uTS:T.TS, uSweep:T[SW] }, u => { time(u); gl.uniform1i(u.uType,spec.type); gl.uniform1f(u.uBloom,medium.backrun); gl.uniform1f(u.uWater, water); }, heads.map(h => h.q), (u, i) => { gl.uniform2f(u.uVel, ...heads[i].vel); gl.uniform2f(u.uOff2, Math.random(), Math.random()); }); flipAll(); left[1 - w] = left[1 - w].concat(fresh);
    step('TS', 'time', { uTS: T.TS, uD1: T.D1, uDist: T.DI });
    gl.disable(gl.SCISSOR_TEST); batch(pr.mark, T.f.F, fresh, gl.MAX, u => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.D1); gl.uniform1i(u.uD1, 0); }, T.fw, T.fh);
    gl.disable(gl.SCISSOR_TEST); fresh = []; stamps = []; shown = false;
  }

  function strips() {
    const L = []; let c = null, id = null, raw = null, l2 = 0;
    for (const s of segs.slice().sort((a, b) => a.id - b.id)) {
      const v = s.v, b = s.b, dx = v[2] - v[0], dy = v[3] - v[1], e = dx * dx + dy * dy;
      const thr = c && Math.min(c.r1, c.r2), d = raw && raw[0] * dx + raw[1] * dy;
      if (!c || id !== s.id || (thr <= l2 && thr <= e && c.r2 * 0.2 <= e && !(d > Math.cos(0.5235602) && d <= 1))) {
        c = { x: [b[0], v[0], v[2], s.e[0]], y: [b[1], v[1], v[3], s.e[1]], t: [b[2], v[7], v[6], s.e[2]], r1: v[4], r2: v[5], head: id !== s.id }; id = s.id; raw = [dx, dy]; l2 = e; c.dir = e >= Math.min(c.r1, c.r2); L.push(c); continue;
      }
      c.x[2] = v[2]; c.x[3] = 2 * v[2] - v[0]; c.y[2] = v[3]; c.y[3] = 2 * v[3] - v[1]; c.t[2] = v[6]; c.t[3] = 2 * v[6] - v[7]; c.r2 = Math.max(c.r2, v[5]);
      const w = c.x[2] - c.x[1], h = Math.abs(w) * 0.3 / Math.max(1e-10, Math.min(c.r1, c.x[2])); if (h < c.t[2] - c.t[1]) { c.t[1] = c.t[2] - h; c.t[0] = c.t[1] - h; }
      if (!c.dir) { const k = c.y[2] - c.y[1]; raw = [w, k]; l2 = w * w + k * k; c.dir = l2 >= Math.min(c.r1, c.r2); }
    }
    for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; if (b.head) { for (const k of ['x', 'y', 't']) { a[k][3] = a[k][2]; b[k][0] = b[k][1]; } continue; }
      a.r2 = b.r1 = Math.max(a.r2, b.r1); for (const k of ['x', 'y', 't']) { b[k][0] = a[k][1]; a[k][3] = b[k][2]; } }
    return L;
  }
  function tickSim(count) {
    const t = now(); segs = segs.filter(s => t - s.v[6] < FREEZE); if (!segs.length) return;

    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const a of tiles.values()) { b.x0 = Math.min(b.x0, a.i * TILE); b.y0 = Math.min(b.y0, a.j * TILE); b.x1 = Math.max(b.x1, (a.i + 1) * TILE); b.y1 = Math.max(b.y1, (a.j + 1) * TILE); }
    const n = [Math.max(b.x0, bbox.x0), Math.max(b.y0, bbox.y0), Math.min(b.x1, bbox.x1), Math.min(b.y1, bbox.y1)]; if (!(n[2] > n[0] && n[3] > n[1])) return;

    const p = prev || n, q = area({ x0: Math.min(n[0], p[0]), y0: Math.min(n[1], p[1]), x1: Math.max(n[2], p[2]), y1: Math.max(n[3], p[3]) }); prev = n;

    gl.enable(gl.SCISSOR_TEST); const wipeTile = a => { const h = TILE / 2; gl.scissor(a.i * h, a.j * h, h, h); wipe(T.f.F); };
    dead.forEach(wipeTile); dead = []; for (const a of tiles.values()) { if (a.cnt < 1) { wipeTile(a); a.cnt = 4; } else a.cnt -= count; }
    gl.disable(gl.SCISSOR_TEST); corners(); const L = strips(), d = new Float32Array(L.length * 14); L.forEach((c, i) => d.set([...c.x, ...c.y, ...c.t, c.r1, c.r2], i * 14));
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f.F); gl.viewport(0, 0, T.fw, T.fh); gl.useProgram(pr.fresh.p); gl.uniform2f(pr.fresh.u.uRes, W, H); gl.uniform1f(pr.fresh.u.uNow, t); gl.uniform1f(pr.fresh.u.uLifetime, FREEZE); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.TL); gl.uniform1i(pr.fresh.u.uTile, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(strip); gl.drawElementsInstanced(gl.TRIANGLES, strip.n, gl.UNSIGNED_SHORT, 0, L.length); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(...q);

    settle(); align(); sync(1 - T.i.V); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(...q);
    const gravity = typeof wcGravityVector === "function" ? wcGravityVector() : [0, 0];
    const s = spec, common = { uRnd: rndTex, uPaper: studioPaper || paperTex };
    for (let i = 0; i < count; i++) {
      tick++; const off = [0, 1, 2, 3].map(() => Math.random());
      pass(pr.stream, T.f.S, { uV: cur('V'), uC: cur('C'), uR: cur('R'), uF: T.F, uTS: T.TS, ...common }, u => { gl.uniform2f(u.uFlowParams, medium.mobility, water > 0 ? medium.backrun : 0); gl.uniform2f(u.uGravity, ...gravity); gl.uniform4f(u.uAct, s.actCanvas, 0.02, s.water, s.waterRange); gl.uniform4f(u.uSct, 1, s.scatCanvas, 0.1, 1); gl.uniform2f(u.uEdge, s.edgeF, s.edgeW); });
      pass(pr.collide, T.f.sim[1 - T.i.V], { uV: cur('V'), uC: cur('C'), uR: cur('R'), uF: T.F, uS: T.S, uMix: mixTex, uLive: T.LV, ...common }, u => { gl.uniform2f(u.uEdge, s.edgeF, s.edgeW); gl.uniform1f(u.uBackflow,medium.backrun); gl.uniform3f(u.uMedium, medium.speed, medium.mobility, medium.sediment); gl.uniform2f(u.uDry, s.dry, s.dryRand); gl.uniform4f(u.uOff, ...off); });
      flipAll(); stale = true; ahead = 0;
    }
    gl.disable(gl.SCISSOR_TEST); shown = false;
  }
  function feather(q,preview) {
    if (!pr.feather) pr.feather=ProcGen.liveFeather(gl,fs=>prog(FULL,HEAD+fs),
      (n,fmt)=>image(fmt,n,n),t=>fbo([t]),false);
    gl.bindVertexArray(vaoFull);
    pr.feather({rect:q,base:T.org,clip:clip?T.sel:null,lock,amount:1-medium.transparency,strength:medium.strength,
      radius:medium.radius,output:preview?T.f.O:T.f.X,preview,input:{width:W,height:H,texture:cur('C')}});
  }
  function show(q = area(bbox)) {
    if (shown || !T) return; if (q[2] <= 0 || q[3] <= 0) return;
    if (medium.radius) { feather(q,true); shown=true; return; }
    gl.disable(gl.BLEND); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(...q); pass(pr.out, T.f.O, { uC: cur('C'), uOrg: lock || clip || (medium.transparency > 0 || medium.soft > 0) ? T.org : cur('C'), uSel: clip ? T.sel : cur('C') }, u => { gl.uniform1f(u.uCoat, 1-medium.transparency); gl.uniform1i(u.uLock, lock ? 1 : 0); gl.uniform1i(u.uUse, clip ? 1 : 0); }); gl.disable(gl.SCISSOR_TEST); shown = true;
  }
  const done = () => { gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };

  function step() {
    if (!ok || !layer || !wet || gl.isContextLost()) return false;
    const t = performance.now(), n = Math.min(MAX_STEPS, Math.floor((t - last) * 0.06 + 1e-6));
    if (tickN > clk) { paint(true, MAX_TICKS); last = t; }
    else if (n > 0) { clk += n; tickN = clk; age(n); tickSim(n); last = n === MAX_STEPS ? t : last + n / 0.06; }
    show(); done(); if (now() - lastDep > FREEZE) wet = false;
    return true;
  }

  function checkpoint(rect) {
    const { x, y, w, h } = rect, bytes = w * h * 14; if (bytes > SAVE_LIMIT || !wet || gl.isContextLost()) return null;
    const keys = ['V', 'C', 'R'], tex = [], saved = { ...bbox }, owner = layer, old = segs.map(s => ({ id: s.id, v: [...s.v], b: [...s.b], e: [...s.e] })), dep = lastDep, live = [...tiles].map(([k, t]) => [k, { ...t }]), left = new Map(gone);
    const release = () => { for (const t of tex) gl.deleteTexture(t); tex.length = 0; };
    try {
      for (const k of keys) { const t = image(k === 'R' ? gl.R16F : k === 'C' ? gl.RGBA8 : gl.RGBA16F, w, h); tex.push(t); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.f.sim[T.i[k]]); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cur(k), 0); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, x, y, w, h); gl.deleteFramebuffer(f); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) { release(); return null; }
    } catch (err) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); release(); return null; }
    return { bytes, release, restore() {
      if (layer !== owner || gl.isContextLost() || !tex.length) return false;
      const f = gl.createFramebuffer(); if (!f) return false;
      try {
        clearState(); lay(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f);
        keys.forEach((k, i) => { gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[i], 0); for (const t of T[k]) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x, y, 0, 0, w, h); } });
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) return false;
        Object.assign(bbox, saved); segs = old; lastDep = dep; tiles = new Map(live.map(([k, t]) => [k, { ...t, cnt: 0 }])); gone = new Map(left); wet = true; shown = false; version++; return true;
      } finally { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.deleteFramebuffer(f); }
    } };
  }
  function discard(layerObj) { if (layer !== layerObj) return; park(); layer = null; wet = false; version++; if (ok && !gl.isContextLost()) clearState(); }

  function bake(get, alphaLock) { if (!layer) return null; const r = peek(get, alphaLock); if (r) r.water = keepWater(); park(); layer = null; wet = false; version++; clearState(); return r; }

  function peek(get, alphaLock) {
    if (!layer) return null;
    if (!ok || !gl || gl.isContextLost()) throw new Error('GPU 를 읽을 수 없어 마르지 않은 물감을 넣지 못했어요');
    flush(); const [x, y, w, h] = area(bbox); if (!(w > 0 && h > 0)) return null;
    paint(false); settle(); shown = false; show();
    if (medium.radius) feather([x,y,w,h],false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, medium.radius ? T.f.X : T.f.C[T.i.C]); const px = new Uint8Array(w * h * 4); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); done();
    const rect = { x, y, w, h }, before = get(layer, rect), S = clip ? clip.getContext('2d').getImageData(x, y, w, h).data : null, out = new ImageData(new Uint8ClampedArray(before.data), w, h), d = out.data;
    for (let i = 0; i < px.length; i += 4) {
      let a = alphaLock ? d[i + 3] : px[i + 3];
      if (medium.transparency > 0 || (S && S[i + 3] < 255)) {
        const s = (1 - medium.transparency) * (S ? S[i + 3] / 255 : 1); if (!s) continue; const A = d[i + 3] * (1 - s) + a * s; if (A > 0) for (let k = 0; k < 3; k++) px[i + k] = Math.round((d[i + k] * d[i + 3] * (1 - s) + px[i + k] * a * s) / A); a = Math.round(A);
      }
      if (Math.max(Math.abs(d[i] - px[i]), Math.abs(d[i + 1] - px[i + 1]), Math.abs(d[i + 2] - px[i + 2])) * a <= 255 && a === d[i + 3]) continue;
      d[i] = px[i]; d[i + 1] = px[i + 1]; d[i + 2] = px[i + 2]; d[i + 3] = a;
    }
    if (gl.isContextLost()) throw new Error('GPU 를 읽는 중 끊겨 마르지 않은 물감을 넣지 못했어요');
    return { layer, rect, before, after: out };
  }
  return {
    init, prepare, ready, deposit, curve, lift, step, bake, peek, checkpoint, discard, undone, keepWater, driedOf, setDried, combineWater, coverWater, setWater, waterOf,
    begin, makers, grow, fits,
    tuned, get translucent() { return (medium.transparency > 0 || medium.soft > 0); }, get texture() { return T && T.O; }, get layer() { return layer; }, get clip() { return layer ? clip : null; }, get wet() { return wet; }, get version() { return version; }, get bbox() { return { ...bbox }; }, get ok() { return ok; }, get ink() { return ink; },
  };
})();
