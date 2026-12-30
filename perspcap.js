

const PerspCapture = (() => {
  const f = Math.fround, F32 = Float32Array, F64 = Float64Array, HP = Math.PI / 2;

  function gray(px, w, h) {
    const g = new F32(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) {
      const a = px[j + 3] / 255, c = k => px[j + k] / 255 * a + 1 - a;
      g[i] = Math.min(1, Math.max(0, f(f(f(c(1)) * f(0.587)) + f(f(c(0)) * f(0.2989))) + f(f(c(2)) * f(0.114))));
    }
    return g;
  }

  function blur(src, w, h) {
    const k = new F32(7); let s = 0; for (let i = -3; i <= 3; i++) { k[i + 3] = Math.exp(-0.5 * i * i); s = f(s + k[i + 3]); }
    for (let i = 0; i < 7; i++) k[i] /= s;
    const pass = (a, dx) => {
      const o = new F32(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = 0;
        for (let i = -3; i <= 3; i++) {
          const p = dx ? y * w + Math.max(0, Math.min(w - 1, x + i)) : Math.max(0, Math.min(h - 1, y + i)) * w + x;
          v = f(f(a[p] * k[i + 3]) + v);
        }
        o[y * w + x] = v;
      }
      return o;
    };
    return pass(pass(src, true), false);
  }

  function sobel(a, w, h) {
    const mag = new F32(w * h), gx = new F32(w * h), gy = new F32(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x, u = p - w, d = p + w;
      const X = f(f(f(f(f(a[u + 1] - a[u - 1]) - 2 * a[p - 1]) + 2 * a[p + 1]) - a[d - 1]) + a[d + 1]);
      const Y = f(f(f(f(f(-a[u - 1] - 2 * a[u]) - a[u + 1]) + a[d - 1]) + 2 * a[d]) + a[d + 1]);
      const m = f(Math.sqrt(f(f(X * X) + f(Y * Y)))); mag[p] = m; if (m) { gx[p] = X / m; gy[p] = Y / m; }
    }
    return { mag, gx, gy };
  }

  const MAG_MIN = f(0.044367492198944092);
  function chains(G, w, h) {
    const { mag, gx, gy } = G, seeds = [];
    for (let i = 0; i < mag.length; i++) if (mag[i] < MAG_MIN) mag[i] = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x, sx = Math.abs(gx[p]) > 0.5 ? (gx[p] >= 0 ? 1 : -1) : 0, sy = Math.abs(gy[p]) > 0.5 ? (gy[p] >= 0 ? 1 : -1) : 0, m = mag[p];
      if (f(m - mag[(y - sy) * w + x - sx]) > 0 && f(m - mag[(y + sy) * w + x + sx]) > 0) seeds.push(p);
    }
    quick(seeds, (a, b) => mag[a] < mag[b]);
    const seen = new Uint8Array(w * h), out = [], NB = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    const near = (a, b) => Math.abs(a % w - b % w) <= 1 && Math.abs((a / w | 0) - (b / w | 0)) <= 1;
    const walk = (cur, prev, push) => {
      for (;;) {
        seen[cur] = 1; let best = 0, nx = -1;
        for (const d of NB) { const q = cur + d, m = prev >= 0 && near(q, prev) ? 0 : mag[q]; if (m > best) { best = m; nx = q; } }
        if (nx < 0 || seen[nx]) return;
        push(nx); prev = cur; cur = nx;
      }
    };
    while (seeds.length) {
      const s = seeds.pop(); if (seen[s]) continue;
      const fw = [], bw = [];
      walk(s, -1, q => fw.push(q)); seen[s] = 0;
      if (fw.length) walk(s, fw[0], q => bw.push(q)); else walk(s, -1, q => bw.push(q));
      out.push(bw.reverse().concat(s, fw));
    }
    return out;
  }

  function strong(list, mag) {
    let top = 0; for (const v of mag) if (v > top) top = v;
    const n = 1 + Math.trunc(f(top * 255)); if (n <= 1) return list;
    const H = new F32(n), cnt = new Int32Array(n), lv = p => Math.trunc(f(mag[p] * 255)); let sum = 0;
    for (let i = 0; i < mag.length; i++) { const v = lv(i); if (v > 0) cnt[v]++; }
    for (let i = 1; i < n; i++) { sum += cnt[i]; H[i] = sum; }
    for (let i = 0; i < n; i++) H[i] = 1 - f(H[i] / sum);
    let N = 0; for (const c of list) N += (c.length - 1) * c.length / 2; N = f(N);
    const out = []; let work = list;
    while (work.length) {
      const next = [];
      for (const c of work) {
        if (c.length < 2) continue;
        let lo = 0, hi = 0; for (let i = 1; i < c.length; i++) { if (mag[c[i]] < mag[c[lo]]) lo = i; if (mag[c[i]] > mag[c[hi]]) hi = i; }
        if (f(f(Math.pow(H[lv(c[lo])], c.length)) * N) < 1) { out.push(c); continue; }
        if (!(f(f(Math.pow(H[lv(c[hi])], c.length)) * N) < 1)) continue;
        if (lo >= 2) next.push(c.slice(0, lo));
        if (c.length - lo >= 2) next.push(c.slice(lo + 1));
      }
      work = next;
    }
    return out;
  }

  function fit(c, a, b, w, L) {
    const cut = b - a > 5 ? 3 : 0, n = b - a - 2 * cut; let X = 0, Y = 0, XX = 0, YY = 0, XY = 0;
    for (let i = a + cut; i < b - cut; i++) { const x = c[i] % w, y = c[i] / w | 0; X = f(X + x); YY = f(YY + f(y * y)); XX = f(XX + f(x * x)); Y = f(Y + y); XY = f(XY + f(x * y)); }
    solve(n, X, Y, XX, YY, XY, L);
    const d = f(Math.sqrt(f(f(L.a * L.a) + f(L.b * L.b)))); let m = 0;
    for (let i = a; i < b; i++) { const v = f(Math.abs(f(f(f((c[i] / w | 0) * L.b) + f((c[i] % w) * L.a)) + L.c)) / d); if (v > m) m = v; }
    return m;
  }
  function solve(n, X, Y, XX, YY, XY, L) {
    const A = f(f(n * XX) - f(X * X)), B = f(f(n * YY) - f(Y * Y)), C = f(f(n * XY) - f(Y * X));
    if (A <= B) { L.a = -1; L.b = f(C / B); L.c = f(f(f(YY * X) - f(XY * Y)) / B); }
    else { L.a = f(C / A); L.b = -1; L.c = f(f(f(Y * XX) - f(XY * X)) / A); }
  }

  function lines(list, w, h) {
    const min = Math.floor(f(f(f(Math.log(Math.max(w, h))) * -4) / f(Math.log(0.125)))), out = [];
    let work = list;
    while (work.length) {
      const next = [];
      for (const c of work) {
        const n = c.length; if (n < min) continue;
        const L = { a: 0, b: 0, c: 0 }; let a = 0, b = min, e = Infinity;
        while (b < n) { e = fit(c, a, b, w, L); if (e <= 1) break; a++; b++; }
        if (b >= n && fit(c, a, b, w, L) > 1) continue;
        const dist = p => f(Math.abs(f(f(f((p / w | 0) * L.b) + f((p % w) * L.a)) + L.c)) / f(Math.sqrt(f(f(L.a * L.a) + f(L.b * L.b)))));
        while (b < n) { if (dist(c[b]) > 1) { if (fit(c, a, b, w, L) > 1 || dist(c[b]) > 1) break; } b++; }
        const end = Math.min(n, b + 1); fit(c, a, end, w, L);
        out.push({ ...L, px: c.slice(a, end) });
        if (n - end >= min) next.push(c.slice(end));
      }
      work = next;
    }
    return out;
  }

  function valid(L, G, w) {
    const d = f(Math.sqrt(f(f(L.b * L.b) + f(L.a * L.a)))), nx = f(L.a / d), ny = f(L.b / d), n = L.px.length; let k = 0;
    for (const p of L.px) if (!(Math.abs(f(f(ny * G.gy[p]) + f(nx * G.gx[p]))) < f(0.9238795))) k++;
    let s = 0;
    for (let i = k; i <= Math.min(n, 60); i++) {
      let c = 1n; if (i !== 0 && i !== n) for (let j = 1; j <= i; j++) c = BigInt.asUintN(64, BigInt(n - j + 1) * c) / BigInt(j);
      s = f(Math.pow(0.125, i) * Number(BigInt.asIntN(32, c)) * Math.pow(0.875, n - i) + s);
    }
    return !(f(f(w * w * w * w) * s) >= 1);
  }
  const project = (L, x, y) => { const v = f(f(x * L.b) - f(y * L.a)), q = f(f(L.b * L.b) + f(L.a * L.a)); return [f(f(f(v * L.b) - f(L.c * L.a)) / q), f(f(f(-L.b * L.c) - f(v * L.a)) / q)]; };
  const len = L => f(hyp(L.x0 - L.x1, L.y0 - L.y1));

  function span(L, w, h, lo, hi) {
    let t = f(Math.abs(f(f(Math.atan2(-L.a, L.b)) / f(Math.PI)) * 180)); if (t > 90) t = 180 - t;
    const v = t >= 45, d = v ? h : w, a = v ? L.y0 : L.x0, b = v ? L.y1 : L.x1, c = q => Math.max(0, Math.min(d - 1, Math.trunc(f(q + 0.5))));
    L.v = v; L.dim = d; L.lo = c(lo ?? Math.min(a, b)); L.hi = c(hi ?? Math.max(a, b)); L.len = len(L); L.gone = false;
  }
  const off = (L, M) => { const d = f(hyp(L.a, L.b)), g = (x, y) => f(Math.abs(f(f(f(L.b * y) + f(L.a * x)) + L.c)) / d); return Math.max(g(M.x0, M.y0), g(M.x1, M.y1)); };

  function join(S, w, h) {
    S.forEach(L => span(L, w, h));
    const occ = new Int32Array(Math.max(w, h));
    S.forEach((L, i) => {
      if (L.gone) return;
      occ.fill(-1, 0, L.dim);
      S.forEach((M, j) => { if (!M.gone && off(L, M) <= 1 && M.v === L.v) for (let t = M.lo; t <= M.hi; t++) occ[t] = j; });
      const mid = (L.hi + L.lo) / 2 | 0; let r = mid, l = mid;
      for (let gap = 0; r < L.dim; r++) if (occ[r] < 0) { if (--gap < 0) break; } else gap = 10;
      r = Math.min(r, L.dim - 1); while (occ[r] < 0 && r > mid) r--;
      for (let gap = 0; l >= 0; l--) if (occ[l] < 0) { if (--gap < 0) break; } else gap = 10;
      l = Math.max(l, 0); while (occ[l] < 0 && l < mid) l++;
      const ids = [...new Set(occ.slice(l, r + 1))].filter(j => j >= 0).sort((a, b) => a - b), all = l > r ? 0 : new Set(occ.slice(l, r + 1)).size;
      if (all < 2) return;
      for (const j of ids) if (j !== i) S[j].gone = true;
      merge(L, ids.map(j => S[j]), w, h);
    });
    return S.filter(L => !L.gone);
  }

  function merge(L, list, w, h) {
    let n = 0, X = 0, Y = 0, XX = 0, YY = 0, XY = 0;
    for (const { x0, y0, x1, y1, len: g } of list) {
      YY = f(YY + f(f(f(y0 * y0) + f(y1 * y1)) * g)); XX = f(XX + f(f(f(x0 * x0) + f(x1 * x1)) * g)); X = f(X + f(f(x0 + x1) * g)); Y = f(Y + f(f(y0 + y1) * g));
      XY = f(XY + f(f(f(x0 * y0) + f(x1 * y1)) * g)); n = f(n + f(g * 2));
    }
    solve(n, X, Y, XX, YY, XY, L);
    let t = f(Math.abs(f(f(Math.atan2(-L.a, L.b)) / f(Math.PI)) * 180)); if (t > 90) t = 180 - t;
    const k = t >= 45 ? 1 : 0; let p = [L.x0, L.y0], q = p;
    for (const M of list) for (const e of [[M.x0, M.y0], [M.x1, M.y1]]) { if (e[k] < p[k]) p = e; if (e[k] > q[k]) q = e; }
    [L.x0, L.y0] = project(L, ...p); [L.x1, L.y1] = project(L, ...q); span(L, w, h, p[k], q[k]);
  }

  function unique(S, w, h) {
    S.forEach(L => span(L, w, h));
    for (const L of S) if (!L.gone) for (const M of S) if (M !== L && !M.gone && off(L, M) <= 6 && M.lo - L.lo > -10 && M.hi - L.hi < 10) M.gone = true;
    return S.filter(L => !L.gone);
  }
  function segments(g, w, h) {
    const G = sobel(blur(g, w, h), w, h), byLen = S => quick(S.map(L => [len(L), L]), (a, b) => a[0] > b[0]).map(v => v[1]);
    const cx = (v, m) => Math.min(m - 1, Math.max(0, v));
    let S = lines(strong(chains(G, w, h), G.mag), w, h).filter(L => valid(L, G, w)).map(L => {
      const p = L.px[0], q = L.px[L.px.length - 1], [x0, y0] = project(L, p % w, p / w | 0), [x1, y1] = project(L, q % w, q / w | 0);
      return { a: L.a, b: L.b, c: L.c, x0: cx(x0, w), y0: cx(y0, h), x1: cx(x1, w), y1: cx(y1, h) };
    });
    if (!S.length) return S;
    S = byLen(S);
    for (let i = 0; i < 100; i++) { const n = S.length; S = join(S, w, h); if (S.length === n) break; }
    return unique(byLen(S), w, h);
  }

  function hyp(a, b) {
    const q = Math.sqrt(a * a + b * b); if (!(q > 0) || !Number.isFinite(q)) return q;
    const rest = v => { const p = v * v, c = 134217729 * v, h = c - (c - v), l = v - h; return [p, h * h - p + 2 * h * l + l * l]; }, [qp, qe] = rest(q), [ap, ae] = rest(a), [bp, be] = rest(b), [x, y] = ap >= bp ? [ap, bp] : [bp, ap];
    return q - (qp - x - y + (qe - ae - be)) / (2 * q);
  }

  function twister(seed) {
    const s = new Uint32Array(624); s[0] = seed; for (let i = 1; i < 624; i++) s[i] = Math.imul(s[i - 1] >>> 30 ^ s[i - 1], 0x6c078965) + i;
    let k = 624;
    const next = () => {
      if (k === 624) { for (let i = 0; i < 624; i++) { const y = (s[i] ^ s[(i + 1) % 624]) & 0x7fffffff ^ s[i]; s[i] = (y & 1 ? 0x9908b0df : 0) ^ s[(i + 397) % 624] ^ y >>> 1; } k = 0; }
      let y = s[k++]; y ^= y >>> 11; y ^= (y & 0xff3a58ad) << 7; y ^= (y & 0xffffdf8c) << 15; return (y ^ y >>> 18) >>> 0;
    };
    return n => { let v = BigInt(next()) * BigInt(n); const lim = (4294967296 - n) % n; while (Number(v & 0xffffffffn) < lim) v = BigInt(next()) * BigInt(n); return Number(v >> 32n); };
  }

  function miss(s, x, y, z) {
    const mx = (s[0] + s[2]) * 0.5, my = (s[1] + s[3]) * 0.5, a = y - z * my, b = z * mx - x, d = hyp(a, b), dx = s[2] - s[0], dy = s[3] - s[1], len = Math.sqrt(dy * dy + dx * dx), v = Math.abs(b * (0.01953125 * dy / len + my) + a * (0.01953125 * dx / len + mx) + (x * my - y * mx));
    return d < 1e-10 ? (v < 1e-10 ? 0 : Number.MAX_VALUE) : v / d;
  }
  const TH = 0.001953125;
  function candidates(seg) {
    const n = seg.length, L = seg.map(([ax, ay, bx, by]) => { const a = ay - by, b = -(ax - bx), c = by * ax - ay * bx, d = Math.sqrt(b * b + a * a + c * c); return [a / d, b / d, c / d]; });
    const pick = twister(0), out = [];
    for (let it = 0; it < 2000; it++) {
      const i = pick(n); let j; do j = pick(n); while (j === i);
      const p = L[i], q = L[j]; let x = q[2] * p[1] - p[2] * q[1], y = p[2] * q[0] - p[0] * q[2], z = p[0] * q[1] - p[1] * q[0];
      let d = y * y + x * x + z * z; if (!(d > 0)) continue;
      d = Math.sqrt(d); x /= d; y /= d; z /= d; if (z >= 1e-10 || z <= -1e-10) { x /= z; y /= z; z = 1; }
      const r = new F64(n); let hit = 0, sum = 0;
      for (let k = 0; k < n; k++) { const v = miss(seg[k], x, y, z); if (v < TH) { hit++; r[k] = v; } else r[k] = TH; sum += r[k]; }
      if (hit < 3) continue;
      let add = true;
      for (let k = 0; k < out.length; k++) {
        const o = out[k]; if (TH <= o.r[i] || TH <= o.r[j]) continue;
        let or = 0, and = 0; for (let t = 0; t < n; t++) { const a = o.r[t] < TH, b = r[t] < TH; if (a || b) or++; if (a && b) and++; }
        if (and / or < 1) continue;
        if (sum < o.sum) { out.splice(k, 1); add = true; break; }
        add = false;
      }
      if (add) out.push({ x, y, z, r, sum });
    }
    return out;
  }

  function rot(o, a, b, c) {
    const x1 = Math.sin(a / 2), w1 = Math.cos(a / 2), y2 = Math.sin(b / 2), w2 = Math.cos(b / 2), z3 = Math.sin(c / 2), w3 = Math.cos(c / 2);
    const X = x1 * w2, Y = y2 * w1, Z = y2 * x1, W = w2 * w1, x = Y * z3 + X * w3, y = Y * w3 - X * z3, z = Z * w3 + W * z3, w = W * w3 - Z * z3;
    o[0] = 1 - 2 * (z * z + y * y); o[3] = 2 * (x * y - w * z); o[6] = 2 * (x * z + w * y);
    o[1] = 2 * (x * y + w * z); o[4] = 1 - 2 * (z * z + x * x); o[7] = 2 * (y * z - w * x);
    o[2] = 2 * (x * z - w * y); o[5] = 2 * (y * z + w * x); o[8] = 1 - 2 * (y * y + x * x); return o;
  }
  const sq = v => v * v, fold = v => { const a = Math.acos(v), b = Math.abs(a); return sq(b > HP ? Math.PI - b : b); };
  const PP = Math.PI * Math.PI, K = { axis: 5184 / PP, ang: [9 / PP, 4 / PP, 36 / PP] }, W_FOCAL = 0.25, W_LINE = 4096, W_ALL = 8192, LIMIT = Math.PI / 4;
  function pickAxes(vp, wt, aspect) {
    const n = vp.length, m = wt.length, cx = aspect * 0.5, cy = 0.5, F0 = Math.max(1, aspect), D = new F64(9);
    const res = (k, s) => k < 0 ? TH : vp[k].r[s];

    const dir = (o, V, fo) => { const X = (V.x - cx * V.z) / fo, Y = (V.y - cy * V.z) / fo, Z = V.z; for (let i = 0; i < 3; i++) o[i] = D[3 * i] * X + D[3 * i + 1] * Y + D[3 * i + 2] * Z; const l = Math.sqrt(o[0] * o[0] + o[1] * o[1] + o[2] * o[2]); if (l > 0) { o[0] /= l; o[1] /= l; o[2] /= l; } return o; };
    const t = new F64(3);
    const axisErr = (id, fo) => { let s = 0; for (let k = 0; k < 3; k++) if (id[k] >= 0) { const V = vp[id[k]]; if (V.x > 0 || V.y > 0 || V.z > 0) s += fold(dir(t, V, fo)[k]); } return s * K.axis; };
    const levelErr = (ex, fo) => { let s = 0; for (const k of ex) s += sq(Math.acos(dir(t, vp[k], fo)[1]) - HP); return s * K.axis; };
    const camErr = (c) => W_FOCAL * sq(Math.max(c.f, F0) / Math.min(c.f, F0) - 1) + K.ang[0] * c.a * c.a + K.ang[1] * c.b * c.b + K.ang[2] * c.c * c.c;
    const lineErr = (id, ex) => { let e = 0; for (let s = 0; s < m; s++) { const a = Math.min(res(id[0], s), res(id[1], s), res(id[2], s)); let b = a; for (const k of ex) b = Math.min(b, vp[k].r[s]); e += wt[s] * W_LINE * a + wt[s] * W_ALL * b; } return e; };
    const cost = (q, C) => { rot(D, q[0], q[1], q[2]); return camErr({ f: q[3], a: q[0], b: q[1], c: q[2] }) + axisErr(C.id, q[3]) + levelErr(C.ex, q[3]); };

    const fitCam = C => { const r = lbfgs(q => cost(q, C), [C.a, C.b, C.c, C.f], 126, 1e-4); [C.a, C.b, C.c, C.f] = r; };
    const total = C => { rot(D, C.a, C.b, C.c); return camErr(C) + axisErr(C.id, C.f) + levelErr(C.ex, C.f) + lineErr(C.id, C.ex); };

    const axes = (id, fo) => {
      const v = id.map(k => { if (k < 0) return [0, 0, 0]; const V = vp[k], o = [(V.x - cx * V.z) / fo, (V.y - cy * V.z) / fo, V.z], l = Math.sqrt(o[0] * o[0] + o[1] * o[1] + o[2] * o[2]); return o.map(e => e / l); });
      if (id[0] >= 0 && vp[id[0]].z && vp[id[0]].x < cx) v[0] = v[0].map(e => -e);
      if (id[1] >= 0 && vp[id[1]].z && vp[id[1]].y < cy) v[1] = v[1].map(e => -e);
      const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], has = id.filter(k => k >= 0).length;
      if (has === 2) { const k = id.findIndex(q => q < 0); v[k] = cr(v[(k + 1) % 3], v[(k + 2) % 3]); }
      if (has === 1) {
        let a = 0, b = 0, c = 0;
        if (id[0] >= 0) { c = Math.asin(v[0][1]); b = -Math.asin(v[0][2] / Math.cos(c)); } else if (id[1] >= 0) { c = -Math.asin(v[1][0]); a = Math.asin(v[1][2] / Math.cos(c)); } else { b = Math.asin(v[2][0]); a = -Math.asin(v[2][1] / Math.cos(b)); }
        const o = rot(new F64(9), -a, -b, -c); return [0, 1, 2].map(i => [o[i], o[i + 3], o[i + 6]]);
      }
      return v;
    };

    const camera = id => {
      const C = { id, ex: [], a: 0, b: 0, c: 0, f: aspect }; if (id.every(k => k < 0)) return C;
      const P = id.map(k => k >= 0 && vp[k].z ? vp[k] : null), fin = P.filter(Boolean);
      if (fin.length >= 2) {
        let px = cx, py = cy, A = fin[0], B = fin[1];
        if (fin.length === 3) {
          const [p, q, r] = P, g = (q.x - p.x) / (p.y - q.y), u = r.y - r.x * g, k = (r.x - p.x) / (p.y - r.y), v = q.y - q.x * k; px = (u - v) / (k - g); py = (u * k - v * g) / (k - g); A = q; B = r;
        }
        C.f = Math.sqrt(Math.abs(px * px + py * py - B.y * py - px * B.x - A.y * py - A.x * px + A.x * B.x + A.y * B.y));
      }
      const M = axes(id, C.f), b = Math.asin(M[2][0]); C.b = b; C.a = -Math.asin(M[2][1] / Math.cos(b)); C.c = -Math.asin(M[1][0] / Math.cos(b));
      return Number.isFinite(C.a + C.b + C.c) ? C : null;
    };
    const dirs = C => { rot(D, C.a, C.b, C.c); return vp.map(V => Array.from(dir(t, V, C.f))); };

    const reassign = C => {
      const E = dirs(C), id = [...C.id], base = id => { let e = 0; for (let s = 0; s < m; s++) e += wt[s] * W_LINE * Math.min(res(id[0], s), res(id[1], s), res(id[2], s)); return e; }, b0 = base(id);
      for (let k = 0; k < 3; k++) {
        const now = K.axis * (id[k] < 0 ? 0 : fold(E[id[k]][k])) + b0; let best = Infinity, at = -1;
        for (let j = 0; j <= n; j++) {
          const q = j === n ? -1 : j; let e = 0; for (let s = 0; s < m; s++) e += wt[s] * Math.min(res(q, s), res(id[(k + 1) % 3], s), res(id[(k + 2) % 3], s));
          e = e * W_LINE + (q < 0 ? 0 : fold(E[q][k]) * K.axis); if (e < best) { best = e; at = q; }
        }
        if (best < now) C.id[k] = at;
      }
    };

    const extra = C => {
      const E = dirs(C), M = axes(C.id, C.f), cos = Math.cos(12.5 * Math.PI / 180), dot = (a, b) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
      const hz = E.map(e => { const v = Math.acos(e[1]) - HP, b = Math.abs(v); return sq(b > HP ? Math.PI - b : b) * K.axis; }), cur = new F64(m); let tot = 0;
      for (let s = 0; s < m; s++) { cur[s] = Math.min(res(C.id[0], s), res(C.id[1], s), res(C.id[2], s)); for (const k of C.ex) cur[s] = Math.min(cur[s], vp[k].r[s]); tot += cur[s] * wt[s]; }
      tot *= W_ALL; const ok = E.map((e, i) => i !== C.id[0] && i !== C.id[2] && !(cos < dot(e, M[0])) && !(cos < dot(e, M[2])));
      for (;;) {
        let best = tot, at = -1;
        for (let j = 0; j < n; j++) if (ok[j]) { let e = 0; for (let s = 0; s < m; s++) e += wt[s] * Math.min(vp[j].r[s], cur[s]); e = e * W_ALL + hz[j]; if (e < best) { best = e; at = j; } }
        if (at < 0) return;
        C.ex.push(at); tot = best; const add = hz[at]; for (let j = 0; j < n; j++) { hz[j] += add; if (j === at || cos < dot(E[j], E[at])) ok[j] = false; }
        for (let s = 0; s < m; s++) cur[s] = Math.min(cur[s], vp[at].r[s]);
      }
    };
    return { camera, fitCam, total, reassign, extra };
  }

  function lbfgs(fn, x, iters, eps) {
    const n = x.length, H = Math.sqrt(2.220446049250313e-16), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
    const grad = x => { const y = [...x]; return x.map((v, i) => { const h = Math.max(1, v) * H, g = k => { y[i] = v + k * h; return fn(y); }; const r = (g(-2) / 12 - g(-1) * 2 / 3 + g(1) * 2 / 3 - g(2) / 12) / h; y[i] = v; return r; }); };
    x = [...x]; let fx = fn(x), g = grad(x); const S = [];
    for (let it = 0; it < iters; it++) {
      const d = g.map(v => -v), al = [];
      for (let i = S.length - 1; i >= 0; i--) { const { s, y, r } = S[i]; al[i] = r * dot(s, d); for (let k = 0; k < n; k++) d[k] -= al[i] * y[k]; }
      if (S.length) { const { s, y } = S[S.length - 1], yy = dot(y, y), q = yy >= 1e-12 ? yy / dot(s, y) : 1; for (let k = 0; k < n; k++) d[k] /= q; }
      for (let i = 0; i < S.length; i++) { const { s, y, r } = S[i], b = r * dot(y, d); for (let k = 0; k < n; k++) d[k] += (al[i] - b) * s[k]; }
      const st = search(fn, grad, x, fx, g, d); if (!st) break;
      const s = st.x.map((v, k) => v - x[k]), y = st.g.map((v, k) => v - g[k]), sy = dot(s, y);
      x = st.x; fx = st.f; g = st.g;
      if (sy > 1.4916681462400413e-154) { S.push({ s, y, r: 1 / sy }); if (S.length > 10) S.shift(); }
      if (st.stop || Math.sqrt(dot(g, g)) / Math.max(1, Math.sqrt(dot(x, x))) <= eps) break;
    }
    return x;
  }
  function search(fn, grad, x0, f0, g0, d) {
    const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), dg0 = dot(g0, d); if (!(dg0 < 0)) return null;
    const FT = 1e-4, GT = 0.9, XT = 1e-8, dgt = FT * dg0; let st = 1, stage = true, brk = false, inf = 0, wd = 1e20, wd1 = 2e20;
    let sx = 0, fx = f0, dx = dg0, sy = 0, fy = f0, dy = dg0;
    for (let nf = 0; nf < 60; nf++) {
      const lo = brk ? Math.min(sx, sy) : sx, hi = brk ? Math.max(sx, sy) : st + 4 * (st - sx);
      st = Math.max(1e-20, Math.min(1e20, st)); if (brk && (st <= lo || st >= hi || hi - lo <= XT * hi) || inf === 0 && nf && !Number.isFinite(st)) st = sx;
      const x = x0.map((v, i) => v + st * d[i]), v = fn(x), g = grad(x), dg = dot(g, d), test = f0 + st * dgt;
      if (!Number.isFinite(v)) return null;
      if (v <= test && Math.abs(dg) <= GT * -dg0) return { x, f: v, g };
      if (brk && (st <= lo || st >= hi || hi - lo <= XT * hi)) return { x, f: v, g, stop: true };
      if (st === 1e20 && v <= test && dg <= dgt || st === 1e-20 && (v > test || dg >= dgt)) return { x, f: v, g };
      if (stage && v <= test && dg >= Math.min(FT, GT) * dg0) stage = false;
      const m = stage && v <= fx && v > test ? dgt : 0;
      const q = step(sx, fx - sx * m, dx - m, sy, fy - sy * m, dy - m, st, v - st * m, dg - m, brk, lo, hi); inf = q.info;
      [sx, fx, dx, sy, fy, dy, st, brk] = [q.sx, q.fx + q.sx * m, q.dx + m, q.sy, q.fy + q.sy * m, q.dy + m, q.st, q.brk];
      if (brk) { if (Math.abs(sy - sx) >= 2 / 3 * wd1) st = (sx + sy) * 0.5; wd1 = wd; wd = Math.abs(sy - sx); }
    }
    return null;
  }

  function step(sx, fx, dx, sy, fy, dy, st, fp, dp, brk, lo, hi) {
    const sg = dp * (dx / Math.abs(dx)); let info, bound, sf;
    if (fp > fx) {
      info = 1; bound = true; const th = 3 * (fx - fp) / (st - sx) + dx + dp, s = Math.max(Math.abs(th), Math.abs(dx), Math.abs(dp)); let g = s * Math.sqrt(sq(th / s) - dx / s * (dp / s)); if (st < sx) g = -g;
      const r = (g - dx + th) / (g - dx + g + dp), c = sx + r * (st - sx), q = sx + dx / ((fx - fp) / (st - sx) + dx) / 2 * (st - sx); sf = Math.abs(c - sx) < Math.abs(q - sx) ? c : c + (q - c) / 2; brk = true;
    } else if (sg < 0) {
      info = 2; bound = false; const th = 3 * (fx - fp) / (st - sx) + dx + dp, s = Math.max(Math.abs(th), Math.abs(dx), Math.abs(dp)); let g = s * Math.sqrt(sq(th / s) - dx / s * (dp / s)); if (st > sx) g = -g;
      const r = (g - dp + th) / (g - dp + g + dx), c = st + r * (sx - st), q = st + dp / (dp - dx) * (sx - st); sf = Math.abs(c - st) > Math.abs(q - st) ? c : q; brk = true;
    } else if (Math.abs(dp) < Math.abs(dx)) {
      info = 3; bound = true; const th = 3 * (fx - fp) / (st - sx) + dx + dp, s = Math.max(Math.abs(th), Math.abs(dx), Math.abs(dp)); let g = s * Math.sqrt(Math.max(0, sq(th / s) - dx / s * (dp / s))); if (st > sx) g = -g;
      const r = (g - dp + th) / (g + (dx - dp) + g), c = r < 0 && g !== 0 ? st + r * (sx - st) : st > sx ? hi : lo, q = st + dp / (dp - dx) * (sx - st), near = Math.abs(st - c) < Math.abs(st - q); sf = brk ? (near ? c : q) : near ? q : c;
    } else {
      info = 4; bound = false;
      if (brk) { const th = 3 * (fp - fy) / (sy - st) + dy + dp, s = Math.max(Math.abs(th), Math.abs(dy), Math.abs(dp)); let g = s * Math.sqrt(sq(th / s) - dy / s * (dp / s)); if (st > sy) g = -g; sf = st + (g - dp + th) / (g - dp + g + dy) * (sy - st); } else sf = st > sx ? hi : lo;
    }
    if (fp > fx) { sy = st; fy = fp; dy = dp; } else { if (sg < 0) { sy = sx; fy = fx; dy = dx; } sx = st; fx = fp; dx = dp; }
    st = Math.max(lo, Math.min(hi, sf));
    if (brk && bound) { const t = sx + 2 / 3 * (sy - sx); st = sy > sx ? Math.min(t, st) : Math.max(t, st); }
    return { sx, fx, dx, sy, fy, dy, st, brk, info };
  }

  function quick(a, less) {
    const swap = (i, j) => { const t = a[i]; a[i] = a[j]; a[j] = t; };
    const med3 = (x, y, z) => { if (less(a[y], a[x])) swap(y, x); if (less(a[z], a[y])) { swap(z, y); if (less(a[y], a[x])) swap(y, x); } };
    const part = (lo, hi) => {
      const mid = lo + (hi - lo >> 1), last = hi - 1, n = last - lo; let p = mid, q = mid + 1;
      if (n > 40) { const k = n + 1 >> 3; med3(lo, lo + k, lo + 2 * k); med3(mid - k, mid, mid + k); med3(last - 2 * k, last - k, last); med3(lo + k, mid, last - k); } else med3(lo, mid, last);
      const same = (x, y) => !less(a[x], a[y]) && !less(a[y], a[x]);
      while (lo < p && same(p - 1, p)) p--; while (q < hi && same(q, p)) q++;
      let g = q, l = p;
      for (;;) {
        for (; g < hi; g++) { if (less(a[p], a[g])) continue; if (less(a[g], a[p])) break; if (q !== g) swap(q, g); q++; }
        for (; lo < l; l--) { if (less(a[l - 1], a[p])) continue; if (less(a[p], a[l - 1])) break; p--; if (p !== l - 1) swap(p, l - 1); }
        if (l === lo && g === hi) return [p, q];
        if (l === lo) { if (q !== g) swap(p, q); q++; swap(p, g); p++; g++; }
        else if (g === hi) { l--; p--; if (l !== p) swap(l, p); q--; swap(p, q); }
        else { l--; swap(g, l); g++; }
      }
    };
    const run = (lo, hi, deep) => {
      while (hi - lo > 32) {
        if (deep <= 0) { a.splice(lo, hi - lo, ...a.slice(lo, hi).sort((x, y) => less(x, y) ? -1 : less(y, x) ? 1 : 0)); return; }
        const [p, q] = part(lo, hi); deep = (deep >> 1) + (deep >> 2);
        if (p - lo < hi - q) { run(lo, p, deep); lo = q; } else { run(q, hi, deep); hi = p; }
      }
      for (let i = lo + 1; i < hi; i++) { const v = a[i]; let j = i; while (j > lo && less(v, a[j - 1])) { a[j] = a[j - 1]; j--; } a[j] = v; }
    };
    run(0, a.length, a.length); return a;
  }

  function analyse(seg, aspect) {
    if (seg.length < 3) return { ids: [], vps: [] };
    const len = seg.map(s => hyp(s[1] - s[3], s[0] - s[2])), sum = len.reduce((a, b) => a + b, 0), wt = len.map(v => v / sum), vp = candidates(seg);
    if (vp.length < 3) return { ids: [], vps: vp };
    const pick = [], R = vp.map(v => Float64Array.from(v.r));
    for (let i = 0; i < 9; i++) {
      let best = Infinity, at = -1; R.forEach((r, k) => { let e = 0; for (let s = 0; s < wt.length; s++) e += wt[s] * r[s]; if (e < best && e > 0) { best = e; at = k; } });
      if (at < 0) break; pick.push(at); R.forEach((r, k) => { if (k !== at) for (let s = 0; s < r.length; s++) r[s] = Math.min(r[s], R[at][s]); });
    }
    const T = pickAxes(vp, wt, aspect), list = [], P = [-1, ...pick], none = T.camera([-1, -1, -1]);
    for (const a of P) for (const b of P) if (b < 0 || b !== a) for (const c of P) if (c < 0 || c !== a && c !== b) {
      const C = T.camera([a, b, c]); if (!C || Math.abs(C.a) > LIMIT || Math.abs(C.b) > LIMIT || Math.abs(C.c) > LIMIT) continue;
      T.fitCam(C); C.e = T.total(C); if (Number.isFinite(C.e)) list.push(C);
    }
    quick(list, (a, b) => a.e < b.e);
    const keep = list.filter((C, i) => i < 6 && C.e <= 2 * list[0].e); keep.push(none);
    let best = null;
    for (const C of keep) { T.fitCam(C); T.reassign(C); T.extra(C); T.fitCam(C); C.e = T.total(C); if (!best || C.e < best.e) best = C; }
    return { ids: best.id, vps: vp, cam: best };
  }

  function find(px, w, h, far = 2 * Math.max(w, h)) {
    const S = segments(gray(px, w, h), w, h), q = Math.max(w, h) * Math.min(1, h / w), r = analyse(S.map(L => [L.x0 / q, L.y0 / q, L.x1 / q, L.y1 / q]), w / h);
    const out = r.ids.filter(k => k >= 0 && r.vps[k].z === 1).map(k => ({ x: r.vps[k].x * h, y: r.vps[k].y * h })).filter(p => hyp(p.x - w / 2, p.y - h / 2) <= far);
    return { points: out.length === 3 ? [out[0], out[2], out[1]] : out, lines: S.length };
  }
  return { quick, find, segments, gray, analyse, candidates, twister };
})();
if (typeof module !== 'undefined') module.exports = PerspCapture;
else if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => { const { px, w, h, far } = e.data; let r; try { r = PerspCapture.find(px, w, h, far); } catch (err) { r = { points: [], error: String(err) }; } self.postMessage(r); };

const PerspGrid = typeof document === 'undefined' ? null : (() => {
  let busy = false;
  const me = document.currentScript?.src || 'perspcap.js';

  const run = msg => new Promise(ok => {
    const here = () => { try { ok(PerspCapture.find(msg.px, msg.w, msg.h, msg.far)); } catch (err) { ok({ points: [], error: String(err) }); } };
    let w; try { w = new Worker(me); } catch { return here(); }
    w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = () => { w.terminate(); here(); }; w.postMessage(msg);
  });

  async function points(src, r) {
    const s = Math.min(1, 1024 / Math.max(r.w, r.h)), w = Math.max(1, Math.round(r.w * s)), h = Math.max(1, Math.round(r.h * s)), c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, w, h);
    const px = x.getImageData(0, 0, w, h).data, far = 2 * Math.max(doc.w, doc.h, r.w, r.h) * s, out = await run({ px, w, h, far });
    if (out.error) console.error('원근 눈금선', out.error);
    return out.points.map(p => ({ x: r.x + p.x / s, y: r.y + p.y / s }));
  }

  function show(P, r) {
    const xs = [r.x, r.x + r.w, ...P.map(p => p.x)], ys = [r.y, r.y + r.h, ...P.map(p => p.y)], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min(VW / (1.2 * (x1 - x0)), VH / (1.2 * (y1 - y0))); if (!(s >= 0.1 && s <= 64)) return;
    viewM = new DOMMatrix().translate(VW / 2, VH / 2).scale(flipped ? -s : s, s).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  }
  async function make(from) {
    if (busy || !doc) return; const D = doc, L = activeLayer(), whole = from === 'doc';
    const src = whole ? composite() : L && L.canvas, r = whole ? { x: 0, y: 0, w: D.w, h: D.h } : src && contentBounds(src);
    if (!r) return toast('레이어가 비어 있어요');
    busy = true; closePanels(); toast('눈금선을 만드는 중…');
    try {
      const P = await points(src, r); if (doc !== D) return;
      if (!P.length) return toast('소실점을 찾지 못했어요. 곧은 선이 뚜렷한 그림을 써 보세요');
      const old = D.persp ? JSON.parse(JSON.stringify(D.persp)) : D.persp, now = { ...(old || {}), [P.length]: P };
      D.persp = now; history.push({ label: '원근 눈금선 만들기', undo: () => { D.persp = old; }, redo: () => { D.persp = now; } });
      setGrid('kind', 'p' + P.length); show(P, r); requestRender(); scheduleAutosave(); toast(P.length + '점 원근 눈금선을 만들었어요');
    } finally { busy = false; }
  }
  $('gridFromLayer').onclick = () => make('layer'); $('gridFromDoc').onclick = () => make('doc'); $('gridFromImage').onclick = () => $('filePersp').click();
  $('filePersp').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !doc) return; const n = doc.layers.length;
    try { await placeImage(f); if (doc.layers.length > n) await make('layer'); } catch (err) { console.error(err); toast('가져오기 실패: ' + (err && err.message || err)); }
  };
  return { make };
})();
