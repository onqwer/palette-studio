'use strict';

const LiquifyCore = (() => {
  const TOOLS = [['warp', '뒤틀기'], ['recon', '재구성'], ['smooth', '매끄럽게'], ['twirl', '돌리기'], ['pucker', '오목'], ['bloat', '볼록'], ['left', '왼쪽으로 밀기']];
  const TIMED = new Set(['recon', 'smooth', 'twirl', 'twirlccw', 'pucker', 'bloat']);
  const KW = [.22242, .09107, .05429, 0, .02102, .01226, 0, 0, .0035];
  function shape(u, v, q) {
    const x = u * 2 - 1, y = v * 2 - 1, r2 = x * x + y * y; if (r2 >= 1) return 0;
    const t = (1 - r2) * (1 - r2);
    if (q < 50) return (1 - Math.sqrt(1 - t * t)) * (1 - q / 50) + t * q / 50;
    return q === 50 ? t : Math.sqrt(1 - (1 - t) * (1 - t)) * (q - 50) / 50 + t * (1 - (q - 50) / 50);
  }
  function create(W, H) {
    const k = W / 4 >= 16 && H / 4 >= 16 ? 4 : 1, w = Math.ceil(W / k), h = Math.ceil(H / k);
    return { W, H, w, h, kx: W / w, ky: H / h, M: new Float32Array(w * h * 2), T: new Float32Array(w * h * 2), mask: null };
  }
  const S = [0, 0];
  function read(g, x, y) {
    const { w, h, M } = g; x = Math.round((x - .5) * 128) / 128; y = Math.round((y - .5) * 128) / 128;
    let i = Math.floor(x), j = Math.floor(y); const fx = x - i, fy = y - j;
    const i1 = i + 1 < 0 ? 0 : i + 1 >= w ? w - 1 : i + 1, j1 = j + 1 < 0 ? 0 : j + 1 >= h ? h - 1 : j + 1; i = i < 0 ? 0 : i >= w ? w - 1 : i; j = j < 0 ? 0 : j >= h ? h - 1 : j;
    const a = (j * w + i) * 2, b = (j * w + i1) * 2, c = (j1 * w + i) * 2, d = (j1 * w + i1) * 2, p = (1 - fx) * (1 - fy), q = fx * (1 - fy), r = (1 - fx) * fy, s = fx * fy;
    S[0] = M[a] * p + M[b] * q + M[c] * r + M[d] * s; S[1] = M[a + 1] * p + M[b + 1] * q + M[c + 1] * r + M[d + 1] * s;
  }

  function stamp(g, tool, cx, cy, dx, dy, p, size, q) {
    const { w, h, kx, ky, M, T, W, H, mask } = g, r = size / 2;
    const i0 = Math.max(0, Math.floor((cx - r) / kx)), i1 = Math.min(w, Math.ceil((cx + r) / kx)), j0 = Math.max(0, Math.floor((cy - r) / ky)), j1 = Math.min(h, Math.ceil((cy + r) / ky));
    if (i0 >= i1 || j0 >= j1) return null;
    dx *= .8; dy *= .8; if (tool === 'left') [dx, dy] = [dy * W / H, -dx * H / W]; else if (tool === 'right') [dx, dy] = [-dy * W / H, dx * H / W];
    const sg = tool === 'bloat' ? 1 : -1, e = 1 / 256;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const at = (j * w + i) * 2, X = (i + .5) * kx, Y = (j + .5) * ky, u = (X - cx + r) / size, v = (Y - cy + r) / size, mk_ = mask ? mask[j * w + i] : 1, n = shape(u, v, q) * mk_, a = M[at], b = M[at + 1];
      let x = a, y = b;
      if (n) switch (tool) {
        case 'warp': case 'left': case 'right': { const ox = n * p * dx, oy = n * p * dy; read(g, (X - ox) / kx, (Y - oy) / ky); x = S[0] - ox; y = S[1] - oy; break; }
        case 'recon': { const f = 1 - .1 * n * p; x = a * f; y = b * f; break; }
        case 'twirl': case 'twirlccw': { const t = (tool === 'twirl' ? .02 : -.02) * n * p, c = Math.cos(t), s = Math.sin(t), vx = (X - cx + a) / W, vy = (Y - cy + b) / H; x = (vx * c + vy * s) * W - (X - cx); y = (vy * c - vx * s) * H - (Y - cy); break; }
        case 'smooth': { let gx = 0, gy = 0; for (let m = -2; m <= 2; m++) for (let l = -2; l <= 2; l++) { read(g, i + .5 + l * 5, j + .5 + m * 5); const c = KW[l * l + m * m]; gx += S[0] * c; gy += S[1] * c; } const f = 1 - .5 * n * p; x = gx + (a - gx) * f; y = gy + (b - gy) * f; break; }
        default: {
          const R = (j * w + Math.min(w - 1, i + 1)) * 2, L = (j * w + Math.max(0, i - 1)) * 2, D = (Math.min(h - 1, j + 1) * w + i) * 2, U = (Math.max(0, j - 1) * w + i) * 2;
          const gx = sg * 10 * (shape(u + e, v, q) - shape(u - e, v, q)) * mk_, gy = sg * 10 * (shape(u, v + e, q) - shape(u, v - e, q)) * mk_;
          for (let c = 0; c < 2; c++) {
            const m = M[at + c], lap = (M[R + c] + M[L + c] + M[D + c] + M[U + c]) / 4 - m;
            const o = m + .5 * lap * (1 + n) + n * (gx * (M[R + c] - M[L + c] + (c ? 0 : 2 * kx)) + gy * (M[D + c] - M[U + c] + (c ? 2 * ky : 0)));
            if (c) y = o; else x = o;
          }
          if (sg > 0) { x = Math.max(-W, Math.min(W, x)); y = Math.max(-H, Math.min(H, y)); }
        }
      }
      T[at] = x; T[at + 1] = y;
    }
    for (let j = j0; j < j1; j++) M.set(T.subarray((j * w + i0) * 2, (j * w + i1) * 2), (j * w + i0) * 2);
    return true;
  }

  function begin(g, o, x, y, p, t) {
    const timed = TIMED.has(o.tool), dt = timed ? (100 - o.speed * 100) / 99 * .25 + .005 : Infinity, ds = Math.max(o.size * .05 + 1, timed ? 4 : 0);
    const step = o.speed > 0 ? dt : Infinity;
    return { g, o, ds, dt: step, nd: ds, nt: step, n: 0, total: 0, last: [x, y], at: [x, y, p, t] };
  }
  function put(s, x, y, p) { stamp(s.g, s.o.tool, x, y, x - s.last[0], y - s.last[1], p * s.o.pressure, s.o.size, s.o.density); s.last = [x, y]; s.n++; s.total++; }
  function to(s, x, y, p, t, end = true) {
    const [x0, y0, p0, t0] = s.at, D = Math.hypot(x - x0, y - y0), T = Math.max(0, t - t0);
    for (let guard = 0; guard < 20000; guard++) {
      const fd = D > 0 ? s.nd / D : Infinity, ft = T > 0 ? s.nt / T : Infinity, f = Math.min(fd, ft); if (!(f <= 1)) break;
      if (fd === ft) { s.nd += s.ds; s.nt += s.dt; } else if (ft < fd) s.nt += s.dt; else s.nd += s.ds;
      put(s, x0 + (x - x0) * f, y0 + (y - y0) * f, p0 + (p - p0) * f);
    }
    s.nd -= D; s.nt -= T;
    if (end && (!s.n || Math.max(Math.abs(x - s.last[0]), Math.abs(y - s.last[1])) > 1)) { put(s, x, y, p); s.n = 0; s.nd = s.ds; s.nt = s.dt; }
    s.at = [x, y, p, t];
  }

  const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uSrc, uMap; uniform vec2 uDoc; uniform bool uPin; out vec4 o;
vec2 off(vec2 p) { vec2 n = vec2(textureSize(uMap, 0)); p = floor((p / uDoc * n - .5) * 128. + .5) / 128.; ivec2 i = ivec2(floor(p)), m = ivec2(n) - 1; vec2 f = fract(p);
  #define G(a, b) texelFetch(uMap, clamp(i + ivec2(a, b), ivec2(0), m), 0).xy
  return mix(mix(G(0, 0), G(1, 0), f.x), mix(G(0, 1), G(1, 1), f.x), f.y); }
vec4 px(ivec2 i) { ivec2 m = ivec2(uDoc) - 1; if (uPin) i = clamp(i, ivec2(0), m); else if (any(lessThan(i, ivec2(0))) || any(greaterThan(i, m))) return vec4(0.); return texelFetch(uSrc, i, 0); }
vec4 src(vec2 p) { p = floor((p - .5) * 128. + .5) / 128.; ivec2 i = ivec2(floor(p)); vec2 f = fract(p); return mix(mix(px(i), px(i + ivec2(1, 0)), f.x), mix(px(i + ivec2(0, 1)), px(i + ivec2(1, 1)), f.x), f.y); }
void main() { vec2 v = vec2(gl_FragCoord.x, uDoc.y - gl_FragCoord.y);
  vec2 a = v + vec2(-.5) + off(v + vec2(-.5)), b = v + vec2(.5, -.5) + off(v + vec2(.5, -.5)), c = v + vec2(-.5, .5) + off(v + vec2(-.5, .5)), d = v + vec2(.5) + off(v + vec2(.5));
  float s = clamp(length(max(max(a, b), max(c, d)) - min(min(a, b), min(c, d))) - 1.414, 0., 1.);
  if (s <= 0.) { o = src(v + off(v)); } else { vec4 t = vec4(0.); float k = 0.;
    for (float y = -.5; y <= .5; y += .25) for (float x = -.5; x <= .5; x += .25) { float w = max(0., 1. - 2. * length(vec2(x, y))); if (w > 0.) { vec2 p = v + vec2(x, y) * s; t += src(p + off(p)) * w; k += w; } }
    o = t / k; }
  if (o.a <= .001) o = vec4(0.); }`;
  const VS = `#version 300 es
void main() { gl_Position = vec4(vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2. - 1., 0., 1.); }`;
  function painter(g, canvas) {
    const c = document.createElement('canvas'); c.width = g.W; c.height = g.H;
    const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true }); if (!gl) return null;
    const P = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(h)); return null; } gl.attachShader(P, h); }
    gl.linkProgram(P); gl.useProgram(P);
    const tex = u => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
    tex(0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex(1);
    const U = n => gl.getUniformLocation(P, n); gl.uniform1i(U('uSrc'), 0); gl.uniform1i(U('uMap'), 1); gl.uniform2f(U('uDoc'), g.W, g.H); gl.viewport(0, 0, g.W, g.H);
    return { canvas: c, draw(pin) { if (gl.isContextLost()) return false; gl.uniform1i(U('uPin'), pin ? 1 : 0); gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, g.w, g.h, 0, gl.RG, gl.FLOAT, g.M); gl.drawArrays(gl.TRIANGLES, 0, 3); return true; },
      free() { gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
  }
  return { TOOLS, TIMED, shape, create, stamp, begin, to, painter };
})();

if (typeof extTools !== 'undefined') {

var Liquify = {
  on: null,
  open() {
    const L = activeLayer();
    if (L.text && !Groups.on() && !doc.maskEdit) {
      if (layerLocked('잠긴 레이어를 변환할 수 없음') || !L.visible) return;
      if (!confirm('유동화를 위해 글자를 픽셀로 변환할까요? 글자 편집 기능과 캔버스 밖 내용이 사라집니다.')) return;
      if (floatState) commitFloat();
      rasterizeActiveLayer();
    }
    if (nonPixel(L) || L.isMask) return toast('픽셀 레이어를 선택하세요'); if (layerLocked('잠긴 레이어를 변환할 수 없음')) return; if (!L.visible) return toast('보이는 픽셀 레이어를 선택하세요');
    if (L.vec) { if (!confirm('유동화는 픽셀 레이어에서만 작동합니다. 이 레이어를 픽셀 레이어로 변환할까요?')) return; if (floatState) commitFloat(); VecLayer.toPixels(L); }
    if (floatState) commitFloat(); liveBake(); if (!contentBounds(L.canvas)) return toast('레이어가 비어 있어요');
    selectTool('liquify');
  },
  start() {
    const L = activeLayer(), g = LiquifyCore.create(doc.w, doc.h), P = LiquifyCore.painter(g, L.canvas);
    if (!P) { toast('이 기기에서는 유동화를 쓸 수 없어요'); return false; }
    if (selection) {
      const c = mk(g.w, g.h), x = c.getContext('2d'); x.drawImage(selection.mask, 0, 0, g.w, g.h); const d = x.getImageData(0, 0, g.w, g.h).data; g.mask = new Float32Array(g.w * g.h); for (let i = 0; i < g.mask.length; i++) g.mask[i] = d[i * 4 + 3] / 255;
    }
    this.on = { L, g, P, out: null, stroke: null, undo: [], redo: [], pin: false, doc }; return true;
  },
  redraw() {
    const s = this.on; if (!s) return; if (!s.g.M.some(v => v)) { s.L._preview = null; return requestRender(); }
    if (!s.P.draw(s.pin)) return; const c = mk(doc.w, doc.h), x = c.getContext('2d');
    if (s.L.alphaLock) { x.drawImage(s.L.canvas, 0, 0); x.globalCompositeOperation = 'source-atop'; }
    x.drawImage(s.P.canvas, 0, 0); s.L._preview = c; requestRender();
  },
  soon() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; const s = this.on; if (!s) return; if (s.stroke && s.stroke.dt < Infinity) { const [x, y, p] = s.stroke.at; LiquifyCore.to(s.stroke, x, y, p, performance.now() / 1000, false); this.soon(); } this.redraw(); }); },
  keep() { const s = this.on; s.undo.push(s.g.M.slice()); if (s.undo.length > 20) s.undo.shift(); s.redo = []; },
  step(a, b) { const s = this.on, m = s[a].pop(); if (!m) return; s[b].push(s.g.M.slice()); s.g.M.set(m); this.redraw(); scheduleAutosave(); },
  result(L) { const s = this.on; if (!s || s.L !== L) return null; if (this.raf) this.redraw(); return L._preview; },
  reset() { if (!this.on.g.M.some(v => v)) return; this.keep(); this.on.g.M.fill(0); this.redraw(); scheduleAutosave(); },
  end(apply) {
    const s = this.on; if (!s) return; this.on = null; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; const p = s.L._preview; s.L._preview = null;
    if (apply && p && s.doc === doc && doc.layers.includes(s.L)) { const x = s.L.ctx, r = { x: 0, y: 0, w: doc.w, h: doc.h }, b = x.getImageData(0, 0, r.w, r.h); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(p, 0, 0); x.restore(); history.push(pixelEntry(s.L, r, b, x.getImageData(0, 0, r.w, r.h), '유동화')); }
    else if (s.doc === doc && (s.undo.length || s.redo.length)) scheduleAutosave(); // a save may hold the result that was just dropped
    s.P.free(); refreshAll();
  },
  bar() {
    const o = opts.liq, s = this.on, set = k => v => { o[k] = v; saveOpts(); }, pct = (label, k) => ({ label, range: { min: 0, max: 100, step: 1 }, value: () => Math.round(o[k] * 100), set: v => set(k)(v / 100) });
    const items = LiquifyCore.TOOLS.map(([k, label]) => ({ label, on: () => o.tool === k, act: () => set('tool')(k) }));
    items.push('|', { label: '크기', num: [1, 8000], range: { min: 10, max: 2000, step: 10 }, value: () => o.size, set: set('size') }, { label: '밀도', range: { min: 0, max: 100, step: 1 }, value: () => o.density, set: set('density') });
    items.push(['pucker', 'bloat'].includes(o.tool) ? pct('속도', 'speed') : pct('압력', 'pressure')); if (['recon', 'smooth', 'twirl'].includes(o.tool)) items.push(pct('속도', 'speed'));
    items.push('|', { label: '가장자리 고정', on: () => s.pin, act: () => { s.pin = !s.pin; this.redraw(); } }, { label: '재설정', act: () => this.reset() }, '|', { label: '취소', act: () => { this.end(false); selectTool('brush'); } }, { label: '✓ 완료', act: () => selectTool('brush') });
    optsBar(items); refreshBar = () => this.on && this.bar();
  },
};
opts.liq = { tool: 'warp', size: 400, density: 50, pressure: 1, speed: .8, ...(opts.liq || {}) };
extTools.liquify = {
  enter() { if (Liquify.start()) Liquify.bar(); else selectToolLater('brush'); },
  leave() { Liquify.end(true); $('toolOpts').classList.add('hidden'); },
  at(e, s) { return e && e.pointerType === 'pen' ? atelierPenP(pressureOf(e)) : 1; },
  down(pt, sp, e) { const s = Liquify.on; if (!s) return; Liquify.keep(); s.stroke = LiquifyCore.begin(s.g, { ...opts.liq, tool: TouchKeyCore.liquify(opts.liq.tool, TouchKey.on ? TouchKey.k.state : 0) }, pt.x, pt.y, this.at(e), performance.now() / 1000); s.moved = false; Liquify.soon(); },
  move(pt, sp, e) {
    const s = Liquify.on; if (!s || !s.stroke) return; const evs = e && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const c of evs.length ? evs : [e]) { const q = c === e ? pt : (v => toDoc(v.x, v.y))(spOf(c)); if (q.x === s.stroke.at[0] && q.y === s.stroke.at[1]) continue; LiquifyCore.to(s.stroke, q.x, q.y, this.at(c), performance.now() / 1000); }
    Liquify.soon();
  },
  up(pt) { const s = Liquify.on; if (!s || !s.stroke) return; const k = s.stroke; if (!k.total) LiquifyCore.to(k, k.at[0], k.at[1], k.at[2], performance.now() / 1000); s.stroke = null; Liquify.soon(); scheduleAutosave(); },
  cancel() { const s = Liquify.on; if (!s || !s.stroke) return; s.stroke = null; s.g.M.set(s.undo.pop()); Liquify.redraw(); },
};
{ const u = history.doUndo, r = history.doRedo; history.doUndo = function () { if (historyHeld(false)) return; if (Liquify.on) return Liquify.step('undo', 'redo'); u.call(this); }; history.doRedo = function () { if (historyHeld(true)) return; if (Liquify.on) return Liquify.step('redo', 'undo'); r.call(this); }; }
overlayFns.push((ctx, scale) => {
  const s = Liquify.on; if (!s || !s.stroke) return; const [x, y] = s.stroke.at; ctx.beginPath(); ctx.arc(x, y, opts.liq.size / 2, 0, Math.PI * 2); ctx.lineWidth = 2 / scale; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke(); ctx.lineWidth = 1 / scale; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.stroke();
});
}
if (typeof module !== 'undefined') module.exports = LiquifyCore;
