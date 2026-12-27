

const Mixer = (() => {
  let gl = null, ok = false, prog = null, sprog = null, smg = null, oprog = null, vao = null, W = 0, H = 0;
  let fg = null, fgF = null, org = null, orgF = null, out = null, outF = null, tipTex = null, texTex = null, selTex = null;
  let inkA = 1, apart = false, tipSrc = null, tipRgb = null, tipXf = null, texSrc = null, tw = 1, th = 1, S = 0, layer = null, sel = false, lock = false, col = [0, 0, 0], fx = {}, queue = [], fresh = true;
  let brushes = [], keepId = null, swt = null, resTex = null, resKey = null;
  const dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const fs = () => `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uFg, uPick, uLoad, uTip, uTex, uRes; uniform int uResOn;
uniform ivec2 uO, uDoc; uniform vec2 uC, uA, uSz, uK, uTexO, uTexScale, uTexBC, uTipLim; uniform vec4 uTipM; uniform vec3 uInk;
uniform float uLod, uTexLod, uDepth, uRate, uFlow, uMax, uInvert; uniform int uTexMode, uLock;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oP; layout(location=2) out vec4 oL;
${GLStroke.TEXF}
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy), d = q + uO; bool on = all(greaterThanEqual(d, ivec2(0))) && all(lessThan(d, uDoc));
  vec4 F = on ? texelFetch(uFg, d, 0) : vec4(0.0), P = texelFetch(uPick, q, 0); vec2 L = texelFetch(uLoad, q, 0).xy; oC = F; oP = P;
  // 팁 진하기: 문서 좌표를 팁 좌표로 되돌린다 (늘림 → 회전 → 크기·눌림의 역순)
  vec2 v = vec2(d) + 0.5 - uC, a = vec2(cos(uK.y), sin(uK.y)); if (uK.x > 0.0) v += (1.0 / uK.x - 1.0) * dot(v, a) * a;
  vec2 t = vec2(v.x * uA.x + v.y * uA.y, v.y * uA.x - v.x * uA.y) / uSz + 0.5, tc = t * uTipM.xy - uTipM.zw; float m = 0.0;
  if (all(greaterThanEqual(tc, vec2(0.0))) && all(lessThanEqual(tc, uTipLim))) m = textureLod(uTip, tc, uLod).a;
  if (m > 0.0 && uTexMode > 0) {
    float g = textureLod(uTex, (vec2(d) + 0.5 - uTexO) * uTexScale, uTexLod).a, C = uTexBC.y, B = uTexBC.x;
    if (uInvert > 0.5) g = 1.0 - g;
    g = C > 0.0 ? clamp((g + B - 0.5) / max(1.0 - C, 1e-3) + 0.5, 0.0, 1.0) : clamp((g - 0.5) * (1.0 + C) + B + 0.5, 0.0, 1.0);
    if (uInvert > 0.5) g = 1.0 - g;
    m = texMethod(uTexMode, m, g, max(uDepth, 0.0));
  }
  float M = 425.0 * L.x, k = L.x < 0.023529 ? 21.25 * L.x : 1.0;
  if (m <= 0.0) {   // 팁 밖: 묻은 물감은 그리지 않아도 maxT 만큼 줄어든다
    oL = vec4(L.x, L.y - min(L.y, uMax), 0.0, 0.0); return;
  }
  // 통의 물감: 단색, 또는 팁 좌표로 읽는 다색 견본 (142 의 reservoirTexture)
  vec4 I = uResOn > 0 ? textureLod(uRes, t, 0.0) : vec4(uInk, 1.0);
  // ① 묻히기
  float w = L.y * P.a, add = min(2.0, max(1.05 * F.a, clamp(M, 0.0, 1.0) * 2.0 * I.a * uFlow + w)) * F.a;
  add = min(max(0.25 * uRate, uRate * (1.0 - L.y / 9.0)), add);
  vec3 pc = w + add > 0.0 ? clamp((P.rgb * w + F.rgb * add) / (w + add), 0.0, 1.0) : F.rgb * add + P.rgb * w;
  // ② 내려놓기: T = 묻은 물감 몫, f = 통의 물감 몫 (통의 알파를 곱한다)
  float y = L.y + add, N = min(9.0, y), A = y == 0.0 ? 0.0 : min(1.0, (w + add) / y), T = min(N, uMax), f = (uFlow - T) * k;
  if (M < f) f = 42.5 * L.x; f = max(f, 0.0) * I.a;
  float D = T * A, tot = D + f; vec3 c = tot > 0.0 ? (pc * D + I.rgb * f) / tot : pc * D + I.rgb * f;
  float r = N - T, pa = r == 0.0 ? 0.0 : clamp((A * N - F.a * T) / r, 0.0, 1.0);
  oP = vec4(pc, pa); oL = vec4(L.x, pa > 0.0 ? r : 0.0, 0.0, 0.0);
  // ③ 캔버스
  float o = tot + (1.0 - tot) * F.a; vec3 z = o > 0.0 ? (c * tot + F.rgb * F.a * (1.0 - tot)) / o : vec3(0.0); z = clamp(z, 0.0, 1.0); o = min(o, 1.0);
  vec4 b = vec4(F.rgb * F.a, F.a), e = uLock > 0 ? vec4(b.rgb + m * o * (z * F.a - b.rgb), F.a) : b + m * (vec4(z * o, o) - b);
  oC = vec4(e.a > 0.0 ? e.rgb / e.a : e.rgb, e.a);
}`;

  const sfs = () => `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uFg, uPick, uTip, uTex;
uniform ivec2 uO, uDoc; uniform vec2 uC, uA, uSz, uK, uTexO, uTexScale, uTexBC, uTipLim, uTile; uniform vec4 uTipM;
uniform float uLod, uDepth, uRate, uInvert, uHard; uniform int uTexMode, uLock;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oP; layout(location=2) out vec4 oL;
${GLStroke.TEXF}
vec4 blend(vec4 a, vec4 b, float w) {   // a → b 로 w 만큼, 알파를 곱해서
  float o = a.a * (1.0 - w) + b.a * w; if (o == 0.0) return vec4(0.0);
  return vec4(length(a.rgb - b.rgb) < 0.01 ? a.rgb : (a.rgb * a.a * (1.0 - w) + b.rgb * b.a * w) / o, o);
}
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy), d = q + uO; vec4 C = texelFetch(uFg, clamp(d, ivec2(0), uDoc - 1), 0), P = texelFetch(uPick, q, 0);
  vec2 v = vec2(d) + 0.5 - uC, a = vec2(cos(uK.y), sin(uK.y)); if (uK.x > 0.0) v += (1.0 / uK.x - 1.0) * dot(v, a) * a;
  vec2 t = vec2(v.x * uA.x + v.y * uA.y, v.y * uA.x - v.x * uA.y) / uSz + 0.5; float m = 0.0, k = 1.0;
  if (uHard >= 0.0) {   // 계산 둥근 팁: 가장자리 폭 = max(화면 3px, (1 − 경도)/2), 최대 반지름
    vec2 h = t - 0.5; float r = length(h);
    if (r <= 0.5) {
      vec2 n = r > 0.0 ? h / r / uSz : vec2(0.0), g = vec2(n.x * uA.x - n.y * uA.y, n.x * uA.y + n.y * uA.x); if (uK.x > 0.0) g += (1.0 / uK.x - 1.0) * dot(g, a) * a;
      float w = max(min(3.0 * length(g), 0.5), 0.5 * (1.0 - uHard)), x = w > 0.0 ? clamp((r - 0.5 + w) / w, 0.0, 1.0) : 0.0; m = exp2(-8.577259 * x * x);
    }
  } else { vec2 tc = t * uTipM.xy - uTipM.zw; if (all(greaterThanEqual(tc, vec2(0.0))) && all(lessThanEqual(tc, uTipLim))) m = textureLod(uTip, tc, uLod).a; }
  if (uTexMode > 0) {
    float g = textureLod(uTex, (vec2(d) + 0.5 - uTexO) * uTexScale, 0.0).a, K = uTexBC.y, B = uTexBC.x;
    g = K > 0.0 ? clamp((g + B - 0.5) / max(1.0 - K, 1e-3) + 0.5, 0.0, 1.0) : clamp((g - 0.5) * (1.0 + K) + B + 0.5, 0.0, 1.0);
    if (uInvert > 0.5) g = 1.0 - g;
    float o = m > 0.0 ? m : 1.0, z = texMethod(uTexMode, o, g, uDepth); k = min(z / o, 1.0); if (m > 0.0) m = z;
  }
  vec4 N = C, O = C; float w = 1.0 + k * (uRate - 1.0);
  if (uRate > 0.0) {
    if (uLock < 1) { N = blend(C, P, w); O = blend(C, N, m); }
    else if (C.a > 0.0) { if (P.a > 0.0) N = blend(C, P, w); if (N.a > 0.0) O = vec4(blend(C, N, m).rgb, C.a); }
  }
  if (N.a > 0.0) {
    vec2 u = (vec2(d) + 0.5) / uTile; vec4 s = sin(vec4(dot(u, vec2(12.9898, 78.233)), dot(u, vec2(39.346, 11.135)), dot(u, vec2(73.156, 52.235)), dot(u, vec2(26.95, 18.33)))) * 43758.546875;
    N = clamp(roundEven(N * 255.0 + fract(s) - 0.5) / 255.0, 0.0, 1.0);
  }
  if (O.a > 0.0) O = clamp(roundEven(O * 255.0) / 255.0, 0.0, 1.0);   // 반 칸(강도 0.5 에서 흔하다)은 짝수 쪽으로: 저장할 때의 반올림에 맡기면 진하기가 샌다
  oC = O; oP = N; oL = vec4(0.0);
}`;

  const OFS = `#version 300 es
precision highp float; uniform sampler2D uNew, uOld, uSel; uniform int uUse, uApart; uniform float uInkA; out vec4 o;   // uApart: 색 불투명도가 1 보다 작으면 획은 빈 버퍼에 따로 그려져 있고, 여기서 원래 그림 위에 얹는다 (1829c0d80 → GPUCrossFade2Program 의 blend 1, 알파 잠금은 2)
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uNew, p, 0), b = texelFetch(uOld, p, 0); a.rgb *= a.a; b.rgb *= b.a;
  if (uApart > 0) { a *= uInkA; a = b * (1.0 - a.a) + (uApart > 1 ? a * b.a : a); }
  o = uUse > 0 ? mix(b, a, texelFetch(uSel, p, 0).a) : a; }`;

  function link(vs, src) {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); return h; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const m of src.matchAll(/uniform\s+\w+\s+([^;]+);/g)) for (const n of m[1].split(',')) u[n.trim()] = gl.getUniformLocation(p, n.trim());
    return { p, u };
  }
  function image(w, h, fmt = gl.RGBA8) {
    gl.activeTexture(gl.TEXTURE0); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t;
  }
  function fbo(...tex) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));

    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) { gl.deleteFramebuffer(f); throw new Error('혼합 버퍼를 만들 수 없어요: 0x' + st.toString(16)); } return f;
  }
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };

  function grow(r) {
    const old = S, need = 2 * Math.ceil(r) + 1; if (need <= S || need > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return;
    const prev = brushes; S = need; const o = (S - old) / 2;
    brushes = prev.map(p => {
      const b = newBrush(); b.s0 = p.s0; b.s0S = p.s0S || (p.s0 ? old : 0); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, p.f[p.i]);
      [b.p[0], b.l[0]].forEach((t, i) => { gl.readBuffer(gl.COLOR_ATTACHMENT1 + i); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, o, o, 0, 0, old, old); });
      gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); p.s0 = null; freeBrush(p); return b;
    });
  }
  const wide = (b, x0, y0, x1, y1) => { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); };
  const none = b => { b.x0 = b.y0 = Infinity; b.x1 = b.y1 = -Infinity; };
  const done = () => { gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); };
  const alive = () => ok && !gl.isContextLost();

  function init(sharedGl) {
    gl = sharedGl; ok = false; fg = org = out = tipTex = texTex = selTex = tipSrc = texSrc = layer = keepId = swt = resTex = resKey = null; brushes = []; queue = []; W = H = S = 0;
    try { if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('16비트 실수 텍스처를 쓸 수 없어요'); prog = link(FULL, fs()); sprog = link(FULL, sfs()); oprog = link(FULL, OFS); vao = gl.createVertexArray(); ok = true; } catch (err) { console.error('혼합 브러시 엔진을 켜지 못했어요', err); }
    return ok;
  }
  function freeBrush(b) { for (const t of [b.c, ...b.p, ...b.l]) gl.deleteTexture(t); for (const f of [b.cf, ...b.f]) gl.deleteFramebuffer(f); }

  function newBrush() {
    const b = { c: image(S, S), p: [image(S, S), image(S, S)], l: [image(S, S, gl.RG16F), image(S, S, gl.RG16F)], i: 0 };
    b.f = [0, 1].map(k => fbo(b.c, b.p[k], b.l[k])); b.cf = fbo(b.c); wash(b); return b;
  }
  function wash(b) { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f[0]); gl.disable(gl.SCISSOR_TEST); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 2, [fx.load, 0, 0, 0]); b.i = 0; }

  function begin(l, w, h, opt) {
    if (!alive()) return false;
    try {
      const prevAl = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), prevFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
      if (w !== W || h !== H || !fg) {
        for (const t of [fg, org, out]) if (t) gl.deleteTexture(t); for (const f of [fgF, orgF, outF]) if (f) gl.deleteFramebuffer(f);
        W = w; H = h; fg = image(w, h); org = image(w, h); out = image(w, h); fgF = fbo(fg); orgF = fbo(org); outF = fbo(out);
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, org); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.canvas);
      if (opt.sel) { if (!selTex) selTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, selTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, opt.sel);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, prevAl); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, prevFlip);
      layer = l; smg = opt.smudge || null; sel = !!opt.sel; lock = !!opt.lock; col = opt.col; inkA = opt.inkA ?? 1; apart = inkA < 1 && !smg; queue = [];
      if (opt.tipRaw && opt.tipRaw !== tipSrc) { if (!tipTex) tipTex = gl.createTexture(); tipXf = GLStroke.uploadRaw(tipTex, opt.tipRaw, null); tipSrc = opt.tipRaw; tw = tipXf.size[0]; th = tipXf.size[1]; }
      if (opt.tex && opt.tex !== texSrc) { if (!texTex) texTex = gl.createTexture(); GLStroke.upload(texTex, opt.tex, true, false, false, false); texSrc = opt.tex; }
      fx = { load: opt.load ?? 1, texMode: opt.tex ? GLStroke.TEXM[opt.texMode] || 0 : 0, scale: opt.tex ? [1 / (opt.texScale * opt.tex.width), 1 / (opt.texScale * opt.tex.height)] : [1, 1],
        bc: [(opt.bright || 0) / 255, Math.min(0.99, (opt.contrast || 0) / 100)], invert: opt.invert ? 1 : 0, texLod: Math.max(0, Math.log2(1 / (opt.texScale || 1))) };
      const n = opt.count || 1, id = `${opt.id}|${opt.col}|${opt.swt ? opt.swt.key : ''}`; swt = opt.swt || null;
      if (swt && resKey !== swt.px) {
        if (!resTex) resTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, resTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, swt.w, swt.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, swt.px); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, prevAl); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, prevFlip);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); resKey = swt.px;
      }

      const same = keepId === id && !opt.clean, need = same ? S : Math.min(2 * Math.ceil(opt.radius) + 1, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      if (need !== S) { brushes.forEach(freeBrush); brushes = []; S = need; }
      while (brushes.length > n) freeBrush(brushes.pop());
      if (!same) brushes.forEach(wash); while (brushes.length < n) brushes.push(newBrush());
      keepId = id;

      for (const b of brushes) { if (b.s0) { gl.deleteTexture(b.s0[0]); gl.deleteTexture(b.s0[1]); b.s0 = null; b.s0S = 0; }
        if (same) { b.s0 = [image(S, S), image(S, S, gl.RG16F)]; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, b.f[b.i]); b.s0.forEach((t, i) => { gl.readBuffer(gl.COLOR_ATTACHMENT1 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, S, S); }); gl.readBuffer(gl.COLOR_ATTACHMENT0); } }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      restart(true); done(); return !gl.isContextLost();
    } catch (err) { console.error(err); done(); layer = null; keepId = null; W = H = 0; return false; }
  }

  function restart(first) {
    queue = []; if (!alive() || !layer) return;
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, orgF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fgF); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (apart) gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    if (!first) for (const b of brushes) { wash(b); if (!b.s0) continue; const z = b.s0S || S, o = (S - z) / 2; [b.p[0], b.l[0]].forEach((t, i) => { const f = fbo(b.s0[i]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, o, o, 0, 0, z, z); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); }); }
    fresh = true; dirty.x0 = dirty.y0 = 0; dirty.x1 = W; dirty.y1 = H; done();
  }

  function add(d) { if (layer) queue.push(d); }
  function flush() {
    if (!queue.length && !fresh) return; if (!alive() || !layer) { queue = []; return; }
    const P = smg ? sprog : prog, ct = smg && smg.hard >= 0, X = ct || !tipXf ? { lim: [1, 1], m: [1, 1, 0, 0] } : tipXf, w0 = ct ? 1 : tw, h0 = ct ? 1 : th;
    if (queue.length) {
      let r = 0; const a = X.lim[0] / X.m[0], c = X.lim[1] / X.m[1]; for (const d of queue) r = Math.max(r, d.size / 2 * Math.hypot(a * d.sx, c * d.sy) * Math.max(1, d.sk || 1)); grow(r);
    }
    const u = P.u; gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(vao); gl.useProgram(P.p);
    gl.uniform4f(u.uTipM, ...X.m); gl.uniform2f(u.uTipLim, ...X.lim); if (smg) { const c = 512 * Math.ceil(1.5 * S / 512); gl.uniform1f(u.uHard, smg.hard); gl.uniform2f(u.uTile, Math.min(c, W), Math.min(c, H)); }
    gl.uniform2i(u.uDoc, W, H); gl.uniform2f(u.uTexO, W / 2, H / 2); gl.uniform2f(u.uTexScale, ...fx.scale); gl.uniform2f(u.uTexBC, ...fx.bc); gl.uniform1f(u.uInvert, fx.invert); gl.uniform1f(u.uTexLod, fx.texLod);
    gl.uniform1i(u.uTexMode, fx.texMode); gl.uniform1i(u.uLock, lock && !apart ? 1 : 0); gl.uniform3f(u.uInk, ...col); bind(3, tipTex || fg, u.uTip); bind(4, texTex || tipTex || fg, u.uTex); if (!smg) { bind(5, swt ? resTex : fg, u.uRes); gl.uniform1i(u.uResOn, swt ? 1 : 0); } gl.viewport(0, 0, S, S);
    const half = (S - 1) / 2;
    for (const d of queue) {
      const b = brushes[d.b || 0]; if (!b) continue;
      const ox = Math.floor(d.x) - half, oy = Math.floor(d.y) - half, x0 = Math.max(0, ox), y0 = Math.max(0, oy), x1 = Math.min(W, ox + S), y1 = Math.min(H, oy + S);
      const c = Math.cos(d.ang), s = Math.sin(d.ang), ax = w0 * X.m[0] / Math.abs(d.size * d.sx), ay = h0 * X.m[1] / Math.abs(d.size * d.sy);

      const gx = ax * X.lim[0] ** -1, gy = ay * X.lim[1] ** -1, foot = Math.max(Math.hypot(c * gx, s * gy), Math.hypot(s * gx, c * gy));
      const v = 0.8 * d.wet, t = d.gap < 1 ? 0.95 * d.gap + 0.05 : 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f[1 - b.i]);
      bind(0, fg, u.uFg); bind(1, b.p[b.i], u.uPick); bind(2, b.l[b.i], u.uLoad);
      gl.uniform2i(u.uO, ox, oy); gl.uniform2f(u.uC, d.x, d.y); gl.uniform2f(u.uA, c, s); gl.uniform2f(u.uSz, d.size * d.sx, d.size * d.sy);
      gl.uniform2f(u.uK, d.sk && d.sk !== 1 ? d.sk : 0, d.sa || 0); gl.uniform1f(u.uLod, Math.round(Math.max(0, Math.log2(foot)))); gl.uniform1f(u.uDepth, d.depth);
      gl.uniform1f(u.uRate, smg ? d.rate : v <= 0 ? 0 : 2 * v * v + d.flow); gl.uniform1f(u.uFlow, d.flow); gl.uniform1f(u.uMax, (1 - (1 - d.mix) * t) * d.flow);
      gl.drawArrays(gl.TRIANGLES, 0, 3); b.i = 1 - b.i;
      if (x1 > x0 && y1 > y0) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, b.cf); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fg); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0 - ox, y0 - oy, x1 - x0, y1 - y0);
        wide(dirty, x0, y0, x1, y1);
      }
    }
    queue = []; fresh = false;
    const x = Math.max(0, dirty.x0), y = Math.max(0, dirty.y0), w = Math.min(W, dirty.x1) - x, h = Math.min(H, dirty.y1) - y;
    if (w > 0 && h > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, outF); gl.viewport(0, 0, W, H); gl.useProgram(oprog.p); bind(0, fg, oprog.u.uNew); bind(1, org, oprog.u.uOld); bind(2, sel ? selTex : org, oprog.u.uSel); gl.uniform1i(oprog.u.uUse, sel ? 1 : 0); gl.uniform1f(oprog.u.uInkA, inkA); gl.uniform1i(oprog.u.uApart, apart ? (lock ? 2 : 1) : 0);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
    }
    done();
  }

  function result(r, before) {
    if (!alive() || !layer) return null;
    flush(); const n = r.w * r.h * 4, a = new Uint8Array(n), b = new Uint8Array(n), m = sel ? new Uint8Array(n) : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fgF); gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.FRAMEBUFFER, orgF); gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    if (m) { const f = fbo(selTex); gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); }
    done(); if (gl.isContextLost()) return null;
    const res = new ImageData(new Uint8ClampedArray(before.data), r.w, r.h), d = res.data;
    for (let i = 0; i < n; i += 4) {
      if (apart) {
        const s = a[i + 3] / 255 * inkA, q = b[i + 3] / 255, A = lock ? q : q * (1 - s) + s; if (!s || !A) { a.set(b.subarray(i, i + 4), i); continue; }
        for (let j = 0; j < 3; j++) a[i + j] = Math.round((b[i + j] * q * (1 - s) + a[i + j] * s * (lock ? q : 1)) / A); a[i + 3] = Math.round(A * 255);
      }
      if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3]) continue;
      const k = m ? m[i + 3] / 255 : 1; if (!k) continue;
      if (k === 1) { d[i] = a[i]; d[i + 1] = a[i + 1]; d[i + 2] = a[i + 2]; d[i + 3] = a[i + 3]; continue; }
      const A = b[i + 3] + (a[i + 3] - b[i + 3]) * k; for (let j = 0; j < 3; j++) d[i + j] = A > 0 ? (b[i + j] * b[i + 3] * (1 - k) + a[i + j] * a[i + 3] * k) / A : 0; d[i + 3] = A;
    }
    return res;
  }
  function end() { layer = null; queue = []; none(dirty); }
  function takeDirty() { const d = { ...dirty }; none(dirty); return d; }
  return { init, begin, add, flush, result, restart: () => restart(false), end, takeDirty, forget() { keepId = null; },
    get texture() { return out; }, get layer() { return layer; }, get ready() { return alive(); }, get size() { return S; } };
})();
