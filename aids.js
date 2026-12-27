

'use strict';
const AidGeo = {
  W: 90, R: 110, SNAP: 40, BODY: 10, RIM: 13, HIT: 20,

  verts(kind, sides) {
    if (kind === 'square') { const r = this.R; return [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]]; }
    const n = kind === 'circle' ? 720 : sides, o = [];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * 2 * (i % n) / n; o.push([this.R * Math.cos(a), this.R * Math.sin(a)]); }
    return o;
  },

  near(P, x, y) {
    let best = null; const k = P.length > 100 ? 4 / (P.length - 1) : 1;
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], dx = P[i][0] - ax, dy = P[i][1] - ay, n = dx * dx + dy * dy, t = n ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n)) : 0, px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py);
      if (!best || d < best.d) best = { d, x: px, y: py, s: (i - 1 + t) * k };
    }
    return best;
  },

  walk(P, s0, s1, step) {
    const k = P.length > 100 ? 4 / (P.length - 1) : 1, all = (P.length - 1) * k, o = []; let d = s1 - s0; if (d > all / 2) d -= all; else if (d < -all / 2) d += all;
    for (let i = 1, n = Math.ceil(Math.abs(d) / step - 1e-9); i <= n; i++) { const s = ((s0 + (i < n ? Math.sign(d) * step * i : d)) % all + all) % all / k, j = Math.min(P.length - 2, Math.floor(s)), t = s - j; o.push({ x: P[j][0] + (P[j + 1][0] - P[j][0]) * t, y: P[j][1] + (P[j + 1][1] - P[j][1]) * t }); }
    return o;
  },
  inside(P, x, y) { let c = false; for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c; } return c; },

  angle(M) { const a = 90 + Math.atan2(M.b, M.a) * 180 / Math.PI; return ((a % 180) + 180) % 180; },

  snap(base, a, step) { if (!step) return { a, hit: false }; const t = base + a, k = Math.round(t / step) * step; return Math.abs(t - k) < 2 ? { a: k - base, hit: true } : { a, hit: false }; },

  ticks(w) { const o = []; if (w >= 56) o.push([32, 0, 24]); if (w >= 60) o.push([32, 16, 20]); if (w >= 84) o.push([16, 8, 14]); if (w >= 102) o.push([8, 4, 8]); return o; },
};
const Aids = {
  on: false, kind: 'ruler', sides: 3, M: {}, doc: null, used: false, drag: null, turn: null,
  NAMES: { ruler: '눈금자', circle: '원형', square: '정사각형', poly: '다각형' },
  ready() { if (this.doc !== doc) { this.doc = doc; this.M = {}; for (const [k, v] of Object.entries(doc?.aids || {})) this.M[k] = new DOMMatrix(v); this.on = false; this.drag = this.turn = null; this.sync(); } return this.on; },
  m() { return this.M[this.kind] || (this.M[this.kind] = viewM.inverse().multiply(new DOMMatrix().translate(view.clientWidth / 2, view.clientHeight / 2))); },
  screen() { return viewM.multiply(this.m()); },
  scale() { const S = this.screen(); return Math.sqrt(Math.abs(S.a * S.d - S.b * S.c)); },

  shown() { if (!this.ready()) return false; if (this.kind !== 'ruler') return true; const w = AidGeo.W * this.scale(); return w >= 20 && w <= 800; },

  keep() { const m = this.M[this.kind]; if (!m || !doc) return; doc.aids = { ...doc.aids, [this.kind]: [m.a, m.b, m.c, m.d, m.e, m.f] }; scheduleAutosave(); },
  pick(kind) { this.ready(); if (this.on && kind !== this.kind) this.keep(); this.kind = kind; this.on = true; this.used = true; this.check(); this.sync(); requestRender(); },
  toggle() { this.ready(); if (this.on) this.keep(); this.on = !this.on; this.used = true; this.check(); this.sync(); requestRender(); },
  check() { if (this.on && !this.shown()) toast('이 배율에서는 눈금자를 표시할 수 없음'); },
  setSides(n) { this.sides = Math.max(3, Math.min(8, n)); this.pick('poly'); },

  path() { const S = this.screen(); return AidGeo.verts(this.kind, this.sides).map(([x, y]) => [S.a * x + S.c * y + S.e, S.b * x + S.d * y + S.f]); },
  axis() { const S = this.screen(), n = Math.hypot(S.c, S.d), d = { x: S.c / n, y: S.d / n }, q = { x: d.y, y: -d.x }; return { o: { x: S.e, y: S.f }, d, q, h: AidGeo.W / 2 * this.scale() }; },
  near(sp, side) {
    if (this.kind !== 'ruler') return AidGeo.near(this.path(), sp.x, sp.y);
    const { o, d, q, h } = this.axis(), dx = sp.x - o.x, dy = sp.y - o.y, u = dx * d.x + dy * d.y, v = dx * q.x + dy * q.y, k = side || (v < 0 ? -1 : 1);
    return { d: Math.abs(v - k * h), x: o.x + d.x * u + q.x * k * h, y: o.y + d.y * u + q.y * k * h, s: u, side: k };
  },
  body(sp) {
    if (!this.shown()) return false;
    if (this.kind === 'ruler') { const { o, q, h } = this.axis(); return Math.abs((sp.x - o.x) * q.x + (sp.y - o.y) * q.y) < h - AidGeo.BODY; }
    const P = this.path(), d = AidGeo.near(P, sp.x, sp.y).d, c = this.box().map(p => [p.x, p.y]); return AidGeo.inside(P, sp.x, sp.y) ? d > AidGeo.BODY : d > AidGeo.RIM && AidGeo.inside([...c, c[0]], sp.x, sp.y);
  },

  box() {
    const S = this.screen(), V = AidGeo.verts(this.kind, this.sides), xs = V.map(p => p[0]), ys = V.map(p => p[1]), mx = 12.5 / Math.hypot(S.a, S.b), my = 12.5 / Math.hypot(S.c, S.d);
    const a = Math.min(...xs) - mx, b = Math.max(...xs) + mx, c = Math.min(...ys) - my, d = Math.max(...ys) + my;
    return [[a, c], [b, c], [b, d], [a, d]].map(([x, y]) => ({ x: S.a * x + S.c * y + S.e, y: S.b * x + S.d * y + S.f }));
  },
  parts() {
    const c = this.box(), ctr = { x: (c[0].x + c[2].x) / 2, y: (c[0].y + c[2].y) / 2 }, top = edgeMid(c, 0), n = Math.hypot(top.x - ctr.x, top.y - ctr.y) || 1, low = Math.max(...c.map(p => p.y));
    return { c, ctr, top, rot: { x: top.x + (top.x - ctr.x) / n * 50, y: top.y + (top.y - ctr.y) / n * 50 }, pill: { x: ctr.x, y: low + 52 } };
  },

  grab(sp) {
    if (!this.shown()) return null;
    let d = null; const m0 = this.m();
    if (this.kind !== 'ruler') {
      const { c, ctr, rot, pill } = this.parts();
      if (Math.abs(sp.x - pill.x) < 34 && Math.abs(sp.y - pill.y) < 18) { settings.snapGuide = settings.snapGuide === false; saveSettings(); if ($('optSnapGuide')) $('optSnapGuide').checked = settings.snapGuide; requestRender(); return { down() {}, move() {}, up() {} }; }
      let best = AidGeo.HIT; const at = (p, make) => { const n = Math.hypot(sp.x - p.x, sp.y - p.y); if (n < best) { best = n; d = make; } };
      at(rot, { kind: 'rot', ctr }); for (let i = 0; i < 4; i++) { at(c[i], { kind: 'scale', i }); at(edgeMid(c, i), { kind: 'stretch', k: i }); }
      if (d) d.c = c;
    }
    if (!d) { if (!this.body(sp)) return null; d = { kind: 'move', c: this.kind === 'ruler' ? null : this.box() }; }
    Object.assign(d, { m0, p0: toDoc(sp.x, sp.y) }); if (d.c) d.c0 = d.c.map(p => toDoc(p.x, p.y)); if (d.ctr) { d.ctr = toDoc(d.ctr.x, d.ctr.y); d.a0 = Math.atan2(d.p0.y - d.ctr.y, d.p0.x - d.ctr.x); }
    this.drag = d;
    return { down() {}, move: pt => { this.dragTo(pt); requestRender(); }, up: () => { this.drag = null; requestRender(); }, cancel: () => { this.M[this.kind] = m0; this.drag = null; requestRender(); } };
  },

  dragTo(pt) {
    const d = this.drag; if (!d) return; const dx = pt.x - d.p0.x, dy = pt.y - d.p0.y, lim = snapGuide() ? snapDist() : -1;
    const put = D => { this.M[this.kind] = D.multiply(d.m0); }, about = (o, A) => put(new DOMMatrix().translate(o.x, o.y).multiply(A).translate(-o.x, -o.y));
    if (d.kind === 'move') { const [mx, my] = TouchKey.axisDoc(d.ax ||= {}, dx, dy), g = d.c0 ? snapMove(d.c0, mx, my, doc.w, doc.h, lim) : { x: mx, y: my }; d.gx = g.gx; d.gy = g.gy; put(new DOMMatrix().translate(g.x, g.y)); }
    else if (d.kind === 'rot') { const a = snapTurn(Math.atan2(d.m0.b, d.m0.a) * 180 / Math.PI, (Math.atan2(pt.y - d.ctr.y, pt.x - d.ctr.x) - d.a0) * 180 / Math.PI, xfStep()); about(d.ctr, new DOMMatrix().rotate(a)); }
    else {
      const mid = TouchKey.first, o = mid ? quadMid(d.c0) : d.kind === 'scale' ? d.c0[(d.i + 2) % 4] : edgeMid(d.c0, (d.k + 2) % 4), p = d.kind === 'scale' ? d.c0[d.i] : edgeMid(d.c0, d.k), u = { x: p.x - o.x, y: p.y - o.y };
      if (d.kind === 'scale') { const g = snapScale(o, u, 1 + (dx * u.x + dy * u.y) / (u.x * u.x + u.y * u.y || 1), doc.w, doc.h, lim, mid); if (g.f < .02) return; d.gx = g.gx; d.gy = g.gy; about(o, new DOMMatrix().scale(g.f)); return; }
      const a = d.c0[d.k], b = d.c0[(d.k + 1) % 4], n = Math.hypot(b.x - a.x, b.y - a.y) || 1, e = { x: (b.x - a.x) / n, y: (b.y - a.y) / n }, un = -u.x * e.y + u.y * e.x; if (Math.abs(un) < 1e-6) return;
      const g = snapScale(o, u, 1 + (-dx * e.y + dy * e.x) / un, doc.w, doc.h, lim, mid); if (g.f < .02) return; d.gx = g.gx; d.gy = g.gy;
      const B = new DOMMatrix([e.x, e.y, u.x, u.y, 0, 0]); about(o, B.multiply(new DOMMatrix([1, 0, 0, g.f, 0, 0])).multiply(B.inverse()));
    }
  },

  twoStart(a, b) { return this.kind === 'ruler' && this.body(a) && this.body(b) ? { m0: this.m(), a: toDoc(a.x, a.y), b: toDoc(b.x, b.y) } : null; },
  twoMove(g, sa, sb) {
    const a = toDoc(sa.x, sa.y), b = toDoc(sb.x, sb.y), mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }), m0 = mid(g.a, g.b), m1 = mid(a, b);
    let ang = (Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(g.b.y - g.a.y, g.b.x - g.a.x)) * 180 / Math.PI; ang -= 360 * Math.round(ang / 360);
    const s = AidGeo.snap(Math.atan2(g.m0.b, g.m0.a) * 180 / Math.PI, ang, snapRot());
    this.M[this.kind] = new DOMMatrix().translate(m1.x, m1.y).rotate(s.a).translate(-m0.x, -m0.y).multiply(g.m0); this.turn = { hit: s.hit }; requestRender();
  },
  twoEnd() { this.turn = null; requestRender(); },

  start(sp) {
    if (!this.shown()) return null; const n = this.near(sp); if (n.d >= AidGeo.SNAP) return null;
    return { s0: n.s, s: n.s, side: n.side, x: n.x, y: n.y, P: this.kind === 'ruler' ? null : this.path(), t: null, pt: toDoc(n.x, n.y) };
  },
  FLAT: { mag: 0, az: 0, alt: 90, azF: null },
  feed(st, p, sp, t, batch, send) {
    const a = st.aid, q = a.P ? AidGeo.near(a.P, sp.x, sp.y) : this.near(sp, a.side); let pts;
    if (a.P) pts = AidGeo.walk(a.P, a.s, q.s, st.mode === 'live' || st.oilr ? .003 : .001); else pts = [q];
    const now = t ?? performance.now(), t0 = a.t ?? now; a.s = q.s; a.x = q.x; a.y = q.y; a.t = now;
    pts.forEach((r, i) => send(toDoc(r.x, r.y), p, this.FLAT, r, t0 + (now - t0) * (i + 1) / pts.length, batch)); requestRender();
  },
  label(ctx, x, y, w, h, r, text, hot) {
    ctx.fillStyle = hot ? '#2680eb' : '#f5f5f5'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, r); ctx.fill();
    ctx.fillStyle = hot ? '#fff' : '#4b4b4b'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1);
  },
  draw(ctx) {
    if (!this.shown()) return;
    ctx.save(); const I = viewM.inverse(); ctx.transform(I.a, I.b, I.c, I.d, I.e, I.f);
    if (this.kind === 'ruler') this.drawRuler(ctx); else this.drawShape(ctx);
    ctx.restore();
  },
  drawRuler(ctx) {
    const { o, d, q, h } = this.axis(), k = this.scale(), W = view.clientWidth, H = view.clientHeight, L = W + H, u0 = (W / 2 - o.x) * d.x + (H / 2 - o.y) * d.y;
    const p = (u, v) => [o.x + d.x * u + q.x * v, o.y + d.y * u + q.y * v];
    ctx.fillStyle = 'rgba(245,245,245,.75)'; ctx.beginPath(); ctx.moveTo(...p(u0 - L, -h)); ctx.lineTo(...p(u0 + L, -h)); ctx.lineTo(...p(u0 + L, h)); ctx.lineTo(...p(u0 - L, h)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgb(200,200,200)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const [gap, at, len] of AidGeo.ticks(h * 2)) for (let i = Math.ceil((u0 - L) / k / gap); (i * gap + at) * k < u0 + L; i++) for (const s of [-1, 1]) { const u = (i * gap + at) * k; ctx.moveTo(...p(u, s * h)); ctx.lineTo(...p(u, s * (h - len * k))); }
    ctx.stroke();
    if (this.turn) this.label(ctx, ...p(u0, 0), 52, 36, 4, AidGeo.angle(this.m()).toFixed(1) + ' °', this.turn.hit);
    const a = stroke && stroke.aid;
    if (a && !a.P) {
      const text = Math.floor(Math.abs(a.s - a.s0) / viewScale(viewM)) + 'px', f = q.x < 0 || (q.x === 0 && q.y < 0) ? -1 : 1; ctx.font = '15px sans-serif'; const w = ctx.measureText(text).width + 20;
      this.label(ctx, ...p(a.s, f * (h + 40 + w / 2)), w, 36, 3, text, false);
    }
  },
  drawShape(ctx) {
    const P = this.path(); ctx.beginPath(); P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fillStyle = 'rgba(245,245,245,.8)'; ctx.fill();
    ctx.strokeStyle = 'rgb(27,149,154)'; ctx.lineWidth = .75; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
    const { c, top, rot, pill } = this.parts(), g = this.drag;
    if (g && (g.gx || g.gy)) {
      const l = (a, b) => { const p = viewM.transformPoint(new DOMPoint(...a)), r = viewM.transformPoint(new DOMPoint(...b)); ctx.moveTo(p.x, p.y); ctx.lineTo(r.x, r.y); };
      ctx.strokeStyle = 'rgba(0,255,255,.5)'; ctx.lineWidth = 1; ctx.beginPath(); if (g.gx) l([doc.w / 2, 0], [doc.w / 2, doc.h]); if (g.gy) l([0, doc.h / 2], [doc.w, doc.h / 2]); ctx.stroke();
    }
    ctx.strokeStyle = XF_SEL; ctx.lineWidth = 2; ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.moveTo(top.x, top.y); ctx.lineTo(rot.x, rot.y); ctx.stroke();
    xfHandles(ctx, 1, c, rot);
    ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.roundRect(pill.x - 34, pill.y - 18, 68, 36, 18); ctx.fill();
    if (snapGuide()) { ctx.fillStyle = '#d5d5d5'; ctx.beginPath(); ctx.roundRect(pill.x - 15, pill.y - 15, 30, 30, 4); ctx.fill(); }
    ctx.strokeStyle = '#4b4b4b'; ctx.lineWidth = 1.5; ctx.strokeRect(pill.x - 8, pill.y - 8, 16, 11); ctx.beginPath(); ctx.moveTo(pill.x + 5, pill.y - 1); ctx.lineTo(pill.x + 5, pill.y + 10); ctx.moveTo(pill.x - 1, pill.y + 4.5); ctx.lineTo(pill.x + 11, pill.y + 4.5); ctx.stroke();
  },
  icon(k) {
    const s = b => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${b}</svg>`;
    if (k === 'ruler') return s('<path d="M3.5 16.5l13-13 4 4-13 13z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'); if (k === 'circle') return s('<circle cx="12" cy="12" r="8"/>'); if (k === 'square') return s('<rect x="4.5" y="4.5" width="15" height="15"/>');
    return s(`<path d="M${Array.from({ length: this.sides }, (_, i) => { const a = -Math.PI / 2 + Math.PI * 2 * i / this.sides; return (12 + 8.5 * Math.cos(a)).toFixed(1) + ' ' + (12 + 8.5 * Math.sin(a)).toFixed(1); }).join('L')}z"/>`);
  },
  sync() {
    const b = $('btnAids'); if (!b) return; b.innerHTML = this.icon(this.kind) + '<i class="fly"></i>'; b.classList.toggle('on', this.on); b.setAttribute('aria-pressed', this.on);
    for (const r of document.querySelectorAll('#aidPop [data-aid]')) { r.classList.toggle('on', r.dataset.aid === this.kind); r.querySelector('span').innerHTML = this.icon(r.dataset.aid); }
    $('aidLess').disabled = this.sides <= 3; $('aidMore').disabled = this.sides >= 8;
  },
  bind() {
    const b = $('btnAids'), pop = $('aidPop'); let T = 0, long = false;
    const open = () => { this.sync(); const r = Look.beside(pop, b, 8); pop.classList.remove('hidden'); pop.style.top = Math.max(8, r.bottom - pop.offsetHeight) + 'px'; };
    b.onpointerdown = () => { long = false; clearTimeout(T); T = setTimeout(() => { long = true; open(); }, 500); }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => clearTimeout(T); b.oncontextmenu = e => e.preventDefault();
    b.onclick = () => { if (long) { long = false; return; } if (!this.used) { this.toggle(); open(); return; } pop.classList.add('hidden'); this.toggle(); };
    for (const r of pop.querySelectorAll('[data-aid]')) r.onclick = () => this.pick(r.dataset.aid);
    $('aidLess').onclick = () => this.setSides(this.sides - 1); $('aidMore').onclick = () => this.setSides(this.sides + 1);
    document.addEventListener('pointerdown', e => { if (!pop.contains(e.target) && !b.contains(e.target)) pop.classList.add('hidden'); }, true); this.sync();
  },
};
overlayFns.push(ctx => Aids.draw(ctx));
Aids.bind();
