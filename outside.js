'use strict';





const Outside = {
  MAX: 2048, cache: new WeakMap(),

  crop(b, W, H) {
    if (!b || !(b.x1 > b.x0 && b.y1 > b.y0) || b.x0 >= -.5 && b.y0 >= -.5 && b.x1 <= W + .5 && b.y1 <= H + .5) return null;
    const c = { x0: Math.floor(Math.max(b.x0, -W)) - 1, y0: Math.floor(Math.max(b.y0, -H)) - 1, x1: Math.ceil(Math.min(b.x1, 2 * W)) + 1, y1: Math.ceil(Math.min(b.y1, 2 * H)) + 1 };
    return c.x1 > c.x0 && c.y1 > c.y0 ? c : null;
  },
  quad: P => ({ x0: Math.min(...P.map(p => p.x)), y0: Math.min(...P.map(p => p.y)), x1: Math.max(...P.map(p => p.x)), y1: Math.max(...P.map(p => p.y)) }),
  sheet(b) { const k = Math.min(1, this.MAX / Math.max(b.x1 - b.x0, b.y1 - b.y0)), cv = mk(Math.max(1, Math.ceil((b.x1 - b.x0) * k)), Math.max(1, Math.ceil((b.y1 - b.y0) * k))); return { ...b, k, cv }; },

  still(L) {
    const key = L.text ? JSON.stringify(L.text) : L.vec, old = this.cache.get(L); if (old && old.key === key && old.w === doc.w && old.h === doc.h) return old.img;
    let img = null;
    if (L.text) {
      const b = textBoxOf(L), c = this.crop(this.quad([[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]].map(([x, y]) => textOut(b, { x, y }))), doc.w, doc.h);
      if (c) { img = this.sheet(c); const x = img.cv.getContext('2d'); paintText(L.text, x, new DOMMatrix([img.k, 0, 0, img.k, -c.x0 * img.k, -c.y0 * img.k])); if (L.text.colorA < 1) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.fillStyle = `rgba(0,0,0,${L.text.colorA})`; x.fillRect(0, 0, img.cv.width, img.cv.height); } }
    } else {
      const c = this.crop(this.vecBox(L.vec), doc.w, doc.h);
      if (c) { img = this.sheet(c); const k = img.k; VecBrush.paint(img.cv.getContext('2d'), L.vec, [k, 0, -c.x0 * k, 0, k, -c.y0 * k, 0, 0, 1]); }
    }
    this.cache.set(L, { key, w: doc.w, h: doc.h, img }); return img;
  },
  vecBox(list) { const o = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const s of list) { if (s.erase) continue; const b = VecBrush.bounds(s); o.x0 = Math.min(o.x0, b.x0); o.y0 = Math.min(o.y0, b.y0); o.x1 = Math.max(o.x1, b.x1); o.y1 = Math.max(o.y1, b.y1); } return o; },

  moving(f, p, M) {
    if (p._out) return p._out; const L = p.L || f.layer; if (!L || !L.mask || L.maskOn === false) return p._out = p.canvas;
    const c = mk(doc.w, doc.h), x = c.getContext('2d'); if (!M) return p._out = maskShows(L.mask) ? p.canvas : c;
    x.drawImage(p.canvas, 0, 0); x.globalCompositeOperation = M.show ? 'destination-out' : 'destination-in'; x.drawImage(M.canvas, 0, 0); return p._out = c;
  },
  warp(img, H, b, box) {
    const s = this.sheet(box), x = s.cv.getContext('2d'), N = 16, P = (u, v) => { const w = H[6] * u + H[7] * v + H[8]; return [((H[0] * u + H[1] * v + H[2]) / w - s.x0) * s.k, ((H[3] * u + H[4] * v + H[5]) / w - s.y0) * s.k]; };
    x.globalCompositeOperation = 'copy';
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x0 = b.x + b.w * i / N, x1 = b.x + b.w * (i + 1) / N, y0 = b.y + b.h * j / N, y1 = b.y + b.h * (j + 1) / N, q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], d = q.map(([a, c]) => P(a, c));
      warpTri(x, img, q[0], q[1], q[2], d[0], d[1], d[2]); warpTri(x, img, q[0], q[2], q[3], d[0], d[2], d[3]);
    }
    return s;
  },
  draw(ctx) {
    if (!doc) return; const f = floatState && !floatState.sel ? floatState : null, jobs = [];
    const box = f && this.crop(this.quad(floatCorners()), doc.w, doc.h);
    for (const L of doc.layers) {
      const g = groupOf(L); if (!L.visible || L.adjustment || g && g.visible === false) continue;
      const p = f && floatPart(L), a = (L.opacity ?? 1) * (g ? g.opacity ?? 1 : 1);
      if (p) { if (box) jobs.push({ a, p, img: this.moving(f, p, p.mate) }); continue; }
      if (settings.artPreview || L.clip || !(L.text || L.vec && L.vec.length) || L.mask && L.maskOn !== false && !maskShows(L.mask)) continue;
      const s = this.still(L); if (s) jobs.push({ a, s });
    }
    if (!jobs.length) return;
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, doc.w + 2e5, doc.h + 2e5); ctx.rect(0, 0, doc.w, doc.h); ctx.clip('evenodd'); ctx.globalCompositeOperation = 'source-over';
    const put = s => ctx.drawImage(s.cv, s.x0, s.y0, s.cv.width / s.k, s.cv.height / s.k);
    for (const { a, p, img, s } of jobs) {
      ctx.globalAlpha = a; if (s) { put(s); continue; }
      if (f.quad) { const H = floatH(); if (H) put(this.warp(img, H, f.bounds, box)); continue; }
      ctx.save(); ctx.transform(f.m.a, f.m.b, f.m.c, f.m.d, f.m.e, f.m.f); ctx.drawImage(img, 0, 0); ctx.restore();
    }
    ctx.restore();
  },
};
if (typeof module !== 'undefined') module.exports = { Outside }; else {
  overlayFns.unshift(ctx => Outside.draw(ctx));
  const e = $('optArt'); e.checked = !!settings.artPreview; e.onchange = () => { settings.artPreview = e.checked; saveSettings(); requestRender(); };
}
