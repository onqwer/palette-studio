

const VecTrim = (() => {

  function hits(line, hit, step) {
    let n = 0, on = false, first = false, all = true, k = 0; const at = (x, y) => { const h = hit(x, y); if (!k++) first = h; if (h && !on) n++; if (!h) all = false; on = h; }; at(line[0].x, line[0].y);
    for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], m = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step)); for (let j = 1; j <= m; j++) at(a.x + (b.x - a.x) * j / m, a.y + (b.y - a.y) * j / m); }
    return { n, full: n === 1 && all, score: n && !all ? 2 * n - (first ? 1 : 0) - (on ? 1 : 0) : n };
  }
  const box = P => { const X = P.map(p => p.x), Y = P.map(p => p.y); return { x0: Math.min(...X), y0: Math.min(...Y), x1: Math.max(...X), y1: Math.max(...Y) }; };
  function scribble(line) {
    const b = box(line), cross = (k, c) => { let n = 0, s; for (const p of line) { const t = Math.sign(p[k] - c); if (s === undefined ? !t : t !== s && s !== 0) n++; s = t; } return n; };
    return cross('x', (b.x0 + b.x1) / 2) + cross('y', (b.y0 + b.y1) / 2) > 3;
  }
  const whole = s => s & 1 ? s >= 3 : s >= 6;

  function carve(T, cut, also, over, w, h, path, grow, clean, wall = cut) {
    const N = w * h, kind = new Uint8Array(N); for (let i = 0; i < N; i++) if (T[i] > 127) kind[i] = wall && wall[i] > 127 ? 3 : also && also[i] > 127 ? 2 : 1;
    const gone = new Uint8Array(N), q = []; for (const i of path) if (i >= 0 && !gone[i] && (kind[i] === 1 || kind[i] === 2)) { gone[i] = 1; q.push(i); } if (!q.length) return null;
    while (q.length) { const i = q.pop(), x = i % w, k = kind[i]; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !gone[j] && kind[j] === k) { gone[j] = 1; q.push(j); } }
    let left = false; for (let i = 0; i < N; i++) if (kind[i] && !gone[i] && !(clean && kind[i] === 3)) { left = true; break; }
    let edge = []; for (let i = 0; i < N; i++) if (gone[i]) { const x = i % w; if ((x && !gone[i - 1]) || (x < w - 1 && !gone[i + 1]) || (i >= w && !gone[i - w]) || (i + w < N && !gone[i + w])) edge.push(i); }
    for (let d = 0; d < grow; d++) { const next = []; for (const i of edge) { const x = i % w; for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx < 2; dx++) { const j = i + dy + dx; if (j < 0 || j >= N || (dx < 0 && !x) || (dx > 0 && x === w - 1) || gone[j] || kind[j] === 1 || kind[j] === 2) continue; gone[j] = 1; next.push(j); } } edge = next; }
    const field = new Uint8Array(N); for (let i = 0; i < N; i++) if (gone[i]) field[i] = clean && over && over[i] ? 255 : cut ? 255 - cut[i] : 255; return { field, left };
  }

  function flat(list) {
    return list.flatMap(s => {
      if (s.k !== 'g' || s.trim || s.erase || s.under || s.atop || s.list.some(o => o.under || o.atop)) return [s]; const L = flat(s.list);
      return L.flatMap((o, i) => { if (o.erase) return []; const later = L.slice(i + 1).filter(e => e.erase); return !s.clip && !later.length ? [s.m ? { ...o, m: VecBrush.mul(s.m, o.m) } : o] : [{ k: 'g', trim: true, list: [o, ...later], ...(s.clip ? { clip: s.clip } : {}), ...(s.m ? { m: s.m } : {}) }]; });
    });
  }
  const solid = s => { const o = { ...s }; delete o.o; if (o.list) o.list = o.list.map(solid); return o; };
  const plain = s => { const o = { ...s }; delete o.under; delete o.atop; return o; };

  function alpha(list, i, b, k) {
    const w = Math.max(1, Math.ceil((b.x1 - b.x0) * k)), h = Math.max(1, Math.ceil((b.y1 - b.y0) * k)), H = [k, 0, -b.x0 * k, 0, k, -b.y0 * k, 0, 0, 1], c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true }), s = list[i];
    VecBrush.paint(x, [solid(plain(s))], H); if (s.atop) { const u = mk(w, h); VecBrush.paint(u.getContext('2d'), list.slice(0, i), H); x.globalCompositeOperation = 'destination-in'; x.drawImage(u, 0, 0); x.globalCompositeOperation = 'source-over'; }
    const er = list.slice(i + 1).filter(e => e.erase); if (er.length) VecBrush.paint(x, er, H); const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let j = 0; j < a.length; j++) a[j] = d[j * 4 + 3]; return { a, w, h };
  }
  const shrink = (m, r) => { for (const [n, len, s, t] of [[m.h, m.w, 1, m.w], [m.w, m.h, m.w, 1]]) for (let y = 0; y < n; y++) { const v = new Uint8Array(len); for (let i = 0; i < len; i++) { let q = 255; for (let j = -r; j <= r; j++) { const o = i + j; if (o >= 0 && o < len) q = Math.min(q, m.a[y * t + o * s]); } v[i] = q; } for (let i = 0; i < len; i++) m.a[y * t + i * s] = v[i]; } return m; };
  const spread = m => { const { a, w, h } = m, o = a.slice(); for (let i = 0; i < a.length; i++) if (a[i] > 127) { const x = i % w; if (x) o[i - 1] = 255; if (x < w - 1) o[i + 1] = 255; if (i >= w) o[i - w] = 255; if (i + w < w * h) o[i + w] = 255; } return o; };
  const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, holds = (a, b) => a.x0 <= b.x0 && a.y0 <= b.y0 && a.x1 >= b.x1 && a.y1 >= b.y1;
  const scaleOf = (b, most) => Math.min(4, most / Math.max(b.x1 - b.x0, b.y1 - b.y0, 1));

  const order = list => { const o = []; for (const s of list) if (!s.erase) s.under ? o.unshift(s) : o.push(s); return o.reverse(); };

  function run(src, line, size, half = .75) {
    let list = flat(src); const lb = box(line), pad = { x0: lb.x0 - 2, y0: lb.y0 - 2, x1: lb.x1 + 2, y1: lb.y1 + 2 }, k = scaleOf(pad, 2048), info = new Map(), page = { x0: 0, y0: 0, x1: size.w, y1: size.h };
    for (const s of order(list)) { if (!meet(VecBrush.bounds(s), pad)) continue; const m = alpha(list, list.indexOf(s), pad, k), H = hits(line, (x, y) => { const X = Math.floor((x - pad.x0) * k), Y = Math.floor((y - pad.y0) * k); return X >= 0 && Y >= 0 && X < m.w && Y < m.h && m.a[Y * m.w + X] > 127; }, .5 / k); if (H.n) info.set(s, H); }
    if (!info.size) return null; const drop = new Set(); let changed = false;
    if (scribble(line) && [...info.values()].some(h => whole(h.score))) { for (const [s, h] of info) { if (h.full) break; drop.add(s); } return drop.size ? list.filter(s => !drop.has(s)) : null; }
    const left = new Set(info.keys()), fresh = new Set();
    for (const [s, h] of info) {
      if (h.full) break; const raw = VecBrush.bounds(s), b = { x0: Math.max(page.x0, Math.floor(raw.x0) - 3), y0: Math.max(page.y0, Math.floor(raw.y0) - 3), x1: Math.min(page.x1, Math.ceil(raw.x1) + 3), y1: Math.min(page.y1, Math.ceil(raw.y1) + 3) }; if (b.x1 <= b.x0 || b.y1 <= b.y0) continue;
      const K = scaleOf(b, 2048), T = alpha(list, list.indexOf(s), b, K), Z = order(list), me = Z.indexOf(s), sum = { cut: null, also: null, over: null, wall: null }, add = (n, a) => { const o = sum[n] ||= new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(o[i], a[i]); }, area = s.k === 'r';
      for (const [z, u] of Z.entries()) {
        if (u === s) continue; const ub = VecBrush.bounds(u); if (!meet(ub, b)) continue; if (info.get(u)?.full && holds(ub, raw)) break;
        const m = alpha(list, list.indexOf(u), b, K); if (u.k === 'r' && z > me) shrink(m, Math.ceil(1.5 * K));
        if (left.has(u)) add('also', m.a); else { add('cut', m.a); add('wall', fresh.has(u) ? spread(m) : m.a); if (area && z < me) add('over', m.a); }
      }
      const path = []; { let px = null; const put = (x, y) => { const X = Math.floor((x - b.x0) * K), Y = Math.floor((y - b.y0) * K), i = X >= 0 && Y >= 0 && X < T.w && Y < T.h ? Y * T.w + X : -1; if (i === px) return; px = i; const r = half * K, R = Math.ceil(r); for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const A = X + u, B = Y + v; if (u * u + v * v <= r * r && A >= 0 && B >= 0 && A < T.w && B < T.h) path.push(B * T.w + A); } }; for (let i = 1; i < line.length; i++) { const p = line[i - 1], q = line[i], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * K * 2)); for (let j = 0; j <= n; j++) put(p.x + (q.x - p.x) * j / n, p.y + (q.y - p.y) * j / n); } }
      const R = carve(T.a, sum.cut, sum.also, sum.over, T.w, T.h, path, Math.max(2, Math.ceil((area ? 2.5 : 1) * K)), area, sum.wall); left.delete(s); if (!R) continue; changed = true; const at = list.indexOf(s);
      if (!R.left) { list = list.filter(o => o !== s); continue; }
      const f = v => Math.round(v * 1e3) / 1e3, q = VecBrush.trace((x, y) => R.field[y * T.w + x], T.w, T.h, .08 * Math.min(K, 2)).map(r => r.map((v, i) => f(v / K + (i & 1 ? b.y0 : b.x0)))), hole = { k: 'r', q, erase: true };
      const o = s.trim && !s.m && !s.clip ? { ...s, list: [...s.list, hole] } : { k: 'g', trim: true, list: [plain(s), hole], ...(s.under ? { under: true } : {}), ...(s.atop ? { atop: true } : {}) }; fresh.add(o); list = list.map((e, i) => i === at ? o : e);
    }
    return changed ? list : null;
  }
  return { hits, scribble, whole, carve, flat, order, run };
})();
if (typeof module !== 'undefined') module.exports = VecTrim;
