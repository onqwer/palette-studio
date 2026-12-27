






const Ribbon = (() => {
  const { min, max, abs, exp, log, pow, sqrt, hypot, PI } = Math, clip = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, sat = v => clip(v, 0, 1);
  const table = (X, Y, v) => { if (v <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (v <= X[i]) return mix(Y[i - 1], Y[i], (v - X[i - 1]) / (X[i] - X[i - 1])); return Y[Y.length - 1]; };



  const SPECS = {
    pen: { name: '펜', size: 7, flow: 1, W: [1, .4, .75, 1.25], F: [1, .7, 1, 1.2], a: 1.5, g: 2, d: 1, cap: 0, turn: PI / 4, tap: [1, 1, 1.2, 1.2, 1.8, 1.4, .025, 4], tip: [.75, .75, 0] },
    pencil: { name: '연필', size: 6, flow: .67, W: [.75, 1.25, .8, 1.2], F: [1, .3, .1, 1.225], tilt: [50 * PI / 180, 15 * PI / 180, 20, 240], a: 0, g: 1, d: 1, cap: 0, turn: PI / 4, tap: [1.3, 1, .625, .25, 1, 1, .025, 20], tip: [.6, 39, 0] },
    markerBrush: { name: '마커 브러시', size: 30, flow: .67, W: [.75, 1.25, .75, 1.25], F: [1, .25, .6, 1.215385], tilt: [35 * PI / 180, 20 * PI / 180, 3, 512], a: .9, g: 1, d: 1.5, cap: 1, turn: PI / 4, tap: [.8, .8, 2.28, 1.9, 3, 1.4, .025, 4], tip: [1.125, 1.125, 0] },
    markerChisel: { name: '마커 치즐', size: 60, flow: .79, W: [.9, 1.1, .9, 1.1], F: [1, .25, .6, 1.215385], tilt: [35 * PI / 180, 20 * PI / 180, 2.6, 512], a: 1.4, g: 1, d: 1.25, cap: 0, turn: PI / 36, tap: [.9, 1, 1.56, 1.3, 3.5, 1.4, .025, 4], tip: [2, 2, 1] }
  };
  const isMarker = k => k === 'markerBrush' || k === 'markerChisel';


  const scale4 = (P, v, p) => v >= 0 ? mix(P[0], P[1], v) * mix(P[2], P[3], p) : mix(P[0], P[1], p);
  const baseFlow = (kind, flow) => { const s = SPECS[kind]; return s.a ? pow(-log(1 - min(.995, (1 - exp(-s.a)) * flow * s.d)) / s.a, 1 / s.g) : pow(flow, 1 / s.g); };

  function dyn(kind, size, flow, q, R) {
    const s = R ? { ...SPECS[kind], W: R.W, F: R.F } : SPECS[kind], t = s.tilt, m = t ? mix(1, t[2], sat((q.alt - t[0]) / (t[1] - t[0]))) : 1;
    const w = scale4(s.W, q.v, q.p) * (t ? min(m * size, t[3]) : size), f = scale4(s.F, q.v, q.p) * baseFlow(kind, flow);
    return [w, f, kind === 'pencil' && q.az != null ? q.az - PI : PI / 2, kind === 'pencil' ? size * scale4(s.W, q.v, q.p) : w];
  }

  function pool(A, len) {
    const [w, f, a, h] = A, k = table([1, 3.5, 10, 100], [1.3, 1.2, 1.05, 1.005], w), kf = table([1, 3.5, 10, 100], [1, 1.15, 1.25, 1.5], w);
    if (len >= 2 * k * w) return A;
    const t = len / (2 * k * w), s = t * t * t * (t * (t * 6 - 15) + 10); return [k * w * (1 - s) + w * s, f * s + (1 - s) * kf * f, a, h];
  }

  function head(kind, A, len, sec, size, run) {
    if (kind === 'pen') return pool(A, len);
    if (kind === 'markerBrush') { const r = min(1, sec / table([4, 15, 30, 100], [.05, .1, .2, .6], size)); return [A[0] * table([4, 15, 30, 100], [.25, .1, .1, .1], size) * (1 - r) + A[0] * r, A[1], A[2], A[3]]; }
    if (kind === 'markerChisel') return [A[0], A[1] * mix(1.75, 1, min(1, run / .05)), A[2], A[3]];
    return A;
  }

  function tail(kind, A, u, left, v, px) {
    let [w, f, a, h] = A;
    if (kind === 'markerChisel') return A;
    if (kind === 'markerBrush') { const q = pow(u, max(1.2, 50 * px / (v + 1e-6) * 1.5)); return [w * (1 - .9 * q), f * (1 - q), a, h]; }
    const q = u * u * u; w *= 1 - .5 * q; if (kind === 'pencil') f *= 1 - q;
    return kind === 'pen' ? pool([w, f, a, h], left) : [w, f, a, h];
  }

  function tapAttr(kind, size, flow, q, R) {
    const s = R ? { ...SPECS[kind], W: R.W, F: R.F } : SPECS[kind], t = s.tap, p = sat(q.p), pen = q.v >= 0, w = size * (pen ? t[1] * mix(s.W[2], s.W[3], p) : t[0]);
    const A = [w, baseFlow(kind, flow) * (pen ? mix(t[3], t[4], p) : t[2]) * t[5], PI / 2, w]; if (kind !== 'pen') return A;
    const B = pool(A, 0); return [B[0], B[1], B[2], B[0]];
  }


  const COS1 = Math.cos(PI / 36), COS2 = (COS1 + 3) / 4;
  const cell = (a, b, s) => s > 1e-6 && Math.floor(a.x / s) === Math.floor(b.x / s) && Math.floor(a.y / s) === Math.floor(b.y / s);
  class Strip {

    constructor(turn, put) { this.turn = turn; this.put = put; this.rows = null; this.from = 0; }
    fork(put) { const s = new Strip(this.turn, put); Object.assign(s, this, { put }); if (this.rows) { s.rows = this.rows.slice(this.from); s.from = 0; } return s; }
    row(P, off, s, last) {
      let a = P.a - Math.atan2(P.ny, P.nx); if (last) a -= Math.floor((a - last.a + PI) / (2 * PI)) * 2 * PI;
      const h = P.w / 2, x = P.x + P.ny * off, y = P.y - P.nx * off; return { ax: x - P.nx * h, ay: y - P.ny * h, bx: x + P.nx * h, by: y + P.ny * h, s, w: P.w, f: P.f, a, h: P.h };
    }
    moveTo(P, cap) {
      this.rows = []; this.from = 0; this.big = P.w; if (cap) this.rows.push(this.row(P, -P.w / 2, -P.w / 2)); this.rows.push(this.row(P, 0, 0, this.rows[0]));
      this.prev = this.cur = P; this.len = this.total = 0;
    }
    lineTo(P) { this.len += hypot(P.x - this.cur.x, P.y - this.cur.y); this.cur = P; this.step(false); }
    step(force) {
      const A = this.prev, P = this.cur, len = this.len; if (!force && len < 1 && cell(A, P, 1)) return;
      if (Math.cos(.6 * len / P.w) < A.nx * P.nx + A.ny * P.ny && max(abs(P.w - A.w) / .5, abs(P.f - A.f) / .1) <= len) {
        const L = this.rows[this.rows.length - 1], R = this.row(P, 0, this.total + len, L), dx = L.bx - L.ax, dy = L.by - L.ay, side = (x, y) => dx * L.ay - dy * L.ax < dx * y - dy * x;
        if (side(R.ax, R.ay) === side(R.bx, R.by)) { this.rows.push(R); this.total += len; this.len = 0; this.prev = P; this.big = max(this.big, P.w); return; }
      }
      const e = .125 * P.w; if (!force && len <= e && cell(A, P, e)) return;
      this.close(true); this.fan(A, P); this.moveTo(P, true);
    }
    close(cap) {
      if (!this.rows) return;
      if (this.total > 0) { if (cap) { const P = this.prev; this.rows.push(this.row(P, P.w / 2, this.total + P.w / 2, this.rows[this.rows.length - 1])); } this.put(this.rows, this.total, this.from); }
      this.rows = null;
    }
    fan(A, B) {
      const dx = B.x - A.x, dy = B.y - A.y, L = hypot(dx, dy), turn = Math.atan2(A.nx * B.ny - B.nx * A.ny, A.nx * B.nx + A.ny * B.ny);
      let n = max(Math.ceil(abs(turn) / this.turn), Math.ceil(max(abs(B.w - A.w) / (.2 * (A.w + B.w) / 2), abs(B.f - A.f) / .1))); n = max(1, min(n, Math.ceil(L / .1)));
      const aA = A.a - Math.atan2(A.ny, A.nx); let aB = B.a - Math.atan2(B.ny, B.nx); aB -= Math.floor((aB - aA + PI) / (2 * PI)) * 2 * PI;
      for (let i = 0; i < n; i++) {
        const k = (i + .5) / n, c = Math.cos(turn * k), s = Math.sin(turn * k), nx = A.nx * c - A.ny * s, ny = A.nx * s + A.ny * c, w = mix(A.w, B.w, k), h = w / 2;
        const P = { x: A.x + dx * k, y: A.y + dy * k, nx, ny, w, f: mix(A.f, B.f, k), a: mix(aA, aB, k) + Math.atan2(ny, nx), h: mix(A.h, B.h, k) }, l = L / n;
        this.put([this.row(P, -l / 2 - h, -h), this.row(P, l / 2 + h, l + h)], l, 0);
      }
    }

    curve(c, A0, A1, cap) {
      const at = (x, y, n, k) => ({ x, y, nx: n[0], ny: n[1], w: mix(A0[0], A1[0], k), f: mix(A0[1], A1[1], k), a: mix(A0[2], A1[2], k), h: mix(A0[3], A1[3], k) });
      const dx = c[6] - c[0], dy = c[7] - c[1], L = hypot(dx, dy), off = max(abs((c[3] - c[1]) * dx - (c[2] - c[0]) * dy), abs((c[5] - c[7]) * dx - (c[4] - c[6]) * dy));
      if (off <= (L + 1e-6) * .01) { if (!L) return; const n = [-dy / L, dx / L]; if (!this.rows) this.moveTo(at(c[0], c[1], n, 0), cap); this.lineTo(at(c[6], c[7], n, 1)); return; }
      const e = [[c[2] - c[0], c[3] - c[1]], [c[4] - c[2], c[5] - c[3]], [c[6] - c[4], c[7] - c[5]]];
      const normal = t => {
        const u = 1 - t; let x = u * u * e[0][0] + 2 * u * t * e[1][0] + t * t * e[2][0], y = u * u * e[0][1] + 2 * u * t * e[1][1] + t * t * e[2][1];
        if (x * x + y * y < 1e-4) { const g = t < 1 ? 1 : -1; x = g * (u * (e[1][0] - e[0][0]) + t * (e[2][0] - e[1][0])); y = g * (u * (e[1][1] - e[0][1]) + t * (e[2][1] - e[1][1])); }
        if (x * x + y * y < 1e-4) { x = dx; y = dy; } const l = hypot(x, y) || 1; return [-y / l, x / l];
      };
      const pt = t => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, g = t * t * t; return [a * c[0] + b * c[2] + d * c[4] + g * c[6], a * c[1] + b * c[3] + d * c[5] + g * c[7]]; };
      const m = max(hypot(c[0] - 2 * c[2] + c[4], c[1] - 2 * c[3] + c[5]), hypot(c[2] - 2 * c[4] + c[6], c[3] - 2 * c[5] + c[7])), N = 16 * clip(Math.ceil(sqrt(.75 * m)), 1, 4096);
      if (!this.rows) this.moveTo(at(c[0], c[1], normal(0), 0), cap);
      for (let i = 0, st = 16; ;) {
        let n; const t = () => min(1, (i + st) / N), turn = () => { n = normal(t()); const d = n[0] * this.cur.nx + n[1] * this.cur.ny; return d < COS1 ? -1 : d > COS2 ? 1 : 0; };
        let r = turn(); if (r < 0) while (r < 0 && st > 1) { st /= 2; r = turn(); } else while (r > 0 && st < 16) { st *= 2; r = turn(); }
        i += st; if (i >= N) return this.lineTo(at(c[6], c[7], n, 1)); this.lineTo(at(...pt(i / N), n, i / N));
      }
    }
    finish(cap = true) { if (!this.rows) return; if (this.len > 0) this.step(true); this.close(cap); }
  }




  const unit = (x, y) => { const l = hypot(x, y) || 1; return [x / l, y / l]; };
  const tangent = c => { for (let i = 2; i < 8; i += 2) { const x = c[i] - c[0], y = c[i + 1] - c[1]; if (x || y) return unit(x, y); } return [0, 0]; };
  function trace(segs) {
    const o = []; let s = 0;
    segs.forEach((c, k) => {
      const n = clip(Math.ceil(sqrt(1.5 * max(hypot(c[0] - 2 * c[2] + c[4], c[1] - 2 * c[3] + c[5]), hypot(c[2] - 2 * c[4] + c[6], c[3] - 2 * c[5] + c[7])))), 1, 512); let x = c[0], y = c[1];
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t, q = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t], X = q[0] * c[0] + q[1] * c[2] + q[2] * c[4] + q[3] * c[6], Y = q[0] * c[1] + q[1] * c[3] + q[2] * c[5] + q[3] * c[7], l = hypot(X - x, Y - y); if (l) o.push({ x, y, dx: X - x, dy: Y - y, l, s, k, i: i - 1, n }); s += l; x = X; y = Y; }
    });
    let j = 0; const at = v => { if (v > s || !o.length) return null; while (j && o[j].s >= v) j--; while (j < o.length - 1 && v > o[j].s + o[j].l) j++; const q = o[j], f = (v - q.s) / q.l; return { x: q.x + q.dx * f, y: q.y + q.dy * f, dx: q.dx, dy: q.dy, k: q.k, t: (q.i + f) / q.n }; };
    return { at, start: k => { const q = o.find(q => q.k >= k); return q ? q.s : s; } };
  }
  const bend = (c, t) => {
    const u = 1 - t, d = i => 3 * (u * u * (c[2 + i] - c[i]) + 2 * u * t * (c[4 + i] - c[2 + i]) + t * t * (c[6 + i] - c[4 + i])), e = i => 6 * (u * (c[4 + i] - 2 * c[2 + i] + c[i]) + t * (c[6 + i] - 2 * c[4 + i] + c[2 + i])), x = d(0), y = d(1), l = hypot(x, y); return l > 1e-9 ? (x * e(1) - y * e(0)) / (l * l * l) : 0;
  };
  const STEP = .5;
  function bendMean(segs, T, to, stat) { let { n, m } = stat; for (let s = 0; s < to; s += STEP) { const q = T.at(s); if (!q) break; const k = bend(segs[q.k], q.t), v = Math.sign(k) * log(1 + abs(k)); n++; m += (v - m) * max(.05, 1 / n); } return { n, m }; }
  function cusp(segs, px, ext, end, stat) {
    const L = 10 * px, f = segs[0], g = segs[segs.length - 1], all = [...segs]; if (!f) return { from: 0 };
    if (ext) { const [x, y] = tangent(f), a = [f[0] - x * L, f[1] - y * L]; all.unshift([...a, ...a, f[0], f[1], f[0], f[1]]); }
    if (end) { const [x, y] = tangent([g[6], g[7], g[4], g[5], g[2], g[3], g[0], g[1]]), a = [g[6] - x * L, g[7] - y * L]; all.push([g[6], g[7], g[6], g[7], ...a, ...a]); }
    const T = trace(all), e = ext ? 1 : 0; let a = 0, b = 2 * L, sa = 0, sb = b, d = Infinity; if (!T.at(b)) return { from: 0 };
    for (let i = 0; T.at(b); i++, a = i * STEP, b = 2 * L + a) { const A = T.at(a), B = T.at(b), q = (A.x - B.x) ** 2 + (A.y - B.y) ** 2; if (q < d) { d = q; sa = a; sb = b; } }
    const none = { from: max(0, T.at(max(0, a - STEP)).k - e) }, A = T.at(sa), B = T.at(sb), d1 = unit(A.dx, A.dy), d2 = unit(-B.dx, -B.dy); if (d1[0] * d2[0] + d1[1] * d2[1] < Math.SQRT1_2) return none;
    const bx = d1[0] + d2[0], by = d1[1] + d2[1]; let s = sa, w = A.dx * bx + A.dy * by;
    for (let v = sa + STEP; v < sb; v += STEP) { const q = T.at(v), z = q.dx * bx + q.dy * by; if (z * w < 0) break; s = v; w = z; }
    const P = T.at(s += STEP / 2), [ux, uy] = unit(bx, by), U = q => ux * q.y - uy * q.x, V = q => ux * q.x + uy * q.y, a0 = U(A), p0 = U(P), b0 = U(B), det = V(A) * (p0 - b0) + V(P) * (b0 - a0) + V(B) * (a0 - p0);
    const R = abs(det) < 1.1920929e-7 ? 8388608 : abs(((b0 - a0) * p0 * p0 + a0 * (p0 - b0) * a0 + b0 * (a0 - p0) * b0) * .5 / det); if (!(R <= 16) || !P.k) return none;
    if (!end && !T.at(s + L)) return { from: max(0, A.k - e) };
    if (abs(bendMean(segs, trace(segs), max(0, sa - (ext ? L : 0)), stat).m) > log(1 + 1 / 32)) return none;
    let turn = 0, q = A, c = null; for (let v = sa + STEP; v < sb; v += STEP) { const r = T.at(v), n = [r.x - q.x, r.y - q.y]; if (c) turn += Math.atan2(c[0] * n[1] - n[0] * c[1], n[0] * c[0] + c[1] * n[1]); c = n; q = r; }
    if (abs(turn) > 3.4906585) return none; const k = P.k - e; if (k >= segs.length) return none;
    const [nx, ny] = unit(-bx, -by), [tx, ty] = tangent(f); let h = hypot(P.x - f[0], P.y - f[1]) * sqrt(max(0, 1 + tx * nx + ty * ny)); const x = tx * ny - ty * nx;
    if (abs(x) > 1e-9) { const r = ((P.x - f[0]) * ny - (P.y - f[1]) * nx) / x; h = min(h, abs(r) * 2 / 3); }
    const v = hypot(g[6] - P.x, g[7] - P.y) / 3; return { from: 0, hit: { k, t: P.t, x: P.x, y: P.y, vx: nx * v, vy: ny * v, c: [f[0], f[1], f[0] + tx * h, f[1] + ty * h, P.x + nx * h, P.y + ny * h, P.x, P.y] } };
  }



  const TIP = 512, WIDE = 256;
  function tipLevel(kind, d, source) {
    let mask;
    if (source) {
      const c = document.createElement('canvas'); c.width = c.height = d;
      const x = c.getContext('2d'); x.drawImage(source,0,0,d,d);
      mask = x.getImageData(0,0,d,d).data;
    }
    const [b0, b1, flat] = SPECS[kind].tip, k = d / TIP, edge = b1 != null, top = kind === 'pencil' ? 1 : .5, a = edge ? max(0, 1 - mix(b0, b1, k) / (WIDE / 2 * k)) : 0, inner = edge ? 0 : b0, out = new Float32Array(d * d * 4);
    for (let j = 0; j < d; j++) {
      const y = (2 * j + 1) / d - 1, s = [0, 0, 0, 0];
      for (let i = 0; i < d; i++) {
        const x = (2 * i + 1) / d - 1, r = min(1, flat ? pow(pow(abs(2 * x), 4) + pow(abs(y), 4), .25) : hypot(x, y)), t = max(0, ((edge ? max(0, (r - a) / (1 - a)) : r) - inner) / (1 - inner)), T = top * (mask ? mask[(j*d+i)*4]/255 : 1 - (3 - 2 * t) * t * t);
        for (let k = 0, v = 1; k < 4; k++) { v *= T; out[(j * d + i) * 4 + k] = (s[k] + v / 2) * 2 / d; s[k] += v; }
      }
    }
    return out;
  }


  const HUES = [[.6024, 1, .4458], [.1506, .241, .1205], [.1205, .3614, .0602], [.0964, .0361, .0241], [.4819, .1687, .1205], [.0843, .1084, .1205]];
  function pigment([r, g, b]) {
    const M = max(r, g, b), C = M - min(r, g, b), h = C < 1e-9 ? 0 : (M === r ? (g - b) / C + 6 : M === g ? (b - r) / C + 2 : (r - g) / C + 4) % 6;
    const i = Math.floor(h) % 6, t = h - Math.floor(h), grey = 1 - C / (M + 1e-10), dark = pow(1 - M, 8);
    const S = [0, 1, 2].map(k => 64 * (mix(HUES[i][k], HUES[(i + 1) % 6][k], t) * (1 - dark) * (1 - grey) + .5 * (1 - dark) * grey + .5 * dark));
    return { S, K: [r, g, b].map((c, k) => { const R = .04 + .86 * c * c; return (1 - R) * (1 - R) / (2 * R) * S[k]; }) };
  }
  function pigmentTable() {
    const o = new Float32Array(17 * 17 * 4);
    for (let j = 0; j < 17; j++) for (let i = 0; i < 17; i++) {
      const c = (j - 8) / 8, a = (i - 8) / 8, m = 1 - max(a, abs(c) / 2); o.set([...pigment([m + a, m + c / 2, m - c / 2].map(sat)).S, 0], (j * 17 + i) * 4);
    }
    return o;
  }


  const VS = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec3 aQ; layout(location=2) in vec4 aT; uniform vec2 uSize; out vec3 vQ; out vec4 vT;
void main() { vQ = aQ; vT = aT; gl_Position = vec4(aP / uSize * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 vQ; in vec4 vT; uniform sampler2D uTip, uPaper; uniform vec3 uInk; uniform int uPencil; uniform vec2 uMid; out vec4 o;   // uInk: 농도 식 a·γ, 두께 배율
void main() {
  float w = vT.x, h = vT.w, f = max(vT.y, 0.0), k = 1.0, D = w; vec3 q;
  if (w <= 0.0) discard;
  if (uPencil > 0 && h < w * 0.9999) {   // 눕힌 연필: 진행 방향에 대해 기울어진 타원
    D = (w + h) * 0.5; vec3 v = vQ / D; float a = D / h, b = h / D, s = sin(vT.z), c = cos(vT.z), g = sign(c) + 1e-6;
    float z = clamp((g * v.y + 0.51) / (1.01 - b), 0.0, 1.0); z = z * z * (3.0 - 2.0 * z) * 0.9 + 0.1; k = b * (1.0 - z) + z;
    float A = a * a * c * c + s * s, B = s * c * (a * a - 1.0), n = inversesqrt(A), e = (1.0 - b) * 0.5; v += e * vec3(-s, c, -s);
    q = vec3(n * (A * v.x + B * v.y), n * a * v.y, n * (A * v.z + B * v.y));
  } else q = vQ / w;
  if (abs(q.y) > 0.5) discard;
  float lod = max(0.0, log2(${WIDE}.0 / D)); vec4 r = (textureLod(uTip, vec2(q.x + 0.5, q.y + 0.5), lod) - textureLod(uTip, vec2(q.z + 0.5, q.y + 0.5), lod)) * k, m;
  if (uPencil > 0) {
    vec4 t = exp2(texture(uPaper, (gl_FragCoord.xy - uMid) / 512.0) * 1.5849625) - 1.0; m = vec4(f, f * f, f * f * f, f * f * f * f);
    r *= 1.2 * vec4(4.0 * t.x, -12.0 * t.x + 6.0 * t.y, 12.0 * t.x - 12.0 * t.y + 4.0 * t.z, -4.0 * t.x - 4.0 * t.z + 6.0 * t.y + t.w);
  } else { f = uInk.x * pow(f, uInk.y); m = vec4(f, f * f / 2.0, f * f * f / 3.0, f * f * f * f / 4.0); }
  o = vec4(uInk.z * dot(r, m), 0.0, 0.0, 0.0);
}`;
  const QS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

  const CS = lib => `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uSum, uLive, uOrg, uSel, uPaper, uLut; uniform vec3 uCol, uK, uS; uniform float uOp, uInkA; uniform int uGrain; uniform int uKind, uLock, uUse, uMarker, uBlend; uniform float uSeed; uniform vec2 uMid;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oV;
${lib}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 d = texelFetch(uOrg, p, 0), b = vec4(d.rgb * d.a, d.a), e = b; float a = 1.0 - exp(-max(0.0, texelFetch(uSum, p, 0).r + texelFetch(uLive, p, 0).r)); oC = d;
  if (uGrain > 0) a *= clamp(2.0 * texture(uPaper,(gl_FragCoord.xy - uMid)/512.0).r,0.0,1.0);
  a *= uInkA;   // 색 불투명도: 종이 무늬 단계보다 먼저 곱한다 (셰이더 023 의 r3 = 잉크 × color, 그 뒤 paper·a·(1−a))
  if (a > 0.0) {
    if (uMarker > 0) a = clamp(a + a * (1.0 - a) * (uMarker > 1 ? 1.0 : texture(uPaper, (gl_FragCoord.xy - uMid) / 512.0).r), 0.0, 1.0);   // 종이 무늬는 '혼합'일 때만 (셰이더 023), 다른 혼합 모드는 1 (셰이더 020 의 둘째 갈래)
    if (uSeed > 0.0) a = a >= 1.0 || fract(sin(dot(floor(gl_FragCoord.xy / vec2(textureSize(uSum, 0)) * 2000.0) * 0.0005 + uSeed, vec2(12.9898, 78.233))) * 43758.5453) < a ? 1.0 : 0.0;   // 디졸브 (glstroke.js speck 과 같은 식, 획마다 다른 시작값)
    a *= uOp; vec4 ink = vec4(uCol * a, a);
    if (uKind == 2) e = b * (1.0 - a);
    else if (uKind == 1 && d.a > 0.0) {
      float m = max(d.r, max(d.g, d.b)); vec3 n = d.rgb / (m + 1e-10);
      vec3 S = textureLod(uLut, vec2(dot(n, vec3(0.5, -0.25, -0.25)) * 0.941176 + 0.5, (n.g - n.b) * 0.470588 + 0.5), 0.0).rgb; S = mix(S, vec3(32.0), pow(1.0 - m, 8.0));
      vec3 R = 0.04 + 0.86 * d.rgb * d.rgb, ks = (1.0 - R) * (1.0 - R) / (2.0 * R);
      float Td = 1.0 - d.a, ti = -log2(max(1.0 - a, 1e-16)) * 0.30103, td = -log2(max(Td, 0.1)) * 0.30103, g = exp(-0.4 * td), q = 1.0 / (ti * g + 1.0);
      vec3 x = (uK + q * (ks * S - uK)) / (uS + q * (S - uS) + 1e-10), c = sqrt(clamp((1.0 + x - sqrt(x * (x + 2.0)) - 0.04) / 0.86, 0.0, 1.0));
      float r = a >= 1.0 ? 0.0 : pow(1.0 - a, g); e = vec4(c * d.a + uCol * (Td * (1.0 - r)), 1.0 - Td * r);
    } else if (uKind == 3) { vec3 m = B(uBlend, d.rgb, uCol); e = uBlend == 24 && uLock == 0 ? vec4(ink.rgb * (1.0 - d.a) + max(b.rgb * (1.0 - a), b.rgb - ink.rgb), a + d.a - a * d.a) : uLock > 0 ? vec4(d.a * mix(d.rgb, m, a), d.a) : vec4(a * (1.0 - d.a) * uCol + a * d.a * m + (1.0 - a) * b.rgb, a + d.a - a * d.a); }
    else if (uKind == 4 && uLock == 0) e = b + ink * (1.0 - d.a);
    else e = ink + b * (1.0 - a);
    if (uLock > 0 && uKind != 2 && uKind != 3) e = uKind == 1 ? vec4(e.rgb / max(e.a, 1e-6) * d.a, d.a) : vec4(ink.rgb * d.a + b.rgb * (1.0 - a), d.a);
    if (uUse > 0) e = mix(b, e, texelFetch(uSel, p, 0).a);
    oC = vec4(e.a > 0.0 ? e.rgb / e.a : vec3(0.0), e.a);
  }
  oV = e;
}`;


  let gl = null, ok = false, sp = null, cp = null, vao = null, qv = null, vbo = null, vcap = 0, W = 0, H = 0, tips = {}, paper = {}, lut = null, selTex = null, stroke = null, layer = null, loading = null;
  const T = {}, F = {}, dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const alive = () => ok && !gl.isContextLost(), none = b => { b.x0 = b.y0 = Infinity; b.x1 = b.y1 = -Infinity; return b; }, box = () => none({}), join = (a, b) => { a.x0 = min(a.x0, b.x0); a.y0 = min(a.y0, b.y0); a.x1 = max(a.x1, b.x1); a.y1 = max(a.y1, b.y1); };
  function link(vs, src) {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); return h; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const m of (vs + src).matchAll(/uniform\s+\w+\s+([^;]+);/g)) for (const n of m[1].split(',')) u[n.trim()] = gl.getUniformLocation(p, n.trim()); return { p, u };
  }
  function image(w, h, fmt, levels = 1, wrap = gl.CLAMP_TO_EDGE, near = true) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t;
  }
  function fbo(...tex) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('펜 버퍼를 만들 수 없어요: 0x' + st.toString(16)); return f;
  }
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
  const done = () => { gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0); };

  function upload(fn) { const a = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), b = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); try { return fn(); } finally { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, a); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, b); } }

  let modes = {};
  function init(shared, blend = { lib: 'vec3 B(int m, vec3 b, vec3 s) { return s; }', modes: {} }) {
    modes = blend.modes;
    gl = shared; ok = false; W = H = 0; tips = {}; paper = {}; lut = selTex = stroke = layer = vbo = null; vcap = 0; for (const k in T) delete T[k]; for (const k in F) delete F[k];
    try {
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('16비트 실수 텍스처를 쓸 수 없어요');
      sp = link(VS, FS); cp = link(QS, CS(blend.lib)); qv = gl.createVertexArray(); vao = gl.createVertexArray(); vbo = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      [[2, 0], [3, 8], [4, 20]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o); }); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      ok = true;
    } catch (err) { console.error('펜·마커 엔진을 켜지 못했어요', err); }
    return ok;
  }


  const bits = {}, FILES = { pencil: 'assets/studio/sketch/pencil_s2-50_30b.png', marker: 'assets/studio/sketch/marker_4.png' }, paperOf = kind => kind === 'pencil' ? 'pencil' : isMarker(kind) ? 'marker' : null;
  const ready = kind => { const k = paperOf(kind); return !k || !!bits[k]; };
  function prepare(kind) {
    const k = paperOf(kind); if (!k || bits[k]) return Promise.resolve(); loading ||= {};
    return loading[k] ||= (async () => {
      try { const r = await BrushPack.read(FILES[k]); if (!r.ok) throw new Error(`종이 질감을 읽지 못했어요 (${r.status})`); bits[k] = await createImageBitmap(await r.blob(), { premultiplyAlpha: k === 'pencil' ? 'premultiply' : 'none', colorSpaceConversion: 'none' }); } finally { delete loading[k]; }
    })();
  }
  function resources(kind,material) {
    const src = material?.tip;
    if (tips[kind] && tips[kind].source !== src) { gl.deleteTexture(tips[kind]); delete tips[kind]; }
    if (material?.paper && paper.shared?.source !== material.paper) {
      if (!paper.shared) paper.shared = image(512,512,gl.RGBA8,1,gl.REPEAT,false);
      gl.bindTexture(gl.TEXTURE_2D,paper.shared);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,material.paper);
      paper.shared.source = material.paper;
    }
    if (!tips[kind]) { const t = tips[kind] = image(TIP, TIP, gl.RGBA16F, 10, gl.CLAMP_TO_EDGE, false); for (let l = 0, d = TIP; d; l++, d >>= 1) gl.texSubImage2D(gl.TEXTURE_2D, l, 0, 0, d, d, gl.RGBA, gl.FLOAT, tipLevel(kind, d, src)); t.source = src; gl.bindTexture(gl.TEXTURE_2D, t); }
    const k = paperOf(kind);
    if (k && !paper[k]) {
      if (k === 'pencil' && BrushPack.active) { const a = image(bits[k].width, bits[k].height, gl.RGBA8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bits[k]); const f = fbo(a), t = image(512, 512, gl.RGBA8, 1, gl.REPEAT, false); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 0, 512, 512); gl.deleteFramebuffer(f); gl.deleteTexture(a); paper[k] = t; }
      else if (k === 'pencil') { const t = image(bits[k].width, bits[k].height, gl.RGBA8, 1, gl.REPEAT, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bits[k]); paper[k] = t; }
      else { paper[k] = image(512, 512, gl.RGBA8, 1, gl.REPEAT, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bits[k]); }
    }
    if (isMarker(kind) && !lut) { lut = image(17, 17, gl.RGBA16F, 1, gl.CLAMP_TO_EDGE, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 17, 17, gl.RGBA, gl.FLOAT, pigmentTable()); }
  }


  function writer(maps) {
    const a = [], b = box();
    const vert = (m, R, side, x1) => { const px = side ? R.bx : R.ax, py = side ? R.by : R.ay, x = m[0] * px + m[2] * py + m[4], y = m[1] * px + m[3] * py + m[5]; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; a.push(x, y, R.s, side ? R.w / 2 : -R.w / 2, x1, R.w, R.f, R.a, R.h); };
    return { a, b, rows(rs, i0, i1, end) { for (const m of maps) for (let i = i0; i < i1; i++) { const P = rs[i], Q = rs[i + 1], p = P.s - end, q = Q.s - end; vert(m, P, 0, p); vert(m, P, 1, p); vert(m, Q, 0, q); vert(m, Q, 0, q); vert(m, P, 1, p); vert(m, Q, 1, q); } } };
  }

  function begin(l, w, h, opt) {
    if (!alive() || !ready(opt.kind)) return false;
    try {
      upload(() => {
        if (w !== W || h !== H || !T.fg) {
          for (const k in T) gl.deleteTexture(T[k]); for (const k in F) gl.deleteFramebuffer(F[k]); W = w; H = h;
          for (const k of ['fg', 'org', 'out']) T[k] = image(w, h, gl.RGBA8); for (const k of ['sum', 'live']) { T[k] = image(w, h, gl.R16F); F[k] = fbo(T[k]); } F.org = fbo(T.org); F.fg = fbo(T.fg); F.res = fbo(T.fg, T.out);
        }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.org); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.canvas);
        if (opt.sel) { if (!selTex) selTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, selTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, opt.sel); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); }
        resources(opt.kind,opt.material);
      });
      layer = l; const s = SPECS[opt.kind], col = opt.erase ? [0, 0, 0] : opt.col; stroke = { ...opt, blend: opt.blend || (isMarker(opt.kind) ? 'pigment' : 'source-over'), s, col, km: pigment(col), maps: opt.maps || [[1, 0, 0, 1, 0, 0]], seed: Math.random() * .999 + .001 };
      restart(); done(); return !gl.isContextLost();
    } catch (err) { console.error(err); done(); layer = stroke = null; W = H = 0; return false; }
  }
  function restart() {
    if (!alive() || !stroke) return; const st = stroke;
    for (const k of ['sum', 'live']) { gl.bindFramebuffer(gl.FRAMEBUFFER, F[k]); gl.disable(gl.SCISSOR_TEST); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); }
    st.out = writer(st.maps); st.strip = new Strip(st.s.turn, (rows, end, from) => st.out.rows(rows, from, rows.length - 1, end)); st.hold = null; st.point = null; st.lbox = box(); st.fresh = true; Object.assign(dirty, { x0: 0, y0: 0, x1: W, y1: H }); done();
  }


  function curve(c, A0, A1, keep = 1) { const st = stroke; if (!st) return; (st.hold ||= []).push({ c, A0, A1 }); settle(keep); st.point = null; st.fresh = true; }
  function settle(keep) { const st = stroke; if (st && st.hold) while (st.hold.length > max(1, keep)) commit(st.hold.shift()); }
  function swap(c, A0, A1) { const st = stroke; if (!st) return; st.hold = [{ c, A0, A1 }]; st.fresh = true; }
  function commit(q) {
    const st = stroke, S = st.strip; S.curve(q.c, q.A0, q.A1, true); if (!S.rows) return;
    let n = S.from; const end = S.total - S.big / 2 - 2; while (n + 1 < S.rows.length - 1 && S.rows[n + 1].s < end) n++;
    if (n > S.from) { st.out.rows(S.rows, S.from, n, S.rows[n].s + S.big); S.rows.splice(0, n); S.from = 0; }
  }

  function finish(segs) { const st = stroke; if (!st || !st.hold) return; settle(1); st.hold = null; for (const q of segs) st.strip.curve(q.c, q.A0, q.A1, true); st.strip.finish(); st.fresh = true; }
  function dot(x, y, A) { const st = stroke; if (st) { st.point = { x, y, A }; st.fresh = true; } }

  function paint(target, w, cover = 1) {
    if (!w.a.length) return; const data = new Float32Array(w.a), st = stroke, u = sp.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(sp.p);
    gl.uniform2f(u.uSize, W, H); gl.uniform3f(u.uInk, st.s.a || 1, st.s.g, cover); gl.uniform1i(u.uPencil, st.kind === 'pencil' ? 1 : 0); gl.uniform2f(u.uMid, W / 2, H / 2); bind(0, tips[st.kind], u.uTip); bind(1, st.material?.paper ? paper.shared : paper.pencil || T.org, u.uPaper);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); if (data.byteLength > vcap) { vcap = max(65536, data.byteLength * 2); gl.bufferData(gl.ARRAY_BUFFER, vcap, gl.DYNAMIC_DRAW); } gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); gl.drawArrays(gl.TRIANGLES, 0, data.length / 9); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.disable(gl.BLEND);
  }
  const area = b => { const x = clip(Math.floor(b.x0) - 1, 0, W), y = clip(Math.floor(b.y0) - 1, 0, H); return [x, y, clip(Math.ceil(b.x1) + 1, 0, W) - x, clip(Math.ceil(b.y1) + 1, 0, H) - y]; };
  function flush() {
    const st = stroke; if (!st || !st.fresh || !alive()) return;
    paint(F.sum, st.out); join(dirty, st.out.b); st.out.a.length = 0; none(st.out.b);
    if (st.lbox.x1 >= st.lbox.x0) { const r = area(st.lbox); if (r[2] > 0 && r[3] > 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, F.live); gl.enable(gl.SCISSOR_TEST); gl.scissor(...r); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.disable(gl.SCISSOR_TEST); } join(dirty, st.lbox); }
    const live = writer(st.maps), put = (rows, end, from) => live.rows(rows, from, rows.length - 1, end);
    if (st.hold || st.strip.rows) { const s = st.strip.fork(put); for (const q of st.hold || []) s.curve(q.c, q.A0, q.A1, true); s.finish(); }
    else if (st.point) {
      const { x, y, A: [w, f, a, h] } = st.point, r = w / 2, c = st.s.tap[6], R = k => ({ ax: x + k * r, ay: y - r, bx: x + k * r, by: y + r, s: (k + c) * r, w, f, a: a - PI / 2, h }); put([R(-1), R(1)], 2 * c * r, 0);
    }
    paint(F.live, live, st.point ? st.s.tap[7] : 1); st.lbox = live.b; join(dirty, live.b); st.fresh = false;
    const r = area(dirty);
    if (r[2] > 0 && r[3] > 0) {
      const u = cp.u; gl.bindFramebuffer(gl.FRAMEBUFFER, F.res); gl.viewport(0, 0, W, H); gl.bindVertexArray(qv); gl.useProgram(cp.p); bind(0, T.sum, u.uSum); bind(1, T.live, u.uLive); bind(2, T.org, u.uOrg); bind(3, st.sel ? selTex : T.org, u.uSel); gl.uniform1i(u.uGrain,st.material?.grain ? 1 : 0); bind(4, st.material?.paper ? paper.shared : paper.marker || T.org, u.uPaper); bind(5, lut || T.org, u.uLut);
      const marker = isMarker(st.kind); gl.uniform3f(u.uCol, ...st.col); gl.uniform3f(u.uK, ...st.km.K); gl.uniform3f(u.uS, ...st.km.S); gl.uniform1f(u.uOp, st.opacity ?? 1); gl.uniform1f(u.uInkA, st.inkA ?? 1); gl.uniform1i(u.uKind, st.erase || st.blend === 'clear' ? 2 : st.mask || st.blend === 'source-over' || st.blend === 'dissolve' ? 0 : st.blend === 'pigment' ? 1 : st.blend === 'behind' ? 4 : 3); gl.uniform1i(u.uBlend, modes[st.blend] ?? 0); gl.uniform1f(u.uSeed, st.blend === 'dissolve' ? st.seed : 0); gl.uniform1i(u.uMarker, !marker ? 0 : st.erase || st.mask || st.blend === 'pigment' ? 1 : 2); gl.uniform1i(u.uLock, st.lock ? 1 : 0); gl.uniform1i(u.uUse, st.sel ? 1 : 0); gl.uniform2f(u.uMid, W / 2, H / 2);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(...r); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    done();
  }

  function result(r, before) {
    if (!alive() || !stroke) return null; flush(); const n = r.w * r.h * 4, a = new Uint8Array(n), b = new Uint8Array(n);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.fg); gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.FRAMEBUFFER, F.org); gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, b); done(); if (gl.isContextLost()) return null;
    const res = new ImageData(new Uint8ClampedArray(before.data), r.w, r.h), d = res.data;
    for (let i = 0; i < n; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) { d[i] = a[i]; d[i + 1] = a[i + 1]; d[i + 2] = a[i + 2]; d[i + 3] = a[i + 3]; }
    return res;
  }
  return { SPECS, init, prepare, ready, begin, restart, curve, settle, swap, finish, dot, flush, result, dyn, head, tail, tapAttr, baseFlow, pigment, tipLevel, Strip, isMarker, cusp, trace, bendMean,
    end() { layer = stroke = null; none(dirty); }, takeDirty() { const d = { ...dirty }; none(dirty); return d; },
    get texture() { return T.out; }, get layer() { return layer; }, get ok() { return alive(); } };
})();
if (typeof module !== 'undefined') module.exports = Ribbon;
