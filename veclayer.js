




const VecLayer = {
  is: L => !!(L && L.vec && !L.isMask),
  fresh: L => !!(L && L.fresh && !L.vec && !L.adjustment && !L.text && !L.oil),
  render(L, list) { const x = L.ctx; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, doc.w, doc.h); VecBrush.paint(x, list); x.restore(); },

  note(L) {
    if (L.isMask) return null; const a = { vec: L.vec, fresh: L.fresh }, b = { vec: L._vec, fresh: false }; delete L._vec; if (!a.vec && !b.vec && !a.fresh) return null;
    if (a.vec && !b.vec) toast('픽셀 레이어로 바뀌었어요'); const put = s => { for (const k of ['vec', 'fresh']) if (s[k]) L[k] = s[k]; else delete L[k]; }; put(b); return { undo: () => put(a), redo: () => put(b) };
  },

  apply(L, add, label, list) {
    const all = { x: 0, y: 0, w: doc.w, h: doc.h }, before = L.ctx.getImageData(0, 0, doc.w, doc.h);
    if (list) this.render(L, list); else VecBrush.paint(L.ctx, add);
    L._vec = list || [...L.vec, ...add]; history.push(pixelEntry(L, all, before, L.ctx.getImageData(0, 0, doc.w, doc.h), label)); requestRender(); refreshLayerThumbs();
  },

  rings(mask, path) {
    if (mask._rings && mask._rings.path === path) return mask._rings.q; const b = contentBounds(mask); if (!b) return []; let c = mask, k = 1;
    if (path) { k = Math.max(1, Math.min(4, 2048 / Math.max(b.w, b.h))); c = mk(Math.ceil((b.w + 2) * k), Math.ceil((b.h + 2) * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(k, 0, 0, k, -(b.x - 1) * k, -(b.y - 1) * k); if (path.list) path.fill(x); else x.fill(path); }
    const x0 = path ? 0 : b.x, y0 = path ? 0 : b.y, w = path ? c.width : b.w, h = path ? c.height : b.h, d = c.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, w, h).data;
    const ox = path ? b.x - 1 : b.x, oy = path ? b.y - 1 : b.y, q = VecBrush.trace((x, y) => d[(y * w + x) * 4 + 3], w, h, .08 * Math.min(k, 2)).map(r => r.map((v, i) => Math.round((v / k + (i & 1 ? oy : ox)) * 1e3) / 1e3));
    mask._rings = { path, q }; return q;
  },
  selRings(sel = selection) { return sel ? this.rings(sel.mask, sel.path || null) : null; },

  softEdge(mask, R) {
    const b = contentBounds(mask), d = mask.getContext('2d', { willReadFrequently: true }).getImageData(b.x, b.y, b.w, b.h).data; let n = 0, l = 0; for (let i = 3; i < d.length; i += 4) if (d[i] && d[i] < 255) n++;
    for (const r of R) for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; l += Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); } return n > 3 * l + 16;
  },


  join(Ls, clip = false) {
    if (!Ls.some(this.is) || !Ls.every(L => (this.is(L) || this.fresh(L)) && !L.mask && !L.overlay && !!L.clip === clip)) return null;
    return Ls.filter(L => L.vec && L.visible && L.opacity > 0).flatMap((L, i) => { const q = VecBrush.fade(L.vec, L.opacity); return i ? [{ k: 'g', list: q }] : q; });
  },
  rect: () => [[0, 0, doc.w, 0, doc.w, doc.h, 0, doc.h]],
  H: m => m.length === 9 ? m : VecBrush.from6([m.a, m.b, m.c, m.d, m.e, m.f]),
  TOO_MANY: 4000,

  toPixels(L = activeLayer()) { if (!L.vec) return; const v = L.vec; delete L.vec; history.push({ label: '픽셀 레이어로 변환', undo: () => { L.vec = v; }, redo: () => { delete L.vec; } }); refreshAll(); },
};




const VecView = {
  cache: new Map(), list: [], MAX: 3, HI: 4, hi: false,

  all() {
    if (!doc || viewScale(viewM) * SX <= 1.05) return []; const out = [];
    for (let i = doc.layers.length - 1; i >= 0 && out.length < this.HI; i--) { const L = doc.layers[i], g = groupOf(L); if (VecLayer.is(L) && L.vec.length && L.visible && L.opacity > 0 && !(g && g.visible === false) && !L._preview && !floatPart(L)) out.unshift(L); }
    return out;
  },
  pick() {
    if (!doc || viewScale(viewM) * SX <= 1.05 || paperOf() || maskRed()) return []; const out = [];
    for (let i = doc.layers.length - 1; i >= 0 && out.length < this.MAX; i--) { const L = doc.layers[i]; if (!L.visible || !(L.opacity > 0)) continue; if (!VecLayer.is(L) || L.clip || L.mask || L.adjustment || L._preview || groupOf(L) || overlayOf(L) || (L.blend && L.blend !== 'source-over') || floatPart(L)) break; out.unshift(L); }
    return out;
  },
  sync(gpu = false) {
    let P = this.pick(); this.hi = false; if (gpu) { const H = this.all(); if (H.some(L => !P.includes(L))) { P = H; this.hi = true; } }
    const V = P.length ? [viewM.a, viewM.b, viewM.c, viewM.d, viewM.e, viewM.f, view.width, view.height].join() : '', now = performance.now(); if (!P.length) { for (const L of [...this.cache.keys()]) this.drop(L); return this.list = []; }
    if (V !== this.V) { this.V = V; this.at = now; }
    if (now - this.at < 140 && !P.every(L => this.cache.get(L)?.V === V)) { clearTimeout(this.timer); this.timer = setTimeout(() => requestRender(), 150); return this.list = []; }
    for (const L of [...this.cache.keys()]) if (!P.includes(L)) this.drop(L); for (const L of P) this.build(L, V); return this.list = P;
  },
  drop(L) { const c = this.cache.get(L); if (c && typeof GPUView !== 'undefined') GPUView.forget(c.cv); this.cache.delete(L); },
  build(L, V) {
    let c = this.cache.get(L); if (c && c.V === V && c.vec === L.vec) return; if (c) this.touch(c.cv); if (!c || c.cv.width !== view.width || c.cv.height !== view.height) this.drop(L), this.cache.set(L, c = { cv: mk(view.width, view.height), vec: null });
    const x = c.cv.getContext('2d'), more = c.V === V && c.vec && c.vec.length <= L.vec.length && c.vec.every((s, i) => s === L.vec[i]), m = viewM; if (!more) x.clearRect(0, 0, view.width, view.height);
    VecBrush.paint(x, more ? L.vec.slice(c.vec.length) : L.vec, [m.a * SX, m.c * SX, m.e * SX, m.b * SY, m.d * SY, m.f * SY, 0, 0, 1]); c.V = V; c.vec = L.vec;
  },

  live(x, st) {
    const out = st.out, V = st.V; if (!out || !out.length || out.length > 4) return false; const m = viewM, H = [m.a * SX, m.c * SX, m.e * SX, m.b * SY, m.d * SY, m.f * SY, 0, 0, 1], w = view.width, h = view.height, ratio = st.vec.ratio, n = out[0].p.length / 5, part = (s, a, b) => ({ ...s, p: s.p.slice(a * 5, (b + 1) * 5) });
    let q = st.hi; if (!q || q.V !== V || q.view !== this.V) q = st.hi = { V, view: this.V, done: 0, O: [], I: [] }; const ink = s => s.erase ? '#000' : s.color, fill = (y, s, k) => y.fill(VecBrush.pathOf(s, k, VecBrush.mul(H, s.m)));
    if (V.fixed > q.done + 12) { out.forEach((s, k) => { const p = part(s, q.done, V.fixed - 1), O = q.O[k] ||= mk(w, h).getContext('2d'); O.fillStyle = ink(s); fill(O, p, 1); if (ratio) { const I = q.I[k] ||= mk(w, h).getContext('2d'); I.fillStyle = s.inner || '#000'; fill(I, p, 1 - ratio); } }); q.done = V.fixed - 1; }
    x.setTransform(1, 0, 0, 1, 0, 0); if (st.clip) x.clip(VecBrush.ringsPath(st.clip, H), 'evenodd'); const op = st.mode === 'erase' ? 'destination-out' : 'source-over';
    out.forEach((s, k) => {
      const own = ratio || s.a != null, t = part(s, q.done, n - 1), y = own ? (this.pad && this.pad.canvas.width === w && this.pad.canvas.height === h ? this.pad : this.pad = mk(w, h).getContext('2d')) : x; y.globalCompositeOperation = own ? 'source-over' : op; if (own) y.clearRect(0, 0, w, h);
      if (q.O[k]) y.drawImage(q.O[k].canvas, 0, 0); y.fillStyle = ink(s); fill(y, t, 1); if (!own) return;
      VecTool.hollow(y, s, ratio && (z => { if (q.I[k]) z.drawImage(q.I[k].canvas, 0, 0); z.fillStyle = s.inner || '#000'; fill(z, t, 1 - ratio); }), w, h);
      x.globalCompositeOperation = op; x.globalAlpha = 1; x.drawImage(y.canvas, 0, 0);
    });
    return true;
  },
  touch(c, r) { if (typeof GPUView !== 'undefined') GPUView.touch(c, r); },

  source(L) {
    if (!this.hi || !this.list.includes(L)) return null; const c = this.cache.get(L).cv, st = stroke, r = st && st.vec && st.layer === L ? strokeRect(st) : null; this.touch(c, { x0: 0, y0: 0, x1: 0, y1: 0 }); if (!r || !(r.w > 0 && r.h > 0)) return c;
    let t = this.wet; if (!t || t.cv.width !== view.width || t.cv.height !== view.height) { if (t) GPUView.forget(t.cv); t = this.wet = { cv: mk(view.width, view.height) }; this.touch(t.cv); }
    if (t.st === st && t.out === st.out && t.V === this.V) return t.cv; const all = t.st !== st || t.V !== this.V, f = all ? null : st.fresh; if (!all && !f) return t.cv; Object.assign(t, { st, out: st.out, V: this.V });
    let R = { x0: 0, y0: 0, x1: view.width, y1: view.height }; if (f) { const m = viewM, X = [], Y = []; for (const [x, y] of [[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1]]) { X.push((m.a * x + m.c * y + m.e) * SX); Y.push((m.b * x + m.d * y + m.f) * SY); } R = { x0: Math.max(0, Math.floor(Math.min(...X)) - 2), y0: Math.max(0, Math.floor(Math.min(...Y)) - 2), x1: Math.min(view.width, Math.ceil(Math.max(...X)) + 2), y1: Math.min(view.height, Math.ceil(Math.max(...Y)) + 2) }; }
    if (R.x1 <= R.x0 || R.y1 <= R.y0) return t.cv; const x = t.cv.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.beginPath(); x.rect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0); x.clip(); x.clearRect(0, 0, view.width, view.height); x.drawImage(c, 0, 0);
    x.save(); setViewT(x); x.beginPath(); x.rect(0, 0, doc.w, doc.h); x.clip(); if (!this.live(x, st)) applyStrokeTo(x, st, r); x.restore(); x.restore(); this.touch(t.cv, R); return t.cv;
  },
  low() { return this.list.length && !this.hi ? doc.layers.indexOf(this.list[0]) : doc.layers.length; },
  draw(ctx) {
    if (!this.list.length || this.hi) return; const page = x => { setViewT(x); x.beginPath(); x.rect(0, 0, doc.w, doc.h); x.clip(); };
    ctx.save(); page(ctx); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const L of this.list) {
      let c = this.cache.get(L).cv; const st = stroke, r = st && st.vec && st.layer === L ? strokeRect(st) : null;
      if (r && r.w > 0 && r.h > 0) { if (!this.tmp || this.tmp.width !== view.width || this.tmp.height !== view.height) this.tmp = mk(view.width, view.height); const x = this.tmp.getContext('2d'); x.clearRect(0, 0, view.width, view.height); x.drawImage(c, 0, 0); x.save(); page(x); if (!this.live(x, st)) applyStrokeTo(x, st, r); x.restore(); c = this.tmp; }
      ctx.globalAlpha = L.opacity; ctx.drawImage(c, 0, 0);
    }
    ctx.restore();
  },
};
const VecTool = {
  CATS: ['기본', '지터', '만화', '윤곽선'], cache: new Map(),

  key(t = tool) { return t === 'eraser' && doc && doc.layers.length && VecLayer.is(activeLayer()) && !(activeLayer().mask && doc.maskEdit) ? 'vecEraser' : t; },
  on: () => ['vector', 'vecEraser'].includes(VecTool.key()),
  brush(id) {
    if (typeof id !== 'string' || !id.startsWith('vec:')) return null; const k = id.slice(4), s = VecBrush.SPECS[k] || VecBrush.SPECS.basicRound;
    if (!this.cache.has(k)) this.cache.set(k, { id, vec: k, name: s.name, size: s.size, sizeMax: 500, spacing: .1, hard: 1, flow: 1, stream: s.smoothing }); return this.cache.get(k);
  },

  ink: () => ({ a: settings.vecA ?? 1, inner: settings.vecInner || settings.vecInnerLast || '#ffffff', ia: settings.vecInnerA ?? (settings.vecInner ? 1 : 0) }),

  hollow(y, s, put, w, h) {
    if (put) { y.globalCompositeOperation = 'destination-out'; put(y); }
    if (s.a != null && !s.erase) { y.globalCompositeOperation = 'destination-in'; y.fillStyle = `rgba(0,0,0,${s.a})`; y.fillRect(0, 0, w, h); }
    if (!put || !s.inner || s.erase) return; y.globalCompositeOperation = 'destination-over'; if (s.ia == null) return put(y);
    const c = this.well; if (!c || c.canvas.width < w || c.canvas.height < h) this.well = mk(Math.max(w, c?.canvas.width || 0), Math.max(h, c?.canvas.height || 0)).getContext('2d'); const z = this.well; z.clearRect(0, 0, w, h); put(z); y.globalAlpha = s.ia; y.drawImage(z.canvas, 0, 0, w, h, 0, 0, w, h); y.globalAlpha = 1;
  },
  setKey: (b, k = VecTool.key()) => k + '|' + (b.saved ? b.id : b.vec),
  opts(b = brushById(T().brushId)) { return { ...VecBrush.SPECS[b.vec], ...b.vecOpt, ...(settings.vecSet?.[this.setKey(b)] || {}) }; },
  setOpt(k, v) { const b = brushById(T().brushId), i = this.setKey(b); settings.vecSet = { ...settings.vecSet, [i]: { ...(settings.vecSet?.[i] || {}), [k]: v } }; saveSettings(); },
  reset() { const b = brushById(T().brushId), s = { ...settings.vecSet }; delete s[this.setKey(b)]; settings.vecSet = s; if (settings.brushMem) delete settings.brushMem[memKey(b)]; applyBrushDefaults(b); saveSettings(); syncSliders(); this.panels(); },


  before() {
    const L = activeLayer(), vec = tool === 'vector', g = Groups.on(); if (g && tool === 'eraser') { toast('그룹에서 지울 수 없음'); return false; }
   if (!g) {
    if (L.mask && doc.maskEdit) { if (vec) toast('마스크를 편집하는 동안에는 쓸 수 없는 도구예요'); return vec ? false : null; } if (tool === 'smudge') { if (!VecLayer.is(L)) return null; toast('벡터 레이어에 스머지를 적용할 수 없습니다.'); return false; }
    if (this.on() && VecLayer.is(L)) return true; if (tool === 'eraser' || (!vec && !VecLayer.is(L))) return null;
    if (vec && L.adjustment) { toast('픽셀 레이어나 조정 레이어의 마스크를 선택하세요'); return false; } if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) return false; if (!L.visible) { toast('숨겨진 레이어에는 그릴 수 없어요'); return false; }
   }
    const P = Groups.place(); liveBake(); const empty = l => VecLayer.fresh(l) && !contentBounds(l.canvas), use = l => l && !l.locked && l.visible && (l.gid || null) === P.gid && (empty(l) || (vec ? VecLayer.is(l) : !l.vec && !l.adjustment && !l.text)), up = doc.layers[P.at], a = { list: doc.layers.slice(), i: doc.active, g };
    let N; if (!g && vec && empty(L)) N = L; else if (use(up)) N = up; else {
      if (doc.layers.length >= maxLayers()) { toast(`이 캔버스 크기에서는 레이어 ${maxLayers()}개까지 가능합니다`); return false; } N = newLayer(); N.gid = P.gid; N.clip = P.clip; doc.layers.splice(P.at, 0, N);
    }
    const made = !a.list.includes(N), turn = vec && !N.vec, fresh = N.fresh; if (turn) { N.vec = []; delete N.fresh; } doc.active = doc.layers.indexOf(N); Groups.sel = null; const b = { list: doc.layers.slice(), i: doc.active, g: null }, put = (s, v) => { doc.layers = s.list.slice(); doc.active = s.i; Groups.sel = s.g; if (turn) { if (v) { N.vec = []; delete N.fresh; } else { delete N.vec; if (fresh) N.fresh = true; } } };
    history.push({ label: made ? '레이어 추가' : '레이어 선택', join: true, undo: () => put(a, false), redo: () => put(b, true) }); refreshAll(); return vec || null;
  },

  unjoin() { const e = history.undo.at(-1); if (!e || !e.join) return; history.undo.pop(); e.undo(); updateUndoButtons(); refreshAll(); },

  begin(pid, ptype, pt, p, tilt, time) {
    const L = activeLayer(); if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) return; if (!L.visible) { toast('숨겨진 레이어에는 그릴 수 없어요'); return; } liveBake();
    if (tool === 'vector' && TouchKey.second) { stroke = { pid, ptype, vec: {}, trim: true, mode: 'trim', layer: null, target: L, raw: [pt], startTime: performance.now(), bbox: { x0: 0, y0: 0, x1: 0, y1: 0 } }; TouchKey.say(); requestRender(); return; }
    let sel = selection ? selection.mask : null, clip = sel ? VecLayer.selRings() : null; if (PaintInside.on) { const r = PaintInside.clip(pt); if (r === false) return; if (r && r !== sel) { sel = r; clip = VecLayer.rings(r, null); } }
    const cfg = T(), b = brushById(cfg.brushId), o = { ...this.opts(b), size: cfg.size }, now = time ?? strokeClock(), erase = tool === 'eraser' || TouchKey.wipe, p0 = ptype === 'pen' ? atelierPenP(p) : .5;
    stroke = { pid, ptype, mode: erase ? 'erase' : 'paint', brush: b, size: o.size, opacity: 1, flow: 1, layer: L, sel, sym: settings.symmetry === 'off' ? null : settings.symmetry, vec: o, vmax: 2.2, clip, seed: atelierSeed.keep ?? 1 + (Math.random() * 2147483000 | 0),
      bbox: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, dirty: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, lx: pt.x, ly: pt.y, sx: pt.x, sy: pt.y, sp: p0, raw: [pt], pSum: p, pN: 1, shape: null, stillT: null, anchor: null, startTime: performance.now(), dist: 0, dabs: [],
      slop: { d: 0, x: pt.x, y: pt.y, t: now }, sAlt: tilt?.alt ?? null, az: tilt?.azF ?? null, v: .05, at: { x: pt.x, y: pt.y, tilt } };
    wctx.globalCompositeOperation = 'copy'; wctx.globalAlpha = 1; wctx.drawImage(L.canvas, 0, 0); wctx.globalCompositeOperation = 'source-over';
    if (ProcGen.activeGeometry(o.tipGeometry) || o.sharedTip || o.sharedTex) {
      const src = BrushShelf.canvas(o.sharedTip);
      const tip = ProcGen.fitTip(ProcGen.activeGeometry(o.tipGeometry),src,o.tipFit) || src, grain = BrushShelf.canvas(o.sharedTex);
      if (tip || grain) {
        const tile = mk(64,64), x = tile.getContext('2d');
        if (tip) x.drawImage(tip,0,0,64,64);
        else x.fillRect(0,0,64,64);
        if (grain) { x.globalCompositeOperation = 'destination-in'; x.drawImage(grain,0,0,64,64); }
        stroke.tile = { alpha:btoa(String.fromCharCode(...BrushIO.canvasToMask(tile).a)), size:Math.max(4,o.size) };
      }
    }
    stroke.V = this.fresh(stroke); startClock(stroke, pt, time); requestRender();
  },
  fresh: st => new VecBrush.Stroke(st.vec, viewScale(viewM), st.seed),


  move(st, pt, p, tilt, t) {
    if (st.trim) { const q = st.raw.at(-1); if (q.x !== pt.x || q.y !== pt.y) st.raw.push(pt); requestRender(); return; }
    const now = t ?? strokeClock(), pen = st.ptype === 'pen', prev = st.raw.at(-1); if (prev.x === pt.x && prev.y === pt.y) return; if (st.inT != null && now - st.inT <= 1 && !st.aid) return;
    if (pen) this.roam(st, pt, now);
    if (st.slop) { const s = st.slop; s.d += Math.hypot(pt.x - s.x, pt.y - s.y) * viewScale(viewM); s.x = pt.x; s.y = pt.y; if (!st.aid && !(pen ? s.d > 6 || now - s.t > 200 : s.d >= 10)) return; st.slop = null; if (pen) { st.sp = atelierPenP(p); st.pT = now; st.sAlt = tilt?.alt ?? null; st.az = tilt?.azF ?? null; } this.feed(st, st.at, s.t); }
    else if (pen) { const d = Math.min(1, Math.max(0, now - (st.pT ?? now)) / 300), e = this.follow(st, pt, d); st.pT = now; st.sp += (atelierPenP(p) - st.sp) * e; if (tilt?.alt != null) st.sAlt = st.sAlt == null ? tilt.alt : st.sAlt + (tilt.alt - st.sAlt) * (d / (d + .4)); }
    const v = atelierVelP(st, pt, now); if (v != null) st.v = v; st.inT = now; st.raw.push(pt); st.pSum += p; st.pN++; st.az = tilt?.azF ?? null; this.feed(st, pt, now); st.stale = true; requestRender();
  },


  follow(st, pt, d) {
    const o = st.vec, q = st.raw.at(-1); if (!(o.infP > .4)) return 1;
    if (st.far && o.taperMode) d = Math.min(1, Math.hypot(pt.x - q.x, pt.y - q.y) * viewScale(viewM) * .00125 / (st.size * .005995203836930456));
    return d / (d + .4);
  },

  roam(st, pt, now) {
    if (st.far || !st.vec.taperMode) return; const k = viewScale(viewM), W = st.win ||= [{ x: st.raw[0].x * k, y: st.raw[0].y * k, t: st.slop?.t ?? now }]; W.push({ x: pt.x * k, y: pt.y * k, t: now }); while (now - W[0].t > 300) W.shift();
    st.far = overCircle(W, 3);
  },
  feed(st, q, t) { const pen = st.ptype === 'pen', a = [q.x, q.y, pen ? st.sp : st.v, pen ? st.v : -1, st.sAlt ?? 90, st.az ?? null, t]; if (st.aid) st.V.fix(...a); else st.V.add(...a); },
  shape(st, pts, closed) {
    const s = st.ptype === 'pen' ? atelierPenP(st.pSum / st.pN) : st.v, q = closed ? [...pts, pts[0]] : pts, t0 = performance.now(), dt = (t0 - st.startTime) / q.length; st.V = this.fresh(st); st.slop = null;
    q.forEach((a, i) => st.V.fix(a.x, a.y, s, st.ptype === 'pen' ? st.v : -1, st.sAlt ?? 90, st.az ?? null, i * dt)); if (q.length === 2) st.V.P.splice(1, 0, { ...st.V.P[0], x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2, t: dt / 2 }); st.stale = true;
  },
  shapes(st, p = st.V.poses()) {
    const o = st.vec, col = settings.color, ink = this.ink(), one = { k: 's', p, ...(st.tile ? {tile:st.tile} : {}), round: o.round, ...(o.tilt ? { turn: true, ang: o.angle * Math.PI / 180 } : {}), color: col, ...(o.ratio ? { ratio: o.ratio, ...(st.mode !== 'erase' && ink.ia > 0 ? { inner: ink.inner, ...(ink.ia < 1 ? { ia: ink.ia } : {}) } : {}) } : {}), ...(st.mode === 'erase' ? { erase: true } : ink.a < 1 ? { a: ink.a } : {}) }; if (!p.length) return [];
    const mats = [null]; if (st.sym) { const a = mirrorPoints(st.sym, 0, 0, 0), u = mirrorPoints(st.sym, 1, 0, 0), v = mirrorPoints(st.sym, 0, 1, 0); a.forEach((q, i) => mats.push([u[i].x - q.x, v[i].x - q.x, q.x, u[i].y - q.y, v[i].y - q.y, q.y, 0, 0, 1])); }
    return mats.map(m => m ? { ...one, m } : one);
  },

  flush(st = stroke) {
    if (!st || !st.vec || st.trim || !st.stale) return; st.stale = false; const V = st.V, p = V.poses(), n = p.length / 5; if (!n) return; st.out = this.shapes(st, p);
    if (st.owner !== V) { st.owner = V; st.done = 0; st.O = []; st.I = []; }
    const ratio = st.vec.ratio, each = (ratio || st.out[0].a != null) && st.out.length <= 4, slot = k => each ? k : 0, ink = (s, k) => k ? s.inner || '#000' : s.erase ? '#000' : s.color, part = (s, a, b) => ({ ...s, p: s.p.slice(a * 5, (b + 1) * 5) }), base = () => { const c = mk(doc.w, doc.h); return c.getContext('2d'); };
    const B = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, add = (B, b, k = 0) => { B.x0 = Math.min(B.x0, b.x0 - k); B.y0 = Math.min(B.y0, b.y0 - k); B.x1 = Math.max(B.x1, b.x1 + k); B.y1 = Math.max(B.y1, b.y1 + k); };
    if (V.fixed > st.done + 12) { const a = st.done, b = V.fixed - 1; st.out.forEach((s, k) => { const q = part(s, a, b); add(B, VecBrush.bounds(q), 1); add(st.bbox, VecBrush.bounds(q), 1); const O = st.O[slot(k)] ||= base(); O.fillStyle = s.tile ? VecBrush.tileFill(O,s) : ink(s); O.fill(VecBrush.pathOf(q, 1, s.m)); if (ratio) { const I = st.I[slot(k)] ||= base(); I.fillStyle = ink(s, 1); I.fill(VecBrush.pathOf(q, 1 - ratio, s.m)); } }); st.done = b; }
    const T = st.out.map(s => part(s, st.done, n - 1));
    const now = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const s of T) add(now, VecBrush.bounds(s), 1); add(B, now); if (st.prev) add(B, st.prev); st.prev = now; add(st.bbox, now); add(st.dirty, B); st.fresh = B;
    const x0 = clamp(Math.floor(B.x0), 0, doc.w), y0 = clamp(Math.floor(B.y0), 0, doc.h), w = clamp(Math.ceil(B.x1), 0, doc.w) - x0, h = clamp(Math.ceil(B.y1), 0, doc.h) - y0; if (w <= 0 || h <= 0) return;
    if (!st.tmp || st.tmp.width < w || st.tmp.height < h) st.tmp = mk(Math.max(w, st.tmp?.width || 0), Math.max(h, st.tmp?.height || 0)); const x = st.tmp.getContext('2d'), M = m => VecBrush.mul([1, 0, -x0, 0, 1, -y0, 0, 0, 1], m || null), from = c => c && x.drawImage(c.canvas, x0, y0, w, h, 0, 0, w, h);
    sctx.clearRect(x0, y0, w, h);

    for (const [k, G] of (each ? T.map(s => [s]) : [T]).entries()) {
      x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); from(st.O[k]); for (const s of G) { x.fillStyle = s.tile ? VecBrush.tileFill(x,s,-x0,-y0) : ink(s); x.fill(VecBrush.pathOf(s, 1, M(s.m))); }
      if (ratio || G[0].a != null) this.hollow(x, G[0], ratio && (z => { if (st.I[k]) z.drawImage(st.I[k].canvas, x0, y0, w, h, 0, 0, w, h); for (const s of G) { z.fillStyle = ink(s, 1); z.fill(VecBrush.pathOf(s, 1 - ratio, M(s.m))); } }), w, h);
      sctx.drawImage(st.tmp, 0, 0, w, h, x0, y0, w, h);
    }
  },

  trim(st) {
    stroke = null; const L = st.target, list = st.raw.length > 1 && L.vec ? VecTrim.run(L.vec, st.raw, doc, .75 / viewScale(viewM)) : null; TouchKey.say(); if (list) VecLayer.apply(L, null, '세그먼트 트리밍', list); else { this.unjoin(); requestRender(); }
  },
  drawTrim(ctx, scale) { const st = stroke; if (!st || !st.trim || st.raw.length < 2) return; ctx.save(); ctx.strokeStyle = 'rgb(51,255,255)'; ctx.lineWidth = 1.5 / scale; ctx.lineJoin = ctx.lineCap = 'round'; ctx.beginPath(); st.raw.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.restore(); },
  end(st) {
    if (st.trim) return this.trim(st);
    if (!st.shape) { if (st.slop) { const { x, y } = st.slop; st.slop = null; st.V.dot = true; st.v = 0; this.feed(st, { x, y }, 0); } st.V.end(); } st.stale = true; this.flush(st); const r = strokeRect(st), L = st.layer; stroke = null; sctx.clearRect(0, 0, doc.w, doc.h);
    if (!st.out || !st.out.length || r.w <= 0 || r.h <= 0) { requestRender(); return; }
    const add = st.clip ? [{ k: 'g', list: st.out.map(s => ({ ...s, erase: undefined })), clip: st.clip, ...(st.mode === 'erase' ? { erase: true } : {}) }] : st.out, before = L.ctx.getImageData(r.x, r.y, r.w, r.h);
    VecBrush.paint(L.ctx, add); L._vec = [...L.vec, ...add]; history.push(pixelEntry(L, r, before, L.ctx.getImageData(r.x, r.y, r.w, r.h), '')); if (st.mode === 'paint') pushRecent(settings.color); requestRender(); refreshLayerThumbs();
  },


  preview(b, c = mk(260, 80)) {
    const o = { ...VecBrush.SPECS[b.vec], ...b.vecOpt }, x = c.getContext('2d'), k = Math.min(1, 26 / o.size); o.size *= k; const S = new VecBrush.Stroke({ ...o, smoothing: 0 }, 1, 7);
    for (let i = 0; i <= 60; i++) { const t = i / 60; S.fix(16 + t * 228, 40 + Math.sin(t * Math.PI * 2) * 20, .15 + .7 * Math.sin(t * Math.PI), .5, 40, 0, t * 500); } x.clearRect(0, 0, 260, 80); VecBrush.paint(x, [{ k: 's', p: S.poses(), round: o.round, turn: !!o.tilt, ang: o.angle * Math.PI / 180, ratio: o.ratio, color: '#fff' }]); return c;
  },
  card(b, cur) { const it = document.createElement('div'); it.className = 'brush-item' + (b.id === cur ? ' sel' : ''); it.appendChild(this.preview(b)); const n = document.createElement('div'); n.textContent = typeof brushName === 'function' ? brushName(b) : b.name; const s = document.createElement('small'); s.textContent = ` ${b.size}px`; n.appendChild(s); it.appendChild(n);
    if (typeof brushMenu === 'function') { const k = document.createElement('span'), x = document.createElement('button'); k.className = 'bk'; x.textContent = '⋯'; x.title = '브러시 관리'; x.onclick = e => { e.stopPropagation(); brushMenu(b, it); }; k.append(x); it.append(k); } return it; },
  pick(b) { rememberBrush(); T().brushId = b.id; applyBrushDefaults(b); syncSliders(); saveSettings(); this.panels(); },
  panels() {
    const on = this.on(), P = $('panelBrush'), Q = $('panelBrushSet'); P.classList.toggle('vec', on); Q.classList.toggle('vec', on); if (!on) return false;
    const box = $('vecList'), er = this.key() === 'vecEraser', cur = T().brushId, every = Object.keys(VecBrush.SPECS).map(k => this.brush('vec:' + k)).filter(b => !er || VecBrush.SPECS[b.vec].cat < 3), all = every.filter(b => !brushHidden(b)), mineL = typeof BrushLib !== 'undefined' ? BrushLib.cats(this.key()) : [], hid = [...every, ...BRUSHES.filter(b => b.saved && b.vec && BrushLib.shows(b))].filter(brushHidden); if (typeof this.cat === 'string' && this.cat !== 'hide' && !mineL.some(c => c[0] === this.cat) || this.cat === 'hide' && !hid.length) this.cat = null; box.innerHTML = ''; $('brushPanelTitle').textContent = er ? '벡터 지우개' : '벡터 브러시';
    const row = (t, f, cls = 'cat-row', n) => { const e = document.createElement('button'); e.className = cls; if (n == null) e.textContent = t; else { e.innerHTML = '<span></span><span class="n"></span><span>›</span>'; e.children[0].textContent = t; e.children[1].textContent = n; } e.onclick = f; box.appendChild(e); }, lab = document.createElement('div'); lab.className = 'lbl'; lab.textContent = '선택됨'; box.append(lab, this.card(brushById(cur), null));
    const add = L => { for (const b of L) { const it = this.card(b, cur); it.onclick = () => this.pick(b); box.appendChild(it); } };
    const extra = () => { for (const [k, n, c] of mineL) row(n, () => { this.cat = k; this.panels(); P.scrollTop = 0; }, 'cat-row', c); if (hid.length) row('숨긴 브러시', () => { this.cat = 'hide'; this.panels(); P.scrollTop = 0; }, 'cat-row', hid.length); };
    if (typeof this.cat === 'string') { row('← ' + (this.cat === 'hide' ? '숨긴 브러시' : mineL.find(c => c[0] === this.cat)[1]), () => { this.cat = null; this.panels(); }, 'cat-back'); add(this.cat === 'hide' ? hid : BrushLib.inLib(this.cat.slice(4), this.key())); if (this.cat === 'lib:my' && !BrushLib.inLib('my', this.key()).length) row('현재 도구에 저장된 브러시가 없습니다. 현재 브러시 저장…', () => BrushLib.dialog(brushById(cur), false, 'my')); }
    else if (er) { extra(); add(all); } else if (this.cat == null) { extra(); this.CATS.forEach((t, i) => row(t, () => { this.cat = i; this.panels(); P.scrollTop = 0; }, 'cat-row', all.filter(b => VecBrush.SPECS[b.vec].cat === i).length)); }
    else { row('← ' + this.CATS[this.cat], () => { this.cat = null; this.panels(); }, 'cat-back'); add(all.filter(b => VecBrush.SPECS[b.vec].cat === this.cat)); }
    this.settings(); return true;
  },
  settings() {
    const box = $('vecSet'), o = this.opts(), expanded = box.querySelector('details')?.open; box.innerHTML = ''; const upd = () => { syncSliders(); };
    const sl = (t, k, a, b, get, set, un = '%', st = 1) => { const l = document.createElement('label'), i = document.createElement('input'); l.append(t + ' ', i); Object.assign(i, { type: 'range', min: a, max: b, step: st }); box.appendChild(l); i.value = get(o[k]); rangeValue(i, v => Math.round(v) + un); i.oninput = () => { this.setOpt(k, set(+i.value)); upd(); }; };
    const ck = (t, k) => { const l = document.createElement('label'), i = document.createElement('input'); l.className = 'chk'; i.type = 'checkbox'; i.checked = !!o[k]; l.append(i, t); box.appendChild(l); i.onchange = () => { this.setOpt(k, i.checked ? (k === 'tilt' ? 4 : ['ratio', 'jitter'].includes(k) ? VecBrush.SPECS[brushById(T().brushId).vec][k] || { ratio: .5, jitter: .8 }[k] : 1) : 0); this.settings(); upd(); }; }, pc = v => Math.round(v * 100), un = v => v / 100;
    const geometry = document.createElement('div');
    const fold = document.createElement('details');
    fold.className='menu-fold'; fold.innerHTML='<summary>커스텀 도형</summary>';
    fold.open=!!expanded;
    fold.append(geometry); box.append(fold);
    const edge = document.createElement('div');
    box.insertBefore(edge,fold);
    ProcGen.geometryPicker(geometry,o.tipGeometry,key => { this.setOpt('tipGeometry',key); this.settings(); },edge,
      ()=>({tip:BrushShelf.canvas(o.sharedTip)||ProcGen.geometry('circle'),fit:o.tipFit}));
    if (o.tipGeometry && o.tipGeometry.key !== 'original' && o.sharedTip) {
      const fit = document.createElement('label');
      ProcGen.fitPicker(fit,o.tipFit,value => this.setOpt('tipFit',value));
      fold.append(fit);
    }
    for (const [kind,label,key] of [['tip','모양','sharedTip'],['tex','질감','sharedTex']]) {
      const row = document.createElement('label'), sel = document.createElement('select');
      sel.add(new Option('브러시 기본',''));
      BrushShelf.options(sel,kind);
      sel.value = o[key] || '';
      sel.onchange = () => { this.setOpt(key,sel.value); if (kind === 'tip') this.setOpt('tipGeometry',ProcGen.switchTip(o.tipGeometry)); this.settings(); upd(); };
      row.append(label,sel); box.append(row);
      if (typeof BrushIcons !== 'undefined') {
        sel.vectorBrush=brushById(T().brushId);
        sel.chooseMaterial=async src=>{
          const c=await BrushShelf.librarySource(src,kind);
          if (!c) throw Error('missing material');
          const id=await BrushShelf.save(kind,c,brushName(src));
          if (!sel.isConnected) return;
          this.setOpt(key,id);
          if (kind==='tip') this.setOpt('tipGeometry',ProcGen.switchTip(o.tipGeometry));
          this.settings(); upd();
        };
        BrushIcons.buildPicker(sel,kind,label);
      }
    }
    sl('원형율', 'round', 5, 100, pc, un); sl('각도', 'angle', 0, 180, v => v, v => v, '°');
    const m = document.createElement('label'), s = document.createElement('select'); m.append('테이퍼 모드 ', s); s.add(new Option('길이', 0)); s.add(new Option('속도', 1)); s.value = o.taperMode; s.onchange = () => this.setOpt('taperMode', +s.value); box.appendChild(m);
    sl('시작 테이퍼', 'taper0', 0, 100, pc, un); sl('끝 테이퍼', 'taper1', 0, 100, pc, un);
    ck('압력 다이내믹', 'useP'); if (o.useP) sl('크기', 'infP', -100, 100, pc, un); ck('속도 다이내믹', 'useV'); if (o.useV) sl('크기', 'infV', -100, 100, pc, un);
    const h = document.createElement('h4'); h.textContent = '모양 및 윤곽선'; box.appendChild(h); ck('지터', 'jitter'); if (o.jitter) { sl('크기 지터', 'jitter', 0, 100, pc, v => v / 100 || 1e-6); sl('지터 거리', 'jitDist', 1, 100, v => v * 10, v => v / 10); } ck('윤곽선', 'ratio');
    if (o.ratio) { sl('윤곽선 두께', 'ratio', 5, 95, pc, un); }
    ck('틸트 및 방위각', 'tilt'); const r = document.createElement('button'); r.textContent = '브러시 재설정 (원본값으로)'; r.onclick = () => this.reset(); box.appendChild(r);
  },
};
if (typeof module !== 'undefined') module.exports = { VecLayer, VecTool, VecView };
