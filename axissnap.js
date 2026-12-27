'use strict';

const AxisGeo = {
  FAR: 200, NEAR: .2, HOLD: 50,
  dirs(n, vp, p0) {
    const D = vp.map(v => ({ x: v.x - p0.x, y: v.y - p0.y }));
    if (n === 1) D.push({ x: 0, y: 1 }, { x: 1, y: 0 });
    else if (n === 2) { const a = Math.atan2(vp[1].y - vp[0].y, vp[1].x - vp[0].x); D.push({ x: -Math.sin(a), y: Math.cos(a) }); }
    return D.map(d => { const l = Math.hypot(d.x, d.y); return l > 1e-9 ? { x: d.x / l, y: d.y / l } : null; });
  },
  start(n, vp, p0, dpr) { return { p0, D: this.dirs(n, vp, p0), T: this.FAR * dpr, i: -1, hist: [], len: 0, last: p0, pts: [] }; },
  nearest(s, q) {
    const x = q.x - s.p0.x, y = q.y - s.p0.y, l = Math.hypot(x, y); let k = 0, best = -1; if (!l) return s.i < 0 ? 0 : s.i;
    s.D.forEach((d, i) => { const c = d ? Math.abs(d.x * x + d.y * y) / l : -1; if (c > best + 1e-12) { best = c; k = i; } }); return k;
  },

  step(s, q) {
    const k = this.nearest(s, q); let turned = false; if (s.i < 0) s.i = k;
    if (s.hist.length === this.HOLD) s.hist.shift(); s.hist.push(k);
    if (s.len < s.T * this.NEAR || (s.len < s.T && k !== s.i && s.hist.length === this.HOLD && s.hist.every(v => v === k))) {
      {
        const to = this.foot(s, q, k), from = s.last, A = Math.atan2(from.y - s.p0.y, from.x - s.p0.x), B = Math.atan2(to.y - s.p0.y, to.x - s.p0.x);
        if (Math.hypot(from.x - s.p0.x, from.y - s.p0.y) > 1e-9 && Math.hypot(to.x - s.p0.x, to.y - s.p0.y) > 1e-9 && Math.abs(Math.sin((B - A) / 2)) > 1e-9) { const c = Math.cos(B - A), n = Math.sin(B - A); for (const p of s.pts) { const x = p.x - s.p0.x, y = p.y - s.p0.y; p.x = s.p0.x + x * c - y * n; p.y = s.p0.y + x * n + y * c; } turned = true; }
        s.i = k; if (s.pts.length) s.last = s.pts[s.pts.length - 1];
      }
    }
    const f = this.foot(s, q, s.i); s.len += Math.hypot(f.x - s.last.x, f.y - s.last.y); s.pts.push(f); s.last = f; return turned;
  },
  foot(s, q, k) { const d = s.D[k]; if (!d) return { x: q.x, y: q.y }; const t = (q.x - s.p0.x) * d.x + (q.y - s.p0.y) * d.y; return { x: s.p0.x + d.x * t, y: s.p0.y + d.y * t }; },
};

const AxisSnap = {
  on() { const g = typeof gridOf === 'function' && doc ? gridOf() : null; return !!(g && g.snap && PERSP[g.kind] && BRUSH_TOOLS.has(tool) && !(typeof Aids !== 'undefined' && Aids.on)); },
  attach(st, pt, again) {
    const n = PERSP[gridOf().kind]; st.axis = { s: AxisGeo.start(n, vanishPoints(n, doc), { x: pt.x, y: pt.y }, window.devicePixelRatio || 1), rec: [], again, sent: 0, seed: st.seed0 ?? st.seed };
  },

  feed(st, pt, p, tilt, sp, t, batch) {
    const a = st.axis; if (st.slop && !a.rec.length) { const o = st.slop, d = o.d + Math.hypot(pt.x - o.x, pt.y - o.y) * viewScale(viewM), pen = st.ptype === 'pen'; if (!(pen ? d > 6 || t - o.t > 200 : d >= 10)) { o.d = d; o.x = pt.x; o.y = pt.y; return; } }
    if (AxisGeo.step(a.s, pt)) a.dirty = true; a.rec.push({ p, tilt, sp, t, batch });
    if (!a.dirty) this.send(st); else requestRender();
  },
  send(st) {
    const a = st.axis, P = a.s.pts; if (st.slop && a.sent < P.length) st.slop.d = 1e9;
    st.axisSend = true; try { while (a.sent < P.length && stroke === st) { const r = a.rec[a.sent], q = P[a.sent++]; moveStroke({ x: q.x, y: q.y }, r.p, r.tilt, r.sp, r.t, r.batch); } } finally { st.axisSend = false; }
  },
  flush() {
    const st = stroke, a = st && st.axis; if (!a || !a.dirty) return; a.dirty = false; a.sent = 0;
    dropStroke(); atelierSeed.keep = a.seed; try { a.again(); } finally { atelierSeed.keep = null; }
    if (!stroke) return; stroke.axis = a; stroke.startTime = st.startTime; this.send(stroke);
  },
  draw(ctx) {
    const a = stroke && stroke.axis; if (!a || a.s.i < 0 || !a.s.pts.length) return;
    const p = a.s.last, n = PERSP[gridOf().kind], L = doc.w + doc.h, D = AxisGeo.dirs(n, vanishPoints(n, doc), p);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.clip(); ctx.strokeStyle = 'rgba(216,55,144,.6)'; ctx.lineWidth = 1 / viewScale(viewM); ctx.beginPath();
    D.forEach((d, i) => { if (i === a.s.i || !d) return; ctx.moveTo(p.x - d.x * L, p.y - d.y * L); ctx.lineTo(p.x + d.x * L, p.y + d.y * L); }); ctx.stroke(); ctx.restore();
  },
};
if (typeof overlayFns !== 'undefined') overlayFns.push(ctx => AxisSnap.draw(ctx));
if (typeof module !== 'undefined') module.exports = AxisGeo;
