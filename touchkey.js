

const TouchKeyCore = (() => {
  const NEAR = 28, FAR = 118, DBL = 500, AXIS = 75, TAP2 = 350;
  const make = () => ({ state: 0, locked: false, at: null, moved: false, last: -1e9 });
  function press(k, x, y) { k.at = [x, y]; k.moved = false; if (!k.locked) k.state = 1; }

  function drag(k, x, y) {
    if (!k.at) return null; const d = Math.hypot(x - k.at[0], y - k.at[1]);
    if (d > FAR) k.moved = true; if (k.moved) return 'move';
    if (!k.locked) k.state = d > NEAR ? 2 : 1; return null;
  }
  function release(k, t) {
    if (!k.at) return; k.at = null; const twice = !k.moved && t - k.last < DBL; k.last = twice || k.moved ? -1e9 : t;
    if (twice) { k.locked = !k.locked; k.state = k.locked ? 1 : 0; } else if (!k.locked) k.state = 0; else if (!k.moved) k.state = 3 - k.state;
  }
  function cancel(k) { k.at = null; k.last = -1e9; if (!k.locked) k.state = 0; }

  function axis(s, on, x, y) {
    if (!on) { s.axis = 0; s.x = x; s.y = y; return [x, y]; }
    if (!s.axis) s.axis = Math.abs(x) > Math.abs(y) ? 1 : 2;
    if (s.axis === 2) { if (Math.abs((s.x || 0) - x) > AXIS) { s.axis = 1; s.y = y; } } else if (Math.abs((s.y || 0) - y) > AXIS) { s.axis = 2; s.x = x; }
    if (s.axis === 1) s.x = x; else s.y = y; return [s.x || 0, s.y || 0];
  }
  const LIQ = { warp: 'recon', twirl: 'twirlccw', pucker: 'bloat', bloat: 'pucker', left: 'right' };
  const liquify = (tool, state) => state === 2 ? (tool === 'smooth' ? tool : 'recon') : state === 1 ? LIQ[tool] || tool : tool;
  return { NEAR, FAR, AXIS, TAP2, make, press, drag, release, cancel, axis, liquify };
})();

if (typeof document !== 'undefined' && typeof settings !== 'undefined') {
var TouchKey = {
  k: TouchKeyCore.make(), el: null, hint: null,
  get on() { return settings.touchKey !== false; },
  get first() { return this.on && this.k.state === 1; }, get second() { return this.on && this.k.state === 2; },

  get wipe() { return this.first && (tool === 'brush' || tool === 'smudge' || tool === 'vector'); },
  get swap() { return this.wipe && settings.touchErase === 'eraser'; },
  get dry() { return this.first && tool === 'live'; },
  flip(mode) { return this.first ? (mode === 'add' ? 'sub' : 'add') : mode; },
  off() { this.k.locked = false; this.k.state = 0; },

  axisDoc(s, dx, dy) {
    const { a, b, c, d } = viewM, [x, y] = TouchKeyCore.axis(s, this.first, a * dx + c * dy, b * dx + d * dy), n = a * d - b * c; this.say();
    return s.axis ? [(d * x - c * y) / n, (a * y - b * x) / n] : [dx, dy];
  },
  text() {
    const s = this.k.state, t = tool, liq = t === 'liquify' && opts.liq.tool; if (!this.on || !s || !((typeof stroke !== 'undefined' && stroke) || extActive)) return '';
    if (typeof tDrag !== 'undefined' && t === 'move' && tDrag) {
      const d = tDrag;
      if (s === 1) { if (d.kind === 'move' && d.ax?.axis) return d.ax.axis === 1 ? 'X 위치 제한' : 'Y 위치 제한'; if (d.kind === 'scale' || d.kind === 'stretch') return '중앙부터 크기 조절'; if (d.kind === 'rot') return '회전하는 동안 15°로 스냅'; if (xfMode === 'distort' && d.kind !== 'qmove') return '기울이기'; }
      if (s === 2 && (d.kind === 'corner' || d.kind === 'edge') && xfMode !== 'persp') return '반대쪽 가장자리 제한';
    }
    const g = typeof Aids !== 'undefined' && Aids.drag; if (g) return s !== 1 ? '' : g.kind === 'rot' ? '회전하는 동안 15°로 스냅' : g.kind === 'move' ? (g.ax?.axis ? (g.ax.axis === 1 ? 'X 위치 제한' : 'Y 위치 제한') : '') : '중앙부터 크기 조절';
    if (s === 1) {
      if (this.wipe) return this.swap ? '지우개' : '브러시로 지우기'; if (t === 'live') return brushById(T().brushId).oil ? '드라이 브러시' : '순수한 물';
      if (t === 'fill') return '영역 지우기'; if (t === 'shape') return '지우기';
      if (t === 'select') return ['rect', 'ellipse', 'ngon'].includes(opts.selShape) ? '고정 비율' : ['lasso', 'wand'].includes(opts.selShape) ? (opts.selMode === 'add' ? '제거' : '추가') : '';
    }
    if (s === 2 && t === 'vector') return '세그먼트 트리밍';
    if (liq) { const to = TouchKeyCore.liquify(liq, s); return to === liq ? '' : { recon: '재구성', twirlccw: '시계 반대 방향으로 돌리기', bloat: '볼록', pucker: '오목', right: '오른쪽으로 밀기' }[to]; }
    return '';
  },
  say() { const t = this.text(); if (this.hint.textContent !== t) this.hint.textContent = t; this.hint.classList.toggle('hidden', !t); },
  sync() {
    const { k, el } = this; if (!settings.touchKeyAt) this.place(); el.classList.toggle('hidden', !this.on); el.classList.toggle('s1', k.state === 1); el.classList.toggle('s2', k.state === 2); el.classList.toggle('lock', k.locked); this.say();
  },
  place() {
    const R = 59, W = innerWidth, H = innerHeight, edge = Math.max(0, ...['sidebar', 'penPanel', 'rightrail', 'layerThumbs'].map(i => $(i)).filter(e => e && e.getBoundingClientRect().left < W * .3).map(e => e.getBoundingClientRect().right)), p = settings.touchKeyAt || [Math.max(.08, (edge + R + 6) / W), .66];
    this.el.style.left = Math.min(W - R, Math.max(R, p[0] * W)) + 'px'; this.el.style.top = Math.min(H - R, Math.max(R, p[1] * H)) + 'px';
  },
  init() {
    const el = this.el = document.createElement('div'); el.id = 'touchKey'; el.innerHTML = '<i class="o"></i><i class="i"></i>'; document.body.appendChild(el);
    this.hint = document.createElement('div'); this.hint.id = 'touchHint'; this.hint.className = 'hidden'; document.body.appendChild(this.hint);
    let id = null; const k = this.k, end = f => e => { if (e.pointerId !== id) return; id = null; f(e); if (k.moved) saveSettings(); this.sync(); if (typeof requestRender === 'function') requestRender(); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (id != null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch {} TouchKeyCore.press(k, e.clientX, e.clientY); this.sync(); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (TouchKeyCore.drag(k, e.clientX, e.clientY)) { settings.touchKeyAt = [e.clientX / innerWidth, e.clientY / innerHeight]; this.place(); } this.sync(); });
    el.addEventListener('pointerup', end(e => TouchKeyCore.release(k, e.timeStamp))); el.addEventListener('pointercancel', end(() => TouchKeyCore.cancel(k)));
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('resize', () => this.place()); addEventListener('blur', () => { id = null; TouchKeyCore.cancel(k); this.sync(); });
    const c = $('optTouchKey'), s = $('optTouchErase'); c.checked = this.on; s.value = settings.touchErase || 'brush';
    c.onchange = () => { settings.touchKey = c.checked; this.off(); saveSettings(); this.sync(); }; s.onchange = () => { settings.touchErase = s.value; saveSettings(); this.sync(); };
    this.place(); this.sync();
  },

  tapLayer(L) {
    const s = this.on ? this.k.state : 0; if (!s) { this.tap = null; return false; } const now = performance.now(), t = this.tap, twice = t && t.L === L && t.s === s && now - t.t < TouchKeyCore.TAP2;
    if (s === 2) { this.tap = twice ? null : { L, s, t: now }; if (twice) this.others(L); return twice; }
    if (twice) { this.tap = null; Multi.set = t.multi; doc.active = Math.max(0, doc.layers.indexOf(t.act)); this.show([L], !L.visible, '레이어 표시'); return true; }
    this.tap = { L, s, t: now, act: activeLayer(), multi: Multi.set && new Set(Multi.set) }; if (!Multi.set) Multi.start(); if (!(Multi.set.has(L) && Multi.set.size === 1)) Multi.toggle(L); return true;
  },
  others(L) {
    const O = doc.layers.filter(l => l !== L), on = O.filter(l => l.visible); if (on.length) { this.hid = on; return this.show(on, false, '다른 레이어 숨기기'); }
    const back = O.filter(l => this.hid?.includes(l)); this.hid = null; if (back.length) this.show(back, true, '다른 레이어 표시');
  },
  show(S, v, label) { const put = x => { for (const l of S) l.visible = x; }; put(v); history.push({ label, bytes: 0, undo: () => put(!v), redo: () => put(v) }); refreshAll(); },
};
TouchKey.init(); addEventListener('load', () => setTimeout(() => TouchKey.sync(), 600)); overlayFns.push((ctx, scale) => { TouchKey.say(); VecTool.drawTrim(ctx, scale); });
{ const s = selectTool; selectTool = function (...a) { const t = tool, r = s.apply(this, a); if (tool !== t) TouchKey.off(); TouchKey.sync(); return r; }; }
}
if (typeof module !== 'undefined') module.exports = TouchKeyCore;
