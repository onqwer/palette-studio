

'use strict';
const VecBrush = (() => {

  const T = {
    basicRound: ['라운드', 0, 8, 90, 1, 0, 0, 0, 1, 1, 1, 0, .5, 0, 1.3, .5, 0, 0],
    basicTaper: ['테이퍼', 0, 15, 90, 1, .5, .5, 0, 1, 1, 1, -1, .5, 0, 1.3, .5, 0, 0],
    basicFlat: ['평면', 0, 40, 90, .5, 0, 0, 0, 1, 1, 1, 0, .5, 0, 1.3, .5, 0, 0],
    basicChisel: ['끌', 0, 20, 45, .2, 0, 0, 0, 1, 1, 1, 0, .5, 0, 1.3, .5, 0, 0],
    basicTerminal: ['터미널', 0, 30, 45, .2, 0, 0, 0, 1, .5, 1, -1, .5, 0, 1.3, .5, 0, 0],
    basicBeginTaper: ['시작 테이퍼', 0, 15, 90, 1, .5, 0, 0, 1, 1, 1, -1, .5, 0, 1.3, .5, 0, 0],
    basicEndTaper: ['끝 테이퍼', 0, 15, 90, 1, 0, .5, 0, 1, 1, 1, -1, .5, 0, 1.3, .5, 0, 0],
    basicVelocityTaper: ['속도 테이퍼', 0, 15, 90, 1, .5, .6, 1, 1, 1, 1, 0, .5, 0, 1.3, .5, 0, 0],
    lightJitter: ['라이트 지터', 1, 12, 90, .76, 0, 0, 0, 1, 1, 1, 0, .5, .8, 2.83333, .5, 0, 0],
    mediumJitter: ['미디엄 지터', 1, 12, 90, .76, 0, 0, 0, 1, 1, 1, 0, .5, .8, 1.33333, .5, 0, 0],
    heavyJitter: ['헤비 지터', 1, 12, 90, .76, 0, 0, 0, 1, 1, 1, 0, .5, .88, .583333, .5, 0, 0],
    gPen: ['G 펜', 2, 5, 90, .8, .03, .03, 1, 1, .85, 1, -.1, 1, 0, 1.3, .6, 0, 0],
    mappingPen: ['매핑 펜', 2, 2, 90, .85, .01, .01, 1, 1, .8, 1, -.2, 1, 0, 1.3, .6, 0, 0],
    drawingPen: ['드로잉 펜', 2, 2.5, 90, .85, 0, 0, 1, 1, .4, 1, -.2, 1, 0, 1.3, .3, 0, 0],
    lightOutline: ['가벼운 윤곽선', 3, 40, 90, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1.3, .6, .5, 0],
    mediumOutline: ['일반 윤곽선', 3, 40, 90, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1.3, .6, .7, 0],
    heavyOutline: ['두꺼운 윤곽선', 3, 40, 90, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1.3, .6, .85, 0],
    lightPressureOutline: ['경압 윤곽선', 3, 40, 90, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1.3, .6, .5, 0],
    mediumPressureOutline: ['일반 압력 윤곽선', 3, 40, 90, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1.3, .6, .7, 0],
    heavyPressureOutline: ['중압 윤곽선', 3, 40, 90, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1.3, .6, .85, 0],
    beginTaperOutline: ['시작 테이퍼 윤곽선', 3, 40, 90, 1, .5, 0, 0, 1, 1, 0, 0, 1, 0, 1.3, .6, .5, 0],
    endTaperOutline: ['끝 테이퍼 윤곽선', 3, 40, 90, 1, 0, .5, 0, 1, 1, 0, 0, 1, 0, 1.3, .6, .5, 0],
    lightJitterOutline: ['라이트 지터 윤곽선', 3, 40, 90, 1, 0, 0, 0, 1, 1, 0, 0, 1, .75, 1.8, .6, .65, 0],
    heavyJitterOutline: ['헤비 지터 윤곽선', 3, 40, 90, 1, 0, 0, 0, 1, 1, 0, 0, 1, .95, .7, .6, .65, 0],
    chiselFixedOutline: ['끌 고정 윤곽선', 3, 60, 145, .3, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1.3, .6, .7, 0],
    chiselTiltOutline: ['끌 틸트 윤곽선', 3, 60, 165, .25, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1.3, .6, .75, 4],
    chiselPressureOutline: ['끌 압력 윤곽선', 3, 60, 165, .3, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1.3, .6, .7, 4],
  };
  const KEYS = ['name', 'cat', 'size', 'angle', 'round', 'taper0', 'taper1', 'taperMode', 'useP', 'infP', 'useV', 'infV', 'midV', 'jitter', 'jitDist', 'smoothing', 'ratio', 'tilt'];
  const SPECS = Object.fromEntries(Object.entries(T).map(([id, v]) => [id, Object.fromEntries(KEYS.map((k, i) => [k, v[i]]))]));
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (t, a, b) => (1 - t) * a + t * b;

  const ends = (I, c) => { if (!I) return [1, 1]; const p = I < 0 ? 1 - c : c, m = Math.max(c, 1 - c); return [1 - I / m * p, 1 + I / m * (1 - p)]; };

  function widthOf(o, s1, s2) {
    const v = o.useV ? ends(o.infV, o.midV) : [1, 1], p = o.useP ? ends(o.infP, .5) : [1, 1];
    return o.size * (s2 < 0 ? lerp(cl(s1), ...v) : lerp(cl(s2), ...v) * lerp(cl(s1), ...p));
  }
  const taperLen = (o, v) => o.taperMode ? (v > 0 ? .24 * v + .06 : 0) : 600 * v * Math.pow(o.size / 60, .7);
  const smoothMass = (s, W = .5) => { const x = cl(s) + .5; return Math.max(.005, W / 2 * (Math.pow(x, 12) + x * x)); };

  function step(x, v, a, b, m) { const r = Math.sqrt(m), d = b - a, A = x - a + 2 * r * d, B = v - d + A / r, E = Math.exp(-1 / r); return [a - 2 * r * d + d + (A + B) * E, d + E * ((1 - 1 / r) * B - A / r)]; }

  const rnd = s => s * 16807 % 2147483647, noise1 = (() => { const g = [], p = []; let s = 443; for (let i = 0; i < 256; i++) { s = rnd(s); p.push(i); g.push(((s & 511) - 256) / 256); } for (let i = 0; i < 256; i++) { s = rnd(s); const j = s & 255; [p[i], p[j]] = [p[j], p[i]]; } return x => { x += 4096; const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (1 - u) * f * g[p[i & 255]] + u * (f - 1) * g[p[(i + 1) & 255]]; }; })();

  class Stroke {
    constructor(o, k = 1, seed = 443) { this.o = o; this.k = k; this.P = []; this.m0 = smoothMass(o.smoothing); this.shift = rnd(seed) / 2147483648; this.jd = 0; }

    shake(d) { const o = this.o, D = o.jitDist * o.size, N = (noise1((d + D - 1 + this.shift) / D) + .5) * o.jitter; return (1 - o.jitter) * (1 - N) + N; }

    add(x, y, s1, s2, alt, az, t) {
      if (!this.S) { this.S = { x, y, vx: 0, vy: 0, a: [s1, s2, alt ?? 90], va: [0, 0, 0], tx: x, ty: y, ta: [s1, s2, alt ?? 90], az, t }; this.t0 = t; this.keep(t); return; }
      const S = this.S, go = Math.hypot(x - S.tx, y - S.ty), d = go * this.k, m = this.m0 * (d < 10 ? 50 / (Math.max(0, (d - .5) / 9.5) * 49 + 1) : 1), A = [s1, s2, alt ?? S.ta[2]]; S.m = m;
      [S.x, S.vx] = step(S.x, S.vx, S.tx, x, m); [S.y, S.vy] = step(S.y, S.vy, S.ty, y, m);
      for (let i = 0; i < 3; i++) [S.a[i], S.va[i]] = step(S.a[i], S.va[i], S.ta[i], A[i], 4);
      if (az != null) S.az = az; Object.assign(S, { tx: x, ty: y, ta: A, t }); this.keep(t, go);
    }
    keep(t, go = 0) {
      const S = this.S, o = this.o, L = this.P[this.P.length - 1], raw = widthOf(o, S.a[0], S.a[1]), base = cl(Math.abs(raw), Math.max(.5, o.size * .1), 1200), jit = o.jitter > 0;
      if (jit && L) this.jd += go * (raw > .001 ? o.size / raw : 1);
      let th = o.angle * Math.PI / 180, wide = 1;
      if (o.tilt) { wide = 1 + cl((90 - S.a[2] - 32) / 35); if (S.az != null) th += S.az; }
      this.P.push({ x: S.x, y: S.y, w: jit ? Math.max(.5, base * this.shake(this.jd)) : base, th, wide, t, base, jd: this.jd });
    }

    end() { const S = this.S; if (!S || this.done) return; this.done = true; const { tx, ty, ta } = S, m = S.m || this.m0; let far = Infinity; for (let i = 0; i < 400 && S.vx * S.vx + S.vy * S.vy > .5 / this.k; i++) { [S.x, S.vx] = step(S.x, S.vx, tx, tx, m); [S.y, S.vy] = step(S.y, S.vy, ty, ty, m); const d = Math.hypot(S.x - tx, S.y - ty); if (d > far) break; far = d; for (let j = 0; j < 3; j++) [S.a[j], S.va[j]] = step(S.a[j], S.va[j], ta[j], ta[j], 4); this.keep(S.t); } }

    fix(x, y, s1, s2, alt, az, t) { const go = this.S ? Math.hypot(x - this.S.tx, y - this.S.ty) : 0; this.S = { ...(this.S || { va: [0, 0, 0] }), x, y, tx: x, ty: y, vx: 0, vy: 0, a: [s1, s2, alt ?? 90], ta: [s1, s2, alt ?? 90], az: az ?? this.S?.az ?? null, t }; this.keep(t, go); }

    between(a, b) {
      const o = this.o; if (!(o.jitter > 0)) return [1, t => lerp(t, a.w, b.w)];
      const s = (b.t - a.t) / 1000; let n = Math.min(100, Math.floor((b.jd - a.jd) / (Math.max(3, o.jitDist * o.size) / 2) + 1)); if (!(s > 0) || n / s > 500) n = Math.max(1, Math.floor(500 * Math.max(0, s)));
      const W = []; for (let i = 0; i <= n; i++) W.push(Math.max(.5, lerp(i / n, a.base, b.base) * this.shake(lerp(i / n, a.jd, b.jd))));
      return [n, t => { const q = t * n, i = Math.min(n - 1, Math.floor(q)); return lerp(q - i, W[i], W[i + 1]); }];
    }

    poses(tol = .06) {
      const Q = []; for (const p of this.P) { const q = Q[Q.length - 1]; if (q && Math.hypot(p.x - q.x, p.y - q.y) < 1e-3) { Q[Q.length - 1] = p; continue; } Q.push(p); }
      const out = [], put = p => { const q = out[out.length - 1]; out.push({ ...p, d: q ? q.d + Math.hypot(p.x - q.x, p.y - q.y) : 0 }); }; this.fixed = 0; if (!Q.length) return []; put(Q[0]); const last = [1];
      for (let i = 1; i < Q.length; i++) {
        const a = Q[i - 1], b = Q[i], dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy), u = { x: dx / n, y: dy / n }, unit = (p, q) => { if (!p || !q) return null; const X = q.x - p.x, Y = q.y - p.y, l = Math.hypot(X, Y); return l < 1e-9 ? null : { x: X / l, y: Y / l }; };
        const e = unit(Q[i - 2], a), f = unit(b, Q[i + 1]), ce = e ? e.x * u.x + e.y * u.y : 1, cf = f ? f.x * u.x + f.y * u.y : 1;
        const [cut, wide] = this.between(a, b);
        if ((!e && !f) || (e && f && ce < -.997 && cf < -.997)) { for (let j = 1; j < cut; j++) { const t = j / cut; put({ x: lerp(t, a.x, b.x), y: lerp(t, a.y, b.y), w: wide(t), th: lerp(t, a.th, b.th), wide: lerp(t, a.wide, b.wide), t: lerp(t, a.t, b.t) }); } put(b); last.push(out.length); continue; }
        const g = e && ce >= -.17365 ? { x: (e.x + u.x) * n / 6, y: (e.y + u.y) * n / 6 } : { x: dx / 3, y: dy / 3 }, h = f && cf >= -.17365 ? { x: (f.x + u.x) * n / 6, y: (f.y + u.y) * n / 6 } : { x: dx / 3, y: dy / 3 };
        const X = [a.x, a.x + g.x, b.x - h.x, b.x], Y = [a.y, a.y + g.y, b.y - h.y, b.y], M = Math.max(Math.hypot(X[0] - 2 * X[1] + X[2], Y[0] - 2 * Y[1] + Y[2]), Math.hypot(X[1] - 2 * X[2] + X[3], Y[1] - 2 * Y[2] + Y[3])), c = Math.ceil(Math.max(1, Math.min(64, Math.ceil(Math.sqrt(.75 * M / tol)))) / cut) * cut;
        for (let j = 1; j <= c; j++) { const t = j / c, s = 1 - t, B = V => s * s * s * V[0] + 3 * s * s * t * V[1] + 3 * s * t * t * V[2] + t * t * t * V[3]; put({ x: B(X), y: B(Y), w: wide(t), th: lerp(t, a.th, b.th), wide: lerp(t, a.wide, b.wide), t: lerp(t, a.t, b.t) }); }
        last.push(out.length);
      }
      this.taper(out); this.settle(out, last[Q.length - 3] || 0); const R = v => Math.round(v * 1e3) / 1e3; return out.flatMap(p => [R(p.x), R(p.y), R(p.w), Math.round(p.th * 1e5) / 1e5, R(p.wide)]);
    }

    settle(out, n) { const o = this.o, all = out[out.length - 1].d, pad = o.size * 2 + 2, need = this.tail || [0, 0]; if (all < need[0] + need[1] + pad) return; let i = n; while (i > 0 && out[i - 1].d > all - need[1] - pad) i--; this.fixed = i; }

    taper(out) {
      const o = this.o, n = out.length, all = out[n - 1].d; if (this.dot || !(o.taper0 > 0 || o.taper1 > 0)) return; let a = taperLen(o, o.taper0), b = taperLen(o, o.taper1); const W0 = .05, ease = q => 1 - Math.pow(1 - cl(q), 1.75);
      if (o.taperMode) {
        const t0 = out[0].t, t1 = out[n - 1].t, T = (t1 - t0) / 1000; if (T >= a + b && all < out[0].w / 10) return;
        if (all <= 0) { const q = ease(T / (a + b)); for (const p of out) p.w = W0 + (p.w - W0) * q; return; }
        const at = t => { for (let i = 1; i < n; i++) if (out[i].t >= t) { const f = (t - out[i - 1].t) / (out[i].t - out[i - 1].t || 1); return lerp(cl(f), out[i - 1].d, out[i].d); } return all; };
        const ka = a, kb = b; a = ka ? (T < ka ? all * ka / Math.max(T, 1e-3) : at(t0 + ka * 1000)) : 0; b = kb ? (T < kb ? all * kb / Math.max(T, 1e-3) : all - at(t1 - kb * 1000)) : 0;
      } else { if (a) a += out[0].w / 2; if (b) b += out[n - 1].w / 2; }
      this.tail = [a, b]; const s = a + b, short = all < s, A = short ? a * all / s : a, B = short ? b * all / s : b;
      for (const p of out) { let w = p.w; if (a && p.d < A + 1e-6) w = W0 + (w - W0) * ease(p.d / a); if (b && all - p.d < B + 1e-6 && !(a && p.d < A)) w = W0 + (w - W0) * ease((all - p.d) / b); p.w = Math.abs(w); }
    }
  }

  function capsule(path, x0, y0, r0, x1, y1, r1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d <= Math.abs(r1 - r0) + 1e-9) { const b = r1 > r0; path.moveTo((b ? x1 : x0) + (b ? r1 : r0), b ? y1 : y0); path.arc(b ? x1 : x0, b ? y1 : y0, b ? r1 : r0, 0, Math.PI * 2); path.closePath(); return; }
    const f = Math.atan2(y1 - y0, x1 - x0), a = Math.acos((r0 - r1) / d);
    path.moveTo(x1 + r1 * Math.cos(f - a), y1 + r1 * Math.sin(f - a)); path.arc(x1, y1, r1, f - a, f + a); path.arc(x0, y0, r0, f + a, f - a + Math.PI * 2); path.closePath();
  }
  const hullOf = pts => { pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const h = []; for (const p of L) { while (h.length > 1 && X(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(pts), ...half([...pts].reverse())]; };

  const mul = (A, B) => !A ? B : !B ? A : [0, 3, 6].flatMap(i => [0, 1, 2].map(j => A[i] * B[j] + A[i + 1] * B[j + 3] + A[i + 2] * B[j + 6]));
  const affine = H => !H || (Math.abs(H[6]) < 1e-12 && Math.abs(H[7]) < 1e-12 && Math.abs(H[8] - 1) < 1e-9);
  const from6 = m => [m[0], m[2], m[4], m[1], m[3], m[5], 0, 0, 1];
  const at = (H, x, y) => { if (!H) return [x, y]; const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };

  const warp = (out, H) => { let lx = 0, ly = 0, on = false; const pt = (x, y) => out[on ? 'lineTo' : 'moveTo'](...at(H, x, y)), W = { moveTo(x, y) { on = false; pt(x, y); on = true; lx = x; ly = y; }, lineTo(x, y) { const n = Math.min(32, Math.ceil(Math.hypot(x - lx, y - ly) / 8)) || 1; for (let i = 1; i <= n; i++) pt(lerp(i / n, lx, x), lerp(i / n, ly, y)); lx = x; ly = y; },
    arc(x, y, r, a, b) { const n = Math.max(6, Math.ceil(Math.abs(b - a) * Math.sqrt(r + 1) * 2)); for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; (on ? pt : W.moveTo)(x + r * Math.cos(t), y + r * Math.sin(t)); } lx = x + r * Math.cos(b); ly = y + r * Math.sin(b); }, closePath() { out.closePath(); on = false; } }; return W; };

  const kept = new WeakMap(), local = (s, k, make) => { let m = s && kept.get(s); if (s && !m) kept.set(s, m = new Map()); let P = m && m.get(k); if (!P) { P = new Path2D(); make(P); if (m) m.set(k, P); } return P; };
  const put = (H, make, s, k) => { const out = new Path2D(); if (affine(H)) { const P = local(s, k, make); if (!H) return P; out.addPath(P, new DOMMatrix([H[0], H[3], H[1], H[4], H[2], H[5]])); } else make(warp(out, H)); return out; };
  const ringsPath = (R, H) => put(H, P => { for (const r of R) { for (let i = 0; i < r.length; i += 2) P[i ? 'lineTo' : 'moveTo'](r[i], r[i + 1]); P.lineTo(r[0], r[1]); P.closePath(); } }, R, 'r');

  function pathOf(s, scale = 1, H = null) {
    const A = s.p, n = A.length / 5; if (!n) return new Path2D();
    if (!s.turn) {
      const th = A[3], c = Math.cos(th), q = Math.sin(th), k = 1 / Math.max(s.round, .01), U = i => { const x = A[i * 5], y = A[i * 5 + 1]; return [c * x + q * y, (-q * x + c * y) * k, A[i * 5 + 2] / 2 * scale]; };
      return put(mul(H, [c, -q / k, 0, q, c / k, 0, 0, 0, 1]), P => { let a = U(0); if (n === 1) { P.moveTo(a[0] + a[2], a[1]); P.arc(a[0], a[1], a[2], 0, Math.PI * 2); P.closePath(); } for (let i = 1; i < n; i++) { const b = U(i); capsule(P, ...a, ...b); a = b; } }, s, scale);
    }

    const g = s.ang || 0, C = Math.cos(g), Q = Math.sin(g), ring = i => { const x = A[i * 5], y = A[i * 5 + 1], r = A[i * 5 + 2] / 2 * scale, az = A[i * 5 + 3] - g, w = A[i * 5 + 4], ry = r * s.round, edge = Math.hypot(r * C, ry * Q) * (w - 1), c = Math.cos(az), q = Math.sin(az), o = []; for (let j = 0; j < 40; j++) { const u = j / 40 * Math.PI * 2, a = r * Math.cos(u), b = ry * Math.sin(u), X = (C * a - Q * b) * w + edge, Y = Q * a + C * b; o.push([x + c * X - q * Y, y + q * X + c * Y]); } return o; };
    return put(H, P => { let a = ring(0); const add = K => { K.forEach((p, i) => i ? P.lineTo(...p) : P.moveTo(...p)); P.closePath(); }; if (n === 1) add(hullOf(a.slice())); for (let i = 1; i < n; i++) { const b = ring(i); add(hullOf([...a, ...b])); a = b; } }, s, scale);
  }
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  const pads = [];
  const pad = (d, w, h) => { let c = pads[d]; if (!c || c.width !== w || c.height !== h) c = pads[d] = sheet(w, h); return c; };
  // Keep the fill in the stroke so reopening a document does not require its source brush.
  const tileCache = new WeakMap();
  function tileFill(ctx,s,dx=0,dy=0) {
    const color = s.erase ? '#000' : s.color || '#000', tile = s.tile;
    if (!tile || typeof tile.alpha !== 'string' || tile.alpha.length !== 5464) return color;
    let entry = tileCache.get(tile);
    if (!entry || entry.color !== color) {
      let alpha;
      try { alpha = atob(tile.alpha); } catch { return color; }
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0,0,64,64);
      const img = x.getImageData(0,0,64,64);
      for (let i=0;i<4096;i++) img.data[4*i+3] = alpha.charCodeAt(i);
      x.putImageData(img,0,0);
      entry = {color,c}; tileCache.set(tile,entry);
    }
    const pattern = ctx.createPattern(entry.c,'repeat');
    pattern.setTransform(new DOMMatrix().translate(dx,dy).scale((tile.size || 64)/64));
    return pattern;
  }
  function paint(ctx, list, H = null, depth = 0) {
    const W = ctx.canvas.width, h = ctx.canvas.height;
    for (const s of list) {
      let bx = 0, by = 0, bw = W, bh = h; { const b = bounds(s), q = H ? boxOf([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], H) : b; if (isFinite(q.x0 + q.y0 + q.x1 + q.y1)) { bx = Math.max(0, Math.floor(q.x0) - 2); by = Math.max(0, Math.floor(q.y0) - 2); bw = Math.min(W, Math.ceil(q.x1) + 2) - bx; bh = Math.min(h, Math.ceil(q.y1) + 2) - by; } }
      if (bw <= 0 || bh <= 0) continue;
      const take = () => { const c = pad(depth, W, h), x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(bx, by, bw, bh); return [c, x]; }, give = c => ctx.drawImage(c, bx, by, bw, bh, bx, by, bw, bh);
      const M = mul(H, s.m), op = s.erase ? 'destination-out' : s.under ? 'destination-over' : s.atop ? 'source-atop' : 'source-over'; ctx.save(); if (s.clip) ctx.clip(ringsPath(s.clip, M), 'evenodd');
      ctx.globalCompositeOperation = op; ctx.fillStyle = tileFill(ctx,s); if (s.o != null && !s.erase) ctx.globalAlpha *= s.o;
      if (s.k === 'r') ctx.fill(ringsPath(s.q, M), 'evenodd');
      else if (s.k === 'g') { const [c, x] = take(); x.save(); x.beginPath(); x.rect(bx, by, bw, bh); x.clip(); paint(x, s.list, M, depth + 1); x.restore(); give(c); }
      else if (s.ratio) {
        const [c, x] = take(), I = pathOf(s, 1 - s.ratio, M); x.fillStyle = ctx.fillStyle; x.fill(pathOf(s, 1, M)); x.globalCompositeOperation = 'destination-out'; x.fill(I);
        if (s.a != null && !s.erase) { x.globalCompositeOperation = 'destination-in'; x.fillStyle = `rgba(0,0,0,${s.a})`; x.save(); x.beginPath(); x.rect(bx, by, bw, bh); x.clip(); x.fillRect(bx, by, bw, bh); x.restore(); }
        if (s.inner) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = s.inner; x.globalAlpha = s.ia ?? 1; x.fill(I); x.globalAlpha = 1; } give(c);
      } else if (s.a != null && !s.erase) { ctx.globalAlpha *= s.a; ctx.fill(pathOf(s, 1, M)); } else ctx.fill(pathOf(s, 1, M));
      ctx.restore();
    }
  }
  const draw = (ctx, s) => paint(ctx, [s]);
  const boxOf = (P, H) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of P) { const [X, Y] = at(H, x, y); x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); } return { x0, y0, x1, y1 }; };
  const ringPts = R => { const o = []; for (const r of R) for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
  function bounds(s) {
    if (s.clip) return boxOf(ringPts(s.clip), s.m); if (s.k === 'r') return boxOf(ringPts(s.q), s.m);
    if (s.k === 'g') { const b = s.list.filter(o => !o.erase).map(bounds); return boxOf(b.flatMap(q => [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]]), s.m); }
    const A = s.p, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (let i = 0; i < A.length; i += 5) { const r = A[i + 2] / 2 * Math.max(1, 2 * A[i + 4] - 1) + 1; b.x0 = Math.min(b.x0, A[i] - r); b.y0 = Math.min(b.y0, A[i + 1] - r); b.x1 = Math.max(b.x1, A[i] + r); b.y1 = Math.max(b.y1, A[i + 1] + r); }
    return s.m ? boxOf([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], s.m) : b;
  }
  const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

  const moved = (list, H, sel) => sel ? [...list, { k: 'r', q: sel, erase: true }, cut(list, sel, H)] : list.map(s => ({ ...s, m: mul(H, s.m) }));
  const cut = (list, sel, H) => { const b = boxOf(ringPts(sel)); return { k: 'g', list: list.filter(s => meet(bounds(s), b)), clip: sel, ...(H ? { m: H } : {}) }; };

  const fade = (list, a) => a >= 1 ? list : list.map(s => s.erase ? s : s.k === 'g' && !s.trim ? { ...s, list: fade(s.list, a) } : { ...s, o: (s.o ?? 1) * a });
  const count = list => list.reduce((n, s) => n + (s.k === 'g' ? count(s.list) + 1 : 1), 0);

  function pack(list) { const ids = new Map(), O = [], id = s => { if (ids.has(s)) return ids.get(s); const o = s.k === 'g' ? { ...s, list: s.list.map(id) } : s; O.push(o); ids.set(s, O.length - 1); return O.length - 1; }; return { v: 1, list: list.map(id), o: O }; }
  function unpack(d) { const O = []; for (const o of d.o) O.push(o.k === 'g' ? { ...o, list: o.list.map(i => O[i]) } : o); return d.list.map(i => O[i]); }

  function trace(a, W, H, tol = .08) {
    const out = [], next = new Map(), w = W + 1, T = 127.5, V = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : a(x, y), f = (p, q) => (T - p) / (q - p);

    const hE = (x, y) => (y * (w + 1) + x) * 2, vE = (x, y) => (y * (w + 1) + x) * 2 + 1, pos = new Map(), link = (p, q) => { const o = next.get(p); if (o === undefined) next.set(p, q); else next.set(p, Array.isArray(o) ? [...o, q] : [o, q]); };
    for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
      const A = V(x - 1, y - 1), B = V(x, y - 1), C = V(x, y), D = V(x - 1, y), k = (A > T ? 1 : 0) | (B > T ? 2 : 0) | (C > T ? 4 : 0) | (D > T ? 8 : 0); if (!k || k === 15) continue;
      const t = hE(x, y), b = hE(x, y + 1), l = vE(x, y), r = vE(x + 1, y);
      if ((k & 1) !== (k >> 1 & 1)) pos.set(t, [x - .5 + f(A, B), y - .5]); if ((k >> 3 & 1) !== (k >> 2 & 1)) pos.set(b, [x - .5 + f(D, C), y + .5]); if ((k & 1) !== (k >> 3 & 1)) pos.set(l, [x - .5, y - .5 + f(A, D)]); if ((k >> 1 & 1) !== (k >> 2 & 1)) pos.set(r, [x + .5, y - .5 + f(B, C)]);
      const S = { 1: [l, t], 2: [t, r], 3: [l, r], 4: [r, b], 6: [t, b], 7: [l, b], 8: [b, l], 9: [b, t], 11: [b, r], 12: [r, l], 13: [r, t], 14: [t, l], 5: (A + B + C + D) / 4 > T ? [l, b, r, t] : [l, t, r, b], 10: (A + B + C + D) / 4 > T ? [t, l, b, r] : [t, r, b, l] }[k];
      for (let i = 0; i < S.length; i += 2) link(S[i], S[i + 1]);
    }
    while (next.size) {
      const [s0] = next.keys(), R = []; let e = s0; do { R.push(pos.get(e)); let q = next.get(e); if (Array.isArray(q)) { const z = q.pop(); if (q.length === 1) next.set(e, q[0]); q = z; } else next.delete(e); e = q; } while (e !== undefined && e !== s0);
      const S = thin(R, tol); if (S.length > 2) out.push(S.flatMap(p => [Math.round(p[0] * 1e3) / 1e3, Math.round(p[1] * 1e3) / 1e3]));
    }
    return out;
  }
  function thin(P, tol) {
    const n = P.length; if (n < 4) return P; let far = 0, best = -1; for (let i = 1; i < n; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > best) { best = d; far = i; } }
    const Q = [...P, P[0]], keep = new Uint8Array(n + 1), st = [[0, far], [far, n]]; keep[0] = keep[far] = 1;
    while (st.length) { const [i, j] = st.pop(); if (j - i < 2) continue; const [ax, ay] = Q[i], dx = Q[j][0] - ax, dy = Q[j][1] - ay, l = Math.hypot(dx, dy) || 1e-9; let m = -1, md = tol; for (let k = i + 1; k < j; k++) { const d = Math.abs((Q[k][0] - ax) * dy - (Q[k][1] - ay) * dx) / l; if (d > md) { md = d; m = k; } } if (m > 0) { keep[m] = 1; st.push([i, m], [m, j]); } }
    return P.filter((_, i) => keep[i]);
  }

  class Lasso {
    constructor(x, y, t, zoom) { this.k = .5 / zoom; this.near = 5 / zoom; this.first = [x, y]; this.x = this.tx = x; this.y = this.ty = y; this.vx = this.vy = 0; this.t = t; this.rate = 90; this.m = 2; }
    to(x, y, t) {
      const r = Math.min(1 / (Math.max(0, t - this.t) + 1.1920929e-7), 400); this.t = t; this.rate = .2 * r + .8 * this.rate;
      const v = Math.hypot(x - this.tx, y - this.ty) * r / 60; let m = 2 * this.rate / 60;
      if (v < 20 * this.k) m *= 50 / (Math.max(0, (v - this.k) / (19 * this.k)) * 49 + 1);
      this.m = m; return this.go(x, y);
    }
    go(x, y) { [this.x, this.vx] = step(this.x, this.vx, this.tx, x, this.m); [this.y, this.vy] = step(this.y, this.vy, this.ty, y, this.m); this.tx = x; this.ty = y; return { x: this.x, y: this.y }; }
    end() {
      const { tx, ty } = this, out = []; if (this.vx * this.vx + this.vy * this.vy > this.k) out.push(this.go(tx, ty));
      if (Math.hypot(this.first[0] - tx, this.first[1] - ty) < this.near) out.push({ x: tx, y: ty }); return out;
    }
  }
  return { tileFill, SPECS, Stroke, Lasso, widthOf, ends, taperLen, smoothMass, step, pathOf, draw, paint, bounds, mul, from6, at, affine, moved, cut, fade, count, pack, unpack, trace, ringsPath };
})();
if (typeof module !== 'undefined') module.exports = VecBrush;
