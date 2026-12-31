'use strict';









const Shapes = (() => {
  const LIST = [
    ['flower', '잎'], ['banner', '배너'], ['comic', '만화 효과'], ['flourish', '장식'],
    ['circle', '원'], ['square', '사각형'], ['polygon3', '삼각형'], ['polygon4', '마름모'],
    ['polygon5', '오각형'], ['polygon6', '육각형'], ['polygon7', '칠각형'], ['polygon8', '팔각형'],
  ];
  const defs = new Map();


  const SvgShape = {
    mul: (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]],
    nums: s => (String(s || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number),
    matrix(s) {
      let m = [1, 0, 0, 1, 0, 0];
      for (const [, f, a] of String(s || '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
        const v = this.nums(a), r = (v[0] || 0) * Math.PI / 180, c = Math.cos(r), z = Math.sin(r), t = f === 'skewX' || f === 'skewY' ? Math.tan(r) : 0;
        const k = f === 'matrix' && v.length === 6 ? v : f === 'translate' ? [1, 0, 0, 1, v[0] || 0, v[1] || 0] : f === 'scale' ? [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]
          : f === 'rotate' ? [c, z, -z, c, (v[1] || 0) - c * (v[1] || 0) + z * (v[2] || 0), (v[2] || 0) - z * (v[1] || 0) - c * (v[2] || 0)] : f === 'skewX' ? [1, 0, t, 1, 0, 0] : f === 'skewY' ? [1, t, 0, 1, 0, 0] : null;
        if (k) m = this.mul(m, k);
      }
      return m;
    },
    path(tag, at) {
      const n = k => parseFloat(at(k)) || 0, oval = (x, y, a, b) => a > 0 && b > 0 ? `M${x - a} ${y}A${a} ${b} 0 1 0 ${x + a} ${y}A${a} ${b} 0 1 0 ${x - a} ${y}Z` : null;
      if (tag === 'path') return (at('d') || '').trim() || null;
      if (tag === 'circle') return oval(n('cx'), n('cy'), n('r'), n('r'));
      if (tag === 'ellipse') return oval(n('cx'), n('cy'), n('rx'), n('ry'));
      if (tag === 'polygon' || tag === 'polyline') { const v = this.nums(at('points')); if (v.length < 6) return null; let d = ''; for (let i = 0; i + 1 < v.length; i += 2) d += `${i ? 'L' : 'M'}${v[i]} ${v[i + 1]}`; return d + 'Z'; }
      if (tag !== 'rect') return null;
      const x = n('x'), y = n('y'), w = n('width'), h = n('height'); if (!(w > 0 && h > 0)) return null;
      const a = Math.min(w / 2, at('rx') != null ? n('rx') : n('ry')), b = Math.min(h / 2, at('ry') != null ? n('ry') : n('rx'));
      return a > 0 && b > 0 ? `M${x + a} ${y}H${x + w - a}A${a} ${b} 0 0 1 ${x + w} ${y + b}V${y + h - b}A${a} ${b} 0 0 1 ${x + w - a} ${y + h}H${x + a}A${a} ${b} 0 0 1 ${x} ${y + h - b}V${y + b}A${a} ${b} 0 0 1 ${x + a} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    },
    SKIP: ['defs', 'clippath', 'mask', 'symbol', 'marker', 'pattern', 'metadata', 'style', 'script', 'text', 'foreignobject', 'lineargradient', 'radialgradient', 'filter'],
    read(svg) {
      if (!svg || String(svg.localName).toLowerCase() !== 'svg') throw new Error('SVG 파일이 아니에요');
      const vb = this.nums(svg.getAttribute('viewBox')), vw = vb[2] || parseFloat(svg.getAttribute('width')), vh = vb[3] || parseFloat(svg.getAttribute('height'));
      if (!(vw > 0 && vh > 0)) throw new Error('SVG 의 크기를 알 수 없어요');
      const parts = []; let line = false;
      const prop = (e, k) => { const m = new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;!]+)`, 'i').exec(e.getAttribute('style') || ''); return (m ? m[1] : e.getAttribute(k) || '').trim().toLowerCase(); };
      const walk = (e, m, fill, rule) => {
        const tag = String(e.localName).toLowerCase(); if (this.SKIP.includes(tag) || prop(e, 'display') === 'none') return;
        fill = prop(e, 'fill') || fill; rule = prop(e, 'fill-rule') || rule; if (e !== svg) m = this.mul(m, this.matrix(e.getAttribute('transform')));
        const d = this.path(tag, k => e.getAttribute(k));
        if (d) { if (fill === 'none' || fill === 'transparent') line = true; else { parts.push({ d, m, ...(rule === 'evenodd' ? { even: 1 } : {}) }); } }
        for (const c of e.children) walk(c, m, fill, rule);
      };
      walk(svg, [1, 0, 0, 1, -(vb[0] || 0), -(vb[1] || 0)], '', '');
      if (!parts.length) throw new Error(line ? '선만 있는 SVG 라 모양으로 쓸 수 없어요 (채워진 도형이 필요해요)' : 'SVG 안에서 도형을 찾지 못했어요');
      return { vw, vh, parts };
    },
  };
  const MAX_ONE = 300000, MAX_ALL = 1500000;
  const mine = () => settings.shapeMine || [];
  const build = o => ({ id: o.id, name: o.name, vw: o.vw, vh: o.vh, parts: o.parts.map(({ d, m, even }) => { const p = new Path2D(); p.addPath(new Path2D(d), new DOMMatrix(m)); return { p, r: even ? 'evenodd' : 'nonzero' }; }) });
  async function addSvg(file) {
    const o = SvgShape.read(new DOMParser().parseFromString(await file.text(), 'image/svg+xml').documentElement), size = JSON.stringify(o).length;
    if (size > MAX_ONE || size + JSON.stringify(mine()).length > MAX_ALL) throw new Error('도형이 너무 복잡해서 넣을 수 없어요');
    o.id = 'my' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); o.name = file.name.replace(/\.svg$/i, '').slice(0, 40) || '내 모양';
    const old = mine(); settings.shapeMine = [...old, o]; saveSettings();
    if (JSON.parse(localStorage.getItem('palette.settings') || '{}').shapeMine?.length !== old.length + 1) { settings.shapeMine = old; saveSettings(); throw new Error('저장 공간이 모자라요'); }
    defs.set(o.id, build(o)); return defs.get(o.id);
  }
  function removeMine(id) {
    settings.shapeMine = mine().filter(o => o.id !== id); settings.shapeRecent = (settings.shapeRecent || []).filter(x => x !== id); if (settings.shapeId === id) settings.shapeId = 'flower'; saveSettings(); defs.delete(id);
    if (cur && cur.def.id === id) place(defs.get('flower') || cur.def); drawMine(); drawRecents();
  }
  let loading = null;

  async function loadAll() {
    if (loading) return loading;
    loading = (async () => {
      for (const [id, name] of LIST) {
        try {
          const r = await fetch(`assets/studio/shapes/shape.${id}.svg`);
          if (!r.ok) continue;
          const svg = new DOMParser().parseFromString(await r.text(), 'image/svg+xml').documentElement;
          const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
          let vw = vb[2] || parseFloat(svg.getAttribute('width')), vh = vb[3] || parseFloat(svg.getAttribute('height'));
          const ox = vb[0] || 0, oy = vb[1] || 0;
          const p = new Path2D();
          for (const el of svg.querySelectorAll('path')) {
            const d = el.getAttribute('d'); if (!d) continue;
            p.addPath(new Path2D(d), new DOMMatrix().translate(-ox, -oy));
          }
          if (!(vw > 0 && vh > 0)) continue;
          defs.set(id, { id, name, parts: [{ p, r: 'nonzero' }], vw, vh });
        } catch (e) { console.warn('모양 건너뜀', id, e); }
      }
      for (const o of mine()) try { defs.set(o.id, build(o)); } catch (e) { console.warn('내 모양 건너뜀', o.id, e); }
    })();
    return loading;
  }


  let cur = null, prev = null;
  let drag = null;
  const HS = 9;

  function place(def) {
    if (cur && cur.doc === doc) cur = { ...cur, def, w: cur.w / cur.def.vw * def.vw, h: cur.h / cur.def.vh * def.vh };
    else { const k = Math.min(doc.w, doc.h) / 3 / Math.max(def.vw, def.vh); cur = { doc, def, cx: doc.w / 2, cy: doc.h / 2, w: def.vw * k, h: def.vh * k, rot: 0, flip: false }; prev = null; }
    settings.shapeId = def.id; saveSettings(); showBar(); requestRender();
  }
  // A shape is placed on one artwork and drawn only there. Once another artwork is open, the old shape is
  // dropped and a fresh one is placed here, so the bar never fills a shape the user cannot see.
  function onThisDoc(say) {
    if (!cur || cur.doc === doc) return !!cur;
    const d = cur.def; cur = null; prev = null; drag = null;
    if (doc && tool === 'shape') { place(d); if (say) toast('이 작품에 모양을 새로 놓았어요 — 위치를 확인한 뒤 다시 누르세요'); }
    return false;
  }

  function matrix(c = cur) {
    return new DOMMatrix().translate(c.cx, c.cy).rotate(c.rot * 180 / Math.PI).scale(c.flip ? -1 : 1, 1)
      .translate(-c.w / 2, -c.h / 2).scale(c.w / c.def.vw, c.h / c.def.vh);
  }
  const plain = d => d.parts.length === 1 && d.parts[0].r === 'nonzero';
  function docPath(m0) { const m = m0 ? m0.multiply(matrix()) : matrix(), list = cur.def.parts.map(({ p, r }) => { const q = new Path2D(); q.addPath(p, m); return { p: q, r }; }); return { list, fill(x) { for (const { p, r } of list) x.fill(p, r); } }; }


  function symMats() {
    const s = settings.symmetry, one = new DOMMatrix();
    if (!s || s === 'off') return [one];
    const o = mirrorPoints(s, 0, 0, 0), u = mirrorPoints(s, 1, 0, 0), v = mirrorPoints(s, 0, 1, 0);
    return [one, ...o.map((p, i) => new DOMMatrix([u[i].x - p.x, u[i].y - p.y, v[i].x - p.x, v[i].y - p.y, p.x, p.y]))];
  }
  function fillPaths() { return symMats().map(docPath); }
  function local(pt) {
    const dx = pt.x - cur.cx, dy = pt.y - cur.cy, c = Math.cos(-cur.rot), s = Math.sin(-cur.rot);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }
  const scaleNow = () => Math.hypot(viewM.a, viewM.b), SNAP_SIZE = 7.5, SNAP_POS = 9.8;

  const near = (a, b, k, lim) => Math.abs(a) * k <= lim && Math.abs(b) * k <= lim;
  const put = (s, c) => { const q = Math.cos(s.rot), z = Math.sin(s.rot); return { x: c.x * q - c.y * z, y: c.x * z + c.y * q }; };
  function resized(s, b, u, w, h, k) {
    for (const o of [s, b]) if (o && near(w - o.w, h - o.h, k, SNAP_SIZE)) { w = o.w; h = o.h; break; }
    const d = put(s, { x: u[0] * (w - s.w) / 2, y: u[1] * (h - s.h) / 2 }); return { w, h, cx: s.cx + d.x, cy: s.cy + d.y };
  }
  function movedTo(s, b, x, y, k) { for (const o of [s, b]) if (o && near(x - o.cx, y - o.cy, k, SNAP_POS)) return { cx: o.cx, cy: o.cy }; return { cx: x, cy: y }; }
  function turned(s, b, a, step) {
    const base = s.rot * 180 / Math.PI, wrap = v => v - 360 * Math.round(v / 360), r = b ? wrap(base + a - b.rot * 180 / Math.PI) : 9;
    return wrap(Math.abs(wrap(a)) > 2 && Math.abs(r) <= 2 ? base + a - r : base + snapTurn(base, a, step)) * Math.PI / 180;
  }
  function handles() {
    const w = cur.w / 2, h = cur.h / 2, k = 1 / scaleNow();
    return [
      ['c', -w, -h], ['c', w, -h], ['c', w, h], ['c', -w, h],
      ['x', -w, 0], ['x', w, 0], ['y', 0, -h], ['y', 0, h],
      ['r', 0, -h - 50 * k],
    ];
  }


  const shapeTool = {
    async enter() { await loadAll(); if (tool !== 'shape') return; if (!cur || cur.doc !== doc) { const d = defs.get(settings.shapeId) || defs.get('flower'); if (!d) return openPanel(); place(d); } else showBar(); requestRender(); },
    again() { if ($('panelShape').classList.contains('hidden')) openPanel(); else closePanel(); },
    leave() { closePanel(); $('toolOpts').classList.add('hidden'); drag = null; requestRender(); },
    down(pt) {
      if (!onThisDoc(false)) return;
      const l = local(pt), k = 1 / scaleNow(), rr = (HS + 8) * k;
      for (const [t, hx, hy] of handles()) if (Math.hypot(l.x - hx, l.y - hy) <= rr) { drag = { t, u: [Math.sign(hx), Math.sign(hy)], start: { ...cur }, p0: pt }; return; }
      if (Math.abs(l.x) <= cur.w / 2 && Math.abs(l.y) <= cur.h / 2) { drag = { t: 'm', start: { ...cur }, p0: pt }; return; }
      drag = null;
    },
    move(pt) {
      if (!drag) return;
      const s = drag.start, k = scaleNow(), dx = pt.x - drag.p0.x, dy = pt.y - drag.p0.y; TouchKey.say();
      if (drag.t === 'm') Object.assign(cur, movedTo(s, prev, s.cx + dx, s.cy + dy, k));
      else if (drag.t === 'r') { const a = p => Math.atan2(p.y - s.cy, p.x - s.cx); cur.rot = turned(s, prev, (a(pt) - a(drag.p0)) * 180 / Math.PI, xfStep()); }
      else {
        const [ux, uy] = drag.u, o = put(s, { x: -ux * s.w / 2, y: -uy * s.h / 2 }), e = put(s, { x: ux * s.w / 2, y: uy * s.h / 2 }), v = drag.t === 'c' ? { x: drag.p0.x - s.cx - o.x, y: drag.p0.y - s.cy - o.y } : { x: e.x - o.x, y: e.y - o.y };
        const f = Math.max(8 / k / Math.max(s.w, s.h), 1 + (dx * v.x + dy * v.y) / (v.x * v.x + v.y * v.y || 1)); Object.assign(cur, resized(s, prev, drag.u, drag.t === 'y' ? s.w : s.w * f, drag.t === 'x' ? s.h : s.h * f, k));
      }
      requestRender();
    },
    up() { if (drag && ['cx', 'cy', 'w', 'h', 'rot'].some(k => cur[k] !== drag.start[k])) prev = drag.start; drag = null; TouchKey.say(); },
    cancel() { if (drag) Object.assign(cur, drag.start); drag = null; requestRender(); },
  };
  extTools.shape = shapeTool;


  function bboxRect() {
    const m = matrix(), box = [[0, 0], [cur.def.vw, 0], [cur.def.vw, cur.def.vh], [0, cur.def.vh]].map(([x, y]) => m.transformPoint(new DOMPoint(x, y)));
    const pts = symMats().flatMap(k => box.map(p => k.transformPoint(p)));
    const x0 = Math.max(0, Math.floor(Math.min(...pts.map(p => p.x))) - 2), y0 = Math.max(0, Math.floor(Math.min(...pts.map(p => p.y))) - 2);
    const x1 = Math.min(doc.w, Math.ceil(Math.max(...pts.map(p => p.x))) + 2), y1 = Math.min(doc.h, Math.ceil(Math.max(...pts.map(p => p.y))) + 2);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }
  function paint(erase) {
    if (!onThisDoc(true)) return;
    if (typeof liveBake === 'function') liveBake();
    if (typeof Groups !== 'undefined' && !Groups.out()) return;
    const L = typeof paintTarget === 'function' ? paintTarget() : activeLayer(), r = bboxRect();
    if (!r) return toast('모양이 캔버스 밖에 있어요');
    if (L.adjustment) return toast('픽셀 레이어나 조정 레이어의 마스크를 선택하세요');
    if (L.text && !L.isMask) return toast('텍스트 레이어예요 — 래스터화한 뒤 칠하세요');
    if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) return;
    if (!activeLayer().visible) return toast('숨긴 레이어에는 칠할 수 없어요');
    const color = L.isMask ? '#ffffff' : settings.color;
    if (L.vec) {
      const clip = VecLayer.selRings(), ops = fillPaths().map(p => { const m = mk(doc.w, doc.h); p.fill(m.getContext('2d')); return { k: 'r', q: VecLayer.rings(m, p), color, ...(erase ? { erase: true } : inkO(L)), ...(clip ? { clip } : {}) }; }).filter(o => o.q.length);
      VecLayer.apply(L, ops, erase ? '모양 지우기' : '모양 채우기'); used(); refreshAll(); return;
    }
    const before = L.ctx.getImageData(r.x, r.y, r.w, r.h);
    const x = L.ctx; x.save(); if (!erase) x.globalAlpha = inkAlpha(L);
    // With read noise the shape goes on its own canvas first, so that the shift stays off the art inside its box.
    if (selection || readNoise()) {
      const t = mk(r.w, r.h), tx = t.getContext('2d');
      tx.translate(-r.x, -r.y); tx.fillStyle = selection || erase ? '#000' : color; for (const p of fillPaths()) p.fill(tx);
      tx.setTransform(1, 0, 0, 1, 0, 0);
      if (selection) { tx.globalCompositeOperation = 'destination-in'; tx.drawImage(selection.mask, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); }
      x.globalCompositeOperation = erase ? 'destination-out' : (L.alphaLock ? 'source-atop' : 'source-over');
      if (selection && !erase) { tx.globalCompositeOperation = 'source-in'; tx.fillStyle = color; tx.fillRect(0, 0, r.w, r.h); }
      x.drawImage(settle(t), r.x, r.y);
    } else {
      x.globalCompositeOperation = erase ? 'destination-out' : (L.alphaLock ? 'source-atop' : 'source-over');
      x.fillStyle = erase ? '#000' : color; for (const p of fillPaths()) p.fill(x);
    }
    x.restore();
    const after = L.ctx.getImageData(r.x, r.y, r.w, r.h);
    history.push(pixelEntry(L, r, before, after, erase ? '모양 지우기' : '모양 채우기')); used();
    refreshAll(); if (typeof refreshLayerThumbs === 'function') refreshLayerThumbs();
  }
  function toSelection() {
    if (!onThisDoc(true)) return;
    const p = docPath(), m = mk(doc.w, doc.h), x = m.getContext('2d'); x.fillStyle = '#fff'; p.fill(x);
    applySelectionMask(m, plain(cur.def) ? p.list[0].p : null); selectTool('select');
  }
  function toMask() { if (!onThisDoc(true)) return; const m = mk(doc.w, doc.h), x = m.getContext('2d'); x.fillStyle = '#fff'; for (const p of fillPaths()) p.fill(x); Masks.add(m); }

  let barFor = null; const inMask = () => !!(doc.maskEdit && activeLayer().mask);
  function showBar() {
    const flip = { label: '↔ 뒤집기', act: () => { if (onThisDoc(true)) { cur.flip = !cur.flip; requestRender(); } } };
    optsBar((barFor = inMask()) ? [{ label: '표시', act: () => paint(TouchKey.first) }, { label: '숨기기', act: () => paint(true) }, '|', flip]
      : [{ label: '🪣 채우기', act: () => paint(TouchKey.first) }, { label: '⌫ 지우기', act: () => paint(true) }, { label: '◩ 마스크', act: toMask }, { label: '⬚ 선택', act: toSelection }, '|', flip]);
  }



  const recentAdd = (list, id) => list.includes(id) ? list : [id, ...list].slice(0, 4);
  function used() { const r = settings.shapeRecent || [], n = recentAdd(r, cur.def.id); if (n !== r) { settings.shapeRecent = n; saveSettings(); drawRecents(); } }
  function cell(d) {
    const b = document.createElement('button'); b.className = 'shape-cell'; b.title = d.name; b.dataset.id = d.id;
    const c = mk(120, 120), x = c.getContext('2d'), k = Math.min(96 / d.vw, 96 / d.vh);
    x.translate((120 - d.vw * k) / 2, (120 - d.vh * k) / 2); x.scale(k, k); x.fillStyle = '#4a4a4a'; for (const { p, r } of d.parts) x.fill(p, r); b.appendChild(c); return b;
  }
  function drawRecents() {
    const g = $('shapeRecent'); g.innerHTML = ''; const L = (settings.shapeRecent || []).map(id => defs.get(id)).filter(Boolean); $('shapeRecentRow').classList.toggle('hidden', !L.length);
    for (const d of L) { const b = cell(d); b.onclick = () => pickShape(d); g.append(b); } mark();
  }
  function drawMine() {
    const g = $('shapeMine'); g.innerHTML = '';
    for (const o of mine()) {
      const d = defs.get(o.id); if (!d) continue;
      const w = document.createElement('div'), b = cell(d), n = document.createElement('span'), x = document.createElement('button'); w.className = 'shape-own'; n.textContent = d.name; b.append(n); b.onclick = () => pickShape(d);
      x.className = 'shape-del'; x.textContent = '×'; x.title = '지우기'; x.setAttribute('aria-label', `${d.name} 지우기`); x.onclick = () => { if (confirm(`'${d.name}' 모양을 지울까요?`)) removeMine(d.id); }; w.append(b, x); g.append(w);
    }
    mark();
  }
  $('shapeAdd').onclick = () => $('fileShape').click();
  $('fileShape').onchange = async e => {
    const l = [...e.target.files]; e.target.value = ''; let last = null; await loadAll();
    for (const f of l) try { last = await addSvg(f); } catch (err) { console.error(err); toast(`${f.name}: ${err && err.message || err}`); }
    drawMine(); if (last) pickShape(last);
  };
  const mark = () => $('panelShape').querySelectorAll('.shape-cell').forEach(e => e.classList.toggle('sel', !!cur && e.dataset.id === cur.def.id)), pickShape = d => { place(d); mark(); };
  async function openPanel() {
    const P = $('panelShape'); closePanels(); P.classList.remove('hidden');
    const g = $('shapeGrid'); await loadAll(); drawRecents(); drawMine();
    if (g.childElementCount) return mark();
    if (!defs.size) { g.textContent = '모양 자산이 없어요 (assets/studio/shapes)'; return; }
    for (const [id] of LIST) {
      const d = defs.get(id); if (!d) continue;
      const b = cell(d), n = document.createElement('span'); n.textContent = d.name; b.appendChild(n);
      b.onclick = () => pickShape(d);
      g.appendChild(b);
    }
    mark();
  }
  function closePanel() { $('panelShape').classList.add('hidden'); }


  overlayFns.push((ctx, scale) => {
    if (cur && cur.doc !== doc && tool === 'shape' && $('gallery').classList.contains('hidden')) setTimeout(() => { if ($('gallery').classList.contains('hidden')) onThisDoc(false); });
    if (!cur || cur.doc !== doc || tool !== 'shape') return; if (barFor !== inMask()) showBar();
    ctx.save();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#6e6e6e'; for (const p of fillPaths()) p.fill(ctx); ctx.globalAlpha = 1;
    ctx.translate(cur.cx, cur.cy); ctx.rotate(cur.rot);
    const w = cur.w / 2, h = cur.h / 2, lw = 1.5 / scale, hr = HS / scale * 0.75;
    ctx.strokeStyle = '#1fa39a'; ctx.lineWidth = lw; ctx.setLineDash([]);
    ctx.strokeRect(-w, -h, cur.w, cur.h);
    ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(0, -h - 50 / scale); ctx.stroke();
    for (const [, hx, hy] of handles()) { ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
    ctx.restore();
  });

  return { loadAll, place, get current() { return cur; }, defs, LIST, _paint: paint, _toSelection: toSelection, _toMask: toMask, _recentAdd: recentAdd, _svg: SvgShape, addSvg, removeMine };
})();
