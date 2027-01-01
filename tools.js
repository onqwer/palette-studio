'use strict';











const opts = { selShape: 'rect', selMode: 'add', selSides: 3, selSize: 80, selAA: true, selHide: false, tol: 32, fillAll: false, gradKind: 'linear', gradTo: 'clear' };
Object.assign(opts, store.load('toolopts', {}));
if (opts.tolV !== 2) { opts.tol = opts.dropTol = 32; opts.tolV = 2; }
opts.selHide = false;
if (opts.selMode === 'new') opts.selMode = 'add';
const saveOpts = () => store.save('toolopts', opts);


function optsBar(items) {
  const bar = $('toolOpts'); bar.innerHTML = '';
  for (const it of items) {
    if (it === '|') { const s = document.createElement('span'); s.className = 'sep'; bar.appendChild(s); continue; }
    if (it.range) {
      const l = document.createElement('label'); l.textContent = it.label;
      const r = document.createElement('input'); r.type = 'range'; Object.assign(r, it.range); r.value = it.value();
      r.oninput = () => it.set(parseFloat(r.value)); l.appendChild(r); bar.appendChild(l); rangeValue(r);
      if (it.num) {
        const o = r.nextElementSibling, show = v => { r.value = v; o.textContent = String(v); };
        o.classList.add('tap'); show(it.value());
        o.onclick = e => { e.preventDefault(); const v = parseFloat(prompt(`${it.label} (${it.num[0]} ~ ${it.num[1]})`, o.textContent)); if (Number.isFinite(v)) { const c = clamp(v, ...it.num); it.set(c); show(c); } };
      }
      continue;
    }
    const b = document.createElement('button'); b.textContent = it.label;
    if (it.on && it.on()) b.classList.add('on');
    b.onclick = () => { it.act(); if (it.on) refreshBar(); };
    bar.appendChild(b);
  }
  bar.classList.remove('hidden');
}
let refreshBar = () => {};




const SEL_PERIOD = 11.838, SEL_SPEED = 10;
const SelView = (() => {
  let cv = null, shape = null, tmp = null, key = '', running = false, last = 0; const hard = new WeakMap(), pats = {};
  const size = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); } return c.getContext('2d'); };
  function binary(m) {
    let b = hard.get(m); if (b) return b;
    b = mk(m.width, m.height); const img = m.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, m.width, m.height), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 128 ? 255 : 0;
    b.getContext('2d').putImageData(img, 0, 0); hard.set(m, b); return b;
  }
  function source(ants) {
    if (!floatState || !floatState.sel) return ants ? binary(selection.mask) : selection.mask;
    tmp = tmp || mk(1, 1); drawFloatTo(size(tmp, doc.w, doc.h)); return tmp;
  }
  function pattern(ctx, ants) {
    const k = ants ? 'a' : 'o'; if (pats[k]) return pats[k];
    const N = 64, t = mk(N, N), x = t.getContext('2d'), img = x.createImageData(N, N);
    for (let j = 0; j < N * N; j++) { const on = (j % N + (j / N | 0)) % N < N / 2, v = ants ? (on ? 0 : 255) : (on ? 128 : 255); img.data.set([v, v, v, ants ? 255 : 102], j * 4); }
    x.putImageData(img, 0, 0); return pats[k] = ctx.createPattern(t, 'repeat');
  }
  const active = () => !!(selection && doc && !selectionHidden() && !(floatState && !floatState.sel));
  function build(ants) {
    const m = viewM, f = floatState && floatState.sel ? floatState : null;
    const q = [view.width, view.height, ants, m.a, m.b, m.c, m.d, m.e, m.f, f ? [f.m.a, f.m.b, f.m.c, f.m.d, f.m.e, f.m.f, f.quad ? f.quad.map(p => p.x + ',' + p.y) : ''].join() : ''].join();
    if (q === key && shape.of === selection) return; key = q;
    shape = shape || mk(1, 1); shape.of = selection;
    const x = size(shape, view.width, view.height), src = source(ants), draw = (dx, dy) => { x.setTransform(m.a * SX, m.b * SY, m.c * SX, m.d * SY, m.e * SX + dx, m.f * SY + dy); x.drawImage(src, 0, 0); };
    x.imageSmoothingEnabled = !ants || !!f; draw(0, 0);
    if (ants) { const r = Math.max(1, Math.round(SX)), o = Math.max(1, Math.round(r * .7)); for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [o, o], [-o, o], [o, -o], [-o, -o]]) draw(a, b); x.globalCompositeOperation = 'destination-out'; draw(0, 0); x.globalCompositeOperation = 'source-over'; }
  }
  function paint(now) {
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'selView'; view.after(cv); }
    const ants = opts.selView !== 'overlay', x = size(cv, view.width, view.height), p = pattern(x, ants), s = SEL_PERIOD * SX / 64, shift = SEL_SPEED * now / 1000 % SEL_PERIOD * SX;
    build(ants); p.setTransform(new DOMMatrix([s, 0, 0, s, -shift, 0]));
    x.fillStyle = p; x.fillRect(0, 0, cv.width, cv.height); x.globalCompositeOperation = ants ? 'destination-in' : 'destination-out'; x.drawImage(shape, 0, 0);
  }
  function tick(now) {
    if (!active()) { running = false; if (cv) cv.width = cv.height = 0; if (shape) shape.width = shape.height = 0; if (tmp) tmp.width = tmp.height = 0; key = ''; return; }
    if (now - last >= 32 && !stroke) { last = now; paint(now); }
    requestAnimationFrame(tick);
  }
  return { sync() { if (!active()) return; if (running) { if (!stroke) paint(last = performance.now()); return; } running = true; requestAnimationFrame(tick); } };
})();
function maskIsEmpty(mask) {
  const s = 64, c = mk(s, s), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(mask, 0, 0, s, s);
  const d = x.getImageData(0, 0, s, s).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return false;

  const big = mask.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, doc.w, doc.h).data;
  for (let i = 3; i < big.length; i += 16) if (big[i] > 0) return false;
  return true;
}
let lastSelection = null;
function loadLastSelection() {
  const L = lastSelection; if (!L || L.w !== doc.w || L.h !== doc.h) return toast('불러올 선택이 없어요'); setSelection({ mask: L.mask, path: null }, '마지막 선택');
}
function setSelection(next, label) {
  const prev = selection; if (opts.selHide) { opts.selHide = false; if (tool === 'select') setTimeout(refreshBar); }
  selection = next; if (prev && !next) lastSelection = { mask: prev.mask, w: doc.w, h: doc.h };
  history.push({ label: label || '선택', undo: () => { selection = prev; }, redo: () => { selection = next; } });
  requestRender();
}

function applySelectionMask(newMask, path, op = opts.selMode) {
  let mask = newMask, keepPath = path || null;
  if (op === 'sub' && !selection) return;
  if (selection) {
    mask = mk(doc.w, doc.h); const x = mask.getContext('2d');
    x.drawImage(selection.mask, 0, 0);
    x.globalCompositeOperation = op === 'add' ? 'source-over' : 'destination-out';
    x.drawImage(newMask, 0, 0);
    keepPath = null;
    if (selection.path && path && op === 'add') { keepPath = new Path2D(selection.path); keepPath.addPath(path); }
  }
  if (maskIsEmpty(mask)) { if (selection) setSelection(null, '선택 해제'); return; }
  setSelection({ mask, path: keepPath });
}
function selectAll() {
  const m = mk(doc.w, doc.h), x = m.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h);
  const p = new Path2D(); p.rect(0, 0, doc.w, doc.h);
  setSelection({ mask: m, path: p }, '전체 선택');
}
function invertSelection() {
  if (!selection) return selectAll();
  const m = mk(doc.w, doc.h), x = m.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(selection.mask, 0, 0);
  if (maskIsEmpty(m)) return setSelection(null, '선택 해제');
  setSelection({ mask: m, path: null }, '선택 반전');
}
const deselect = () => { if (selection) setSelection(null, '선택 해제'); };

function featherSelection() {
  if (!selection) return toast('선택 영역이 없어요');
  const r = Math.max(1, Math.round(opts.feather || 12));
  const c = mk(doc.w, doc.h), x = c.getContext('2d', { willReadFrequently: true });
  if (canFilter) { x.filter = `blur(${r}px)`; x.drawImage(selection.mask, 0, 0); x.filter = 'none'; }
  else {
    const rr = Math.min(r, 30); if (rr < r) toast('이 기기에서는 페더를 30px 까지만 줄 수 있어요');
    x.drawImage(selection.mask, 0, 0); const img = x.getImageData(0, 0, doc.w, doc.h); boxBlurPremul(img, rr); x.putImageData(img, 0, 0);
  }
  setSelection({ mask: c, path: selection.path }, `선택 페더 ${r}px`);
}


function layerPixelOp(L, label, fn) {
  if (layerLocked()) return;
  if (nonPixel(activeLayer())) return activeLayer().text ? undefined : toast('픽셀 레이어를 선택하세요');
  liveBake(); const before = L.ctx.getImageData(0, 0, doc.w, doc.h); fn(L);
  const a = L.ctx.getImageData(0, 0, doc.w, doc.h);
  history.push(pixelEntry(L, { x: 0, y: 0, w: doc.w, h: doc.h }, before, a, label)); refreshAll();
}
function clearSelected() {
  const L = activeLayer();
  layerPixelOp(L, '지우기', L => {
    if (L.vec) L._vec = selection ? [...L.vec, { k: 'r', q: VecLayer.selRings(), erase: true }] : [];
    L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-out';
    if (selection) L.ctx.drawImage(selection.mask, 0, 0); else L.ctx.fillRect(0, 0, doc.w, doc.h);
    L.ctx.restore();
  });
}
const inkO = L => { const a = inkAlpha(L); return a < 1 ? { o: a } : {}; };
function fillSelected() {
  const L = activeLayer();
  layerPixelOp(L, '채우기', L => {
    if (L.vec) L._vec = [...L.vec, { k: 'r', q: selection ? VecLayer.selRings() : VecLayer.rect(), color: settings.color, ...inkO(L) }];
    const t = mk(doc.w, doc.h), x = t.getContext('2d');
    x.fillStyle = settings.color; x.fillRect(0, 0, doc.w, doc.h);
    if (selection) { x.globalCompositeOperation = 'destination-in'; x.drawImage(selection.mask, 0, 0); }
    L.ctx.save(); L.ctx.globalAlpha = inkAlpha(L); L.ctx.globalCompositeOperation = L.alphaLock ? 'source-atop' : 'source-over'; L.ctx.drawImage(t, 0, 0); L.ctx.restore();
  });
}
function selectionToLayer(cut) {
  if (cut && layerLocked()) return;
  if (nonPixel(activeLayer())) return activeLayer().text ? undefined : toast('픽셀 레이어를 선택하세요');
  if (!selection) return toast('먼저 영역을 선택하세요');
  if (doc.layers.length >= maxLayers()) return toast('레이어 한도 도달');
  liveBake(); const S = activeLayer();
  const before = cut ? S.ctx.getImageData(0, 0, doc.w, doc.h) : null;
  const beforeList = doc.layers.slice(), beforeActive = doc.active;
  const L = newLayer(S.name + (cut ? ' 잘라냄' : ' 복사')); L.unsure = true; L.gid = S.gid || null;
  L.ctx.drawImage(S.canvas, 0, 0);
  L.ctx.globalCompositeOperation = 'destination-in'; L.ctx.drawImage(selection.mask, 0, 0); L.ctx.globalCompositeOperation = 'source-over';
  if (cut) { S.ctx.save(); S.ctx.globalCompositeOperation = 'destination-out'; S.ctx.drawImage(selection.mask, 0, 0); S.ctx.restore(); }
  const after = cut ? S.ctx.getImageData(0, 0, doc.w, doc.h) : null, v0 = S.vec, sr = v0 && VecLayer.selRings(), v1 = v0 && cut ? [...v0, { k: 'r', q: sr, erase: true }] : v0;
  L.fresh = false; if (v0) { L.vec = [VecBrush.cut(v0, sr)]; S.vec = v1; }
  doc.layers.splice(doc.active + 1, 0, L); doc.active++;
  const afterList = doc.layers.slice(), afterActive = doc.active;
  history.push({ label: cut ? '잘라서 새 레이어' : '복사해서 새 레이어', bytes: cut ? before.data.length * 2 : 0,
    undo: () => { if (v0) S.vec = v0; if (cut) S.ctx.putImageData(before, 0, 0); doc.layers = beforeList.slice(); doc.active = beforeActive; },
    redo: () => { if (v0) S.vec = v1; if (cut) S.ctx.putImageData(after, 0, 0); doc.layers = afterList.slice(); doc.active = afterActive; } });
  refreshAll();
}



const fillLinear = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c > .04045 ? ((c + .055) / 1.055) ** 2.4 : c / 12.92; });
function fillLab(r, g, b) {
  const R = fillLinear[r], G = fillLinear[g], B = fillLinear[b];
  const l = Math.cbrt(.4122214615 * R + .5363325477 * G + .0514459945 * B), m = Math.cbrt(.2119034976 * R + .6806995273 * G + .1073969603 * B), s = Math.cbrt(.0883024633 * R + .2817188501 * G + .6299787164 * B);
  const L = .2104542554 * l + .793617785 * m - .0040720403 * s;
  if (r === g && g === b) return [L, 0, 0];
  return [L, 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function fillMatcher(r0, g0, b0, a0, tol, alphaOnly) {
  const T = tol / 255, S = fillLab(r0, g0, b0), cut = d => (d = Math.abs(d)) < 1 / 512 ? 0 : d;
  if (alphaOnly) return (r, g, b, a) => Math.abs(a - a0) / 255 <= T;
  const test = (r, g, b, a) => {
    if (r === r0 && g === g0 && b === b0 && a === a0) return true;
    if (!a0 && a) return a / 255 < T;
    if (a0 && !a) return false;
    const C = fillLab(r, g, b);
    return Math.min(1, cut(S[0] - C[0]) + Math.hypot(cut(S[1] - C[1]), cut(S[2] - C[2]))) <= T;
  };

  const N = 65535, keys = new Uint32Array(N + 1), val = new Uint8Array(N + 1);
  return (r, g, b, a) => {
    const k = (r | g << 8 | b << 16 | a << 24) >>> 0, h = Math.imul(k, 0x9e3779b1) >>> 16 & N;
    if (val[h] && keys[h] === k) return val[h] === 2;
    const ok = test(r, g, b, a); keys[h] = k; val[h] = ok ? 2 : 1; return ok;
  };
}

function floodMask(px, sx, sy, tol, contiguous, alphaOnly, sel) {
  const W = doc.w, H = doc.h, out = new Uint8Array(W * H);
  sx = Math.floor(sx); sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null;
  const i0 = (sy * W + sx) * 4, r0 = px[i0], g0 = px[i0 + 1], b0 = px[i0 + 2], a0 = px[i0 + 3];
  const same = fillMatcher(r0, g0, b0, a0, tol, alphaOnly), near = i => { const j = i * 4; return (!sel || sel[j + 3] > 0) && same(px[j], px[j + 1], px[j + 2], px[j + 3]); };
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  const mark = i => { out[i] = 1; const x = i % W, y = (i - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  if (!near(sy * W + sx)) return null;
  if (!contiguous) { for (let i = 0; i < W * H; i++) if (near(i)) mark(i); }
  else {
    const stack = [sx, sy];
    while (stack.length) {
      const y = stack.pop(), x = stack.pop();
      let l = x; while (l >= 0 && !out[y * W + l] && near(y * W + l)) l--;
      l++;
      let upOpen = false, dnOpen = false;
      for (let xx = l; xx < W; xx++) {
        const i = y * W + xx;
        if (out[i] || !near(i)) break;
        mark(i);
        if (y > 0) { const u = i - W; if (!out[u] && near(u)) { if (!upOpen) { stack.push(xx, y - 1); upOpen = true; } } else upOpen = false; }
        if (y < H - 1) { const d = i + W; if (!out[d] && near(d)) { if (!dnOpen) { stack.push(xx, y + 1); dnOpen = true; } } else dnOpen = false; }
      }
    }
  }
  if (x1 < x0) return null;
  return { mask: out, x0, y0, x1, y1 };
}

const sourceIsMask = all => !all && !!(doc.layers.find(l => l.ref) || activeLayer()).isMask;
function sourcePixels(all) {
  if (all) { const c = composite(); return c.getContext('2d').getImageData(0, 0, doc.w, doc.h).data; }

  const R = doc.layers.find(l => l.ref);
  return (R || activeLayer()).ctx.getImageData(0, 0, doc.w, doc.h).data;
}

function maskCanvas(fm, grow) {
  const c = mk(doc.w, doc.h), x = c.getContext('2d');
  const bw = fm.x1 - fm.x0 + 1, bh = fm.y1 - fm.y0 + 1, img = x.createImageData(bw, bh);
  for (let y = 0; y < bh; y++) for (let xx = 0; xx < bw; xx++) {
    if (fm.mask[(y + fm.y0) * doc.w + xx + fm.x0]) { const j = (y * bw + xx) * 4; img.data[j] = img.data[j + 1] = img.data[j + 2] = img.data[j + 3] = 255; }
  }
  x.putImageData(img, fm.x0, fm.y0);
  if (grow) {
    const g = mk(doc.w, doc.h), gx = g.getContext('2d');
    for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) gx.drawImage(c, dx, dy);
    return g;
  }
  return c;
}




const PaintInside = {
  on: false, area: null, both: null,
  get margin() { return settings.insideMargin ?? 32; }, get clearOnly() { return !!settings.insideClear; },
  reset() { this.area = this.both = null; },
  set(v, quiet) { this.on = v; this.reset(); if (typeof syncInsideUI === 'function') syncInsideUI(); if (!quiet) toast(v ? '내부 페인트 켜짐' : '내부 페인트 꺼짐'); },

  clip(pt) {
    const X = Math.floor(pt.x), Y = Math.floor(pt.y), R = doc.layers.find(l => l.ref) || activeLayer(), inside = X >= 0 && Y >= 0 && X < doc.w && Y < doc.h;
    let A = this.area;
    if (!(A && inside && A.src === R.canvas && A.w === doc.w && A.h === doc.h && A.mask[Y * doc.w + X])) {
      liveBake(); const px = R.ctx.getImageData(0, 0, doc.w, doc.h).data; let any = false; for (let i = 3; i < px.length; i += 4) if (px[i]) { any = true; break; }
      if (!any) { this.set(false, true); return null; }
      if (!inside) { toast('이 영역 내부를 페인팅할 수 없음'); return false; }
      if (this.clearOnly && px[(Y * doc.w + X) * 4 + 3]) { toast('투명한 영역 내부에만 페인트'); return false; }
      const fm = floodMask(px, X, Y, this.margin, true, false); if (!fm) { toast('이 영역 내부를 페인팅할 수 없음'); return false; }
      A = this.area = { src: R.canvas, w: doc.w, h: doc.h, mask: fm.mask, canvas: maskCanvas(fm, 0) }; this.both = null;
    }
    if (!selection) return A.canvas;
    if (!this.both || this.both.sel !== selection.mask) { const c = mk(doc.w, doc.h), x = c.getContext('2d'); x.drawImage(A.canvas, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(selection.mask, 0, 0); this.both = { sel: selection.mask, canvas: c }; }
    return this.both.canvas;
  },
};


function fillSelPath(path) {
  const m = mk(doc.w, doc.h), x = m.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fill(path);
  if (!opts.selAA) {
    const img = x.getImageData(0, 0, doc.w, doc.h), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 128 ? 255 : 0;
    x.putImageData(img, 0, 0);
  }
  return m;
}

function alphaToSelection() {
  const L = activeLayer();
  if (nonPixel(L)) return L.text ? undefined : toast('픽셀 레이어를 선택하세요');
  const m = mk(doc.w, doc.h), x = m.getContext('2d'); x.drawImage(L.canvas, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h);
  if (maskIsEmpty(m) && !selection) return toast('레이어가 비어 있어요');
  applySelectionMask(m, null);
}

let selPoly = null;
function closePoly() {
  const P = selPoly; selPoly = null;
  if (!P || P.pts.length < 3) { requestRender(); return; }
  const path = new Path2D(); path.moveTo(P.pts[0].x, P.pts[0].y); for (const q of P.pts) path.lineTo(q.x, q.y); path.closePath();
  applySelectionMask(fillSelPath(path), path);
}
let selDrag = null;
extTools.select = {
  enter() { showSelectBar(); },
  leave() { $('toolOpts').classList.add('hidden'); selDrag = null; selPoly = null; },
  down(pt, sp, e) {
    if (opts.selShape === 'poly') {
      if (!selPoly) selPoly = { pts: [], cur: pt };
      const f = selPoly.pts[0], scale = Math.hypot(viewM.a, viewM.b);
      if (f && selPoly.pts.length >= 3 && Math.hypot(pt.x - f.x, pt.y - f.y) * scale < 14) { closePoly(); return; }
      selPoly.pts.push(pt); selPoly.cur = pt; requestRender(); return;
    }
    if (opts.selShape === 'wand') {
      const fm = floodMask(sourcePixels(opts.fillAll), pt.x, pt.y, opts.tol, opts.wandContig !== false, sourceIsMask(opts.fillAll));
      if (!fm) return;
      applySelectionMask(maskCanvas(fm, 0), null, TouchKey.flip(opts.selMode));
      return;
    }
    selDrag = { a: pt, b: pt, pts: [pt], sp }; if (opts.selShape === 'lasso') selDrag.soft = new VecBrush.Lasso(pt.x, pt.y, e.timeStamp / 1000, viewScale(viewM)); if (opts.selShape === 'brush') selDrag.dabs = [[pt.x, pt.y, selRadius(e)]];
  },
  move(pt, sp, e) {
    if (selPoly) { selPoly.cur = pt; if (selPoly.pts.length) selPoly.pts[selPoly.pts.length - 1] = pt; requestRender(); return; }
    if (!selDrag) return; selDrag.b = TouchKey.first && ['rect', 'ellipse', 'ngon'].includes(opts.selShape) ? evenBox(selDrag.a, pt) : pt; if (selDrag.soft) selDrag.pts.push(selDrag.soft.to(pt.x, pt.y, e.timeStamp / 1000));
    if (selDrag.dabs) for (const c of e && e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const s = spOf(c), q = toDoc(s.x, s.y); selDrag.dabs.push([q.x, q.y, selRadius(c)]); }
    requestRender();
  },
  up(pt, sp) {
    const d = selDrag; selDrag = null; if (!d) return; if (d.soft) d.pts.push(...d.soft.end());
    if (Math.hypot(sp.x - d.sp.x, sp.y - d.sp.y) < 6 && opts.selShape !== 'lasso' && !d.dabs) { requestRender(); return; }
    const path = selPath(d); if (!path) return;
    applySelectionMask(fillSelPath(path), path, opts.selShape === 'lasso' ? TouchKey.flip(opts.selMode) : opts.selMode);
  },
  cancel() { selDrag = null; selPoly = null; requestRender(); },
};

const evenBox = (a, b) => { const x = b.x - a.x, y = b.y - a.y, n = Math.min(Math.abs(x), Math.abs(y)); return { x: a.x + (x < 0 ? -n : n), y: a.y + (y < 0 ? -n : n) }; };
const selRadius = e => Math.max(.5, opts.selSize * (e && e.pointerType === 'pen' ? atelierPenP(pressureOf(e)) : 1));
function brushPath(D) {
  const p = new Path2D(); let [x0, y0, r0] = D[0]; const dot = (x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2); }; dot(x0, y0, r0);
  for (const [x, y, r] of D.slice(1)) {
    const d = Math.hypot(x - x0, y - y0); if (d < .01) { if (r > r0) dot(x, y, r); continue; }
    if (d > Math.abs(r - r0)) { const a = Math.atan2(y - y0, x - x0), b = Math.acos((r0 - r) / d), P = [[x0, y0, r0, a - b], [x, y, r, a - b], [x, y, r, a + b], [x0, y0, r0, a + b]].map(([u, v, k, t]) => [u + k * Math.cos(t), v + k * Math.sin(t)]); p.moveTo(...P[0]); for (const q of P.slice(1)) p.lineTo(...q); p.closePath(); }
    dot(x, y, r); [x0, y0, r0] = [x, y, r];
  }
  return p;
}
function selPath(d) {
  if (d.dabs) return brushPath(d.dabs);
  const p = new Path2D();
  if (opts.selShape === 'lasso') {
    if (d.pts.length < 3) return null;
    p.moveTo(d.pts[0].x, d.pts[0].y); for (const q of d.pts) p.lineTo(q.x, q.y); p.closePath(); return p;
  }
  const x = Math.min(d.a.x, d.b.x), y = Math.min(d.a.y, d.b.y), w = Math.abs(d.b.x - d.a.x), h = Math.abs(d.b.y - d.a.y);
  if (w < 1 || h < 1) return null;
  if (opts.selShape === 'ellipse') p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (opts.selShape === 'ngon') { const n = opts.selSides; for (let k = 0; k < n; k++) { const t = (k / n - .25) * Math.PI * 2; p[k ? 'lineTo' : 'moveTo'](x + w / 2 + Math.cos(t) * w / 2, y + h / 2 + Math.sin(t) * h / 2); } p.closePath(); }
  else p.rect(x, y, w, h);
  return p;
}
overlayFns.push((ctx, scale) => {
  if (!selPoly || !selPoly.pts.length) return;
  const P = selPoly.pts, p = new Path2D(); p.moveTo(P[0].x, P[0].y); for (const q of P) p.lineTo(q.x, q.y);
  ctx.lineWidth = 1.5 / scale; ctx.setLineDash([5 / scale, 5 / scale]); ctx.strokeStyle = '#000'; ctx.stroke(p); ctx.lineDashOffset = 5 / scale; ctx.strokeStyle = '#fff'; ctx.stroke(p);
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1 / scale;
  for (const [k, q] of P.entries()) { ctx.beginPath(); ctx.arc(q.x, q.y, (k ? 3 : 6) / scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
});
overlayFns.push((ctx, scale) => {
  if (!selDrag) return;
  const p = selPath(selDrag); if (!p) return;
  ctx.lineWidth = 1.5 / scale; ctx.setLineDash([5 / scale, 5 / scale]);
  ctx.strokeStyle = '#000'; ctx.stroke(p); ctx.lineDashOffset = 5 / scale; ctx.strokeStyle = '#fff'; ctx.stroke(p);
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
});
function showSelectBar() {
  const shape = (v, l) => ({ label: l, on: () => opts.selShape === v, act: () => { opts.selShape = v; selPoly = null; saveOpts(); requestRender(); } });
  const mode = (v, l) => ({ label: l, on: () => opts.selMode === v, act: () => { opts.selMode = v; saveOpts(); } });
  const items = [shape('rect', '▭ 사각형'), shape('ellipse', '◯ 타원'), shape('lasso', '〰 올가미'), shape('ngon', '⬠ 다각형'), shape('poly', '⌇ 꺾은선'), shape('brush', '🖌 페인트'), shape('wand', '✨ 지팡이'), '|',
    mode('add', '＋추가'), mode('sub', '－제거'), '|'];
  if (opts.selShape === 'ngon') items.push({ label: '변', range: { min: 3, max: 12, step: 1 }, value: () => opts.selSides, set: v => { opts.selSides = v; saveOpts(); } }, '|');
  if (opts.selShape === 'brush') items.push({ label: '크기', range: { min: 1, max: 500, step: 1 }, value: () => opts.selSize, set: v => { opts.selSize = v; saveOpts(); } }, '|');
  if (opts.selShape === 'wand') items.push({ label: '허용치', range: { min: 0, max: 255, step: 1 }, value: () => opts.tol, set: v => { opts.tol = v; saveOpts(); } },
    { label: '인접', on: () => opts.wandContig !== false, act: () => { opts.wandContig = opts.wandContig === false; saveOpts(); } }, { label: '모든 레이어', on: () => opts.fillAll, act: () => { opts.fillAll = !opts.fillAll; saveOpts(); } }, '|');
  if (opts.selShape === 'poly') items.push({ label: '다각형 닫기', act: closePoly }, '|');
  if (opts.selShape !== 'wand') items.push({ label: '앤티 앨리어스', on: () => opts.selAA, act: () => { opts.selAA = !opts.selAA; saveOpts(); } }, '|');
  items.push({ label: '전체', act: selectAll }, { label: '반전', act: invertSelection }, ...(opts.selHide ? [] : [{ label: '선택 변환', act: transformSelection }]), { label: '해제', act: deselect }, { label: '마지막 선택', act: loadLastSelection },
    { label: '숨기기', on: () => opts.selHide, act: () => { opts.selHide = !opts.selHide; saveOpts(); requestRender(); showSelectBar(); } },
    { label: '개미 행진', on: () => opts.selView !== 'overlay', act: () => { opts.selView = 'ants'; saveOpts(); requestRender(); } }, { label: '오버레이', on: () => opts.selView === 'overlay', act: () => { opts.selView = 'overlay'; saveOpts(); requestRender(); } }, { label: '알파 불러오기', act: alphaToSelection }, '|',
    { label: '페더', range: { min: 1, max: 100, step: 1 }, value: () => opts.feather || 12, set: v => { opts.feather = v; saveOpts(); } }, { label: '페더 적용', act: featherSelection }, '|',
    { label: '지우기', act: clearSelected }, { label: '채우기', act: fillSelected },
    { label: '복사', act: () => Clip.copy(false) }, { label: '잘라내기', act: () => Clip.copy(true) }, { label: '붙여넣기', act: () => Clip.paste() }, '|',
    { label: '복사→새 레이어', act: () => selectionToLayer(false) }, { label: '잘라내기→새 레이어', act: () => selectionToLayer(true) });
  optsBar(items);
  refreshBar = showSelectBar;
}


function contentBounds(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, W = c.width;
  let x0 = W, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) { const row = y * W * 4; for (let x = 0; x < W; x++) if (d[row + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function maskParts(m, sel) {
  const show = maskShows(m), c = mk(m.width, m.height), x = c.getContext('2d'), rest = mk(m.width, m.height), r = rest.getContext('2d');
  const white = k => { k.fillStyle = '#fff'; k.fillRect(0, 0, m.width, m.height); };
  if (show) { white(x); x.globalCompositeOperation = 'destination-out'; } x.drawImage(m, 0, 0);
  if (sel) {
    x.globalCompositeOperation = 'destination-in'; x.drawImage(sel, 0, 0); r.drawImage(m, 0, 0);
    r.globalCompositeOperation = show ? 'lighter' : 'destination-out'; r.drawImage(show ? c : sel, 0, 0);
  } else if (show) white(r);
  return { show, canvas: c, rest };
}
const mateOf = (L, sel) => ({ L, ...maskParts(L.mask, sel), before: L.mask.getContext('2d').getImageData(0, 0, doc.w, doc.h), key: '' });

const floatMates = () => floatState.parts ? floatState.parts.map(p => p.mate).filter(Boolean) : floatState.mate ? [floatState.mate] : [];
function syncMate(exact) { for (const M of floatMates()) syncMate1(M, exact); }
function syncMate1(M, exact) {
  const f = floatState, key = (exact ? 'x' : '') + f.m.toString() + JSON.stringify(f.quad || null); if (M.key === key) return; M.key = key;
  const x = M.L.mask.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'copy'; x.drawImage(M.rest, 0, 0);
  if (!exact || !f.quad) { x.globalCompositeOperation = M.show ? 'destination-out' : 'source-over'; drawFloatTo(x, exact, M.canvas); }
  else { const t = mk(doc.w, doc.h); drawFloatTo(t.getContext('2d', { willReadFrequently: true }), true, M.canvas); x.globalCompositeOperation = M.show ? 'destination-out' : 'source-over'; x.drawImage(t, 0, 0); }
  x.restore();
}
let moveReturnTool = 'brush';
function liftText(L, linked) {
  if (selection) { toast('이 레이어 유형에서 선택한 내용을 변환할 수 없음'); return false; }
  if (layerLocked('잠긴 레이어를 변환할 수 없음')) return false;
  if (!L.visible) { toast('숨겨진 레이어는 옮길 수 없어요'); return false; }
  const original = cpText(L.text), box = {...textBoxOf(L)};
  const pad = textGrips(box,1/Math.hypot(viewM.a,viewM.b)).pad;
  let delta = new DOMMatrix();
  xfMode = 'free';

  floatState = {layer:null, textLayer:L, original, box, hadSel:null,
    bounds:{x:0,y:-pad,w:box.w,h:box.h+2*pad}, mate:linked?mateOf(L,null):null,
    get m(){return delta;},
    set m(value){
      L.text = value.isIdentity ? cpText(original) : affineText(original,value);
      delta=value; rasterizeText(L);
    }};
  requestRender(); return true;
}
function commitTextFloat(f) {
  const L=f.textLayer, after=cpText(L.text), mask=f.mate;
  if (f.m.isIdentity) return cancelFloat();
  let entry;
  if (mask) {
    syncMate(true);
    const t=maskTarget(L);
    entry=pixelEntry(t,{x:0,y:0,w:doc.w,h:doc.h},mask.before,t.ctx.getImageData(0,0,doc.w,doc.h),'마스크 변형');
  }
  const restore=(text,action)=>{ L.text=cpText(text); rasterizeText(L); if(entry) entry[action](); };
  floatState=null;
  history.push({label:'글자 변형',bytes:entry?.bytes||0,undo:()=>restore(f.original,'undo'),redo:()=>restore(after,'redo')});
  refreshAll();
}
function liftFloat() {
  if (floatState) return true; liveBake();
  if (Groups.on()) {
    const Ls = doc.layers.filter(l => l.gid === Groups.on() && !l.adjustment);
    if (groupOf(activeLayer()).locked || Ls.some(l => l.locked)) { toast('잠긴 그룹을 변환할 수 없음'); return false; } if (groupOf(activeLayer()).visible === false) { toast('숨긴 그룹을 변환할 수 없음'); return false; }
    if (selection) { toast('그룹에서는 선택 영역만 변환할 수 없어요'); return false; } if (Ls.some(l => l.text)) { toast('텍스트 레이어는 래스터화한 뒤 그룹을 변환하세요'); return false; }
    const all = mk(doc.w, doc.h), ax = all.getContext('2d', { willReadFrequently: true }), parts = [];
    for (const l of Ls) {
      if (!contentBounds(l.canvas)) continue; const c = mk(doc.w, doc.h); c.getContext('2d').drawImage(l.canvas, 0, 0); ax.drawImage(c, 0, 0);
      parts.push({ L: l, canvas: c, before: l.ctx.getImageData(0, 0, doc.w, doc.h), mate: l.mask && l.maskLinked !== false ? mateOf(l, null) : null });
    }
    const bounds = contentBounds(all); if (!bounds) { toast('그룹이 비어 있어요'); return false; } for (const p of parts) p.L.ctx.clearRect(0, 0, doc.w, doc.h);
    floatState = { layer: null, parts, canvas: all, m: new DOMMatrix(), bounds, hadSel: null }; requestRender(); return true;
  }
  const L = activeLayer(), linked = !!L.mask && L.maskLinked !== false;
  if (L.mask && doc.maskEdit && (!linked || nonPixel(L))) {
    if (layerLocked('잠긴 레이어를 변환할 수 없음')) return false;
    const mate = mateOf(L, selection && selection.mask), bounds = contentBounds(mate.canvas); if (!bounds) { toast('마스크에 움직일 부분이 없어요'); return false; }
    floatState = { layer: null, canvas: mate.canvas, m: new DOMMatrix(), bounds, mate, hadSel: selection }; selection = null; requestRender(); return true;
  }
  if (L.text) return liftText(L, linked);
  if (nonPixel(L)) { if (!L.text) toast('픽셀 레이어를 선택하세요'); return false; }
  if (layerLocked('잠긴 레이어를 변환할 수 없음')) return false;
  if (!L.visible) { toast('숨겨진 레이어는 옮길 수 없어요'); return false; }
  const c = mk(doc.w, doc.h), x = c.getContext('2d');
  x.drawImage(L.canvas, 0, 0);
  if (selection) { x.globalCompositeOperation = 'destination-in'; x.drawImage(selection.mask, 0, 0); }
  const bounds = contentBounds(c);
  if (!bounds) { toast(selection ? '선택 영역에 그림이 없어요' : '레이어가 비어 있어요'); return false; }
  const before = L.ctx.getImageData(0, 0, doc.w, doc.h);
  L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-out';
  if (selection) L.ctx.drawImage(selection.mask, 0, 0); else L.ctx.clearRect(0, 0, doc.w, doc.h);
  L.ctx.restore();
  floatState = { layer: L, canvas: c, m: new DOMMatrix(), bounds, before, hadSel: selection, mate: linked ? mateOf(L, selection && selection.mask) : null };
  if (selection) selection = null;
  requestRender();
  return true;
}

function transformSelection() {
  if (!selection) return toast('선택 영역이 없어요'); if (floatState) return;
  const bounds = contentBounds(selection.mask); if (!bounds) return;
  floatState = { sel: true, layer: null, canvas: selection.mask, m: new DOMMatrix(), bounds, hadSel: selection }; selectTool('move');
}


function canvasResize(w, h) {
  if (floatState) commitFloat(); if (w === doc.w && h === doc.h) return false;
  Groups.sel = null;
  const W = doc.w, H = doc.h, R = docTransform('size', '캔버스 크기', { w, h, ax: .5, ay: .5, hold: true }), parts = []; if (!R) return false; doc.maskEdit = false;
  R.list.forEach((L, i) => {
    const s = R.was[i], m = s.mask && maskParts(s.mask, null), p = { L, canvas: L.adjustment ? mk(1, 1) : s.canvas };
    if (m) { if (m.show) { m.rest = mk(w, h); const x = m.rest.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); } else m.rest = mk(w, h); p.mate = { L, ...m, key: '' }; }
    if (!L.adjustment) L.ctx.clearRect(0, 0, w, h); parts.push(p);
  });
  const all = mk(W, H), [, , , , e, f] = R.g.m, m = new DOMMatrix().translate(e, f);
  floatState = { layer: null, parts, canvas: all, m, m0: m, bounds: { x: 0, y: 0, w: W, h: H }, hadSel: null, size: R }; xfMode = 'free';
  if (tool === 'move') showMoveBar(); else selectTool('move');
  if (W > w || H > h) fitView(Math.max(w, W), Math.max(h, H)); refreshAll(); return true;
}
function commitResize(f) {
  const R = f.size, same = f.m.toString() === f.m0.toString(); syncMate(true);
  f.parts.forEach((p, i) => {
    const L = p.L, s = R.was[i]; if (L.adjustment) return;
    if (s.vec) { const v = VecBrush.moved(s.vec, VecLayer.H(f.m), null); if (VecBrush.count(v) <= VecLayer.TOO_MANY) { L.vec = v; VecLayer.render(L, v); return; } delete L.vec; }
    if (s.text) { L.text = affineText(cpText(s.text), f.m); rasterizeText(L); return; }
    if (!same) delete L.oil; drawFloatTo(L.ctx, true, p.canvas);
  });
  floatState = null; history.push(R.entry(R.list.map(R.layerState))); fitView(); refreshAll();
}
function commitFloat() {
  const f = floatState; if (!f) return; if (f.size) return commitResize(f);
  if (f.textLayer) return commitTextFloat(f);
  if (f.sel && !(f.m.isIdentity && !f.quad)) {

    const H = f.quad ? floatH().map((v, i, a) => v / a[8]) : VecLayer.H(f.m), R = VecLayer.selRings(f.hadSel); let m, path = null;
    if (R.length && !VecLayer.softEdge(f.hadSel.mask, R)) { const q = R.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(...VecBrush.at(H, r[i], r[i + 1])); return o; }); path = VecBrush.ringsPath(q, null); m = fillSelPath(path); m._rings = { path, q }; }
    else { m = mk(doc.w, doc.h); drawFloatTo(m.getContext('2d', { willReadFrequently: true }), true); }
    floatState = null; setSelection(maskIsEmpty(m) ? null : { mask: m, path }, '선택 변환'); return;
  }

  if (f.m.isIdentity && !f.quad) { cancelFloat(); return; }
  if (f.parts) {
    const all = { x: 0, y: 0, w: doc.w, h: doc.h }, E = [], H = f.quad ? floatH().map((v, i, a) => v / a[8]) : VecLayer.H(f.m), now = l => l.ctx.getImageData(0, 0, doc.w, doc.h); syncMate(true);
    for (const p of f.parts) { const v = p.L.vec && VecBrush.moved(p.L.vec, H, null); if (v && VecBrush.count(v) <= VecLayer.TOO_MANY) { VecLayer.render(p.L, v); p.L._vec = v; } else drawFloatTo(p.L.ctx, true, p.canvas); }
    floatState = null; for (const p of f.parts) { E.push(pixelEntry(p.L, all, p.before, now(p.L), '변형')); if (p.mate) { const t = maskTarget(p.L); E.push(pixelEntry(t, all, p.mate.before, now(t), '변형')); } }
    history.push({ label: '그룹 변형', bytes: E.reduce((a, e) => a + e.bytes, 0), undo: () => E.forEach(e => e.undo()), redo: () => E.forEach(e => e.redo()) }); refreshAll(); return;
  }
  const L = f.layer, all = { x: 0, y: 0, w: doc.w, h: doc.h }, E = [];
  if (L && L.vec) {
    const list = VecBrush.moved(L.vec, f.quad ? floatH().map((v, i, a) => v / a[8]) : VecLayer.H(f.m), f.hadSel ? VecLayer.selRings(f.hadSel) : null);
    if (VecBrush.count(list) > VecLayer.TOO_MANY) drawFloatTo(L.ctx, true); else { VecLayer.render(L, list); L._vec = list; }
  } else if (L) drawFloatTo(L.ctx, true);
  if (f.mate) syncMate(true);
  floatState = null;
  if (L) E.push(pixelEntry(L, all, f.before, L.ctx.getImageData(0, 0, doc.w, doc.h), '변형'));
  if (f.mate) { const t = maskTarget(f.mate.L); E.push(pixelEntry(t, all, f.mate.before, t.ctx.getImageData(0, 0, doc.w, doc.h), '변형')); }
  const had = f.hadSel, left = selection; history.push(E.length === 1 && !had ? E[0] : { label: '변형', bytes: E.reduce((a, e) => a + e.bytes, 0), undo: () => { E.forEach(e => e.undo()); if (had) selection = had; }, redo: () => { E.forEach(e => e.redo()); if (had) selection = left; } });
  refreshAll();
}

function floatCuts() {
  const f = floatState; if (!f || f.sel || f.size || f.m.isIdentity && !f.quad) return false;
  if (f.parts ? f.parts.every(p => p.L.vec) : !f.layer || f.layer.vec) return false;
  const P = floatCorners(), x0 = Math.min(...P.map(p => p.x)), y0 = Math.min(...P.map(p => p.y)), x1 = Math.max(...P.map(p => p.x)), y1 = Math.max(...P.map(p => p.y));
  if (x0 > -.5 && y0 > -.5 && x1 < doc.w + .5 && y1 < doc.h + .5) return false; if (f.quad) return true;
  const k = Math.min(1, 512 / Math.max(x1 - x0, y1 - y0)), w = Math.max(1, Math.ceil((x1 - x0) * k)), h = Math.max(1, Math.ceil((y1 - y0) * k)), c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true }), B = new DOMMatrix().scale(k).translate(-x0, -y0);
  x.setTransform(B.multiply(f.m)); x.drawImage(f.canvas, 0, 0); x.setTransform(B); x.clearRect(0, 0, doc.w, doc.h);
  const d = x.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) return true; return false;
}

function finishFloat() {
  if (settings.noCutAsk || !floatCuts()) return selectTool(moveReturnTool); if ($('cutBox')) return;
  const el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, no = el('input', { type: 'checkbox' }), box = el('div', { id: 'cutBox', className: 'askbox' });
  box.append(el('div', { className: 'dlg' }, el('h3', { textContent: '그림이 잘려요' }), el('p', { textContent: '캔버스 바깥쪽 부분은 잘립니다.' }), el('label', { className: 'chk' }, no, ' 다시 표시 안 함'),
    el('div', { className: 'row-btns' }, el('button', { textContent: '취소', onclick: () => box.remove() }), el('button', { textContent: '계속', className: 'primary', onclick: () => { box.remove(); if (no.checked) { settings.noCutAsk = true; saveSettings(); } selectTool(moveReturnTool); } }))));
  document.body.append(box);
}
function cancelFloat() {
  const f = floatState; if (!f) return; if (f.size) { floatState = null; f.size.back(); refreshAll(); return; }
  if (f.textLayer) { f.textLayer.text = cpText(f.original); rasterizeText(f.textLayer); }
  floatState = null; for (const p of f.parts || []) { p.L.ctx.putImageData(p.before, 0, 0); if (p.mate) p.L.mask.getContext('2d').putImageData(p.mate.before, 0, 0); } if (f.layer) f.layer.ctx.putImageData(f.before, 0, 0); if (f.mate) f.mate.L.mask.getContext('2d').putImageData(f.mate.before, 0, 0); selection = f.hadSel; refreshAll();
}
function floatCorners() {
  if (floatState.quad) return floatState.quad.map(p => new DOMPoint(p.x, p.y));
  const b = floatState.bounds, m = floatState.m;
  return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => m.transformPoint(floatState.box ? textOut(floatState.box,{x,y}) : new DOMPoint(x,y)));
}
function floatCenter() {
  if (floatState.box) { const c=floatCorners(); return new DOMPoint((c[0].x+c[2].x)/2,(c[0].y+c[2].y)/2); }
  if (floatState.quad) { const q = floatState.quad; return new DOMPoint((q[0].x + q[1].x + q[2].x + q[3].x) / 4, (q[0].y + q[1].y + q[2].y + q[3].y) / 4); }
  const b = floatState.bounds; return floatState.m.transformPoint(new DOMPoint(b.x + b.w / 2, b.y + b.h / 2));
}


let xfMode = 'free';
const XF_SEL = '#1b9595';
function quadSign(q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(z) < 1e-6) return 0; const sg = Math.sign(z); if (sign && sg !== sign) return 0; sign = sg;
  }
  return sign;
}
const quadOK = (q, ref) => { const s = quadSign(q); return s !== 0 && s === quadSign(ref); };
const edgeMid = (q, k) => ({ x: (q[k].x + q[(k + 1) % 4].x) / 2, y: (q[k].y + q[(k + 1) % 4].y) / 2 });
function rotHandle(scale) {
  const c = floatCorners(), top = { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2 }, ctr = floatCenter();
  const dx = top.x - ctr.x, dy = top.y - ctr.y, len = Math.hypot(dx, dy) || 1;
  return { x: top.x + dx / len * 50 / scale, y: top.y + dy / len * 50 / scale, top };
}
let tDrag = null;
const quadMid = q => ({ x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 }), xfStep = () => TouchKey.first ? 15 : snapRot();

const snapRot = () => settings.snapRot ?? 45, snapGuide = () => settings.snapGuide !== false;
const snapDist = () => 10 / (Math.hypot(viewM.a, viewM.b) * (window.devicePixelRatio || 1));

function snapMove(c, dx, dy, w, h, lim) {
  const one = (v, line) => { const a = Math.min(...v), b = Math.max(...v); for (const x of [a, b, (a + b) / 2]) if (Math.abs(x - line) <= lim) return line - x; return null; };
  const sx = one(c.map(p => p.x + dx), w / 2), sy = one(c.map(p => p.y + dy), h / 2);
  return { x: dx + (sx || 0), y: dy + (sy || 0), gx: sx !== null, gy: sy !== null };
}

function snapScale(o, u, f, w, h, lim, mid = false) {
  const g = { f, gx: false, gy: false }, n = Math.hypot(u.x, u.y) || 1, cut = Math.sin(3 * Math.PI / 180);
  for (const t of mid ? [1] : [0.5, 1]) for (const [ax, line, key] of [['y', h / 2, 'gy'], ['x', w / 2, 'gx']]) {
    const v = u[ax] * f * t, p = o[ax] + v;
    if (Math.abs(p - line) > lim) continue;
    g[key] = true;
    if (Math.abs(p - line) <= 1e-5 || Math.abs(u[ax]) / n <= cut) return g;
    g.f = f * (line - o[ax]) / v;
  }
  return g;
}

function snapTurn(base, a, step) {
  const wrap = v => v - 360 * Math.round(v / 360); a = wrap(a); if (!step) return a;
  if (Math.abs(a) <= 2) return 0;
  const t = wrap(base + a); if (Math.abs(t) <= 2) return a - t;
  const k = Math.round(t / step) * step; return Math.abs(t - k) <= 2 ? a + k - t : a;
}


function perspDrag(d, dx, dy, scale) {
  const side = j => { const e = d.q0[d.i], o = d.q0[j], ex = e.x - o.x, ey = e.y - o.y, n = ex * ex + ey * ey || 1, t = (dx * ex + dy * ey) / n; return { j, x: ex * t, y: ey * t, len: Math.abs(t) * Math.sqrt(n) * scale }; };
  const a = side((d.i + 3) % 4), b = side((d.i + 1) % 4);
  if (!d.lock) { if (a.len > b.len + 50) d.lock = 'a'; else if (b.len > a.len + 50) d.lock = 'b'; }
  const v = d.lock ? (d.lock === 'a' ? a : b) : a.len > b.len ? a : b;
  return d.lock || v.len >= 10 ? v : null;
}
extTools.move = {
  enter() { if (liftFloat()) showMoveBar(); else selectToolLater(moveReturnTool); },
  leave() { commitFloat(); $('toolOpts').classList.add('hidden'); },
  down(pt) {
    if (!floatState && !liftFloat()) return;
    showMoveBar();
    const scale = Math.hypot(viewM.a, viewM.b), hit = 26 / scale;
    if (xfMode !== 'free') {
      if (!floatState.quad) floatState.quad = floatCorners().map(p => ({ x: p.x, y: p.y }));
      const q0 = floatState.quad.map(p => ({ ...p }));

      let best = hit;
      const near = (p, make) => { const n = Math.hypot(pt.x - p.x, pt.y - p.y); if (n < best) { best = n; tDrag = make; } };
      tDrag = null;
      for (let i = 0; i < 4; i++) near(q0[i], { kind: 'corner', i, q0, p0: pt });
      for (let k = 0; k < 4; k++) near(edgeMid(q0, k), { kind: 'edge', k, q0, p0: pt });
      if (tDrag) return;
      tDrag = { kind: 'qmove', q0, p0: pt }; return;
    }
    const rh = rotHandle(scale), ctr = floatCenter();
    const q0 = floatState.quad ? floatState.quad.map(p => ({ ...p })) : null;
    if (Math.hypot(pt.x - rh.x, pt.y - rh.y) < hit) { tDrag = { kind: 'rot', m0: floatState.m, q0, a0: Math.atan2(pt.y - ctr.y, pt.x - ctr.x), ctr }; return; }
    const c0 = floatCorners().map(p => ({ x: p.x, y: p.y })); let best = hit; tDrag = null;
    const near = (p, make) => { const n = Math.hypot(pt.x - p.x, pt.y - p.y); if (n < best) { best = n; tDrag = make; } };
    for (let i = 0; i < 4; i++) near(c0[i], { kind: 'scale', i, m0: floatState.m, q0, c0, p0: pt });
    for (let k = 0; k < 4; k++) near(edgeMid(c0, k), { kind: 'stretch', k, m0: floatState.m, q0, c0, p0: pt });
    if (!tDrag) tDrag = { kind: 'move', m0: floatState.m, q0, c0, p0: pt };
  },
  move(pt) {
    if (!tDrag || !floatState) return;
    const d = tDrag;
    if (d.kind === 'corner' || d.kind === 'edge' || d.kind === 'qmove') {
      const dx = pt.x - d.p0.x, dy = pt.y - d.p0.y, q = d.q0.map(p => ({ ...p })), mode = xfMode === 'distort' && TouchKey.first ? 'skew' : xfMode, twin = TouchKey.second && mode !== 'persp'; TouchKey.say();
      if (d.kind === 'qmove') for (const p of q) { p.x += dx; p.y += dy; }
      else if (d.kind === 'edge') {
        const a = d.k, b = (d.k + 1) % 4, ex = d.q0[b].x - d.q0[a].x, ey = d.q0[b].y - d.q0[a].y, n = Math.hypot(ex, ey) || 1, m = (dx * ex + dy * ey) / n, vs = Math.hypot(viewM.a, viewM.b), t = Math.abs(m) * vs < 10 ? 0 : m, far = Math.hypot(dx, dy) * vs >= 10;
        const X = mode === 'distort' ? far * dx : ex / n * t, Y = mode === 'distort' ? far * dy : ey / n * t; for (const i of [a, b]) { q[i].x += X; q[i].y += Y; if (twin) { q[(i + 2) % 4].x -= X; q[(i + 2) % 4].y -= Y; } }
      } else if (mode !== 'distort') {
        const v = perspDrag(d, dx, dy, Math.hypot(viewM.a, viewM.b));
        if (v) { q[d.i].x += v.x; q[d.i].y += v.y; if (mode === 'persp') { q[v.j].x -= v.x; q[v.j].y -= v.y; } else if (twin) { q[(d.i + 2) % 4].x -= v.x; q[(d.i + 2) % 4].y -= v.y; } }
      } else if (Math.hypot(dx, dy) * Math.hypot(viewM.a, viewM.b) >= 10) { q[d.i].x += dx; q[d.i].y += dy; if (twin) { q[(d.i + 2) % 4].x -= dx; q[(d.i + 2) % 4].y -= dy; } }
      if (quadOK(q, d.q0)) floatState.quad = q;
      requestRender(); return;
    }
    const dx = pt.x - d.p0?.x, dy = pt.y - d.p0?.y, lim = snapGuide() ? snapDist() : -1, about = (o, M) => new DOMMatrix().translate(o.x, o.y).multiply(M).translate(-o.x, -o.y).multiply(d.m0);
    TouchKey.say(); const mid = TouchKey.first;
    if (d.kind === 'move') { const [mx, my] = TouchKey.axisDoc(d.ax ||= {}, dx, dy), g = snapMove(d.c0, mx, my, doc.w, doc.h, lim); d.gx = g.gx; d.gy = g.gy; floatState.m = new DOMMatrix().translate(g.x, g.y).multiply(d.m0); }
    else if (d.kind === 'scale') {
      const o = mid ? quadMid(d.c0) : d.c0[(d.i + 2) % 4], vx = d.p0.x - o.x, vy = d.p0.y - o.y, g = snapScale(o, { x: d.c0[d.i].x - o.x, y: d.c0[d.i].y - o.y }, 1 + (dx * vx + dy * vy) / (vx * vx + vy * vy || 1), doc.w, doc.h, lim, mid);
      if (Math.abs(g.f) < 0.02) return; d.gx = g.gx; d.gy = g.gy; floatState.m = about(o, new DOMMatrix().scale(g.f));
    } else if (d.kind === 'stretch') {
      const o = mid ? quadMid(d.c0) : edgeMid(d.c0, (d.k + 2) % 4), p = edgeMid(d.c0, d.k), a = d.c0[d.k], b = d.c0[(d.k + 1) % 4], el = Math.hypot(b.x - a.x, b.y - a.y) || 1, e = { x: (b.x - a.x) / el, y: (b.y - a.y) / el }, u = { x: p.x - o.x, y: p.y - o.y }, un = -u.x * e.y + u.y * e.x;
      if (Math.abs(un) < 1e-6) return;
      const g = snapScale(o, u, 1 + (-dx * e.y + dy * e.x) / un, doc.w, doc.h, lim, mid); if (Math.abs(g.f) < 0.02) return; d.gx = g.gx; d.gy = g.gy;
      const B = new DOMMatrix([e.x, e.y, u.x, u.y, 0, 0]); floatState.m = about(o, B.multiply(new DOMMatrix([1, 0, 0, g.f, 0, 0])).multiply(B.inverse()));
    } else {
      const base = Math.atan2(d.m0.b, d.m0.a) * 180 / Math.PI, a = snapTurn(base, (Math.atan2(pt.y - d.ctr.y, pt.x - d.ctr.x) - d.a0) * 180 / Math.PI, xfStep());
      d.deg = base + a; d.deg -= 360 * Math.round(d.deg / 360); floatState.m = about(d.ctr, new DOMMatrix().rotate(a));
    }
    if (d.q0) { const D = floatState.m.multiply(d.m0.inverse()); floatState.quad = d.q0.map(p => { const r = D.transformPoint(new DOMPoint(p.x, p.y)); return { x: r.x, y: r.y }; }); }
    requestRender();
  },
  up() { tDrag = null; TouchKey.say(); requestRender(); },
  cancel() { if (tDrag && floatState) { if (tDrag.m0) floatState.m = tDrag.m0; if (tDrag.q0) floatState.quad = tDrag.q0; } tDrag = null; requestRender(); },
};
function selectToolLater(t) { setTimeout(() => selectTool(t), 0); }
function flipFloat(h) {
  if (!floatState) return;
  const c = floatCenter();
  const F = new DOMMatrix().translate(c.x, c.y).scale(h ? -1 : 1, h ? 1 : -1).translate(-c.x, -c.y);
  floatState.m = F.multiply(floatState.m);
  if (floatState.quad) {

    floatState.quad = floatState.quad.map(p => { const r = F.transformPoint(new DOMPoint(p.x, p.y)); return { x: r.x, y: r.y }; });
  }
  requestRender();
}
function showMoveBar() {
  const md = (v, l) => ({ label: l, on: () => xfMode === v, act: () => {
    if (floatState?.textLayer && v !== 'free') {
      if (!confirm(l+'을 적용하려면 글자를 픽셀로 변환해야 합니다. 글자 편집 기능과 캔버스 밖 내용이 사라집니다. 변환할까요?')) return;
      commitFloat(); rasterizeActiveLayer();
      if (!liftFloat()) return selectTool(moveReturnTool);
    }
    xfMode = v; requestRender();
  } });
  const whole = floatState && floatState.size;
  optsBar([...(whole ? [] : [md('free', '자유'), md('skew', '기울이기'), md('distort', '왜곡'), md('persp', '원근'), '|']),
    { label: '↔ 좌우 반전', act: () => flipFloat(true) }, { label: '↕ 상하 반전', act: () => flipFloat(false) }, '|',
    { label: '◀', act: () => nudgeFloat(-1, 0) }, { label: '▲', act: () => nudgeFloat(0, -1) }, { label: '▼', act: () => nudgeFloat(0, 1) }, { label: '▶', act: () => nudgeFloat(1, 0) }, '|',
    ...(whole ? [] : [{ label: '유동화', act: () => Liquify.open() }]),
    { label: '초기화', act: () => { if (floatState) { floatState.m = floatState.m0 || new DOMMatrix(); floatState.quad = null; requestRender(); } } }, '|',
    { label: '취소', act: () => { cancelFloat(); selectTool(moveReturnTool); } }, { label: '✓ 완료', act: finishFloat }]);
  refreshBar = showMoveBar;
}
function xfHandles(ctx, scale, c, extra) {
  ctx.fillStyle = '#fff';
  for (const p of [...c, ...[0, 1, 2, 3].map(k => edgeMid(c, k)), ...(extra ? [extra] : [])]) { ctx.beginPath(); ctx.arc(p.x, p.y, 5 / scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
}
function nudgeFloat(dx, dy) {
  if (!floatState) return; if (TouchKey.first) { dx *= 10; dy *= 10; }
  floatState.m = new DOMMatrix().translate(dx, dy).multiply(floatState.m);
  if (floatState.quad) floatState.quad = floatState.quad.map(p => ({ x: p.x + dx, y: p.y + dy })); requestRender();
}
overlayFns.push((ctx, scale) => {
  if (!floatState || tool !== 'move') return;
  if (xfMode !== 'free') {
    const c = floatCorners(); ctx.lineWidth = 1.5 / scale; ctx.strokeStyle = floatState.sel ? XF_SEL : '#2680eb';
    ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (const p of c.slice(1)) ctx.lineTo(p.x, p.y); ctx.closePath(); ctx.stroke();
    xfHandles(ctx, scale, c); return;
  }
  const c = floatCorners(), rh = rotHandle(scale);
  if (tDrag && (tDrag.gx || tDrag.gy)) {
    ctx.lineWidth = 1 / scale; ctx.strokeStyle = 'rgba(0,255,255,.5)'; ctx.beginPath();
    if (tDrag.gx) { ctx.moveTo(doc.w / 2, 0); ctx.lineTo(doc.w / 2, doc.h); } if (tDrag.gy) { ctx.moveTo(0, doc.h / 2); ctx.lineTo(doc.w, doc.h / 2); } ctx.stroke();
  }
  if (tDrag && tDrag.kind === 'move' && tDrag.ax?.axis && TouchKey.first) {
    const o = floatCenter(), h = tDrag.ax.axis === 1, D = viewM.inverse(), e = (doc.w + doc.h) * 4 / Math.hypot(h ? D.a : D.c, h ? D.b : D.d), x = (h ? D.a : D.c) * e, y = (h ? D.b : D.d) * e;
    ctx.lineWidth = 1 / scale; ctx.strokeStyle = 'rgb(0,255,255)'; ctx.beginPath(); ctx.moveTo(o.x - x, o.y - y); ctx.lineTo(o.x + x, o.y + y); ctx.stroke();
  }
  ctx.lineWidth = 1.5 / scale; ctx.strokeStyle = floatState.sel ? XF_SEL : '#2680eb';
  ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (const p of c.slice(1)) ctx.lineTo(p.x, p.y); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(rh.top.x, rh.top.y); ctx.lineTo(rh.x, rh.y); ctx.stroke();
  xfHandles(ctx, scale, c, rh);
  if (tDrag && tDrag.kind === 'rot' && tDrag.deg !== undefined) {
    const o = floatCenter(); ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(-Math.atan2(viewM.b, viewM.a)); ctx.scale(1 / scale, 1 / scale);
    ctx.fillStyle = '#2680eb'; ctx.beginPath(); ctx.roundRect(-23, -15, 46, 30, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tDrag.deg.toFixed(1) + '°', 0, 1); ctx.restore();
  }
});

const _undo = history.doUndo.bind(history);
history.doUndo = function () { if (historyHeld(false)) return; if (floatState) { cancelFloat(); if (tool === 'move') selectTool(moveReturnTool); return; } _undo(); };


function pseudoStroke(kind, bbox) {
  return { pid: -1, ptype: 'tool', kind, mode: 'paint', brush: {}, layer: activeLayer(), opacity: T().opacity,
    bbox, raw: [], pSum: 1, pN: 1, startTime: performance.now() };
}



function fillPaint(d, cover, F, { under, keep, lock, erase }) {
  if (erase) { if (!lock) for (let i = 0; i < cover.length; i++) if (cover[i]) d[i * 4 + 3] = Math.round(d[i * 4 + 3] * (1 - cover[i])); return; }
  for (let i = 0, j = 0; i < cover.length; i++, j += 4) {
    const a = cover[i]; if (!a) continue; const D = d[j + 3] / 255; let A = D, w;
    if (under) { A = a * (1 - D) + D; w = 1 - D; } else if (keep) w = a; else { A = (1 - a) * D + a; w = A ? a / A : 0; }
    for (let k = 0; k < 3; k++) d[j + k] = Math.round(F[k] * w + d[j + k] * (1 - w));
    if (!lock) d[j + 3] = Math.round(A * 255);
  }
}
function fillAt(pt, tol, contiguous) {
  if (Groups.on()) return toast('이 유형의 레이어를 채울 수 없음');
  liveBake(); const L = activeLayer(), erase = TouchKey.first, sel = selection ? selection.mask.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, doc.w, doc.h).data : null, vec = !!L.vec, all = !vec && opts.fillAll;
  if (vec) { tol = 32; contiguous = true; }
  const src = sourcePixels(all), fm = floodMask(src, pt.x, pt.y, tol, contiguous, sourceIsMask(all), sel);
  if (!fm) return toast('이 영역을 채울 수 없음');
  const m = maskCanvas(fm, opts.fillGap === false ? 0 : 1);
  if (L.isMask) {
    sctx.clearRect(0, 0, doc.w, doc.h); sctx.save(); sctx.drawImage(m, 0, 0); sctx.globalCompositeOperation = 'source-in'; sctx.fillStyle = settings.color; sctx.fillRect(0, 0, doc.w, doc.h); sctx.restore();
    stroke = pseudoStroke('fill', { x0: fm.x0 - 2, y0: fm.y0 - 2, x1: fm.x1 + 3, y1: fm.y1 + 3 }); if (erase) stroke.mode = 'erase'; return endStroke();
  }
  const x = Math.max(0, fm.x0 - 1), y = Math.max(0, fm.y0 - 1), r = { x, y, w: Math.min(doc.w, fm.x1 + 2) - x, h: Math.min(doc.h, fm.y1 + 2) - y };
  if (L.vec) {
    const under = !L.ctx.getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data[3]; pushRecent(settings.color); refreshAll();
    return VecLayer.apply(L, [{ k: 'r', q: VecLayer.rings(m, null), color: settings.color, ...(erase ? {} : inkO(L)), ...(erase ? { erase: true } : under ? { under } : { atop: true }), ...(selection ? { clip: VecLayer.selRings() } : {}) }], '채우기');
  }
  const before = L.ctx.getImageData(r.x, r.y, r.w, r.h), after = new ImageData(new Uint8ClampedArray(before.data), r.w, r.h), md = m.getContext('2d').getImageData(r.x, r.y, r.w, r.h).data;
  const cover = new Float32Array(r.w * r.h), op = (T().opacity ?? 1) * (erase ? 1 : inkAlpha(L)), i0 = ((Math.floor(pt.y) - r.y) * r.w + Math.floor(pt.x) - r.x) * 4;
  for (let i = 0; i < cover.length; i++) if (md[i * 4 + 3]) cover[i] = op * (sel ? sel[((r.y + (i / r.w | 0)) * doc.w + r.x + i % r.w) * 4 + 3] / 255 : 1);
  fillPaint(after.data, cover, hexToRgb(settings.color), { under: !after.data[i0 + 3], keep: opts.fillPreserve !== false, lock: L.alphaLock, erase });
  L.ctx.putImageData(after, r.x, r.y); history.push(pixelEntry(L, r, before, after, '채우기')); pushRecent(settings.color); refreshAll();
}
extTools.fill = {
  enter() {

    const gap = { label: '틈 메우기', on: () => opts.fillGap !== false, act: () => { opts.fillGap = opts.fillGap === false; saveOpts(); } };
    if (doc && VecLayer.is(activeLayer())) optsBar([gap]); else optsBar([{ label: '허용치', range: { min: 0, max: 255, step: 1 }, value: () => opts.tol, set: v => { opts.tol = v; saveOpts(); } },
      { label: '인접', on: () => opts.fillContig !== false, act: () => { opts.fillContig = opts.fillContig === false; saveOpts(); } },
      { label: '투명도 유지', on: () => opts.fillPreserve !== false, act: () => { opts.fillPreserve = opts.fillPreserve === false; saveOpts(); } },
      gap,
      { label: '모든 레이어 기준', on: () => opts.fillAll, act: () => { opts.fillAll = !opts.fillAll; saveOpts(); } }]);
    refreshBar = () => extTools.fill.enter();
  },
  leave() { $('toolOpts').classList.add('hidden'); },
  down(pt) {
    if (Groups.on()) return toast('이 유형의 레이어를 채울 수 없음'); const L = activeLayer(); if (nonPixel(L)) return L.text ? undefined : toast('픽셀 레이어를 선택하세요'); if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) return; if (!L.visible) return toast('보이는 픽셀 레이어를 선택하세요');
    fillAt(pt, opts.tol, opts.fillContig !== false);
  },
  move() {}, up() {},
};


let gradLine = null;
function hexA(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function paintGradient(a, b) {
  sctx.clearRect(0, 0, doc.w, doc.h);
  const g = opts.gradKind === 'radial'
    ? sctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)))
    : sctx.createLinearGradient(a.x, a.y, b.x, b.y);
  const L = activeLayer(), al = inkAlpha(L); g.addColorStop(0, hexA(settings.color, al));
  g.addColorStop(1, opts.gradTo === 'sub' ? hexA(settings.color2, L.isMask ? 1 : settings.color2A ?? 1) : hexA(settings.color, 0));
  sctx.fillStyle = g; sctx.fillRect(0, 0, doc.w, doc.h);
}
extTools.gradient = {
  enter() {
    const k = (v, l) => ({ label: l, on: () => opts.gradKind === v, act: () => { opts.gradKind = v; saveOpts(); } });
    const to = (v, l) => ({ label: l, on: () => opts.gradTo === v, act: () => { opts.gradTo = v; saveOpts(); } });
    optsBar([k('linear', '선형'), k('radial', '원형'), '|', to('clear', '주 색 → 투명'), to('sub', '주 색 → 보조 색')]);
    refreshBar = () => extTools.gradient.enter();
  },
  leave() { $('toolOpts').classList.add('hidden'); },
  down(pt) {
    if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) return;
    if (nonPixel(activeLayer()) || !activeLayer().visible) return toast('보이는 픽셀 레이어를 선택하세요');
    gradLine = { a: pt, b: pt };
    stroke = pseudoStroke('gradient', { x0: 0, y0: 0, x1: doc.w, y1: doc.h });
    paintGradient(pt, pt);
  },
  move(pt) { if (!gradLine) return; gradLine.b = pt; paintGradient(gradLine.a, pt); requestRender(); },
  up() { if (!gradLine) return; gradLine = null; if (stroke && stroke.kind === 'gradient') endStroke(); },
  cancel() { gradLine = null; if (stroke && stroke.kind === 'gradient') cancelStroke(); },
};
overlayFns.push((ctx, scale) => {
  if (!gradLine) return;
  const { a, b } = gradLine;
  ctx.lineWidth = 2 / scale; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p.x, p.y, 7 / scale, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.stroke(); }
});





if (opts.dropTol == null) opts.dropTol = 32;
const cdrop = { st: null, justDragged: false };
const dropDot = document.createElement('div'); dropDot.id = 'dropDot'; document.body.appendChild(dropDot);
const dropBand = document.createElement('div'); dropBand.id = 'dropBand'; dropBand.className = 'hidden'; document.body.appendChild(dropBand);
function overCanvas(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return !!el && (el === view || el.id === 'dropDot') && !el.closest('#topbar,#sidebar,.panel'); }
function dropBandText(st) {
  dropBand.textContent = st.preview ? `허용치 ${Math.round(st.tol)} · 좌우로 밀어 조절, 놓으면 채우기` : '놓으면 채우기 · 멈추면 허용치 조절';
  dropBand.classList.remove('hidden');
}
function dropPreview(st) {
  if (nonPixel(activeLayer()) || !activeLayer().visible) { if (stroke && stroke.kind === 'colordrop') cancelStroke(); return false; }
  if (!st.src) st.src = sourcePixels(opts.fillAll);
  const fm = floodMask(st.src, st.pt.x, st.pt.y, st.tol, true, sourceIsMask(opts.fillAll));
  if (stroke && stroke.kind === 'colordrop') cancelStroke();
  if (!fm) { requestRender(); return false; }
  const m = maskCanvas(fm, opts.fillGap === false ? 0 : 1);
  stroke = pseudoStroke('colordrop', { x0: fm.x0 - 2, y0: fm.y0 - 2, x1: fm.x1 + 3, y1: fm.y1 + 3 });
  sctx.clearRect(0, 0, doc.w, doc.h);
  sctx.save(); sctx.drawImage(m, 0, 0); sctx.globalCompositeOperation = 'source-in'; sctx.fillStyle = settings.color; sctx.fillRect(0, 0, doc.w, doc.h); sctx.restore();
  requestRender(); return true;
}
function dropEnd(st, commit) {
  clearTimeout(st.hold); cancelAnimationFrame(st.raf);
  dropDot.style.display = 'none'; dropBand.classList.add('hidden');
  if (commit && !activeLayer().visible) toast('보이는 픽셀 레이어를 선택하세요');
  if (commit && !(stroke && stroke.kind === 'colordrop')) dropPreview(st);
  if (stroke && stroke.kind === 'colordrop') { if (commit) { cancelStroke(); fillAt(st.pt, st.tol, true); opts.dropTol = Math.round(st.tol); saveOpts(); } else cancelStroke(); }
  cdrop.st = null; requestRender();
}
(function () {
  const btn = $('btnColor');
  btn.style.touchAction = 'none';
  const origClick = btn.onclick;
  btn.onclick = e => { if (cdrop.justDragged) { cdrop.justDragged = false; return; } origClick && origClick(e); };
  btn.addEventListener('pointerdown', e => {
    if (cdrop.st || (stroke && stroke.ptype !== 'tool')) return;
    cdrop.st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, drag: false, preview: false, tol: opts.dropTol, pt: null, src: null, hold: 0, raf: 0, lx: 0, ly: 0 };
    try { btn.setPointerCapture(e.pointerId); } catch {}
  });
  btn.addEventListener('pointermove', e => {
    const st = cdrop.st; if (!st || st.id !== e.pointerId) return;
    if (!st.drag) {
      if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) < 8) return;
      if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) { cdrop.st = null; return; }
      if (nonPixel(activeLayer()) || !activeLayer().visible) { toast('보이는 픽셀 레이어를 선택하세요'); cdrop.st = null; return; }
      liveBake(); st.drag = true; cdrop.justDragged = true;
      if (typeof closePanels === 'function') closePanels();
      dropDot.style.background = settings.color; dropDot.style.display = 'block';
    }
    dropDot.style.left = e.clientX + 'px'; dropDot.style.top = e.clientY + 'px';
    const inside = overCanvas(e);
    dropDot.classList.toggle('off', !inside);
    if (!inside) { if (st.preview) { st.preview = false; if (stroke && stroke.kind === 'colordrop') cancelStroke(); requestRender(); } clearTimeout(st.hold); dropBand.classList.add('hidden'); return; }
    if (st.preview) {

      const t = Math.max(0, Math.min(255, st.tolAt + (e.clientX - st.sx) * .85));
      if (Math.round(t) !== Math.round(st.tol)) {
        st.tol = t; dropBandText(st);
        cancelAnimationFrame(st.raf); st.raf = requestAnimationFrame(() => dropPreview(st));
      }
      return;
    }
    dropBandText(st);
    const sp = spOf(e); st.pt = toDoc(sp.x, sp.y);

    if (Math.hypot(e.clientX - st.lx, e.clientY - st.ly) > 6) {
      st.lx = e.clientX; st.ly = e.clientY; clearTimeout(st.hold);
      st.hold = setTimeout(() => {
        if (cdrop.st !== st) return;
        st.preview = true; st.sx = st.lx; st.tolAt = st.tol; st.src = null;
        dropPreview(st); dropBandText(st);
      }, 400);
    }
  });
  const up = e => {
    const st = cdrop.st; if (!st || st.id !== e.pointerId) return;
    if (!st.drag) { cdrop.st = null; return; }
    const ok = e.type === 'pointerup' && overCanvas(e);
    if (ok && !st.preview) { const sp = spOf(e); st.pt = toDoc(sp.x, sp.y); }
    dropEnd(st, ok);
    setTimeout(() => { cdrop.justDragged = false; }, 400);
  };
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
})();


const canFilter = (() => { const x = mk(1, 1).getContext('2d'); x.filter = 'blur(2px)'; return x.filter === 'blur(2px)'; })();
let adj = null;
const AD = ['adHue', 'adSat', 'adLight', 'adContrast', 'adBlur'];
function adjustOpen() {
  if (layerLocked()) return;
  if (nonPixel(activeLayer())) return activeLayer().text ? undefined : toast('픽셀 레이어를 선택하세요');
  if (floatState) commitFloat();
  const L = activeLayer();
  adj = { layer: L };
  for (const id of AD) $(id).value = 0; $('adInvert').checked = false;
  togglePanel('panelAdjust');
}
function adjustClosed() { if (adj) { adj.layer._preview = null; adj = null; requestRender(); } }
function boxBlurPremul(img, r) {

  const { width: W, height: H, data: d } = img, n = W * H;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; ch[3][i] = d[i * 4 + 3]; ch[0][i] = d[i * 4] * a; ch[1][i] = d[i * 4 + 1] * a; ch[2][i] = d[i * 4 + 2] * a; }
  const tmp = new Float32Array(n), rr = Math.max(1, Math.round(r / 1.7));
  const pass = (src, dst, len, count, stride, step) => {
    for (let c = 0; c < count; c++) {
      const base = c * stride; let acc = 0;
      for (let k = -rr; k <= rr; k++) acc += src[base + Math.min(len - 1, Math.max(0, k)) * step];
      for (let x = 0; x < len; x++) {
        dst[base + x * step] = acc / (2 * rr + 1);
        acc += src[base + Math.min(len - 1, x + rr + 1) * step] - src[base + Math.max(0, x - rr) * step];
      }
    }
  };
  for (const c of ch) for (let it = 0; it < 3; it++) { pass(c, tmp, W, H, W, 1); pass(tmp, c, H, W, 1, W); }
  for (let i = 0; i < n; i++) { const a = ch[3][i]; d[i * 4 + 3] = a; const k = a > 0 ? 255 / a : 0; d[i * 4] = ch[0][i] * k; d[i * 4 + 1] = ch[1][i] * k; d[i * 4 + 2] = ch[2][i] * k; }
}
function adjustCompute() {
  if (!adj) return;
  const L = adj.layer, hue = +$('adHue').value, sat = +$('adSat').value / 100, light = +$('adLight').value / 100,
    con = +$('adContrast').value, blur = +$('adBlur').value, inv = $('adInvert').checked;
  if (!hue && !sat && !light && !con && !blur && !inv) { L._preview = null; requestRender(); return; }
  const c = mk(doc.w, doc.h), x = c.getContext('2d', { willReadFrequently: true });
  if (blur && canFilter) x.filter = `blur(${blur}px)`;
  x.drawImage(L.canvas, 0, 0); x.filter = 'none';
  const img = x.getImageData(0, 0, doc.w, doc.h), d = img.data;
  if (blur && !canFilter) boxBlurPremul(img, blur);



  const cK = con * 0.00095;
  const cc = v => { const x = v / 255, t = x > 0.5 ? (x - 0.75) * 4 : (x - 0.25) * 4; return 255 * (x + cK * (x > 0.5 ? 1 - t * t : t * t - 1)); };
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let r = d[i], g = d[i + 1], b = d[i + 2];

    if (hue) {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx > mn) {
        const l = (mx + mn) / 510, dl = (mx - mn) / 255, s = dl / (l <= 0.5 ? 2 * l : 2 - 2 * l);
        let h = mx === r ? (g - b) / (mx - mn) : mx === g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn);
        h = ((h * 60 + hue) % 360 + 360) % 360 / 360;
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        const ch = t => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
        r = ch(h + 1 / 3); g = ch(h); b = ch(h - 1 / 3);
      }
    }


    if (sat) { const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 2, k = sat > 0 ? 128 / (128 - 127 * sat) : 1 + sat; r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k; }
    if (light) { if (light > 0) { r += (255 - r) * light; g += (255 - g) * light; b += (255 - b) * light; } else { r *= 1 + light; g *= 1 + light; b *= 1 + light; } }
    if (con) { r = cc(Math.min(255, Math.max(0, r))); g = cc(Math.min(255, Math.max(0, g))); b = cc(Math.min(255, Math.max(0, b))); }
    if (inv) { r = 255 - r; g = 255 - g; b = 255 - b; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  x.putImageData(img, 0, 0);
  let out = c;
  if (selection) {
    out = mk(doc.w, doc.h); const o = out.getContext('2d');
    o.drawImage(L.canvas, 0, 0); o.globalCompositeOperation = 'destination-out'; o.drawImage(selection.mask, 0, 0);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(selection.mask, 0, 0);
    o.globalCompositeOperation = 'source-over'; o.drawImage(c, 0, 0);
  }
  L._preview = out; requestRender();
}
let adjT = null;
for (const id of [...AD, 'adInvert']) $(id).addEventListener('input', () => { clearTimeout(adjT); adjT = setTimeout(adjustCompute, 60); });
$('adInvert').addEventListener('change', adjustCompute);
$('adReset').onclick = () => { for (const id of AD) $(id).value = 0; $('adInvert').checked = false; adjustCompute(); };
$('adApply').onclick = () => {
  if (!adj || !adj.layer._preview) { closePanels(); return; }
  const L = adj.layer, p = L._preview;
  layerPixelOp(L, '보정', L => { L.ctx.save(); L.ctx.globalCompositeOperation = 'copy'; L.ctx.drawImage(p, 0, 0); L.ctx.restore(); });
  L._preview = null; adj = null; closePanels();
};
$('btnAdjust').onclick = () => { if ($('panelAdjust').classList.contains('hidden')) adjustOpen(); else closePanels(); };


window.addEventListener('keydown', e => {
  if (typingKey(e)) return;
  const k = e.key.toLowerCase(), mod = e.metaKey;
  if (mod && k === 'a') { e.preventDefault(); selectAll(); }
  else if (mod && k === 'd') { e.preventDefault(); deselect(); }
  else if (mod && e.shiftKey && k === 'i') { e.preventDefault(); invertSelection(); }
  else if (mod && k === 'j') { e.preventDefault(); selectionToLayer(false); }
  else if (mod && !e.shiftKey && 'cxv'.includes(k)) { e.preventDefault(); if (k === 'v') Clip.paste(); else Clip.copy(k === 'x'); }
  else if (mod && k === 't') { e.preventDefault(); selectTool('move'); }
  else if (!mod && k === 'm') selectTool('select');
  else if (!mod && k === 'v') selectTool('move');
  else if (!mod && k === 'g') selectTool('gradient');
  else if (!mod && k === 'f') selectTool('fill');
  else if (!mod && (k === 'delete' || k === 'backspace')) clearSelected();
  else if (e.key === 'Enter' && floatState) selectTool(moveReturnTool);
  else if (e.key === 'Escape' && floatState) { cancelFloat(); selectTool(moveReturnTool); }
});


const DEFAULT_PALETTE = { id: 'default', name: '기본', colors: ['#000000', '#3a3a3a', '#7a7a7a', '#bdbdbd', '#ffffff', '#e8483b', '#f2994a', '#f2c94c', '#6fcf97', '#27ae60',
  '#2d9cdb', '#2f6fdb', '#9b51e0', '#eb5ea7', '#8d5524', '#c68642', '#f1c27d', '#ffdbac', '#1b3a4b', '#f5efe6'].map(hex => ({ hex, name: '' })) };
let palettes = [DEFAULT_PALETTE];
async function loadPalettes() {
  try { const recs = (await idbS('palettes', 'readonly', st => st.getAll())) || []; recs.sort((a, b) => a.added - b.added); palettes = [DEFAULT_PALETTE, ...recs]; }
  catch (e) { console.error(e); }
  buildPalettes();
}
function buildPalettes() {
  const sel = $('palSelect'), cur = settings.palette || 'default';
  sel.innerHTML = '';
  for (const p of palettes) { const o = document.createElement('option'); o.value = p.id; o.textContent = `${p.name} (${p.colors.length})`; sel.appendChild(o); }
  sel.value = palettes.some(p => p.id === cur) ? cur : 'default';
  const p = palettes.find(p => p.id === sel.value);
  $('palDel').disabled = p.id === 'default';
  const g = $('palGrid'); g.innerHTML = '';
  for (const c of p.colors) { const d = document.createElement('div'); d.style.background = c.hex; d.title = c.name || c.hex; d.onclick = () => { setColor(c.hex); pushRecent(c.hex); }; g.appendChild(d); }
}
$('palSelect').onchange = e => { settings.palette = e.target.value; saveSettings(); buildPalettes(); };
$('palImport').onclick = () => $('filePal').click();
$('filePal').onchange = e => { const files = [...e.target.files]; e.target.value = ''; return importPaletteFiles(files); };
async function importPaletteFiles(files) {
  let n = 0, last = null;
  for (const f of files) {
    try { for (const p of await Palettes.importFile(f)) { await idbS('palettes', 'readwrite', st => st.put(p)); palettes.push(p); n++; last = p.id; } }
    catch (err) { console.error(err); toast(`${f.name}: ${err.message}`); }
  }
  if (n) { settings.palette = last; saveSettings(); toast(`팔레트 ${n}개를 가져왔어요`); }
  buildPalettes();
}
$('palDel').onclick = async () => {
  const p = palettes.find(p => p.id === $('palSelect').value); if (!p || p.id === 'default') return;
  if (!confirm(`'${p.name}' 팔레트를 삭제할까요?`)) return;
  await idbS('palettes', 'readwrite', st => st.delete(p.id)); palettes = palettes.filter(x => x !== p);
  settings.palette = 'default'; saveSettings(); buildPalettes();
};
loadPalettes();






const TEXT_FONTS = [['sans-serif', '고딕'], ['serif', '명조'], ['monospace', '고정폭'], ['cursive', '손글씨']];
const textOpts = Object.assign({ family: 'sans-serif', bold: false, italic: false, tracking: 0, lineHeight: 0, align: 'left', caps: 'none' }, store.load('textopts', {}));
const saveTextOpts = () => store.save('textopts', textOpts);
const textFont = t => `${t.italic ? 'italic ' : ''}${t.caps === 'small' ? 'small-caps ' : ''}${t.bold ? '700' : '400'} ${t.size}px ${t.family}`;
function textLayout(t, ctx) {
  ctx.font = textFont(t);

  const lh = t.lineHeight > 0 ? t.lineHeight : t.size * (t.lead || 1.2), tr = (t.tracking || 0) * t.size / 1000;
  const lines = (t.caps === 'all' ? t.str.toUpperCase() : t.str).split('\n').map(s => {
    let w = 0;
    if (tr) { for (const ch of s) w += ctx.measureText(ch).width + tr; if (s.length) w -= tr; } else w = ctx.measureText(s).width;
    return { s, w };
  });
  const m = ctx.measureText('Hg가'), asc = m.fontBoundingBoxAscent || t.size * 0.8, desc = m.fontBoundingBoxDescent || t.size * 0.2;
  return { lines, lh, tr, asc, desc, top: t.lead ? 0 : (lh - (asc + desc)) / 2, W: Math.max(1, ...lines.map(l => l.w)), H: t.lead ? asc + desc + lh * (lines.length - 1) : lh * lines.length };
}
function rasterizeText(L) {
  const t = L.text, x = L.ctx, rot = t.rot || 0;
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, doc.w, doc.h);
  const lay = paintText(t, x);
  if (t.colorA < 1) { x.globalCompositeOperation = 'destination-in'; x.fillStyle = `rgba(0,0,0,${t.colorA})`; x.fillRect(0, 0, doc.w, doc.h); }
  x.restore();
  L.textBox = { x: t.x, y: t.y, w: lay.W, h: lay.H, rot, sx:t.sx??1, kx:t.kx||0, base: lay.top + lay.asc };
  if (typeof GPUView !== 'undefined' && GPUView.ready) GPUView.forget(L.canvas);
}

function paintText(t, x, base) {
  const lay = textLayout(t, x), rot = t.rot || 0, ox = 0, oy = 0; x.fillStyle = t.color; x.textBaseline = 'alphabetic';
  const T = m => { const q = base ? base.multiply(m) : m; x.setTransform(q.a, q.b, q.c, q.d, q.e, q.f); };
  const c = Math.cos(rot), s = Math.sin(rot), sx=t.sx??1, k=t.kx||0;
  T(new DOMMatrix([c*sx,s*sx,c*k-s,s*k+c,t.x,t.y]));
  lay.lines.forEach((ln, i) => {
    let px = ox + (t.align === 'center' ? (lay.W - ln.w) / 2 : t.align === 'right' ? lay.W - ln.w : 0);
    const py = oy + i * lay.lh + lay.top + lay.asc;
    if (!lay.tr) { x.fillText(ln.s, px, py); return; }
    for (const ch of ln.s) { x.fillText(ch, px, py); px += x.measureText(ch).width + lay.tr; }
  });
  x.setTransform(1, 0, 0, 1, 0, 0); return lay;
}
function textBoxOf(L) { if (!L.textBox) rasterizeText(L); return L.textBox; }

const textIn = (b,p) => {
  const c=Math.cos(b.rot||0), s=Math.sin(b.rot||0), dx=p.x-b.x, dy=p.y-b.y;
  const y=c*dy-s*dx;
  return {x:(c*dx+s*dy-(b.kx||0)*y)/(b.sx??1),y};
};
const textOut = (b,p) => {
  const c=Math.cos(b.rot||0), s=Math.sin(b.rot||0), x=(b.sx??1)*p.x+(b.kx||0)*p.y;
  return {x:b.x+c*x-s*p.y,y:b.y+s*x+c*p.y};
};

function affineText(t,m) {
  const c=Math.cos(t.rot||0), s=Math.sin(t.rot||0), sx=t.sx??1, k=t.kx||0;
  const u=m.a*c+m.c*s, v=m.b*c+m.d*s;
  const a=u*sx, b=v*sx, x=u*k-m.a*s+m.c*c, y=v*k-m.b*s+m.d*c;
  const det=a*y-b*x, width=Math.sign(det)*Math.hypot(a,b);
  if (!Number.isFinite(det) || !width) throw new Error('글자 변형 행렬이 특이합니다');
  const scale=det/width;
  return {...t,x:m.a*t.x+m.c*t.y+m.e,y:m.b*t.x+m.d*t.y+m.f,
    rot:Math.atan2(b/width,a/width),sx:width/scale,kx:(a*x+b*y)/det,
    size:t.size*scale,lineHeight:(t.lineHeight||0)*scale};
}

const textAt = (t, b) => ({ x: b.w * (t.align === 'center' ? .5 : t.align === 'right' ? 1 : 0), y: b.base });
function setText(L, patch) {
  const b = textBoxOf(L), P = textOut(b, textAt(L.text, b)); Object.assign(L.text, patch);
  const lay = textLayout(L.text, L.ctx), q = textAt(L.text, { w: lay.W, base: lay.top + lay.asc }), o = textOut({ ...L.text, x: P.x, y: P.y }, { x: -q.x, y: -q.y });
  L.text.x = o.x; L.text.y = o.y; rasterizeText(L);
}

function textGrips(b, u) {
  const p = Math.max(0, (64 * u - b.h) / 2);
  return { pad: p, l: { x: 0, y: b.h / 2 }, r: { x: b.w, y: b.h / 2 }, t: { x: b.w / 2, y: -p }, b: { x: b.w / 2, y: b.h + p }, rot: { x: b.w / 2, y: -p - 50 * u } };
}

function textGripped(t, b, grip, q0, q) {
  if (grip === 'rot') {
    const c = { x: b.w / 2, y: b.h / 2 }, C = textOut(b,c);
    const angle = p => { const r=textOut(b,p); return Math.atan2(r.y-C.y,r.x-C.x); };
    const rot=(b.rot||0)+angle(q)-angle(q0);
    return {...t,rot,...textOut({...b,x:C.x,y:C.y,rot},{x:-c.x,y:-c.y})};
  }
  const dx = q.x - q0.x, dy = q.y - q0.y, want = grip === 'r' ? 1 + dx / b.w : grip === 'l' ? 1 - dx / b.w : grip === 'b' ? 1 + dy / b.h : 1 - dy / b.h;
  const size = Math.round(clamp(t.size * want, 1, 2000) * 100) / 100, k = size / t.size, fx = grip === 'r' ? 0 : grip === 'l' ? b.w : b.w / 2, fy = grip === 'b' ? 0 : grip === 't' ? b.h : b.h / 2;
  return { ...t, size, lineHeight: (t.lineHeight || 0) * k, ...textOut(b, { x: fx * (1 - k), y: fy * (1 - k) }) };
}
const cpText = t => JSON.parse(JSON.stringify(t));
function textEntry(L, before, after, label) {
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  history.push({ label, undo: () => { L.text = cpText(before); rasterizeText(L); }, redo: () => { L.text = cpText(after); rasterizeText(L); } });
}

let textEdit = null;
function textEditor() {
  let box = document.getElementById('textEditor');
  if (box) return box;
  box = document.createElement('div'); box.id = 'textEditor'; box.hidden = true;
  box.style.cssText = 'position:fixed;left:50%;top:96px;transform:translateX(-50%);z-index:60;background:#2b2b2b;padding:8px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.4);display:flex;gap:6px;align-items:flex-start';
  box.innerHTML = '<textarea id="textInput" rows="3" style="width:min(60vw,520px);font-size:16px;background:#1e1e1e;color:#eee;border:1px solid #555;border-radius:6px;padding:6px"></textarea><button id="textDone">완료</button>';
  document.body.appendChild(box);
  box.querySelector('#textInput').addEventListener('input', e => { if (!textEdit || !doc.layers.includes(textEdit.L)) return; setText(textEdit.L, { str: e.target.value }); requestRender(); });
  box.querySelector('#textDone').onclick = () => endTextEdit();
  return box;
}
function beginTextEdit(L) {
  endTextEdit();
  textEdit = { L, before: cpText(L.text) };
  const box = textEditor(), ta = box.querySelector('#textInput'); ta.value = L.text.str; box.hidden = false; ta.focus(); ta.select();
  showTextBar();
}
function endTextEdit() {
  const e = textEdit; textEdit = null;
  const box = document.getElementById('textEditor'); if (box) { box.hidden = true; const ta = box.querySelector('#textInput'); if (ta) ta.blur(); }
  if (!e || !doc || !doc.layers.includes(e.L)) return;
  textEntry(e.L, e.before, cpText(e.L.text), '텍스트 편집'); refreshAll();
}

function applyTextProp(key, value) {
  textOpts[key] = value; saveTextOpts();
  const L = activeLayer(); if (!L || !L.text) return;
  const before = cpText(L.text); setText(L, key === 'color' ? { color: value, colorA: inkAlpha(null) } : { [key]: value }); requestRender();
  if (!textEdit || textEdit.L !== L) textEntry(L, before, cpText(L.text), '텍스트 속성');
}
function createTextLayer(pt) {
  if (doc.layers.length >= maxLayers()) return toast('레이어 한도 도달');
  let L = null;
  layerStructOp('텍스트 추가', () => {
    const p = Groups.place(); L = newLayer('텍스트'); L.gid = p.gid;
    L.text = { str: '텍스트', family: textOpts.family, bold: textOpts.bold, italic: textOpts.italic, size: textOpts.size || Math.max(12, Math.round(Math.min(doc.w, doc.h) / 12)),
      tracking: textOpts.tracking, lineHeight: textOpts.lineHeight, align: textOpts.align, caps: textOpts.caps, lead: 1.5, color: settings.color, colorA: inkAlpha(null), x: Math.round(pt.x), y: Math.round(pt.y) };
    L.text.y = Math.round(pt.y - textLayout(L.text, L.ctx).asc);
    rasterizeText(L);
    let pos = p.at; Groups.sel = null; while (doc.layers[pos]?.clip && (doc.layers[pos].gid ?? null) === L.gid) pos++;
    doc.layers.splice(pos, 0, L); doc.active = pos;
  });
  refreshAll(); beginTextEdit(L);
}
let textDrag = null;
extTools.text = {
  enter() { showTextBar(); },
  leave() { endTextEdit(); textDrag = null; $('toolOpts').classList.add('hidden'); },
  down(pt) {
    const A = activeLayer(), u = 1 / Math.hypot(viewM.a, viewM.b);
    if (A && A.text && A.visible) {
      const b = textBoxOf(A), q = textIn(b, pt), G = textGrips(b, u); let hit = null, best = 18 * u;
      for (const k of ['rot', 't', 'b', 'l', 'r']) { const h = textOut(b,G[k]), d = Math.hypot(pt.x-h.x, pt.y-h.y); if (d < best) { best = d; hit = k; } }
      if (hit) { if (layerLocked('잠긴 레이어를 변환할 수 없음')) return; textDrag = { L: A, grip: hit, box: { ...b }, q0: q, p0: pt, before: cpText(A.text), moved: false }; return; }
    }
    for (let i = doc.layers.length - 1; i >= 0; i--) {
      const L = doc.layers[i]; if (!L.text || !L.visible) continue;
      const b = textBoxOf(L), pad = 10 * u, q = textIn(b, pt);
      if (q.x >= -pad && q.x <= b.w + pad && q.y >= -pad && q.y <= b.h + pad) {
        if (textEdit && textEdit.L !== L) endTextEdit();
        doc.active = i; doc.maskEdit = false; refreshAll();
        textDrag = { L, p0: pt, x0: L.text.x, y0: L.text.y, before: cpText(L.text), moved: false }; return;
      }
    }
    if (textEdit) { endTextEdit(); return; }
    createTextLayer(pt);
  },
  move(pt) {
    const d = textDrag; if (!d) return;
    const dx = pt.x - d.p0.x, dy = pt.y - d.p0.y; if (!d.moved && Math.hypot(dx, dy) * Math.hypot(viewM.a, viewM.b) < 4) return;
    if (d.grip) { d.moved = true; d.L.text = textGripped(d.before, d.box, d.grip, d.q0, textIn(d.box, pt)); rasterizeText(d.L); requestRender(); return; }
    d.moved = true; d.L.text.x = Math.round(d.x0 + dx); d.L.text.y = Math.round(d.y0 + dy); rasterizeText(d.L); requestRender();
  },
  up() {
    const d = textDrag; textDrag = null; if (!d) return;
    if (d.moved) { if (!textEdit) textEntry(d.L, d.before, cpText(d.L.text), d.grip === 'rot' ? '텍스트 회전' : d.grip ? '텍스트 크기' : '텍스트 이동'); refreshAll(); if (d.grip) showTextBar(); }
    else if (d.grip) return;
    else if (!textEdit || textEdit.L !== d.L) beginTextEdit(d.L);
  },
  cancel() { const d = textDrag; textDrag = null; if (d && d.moved) { d.L.text = d.before; rasterizeText(d.L); requestRender(); } },
};
overlayFns.push((ctx, scale) => {
  if (tool !== 'text' || !doc) return;
  for (const L of doc.layers) {
    if (!L.text || !L.visible) continue;
    const b = textBoxOf(L), on = L === activeLayer();
    ctx.lineWidth = (on ? 1.5 : 1) / scale; ctx.setLineDash(on ? [] : [4 / scale, 4 / scale]); ctx.strokeStyle = on ? '#2f8cff' : 'rgba(47,140,255,.6)';
    ctx.save();
    const G = textGrips(b, 1 / scale), pad = on ? G.pad : 0;
    const point = (x,y) => textOut(b,{x,y});
    const line = (p,q) => { ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke(); };
    const corners = [point(0,-pad),point(b.w,-pad),point(b.w,b.h+pad),point(0,b.h+pad)];
    ctx.beginPath(); for (const p of corners) ctx.lineTo(p.x,p.y); ctx.closePath();ctx.stroke();
    if (!on) { ctx.restore(); ctx.setLineDash([]); continue; }
    line(textOut(b,G.t),textOut(b,G.rot));
    ctx.save(); ctx.lineWidth=.75/scale; ctx.globalAlpha*=.6; line(point(0,b.base),point(b.w,b.base)); ctx.restore();
    const a=textOut(b,textAt(L.text,b)), z=4/scale;
    ctx.fillStyle='#2f8cff'; ctx.fillRect(a.x-z,a.y-z,2*z,2*z);
    const dot = local => { const p=textOut(b,local); ctx.beginPath(); ctx.arc(p.x,p.y,5.5/scale,0,Math.PI*2); ctx.fillStyle='#fff'; ctx.fill(); ctx.stroke(); };
    for (const k of ['l', 'r', 't', 'b', 'rot']) dot(G[k]);
    ctx.restore(); ctx.setLineDash([]);
  }
});
function showTextBar() {
  const L = activeLayer(), t = L && L.text ? L.text : textOpts, size = (L && L.text) ? L.text.size : (textOpts.size || Math.max(12, Math.round(Math.min(doc.w, doc.h) / 12)));
  const tog = (k, l) => ({ label: l, on: () => !!((activeLayer().text || textOpts)[k]), act: () => applyTextProp(k, !(activeLayer().text || textOpts)[k]) });
  const al = (v, l) => ({ label: l, on: () => (activeLayer().text || textOpts).align === v, act: () => applyTextProp('align', v) });
  const cp = (v, l) => ({ label: l, on: () => ((activeLayer().text || textOpts).caps || 'none') === v, act: () => applyTextProp('caps', v) });
  optsBar([tog('bold', '굵게'), tog('italic', '기울임'), '|',
    { label: '크기', num: [0.01, 1296], range: { min: 4, max: 600, step: 1 }, value: () => size, set: v => applyTextProp('size', v) },
    { label: '자간', num: [-1000, 10000], range: { min: -200, max: 1000, step: 10 }, value: () => t.tracking || 0, set: v => applyTextProp('tracking', v) },
    { label: '행간(0=자동)', num: [0, 1296], range: { min: 0, max: 800, step: 1 }, value: () => t.lineHeight || 0, set: v => applyTextProp('lineHeight', v) }, '|',
    al('left', '왼쪽'), al('center', '가운데'), al('right', '오른쪽'), '|', cp('none', 'Aa'), cp('all', 'AA'), cp('small', 'Aᴀ'), '|',
    { label: '색 적용', act: () => applyTextProp('color', settings.color) }, { label: '편집', act: () => { const L2 = activeLayer(); if (L2.text) beginTextEdit(L2); else toast('텍스트 레이어를 고르세요'); } }]);
  const sel = document.createElement('select'); sel.title = '글꼴';
  for (const [v, n] of TEXT_FONTS) sel.add(new Option(n, v)); sel.add(new Option('글꼴 추가…', '+')); sel.value = t.family || 'sans-serif';
  sel.onchange = () => {
    if (sel.value !== '+') return applyTextProp('family', sel.value);
    sel.value = t.family || 'sans-serif'; const inp = document.createElement('input'); inp.type = 'file';
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { applyTextProp('family', Fonts.css(await Fonts.add(f))); showTextBar(); } catch (err) { console.error(err); toast('글꼴 추가 실패: ' + (err && err.message || err)); } }; inp.click();
  };
  $('toolOpts').prepend(sel);
  refreshBar = showTextBar;
}

$('lyRaster').onclick = rasterizeActiveLayer;
function rasterizeActiveLayer() {
  const L = activeLayer(); if (L.vec) return VecLayer.toPixels(L); if (!L.text) return;
  if (textEdit && textEdit.L === L) endTextEdit();
  const t = L.text, box = L.textBox; delete L.text; delete L.textBox;
  history.push({ label: '텍스트 래스터화', undo: () => { L.text = t; L.textBox = box; }, redo: () => { delete L.text; delete L.textBox; } });
  refreshAll();
};
