'use strict';

const PCurve = (() => {
  const SIZE = 224, HIT = 20, MAX = 5, EDGE = 0.01;
  const byX = (a, b) => a[0] - b[0] || a[1] - b[1];

  function slopes(P) {
    const n = P.length - 1; if (n < 1) return P.map(() => 1);
    const h = [], al = [], c = Array(n + 1).fill(0), l = [1], mu = [0], z = [0], b = [], d = [];
    for (let i = 0; i < n; i++) h[i] = P[i + 1][0] - P[i][0];
    for (let i = 1; i < n; i++) al[i] = 3 * (P[i + 1][1] - P[i][1]) / h[i] - 3 * (P[i][1] - P[i - 1][1]) / h[i - 1];
    for (let i = 1; i < n; i++) { l[i] = 2 * (P[i + 1][0] - P[i - 1][0]) - h[i - 1] * mu[i - 1]; mu[i] = h[i] / l[i]; z[i] = (al[i] - h[i - 1] * z[i - 1]) / l[i]; }
    for (let i = n - 1; i >= 0; i--) { c[i] = z[i] - mu[i] * c[i + 1]; b[i] = (P[i + 1][1] - P[i][1]) / h[i] - h[i] * (c[i + 1] + 2 * c[i]) / 3; d[i] = (c[i + 1] - c[i]) / 3 / h[i]; }
    return [...b, b[n - 1] + 2 * c[n - 1] * h[n - 1] + 3 * d[n - 1] * h[n - 1] ** 2];
  }
  const withSlopes = P => { const m = slopes(P); return P.map((p, i) => [p[0], p[1], m[i]]); };

  function model(list) {
    const M = { pts: list.map(p => [p[0], p[1]]), drag: false, fresh: false };
    M.seq = M.pts.slice(); M.sel = M.seq[M.seq.length - 1];
    M.hit = (x, y) => M.pts.find(p => Math.hypot(p[0] - x, p[1] - y) * SIZE < HIT) || null;
    M.press = (x, y) => {
      const p = M.hit(x, y); if (p) { M.sel = p; M.drag = true; return false; }
      if (M.pts.length >= MAX || M.pts.some(q => q[0] === x)) return false;
      const q = [x, y]; M.pts.push(q); M.pts.sort(byX); M.seq.push(q); M.sel = q; return true;
    };
    M.move = (x, y) => {
      if (!M.drag) return false; const q = [clamp(x, 0, 1), clamp(y, 0, 1)], s = M.sel, first = M.pts[0], last = M.pts[M.pts.length - 1];
      if (M.pts.some(p => p !== s && (p[0] === q[0] || p[1] === q[1])) || (first[0] < EDGE && q[0] <= first[0] && s !== first) || (last[0] < EDGE && q[0] <= last[0] && s !== last)) return false;
      s[0] = q[0]; s[1] = q[1]; M.pts.sort(byX); M.seq = [...M.seq.filter(p => p !== s), s]; return true;
    };
    M.up = () => { const d = M.drag; M.drag = false; return d; };
    M.remove = () => { if (M.pts.length <= 2) return false; const s = M.sel; M.pts = M.pts.filter(p => p !== s); M.seq = M.seq.filter(p => p !== s); M.sel = M.seq[M.seq.length - 1]; return true; };
    M.curve = () => withSlopes(M.pts);
    return M;
  }

  let box = null;
  const el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const listOf = s => s === 'c' && atelierPtsOk(settings.atelierPts) || ATELIER_PSENS[s] || ATELIER_PCURVE;
  function open() {
    if (box) return; closePanels();
    let sens = settings.atelierSens, gain = sens === 6 || (sens === 'c' && !!settings.atelierPtsGain), M = model(listOf(sens)), curve = listOf(sens);
    const dpr = window.devicePixelRatio || 1, canvas = (w, h, id) => { const c = el('canvas', { id, width: Math.round(w * dpr), height: Math.round(h * dpr) }); c.style.width = w + 'px'; c.style.height = h + 'px'; c.getContext('2d').scale(dpr, dpr); return c; };
    const cv = canvas(SIZE + 16, SIZE + 16, 'pcCurve'), area = canvas(286, 360, 'pcArea');
    const slider = el('input', { type: 'range', min: 0, max: 4, step: 1, id: 'pcSlider' }), trash = el('button', { id: 'pcTrash', textContent: '점 삭제' }), reset = el('button', { id: 'pcReset', textContent: '재설정' });
    const wipe = () => { const x = area.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, area.width, area.height); x.restore(); };
    const dim = on => slider.classList.toggle('dim', on);
    function draw() {
      const x = cv.getContext('2d'), css = getComputedStyle(cv), line = css.color; x.clearRect(0, 0, SIZE + 16, SIZE + 16); x.save(); x.translate(8, 8);
      x.strokeStyle = line; x.globalAlpha = .25; x.lineWidth = 1; for (let i = 0; i <= 4; i++) { const k = SIZE / 4 * i; x.beginPath(); x.moveTo(k, 0); x.lineTo(k, SIZE); x.moveTo(0, k); x.lineTo(SIZE, k); x.stroke(); } x.globalAlpha = 1;
      x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= SIZE; i++) x.lineTo(i, SIZE * (1 - atelierEval(curve, i / SIZE))); x.stroke();
      for (const p of M.pts) { x.beginPath(); x.arc(p[0] * SIZE, SIZE * (1 - p[1]), p === M.sel ? 8 : 4, 0, 7); x.fillStyle = css.backgroundColor; x.fill(); x.stroke(); }
      x.restore(); trash.disabled = M.pts.length <= 2;
    }
    const preset = s => { sens = s; gain = s === 6; curve = listOf(s); M = model(curve); dim(!(s >= 0 && s <= 4)); wipe(); draw(); };
    const edited = () => { sens = 'c'; curve = M.curve(); dim(true); wipe(); draw(); };
    slider.value = sens >= 0 && sens <= 4 ? sens : 4; dim(!(sens >= 0 && sens <= 4)); slider.oninput = () => preset(+slider.value);
    slider.onpointerdown = () => { if (slider.classList.contains('dim')) { const v = +slider.value; requestAnimationFrame(() => { if (+slider.value === v) preset(v); }); } };
    trash.onclick = () => { if (M.remove()) edited(); }; reset.onclick = () => { preset(6); slider.value = 4; };
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - 8) / SIZE, 1 - (e.clientY - r.top - 8) / SIZE]; };
    let pid = null;
    cv.onpointerdown = e => { e.preventDefault(); if (pid !== null) return; const [x, y] = at(e); if (x < 0 || y < 0 || x > 1 || y > 1) { if (!M.hit(x, y)) return; } pid = e.pointerId; try { cv.setPointerCapture(pid); } catch {              } if (M.press(x, y)) edited(); else draw(); };
    cv.onpointermove = e => { if (e.pointerId === pid && M.move(...at(e))) { curve = M.curve(); draw(); } };
    cv.onpointerup = cv.onpointercancel = e => { if (e.pointerId !== pid) return; pid = null; if (M.up() && JSON.stringify(curve) !== JSON.stringify(listOf(sens)) ) edited(); };

    let st = null;
    const press = e => { const p = e.pointerType === 'pen' ? pressureOf(e) : .5; return atelierEval(curve, clamp(gain ? p * IPAD_PEN_GAIN : p, 0, 1)); };
    const spot = e => { const r = area.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    area.onpointerdown = e => {
      e.preventDefault(); if (st) return; try { area.setPointerCapture(e.pointerId); } catch {              }
      const [x, y] = spot(e), b = brushById(T().brushId), p = press(e), real = tool === 'brush' && b && !b.wc && !b.oil && !b.rib && !b.vec && (!b.atelier || b._loaded), size = Math.min(T().size, 80);
      st = { id: e.pointerId, real, sp: p, t: e.timeStamp, size, x, y, s: real ? { mode: 'paint', brush: b, size, ptype: 'pen', opacity: 1, tip: coloredTip(b, settings.color), bbox: { x0: 0, y0: 0, x1: 0, y1: 0 }, lx: x, ly: y, lp: p, carry: 0 } : null };
    };
    area.onpointermove = e => {
      if (!st || e.pointerId !== st.id) return; const x = area.getContext('2d');
      for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const [X, Y] = spot(c), d = Math.min(1, Math.max(0, c.timeStamp - st.t) / 300); st.t = c.timeStamp; st.sp += (press(c) - st.sp) * (d / (d + .4));
        if (st.real) { const saved = sctx; sctx = x; try { strokeTo(st.s, X, Y, st.sp, { mag: 0, az: 0 }); } catch (err) { console.error(err); st.real = false; } finally { sctx = saved; } }
        else { x.strokeStyle = settings.color; x.lineCap = 'round'; x.lineWidth = Math.max(.5, st.size * st.sp); x.beginPath(); x.moveTo(st.x, st.y); x.lineTo(X, Y); x.stroke(); }
        st.x = X; st.y = Y;
      }
    };
    area.onpointerup = area.onpointercancel = () => { st = null; };
    const close = () => { box.remove(); box = null; };
    const done = () => {
      settings.atelierSens = sens; if (sens === 'c') { settings.atelierPts = curve.map(p => p.slice()); settings.atelierPtsGain = gain; }
      settings.curve = 1;
      saveSettings(); syncOptions(); close();
    };
    box = el('div', { id: 'pcurveBox' }, el('div', { className: 'dlg' }, el('h3', { textContent: '스타일러스 압력' }),
      el('div', { className: 'pc-cols' },
        el('div', { className: 'pc-left' }, el('div', { className: 'pc-ends' }, el('span', { textContent: '가볍게' }), el('span', { textContent: '무겁게' })), slider, cv, el('div', { className: 'row-btns' }, trash, reset)),
        el('div', { className: 'pc-right' }, el('button', { id: 'pcWipe', textContent: '테스트 영역 지우기', onclick: wipe }), area)),
      el('div', { className: 'row-btns' }, el('button', { id: 'pcCancel', textContent: '취소', onclick: close }), el('button', { id: 'pcDone', className: 'primary', textContent: '완료', onclick: done }))));
    document.body.append(box); draw();
  }
  return { open, model, slopes, withSlopes };
})();
if (typeof document !== 'undefined' && document.getElementById('optPCurve')) document.getElementById('optPCurve').onclick = PCurve.open;
