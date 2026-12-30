'use strict';

const BrushDial = (() => {
  const $ = id => document.getElementById(id);

  let _brush = null;
  let _ready = false;

  const _tipCache = new WeakMap();

  const _ptr = {
    x: -9999, y: -9999,

    active: false,

    center: false,
  };

  const DEG = 180 / Math.PI;
  const RAD = Math.PI / 180;
  const radToDeg = r => (r || 0) * DEG;
  const degToRad = d => d * RAD;

  const clamp180 = d => {
    const r = ((d % 360) + 360) % 360;
    return r > 180 ? r - 360 : r;
  };

  const asgOf = b => (b && b.atelier) ? -1 : 1;

  let _base = 0, _rot = 0;
  const angleOf = () => _base + asgOf(_brush) * degToRad(_rot), untouched = b => Math.abs((b.angle || 0) - angleOf()) < 1e-9;
  function _sync(b) {
    if (b !== _brush) { if (_brush && _rot && untouched(_brush)) _brush.angle = _base; _brush = b; _base = b ? b.angle || 0 : 0; _rot = 0; }
    else if (b && !untouched(b)) { _base = b.angle || 0; _rot = 0; }
  }
  function _turn(d) { _rot = clamp180(d); _brush.angle = angleOf(); _updateDialUI(_rot, _rot); HairLab.changed(); if (typeof requestRender === 'function') requestRender(); }

  function _updateDialUI(vDeg, dispDeg) {
    const needle = $('dialNeedle');
    const val = $('dialVal');
    if (needle) needle.setAttribute('transform', `rotate(${vDeg}, 52, 52)`);
    if (val) val.textContent = Math.round(dispDeg) + '\u00b0';
    if (typeof PenTool !== 'undefined' && PenTool.sum) PenTool.sum();
  }

  function _isDisabled() {
    if (!_brush) return typeof tool !== 'undefined' && tool === 'live';
    // Bristle heads can turn; a plain live tip only turns through its own setting.
    if (_brush.wc || _brush.oil) return !HairLab.config(_brush).enabled;
    return typeof tool !== 'undefined' && tool === 'live';
  }

  function _applyDisabled(disabled) {
    const wrap = $('dialWrap');
    if (wrap) {
      wrap.style.opacity = disabled ? '0.4' : '';
      wrap.style.pointerEvents = disabled ? 'none' : '';
    }
    const svg = $('dialSvg');
    if (svg) {
      svg.setAttribute('aria-disabled', String(disabled));
      svg.setAttribute('tabindex', disabled ? '-1' : '0');
    }
  }

  function update(b) {
    _sync(b);
    if (!_ready) _init();
    if (!b) return;
    _updateDialUI(_rot, _rot);
    _applyDisabled(_isDisabled());
  }

  function _buildDialTicks() {
    const svg = $('dialSvg');
    if (!svg) return;
    const NS  = 'http://www.w3.org/2000/svg';
    const CX = 52, CY = 52;
    const needle = $('dialNeedle');
    for (let a = 0; a < 360; a += 15) {
      const isLong = a % 90 === 0;
      const r1  = isLong ? 36 : 42;
      const r2  = 47;
      const rad = (a - 90) * Math.PI / 180;
      const ln  = document.createElementNS(NS, 'line');
      ln.setAttribute('x1', (CX + r1 * Math.cos(rad)).toFixed(2));
      ln.setAttribute('y1', (CY + r1 * Math.sin(rad)).toFixed(2));
      ln.setAttribute('x2', (CX + r2 * Math.cos(rad)).toFixed(2));
      ln.setAttribute('y2', (CY + r2 * Math.sin(rad)).toFixed(2));
      ln.setAttribute('stroke', isLong ? '#999' : '#ccc');
      ln.setAttribute('stroke-width', isLong ? '1.5' : '1');

      svg.insertBefore(ln, needle || null);
    }
  }

  function _init() {
    _ready = true;
    const svg = $('dialSvg');
    if (!svg) return;
    _buildDialTicks();

    svg.setAttribute('role', 'slider');
    svg.setAttribute('aria-label', '\ube0c\ub7ec\uc2dc \ud68c\uc804 \uac01\ub3c4');
    svg.setAttribute('tabindex', '0');

    let _dragging = false;
    let _startPtrAngle = 0;
    let _startVisualDeg = 0;
    let _lastTap = 0;

    const _getCenter = () => {
      const rect = svg.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };

    const _ptrAngleDeg = (cx, cy, ex, ey) =>
      Math.atan2(ex - cx, -(ey - cy)) * DEG;

    const _angleDelta = (curr, start) => {
      let d = curr - start;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      return d;
    };

    svg.addEventListener('pointerdown', e => {
      if (_isDisabled()) return;
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);

      const now = Date.now();
      if (now - _lastTap < 300) {

        if (_brush) _turn(0);
        _lastTap = 0;
        _dragging = false;
        _ptr.center = false; _ptr.active = false;
        if (typeof requestRender === 'function') requestRender();
        return;
      }
      _lastTap = now;

      _dragging = true;
      _ptr.center = true; _ptr.active = true;
      const c = _getCenter();
      _startPtrAngle = _ptrAngleDeg(c.x, c.y, e.clientX, e.clientY);
      _sync(_brush); _startVisualDeg = _rot;
    }, { passive: false });

    svg.addEventListener('pointermove', e => {
      if (!_dragging || !_brush) return;
      e.preventDefault();
      const c = _getCenter();
      const currAngle = _ptrAngleDeg(c.x, c.y, e.clientX, e.clientY);
      const delta = _angleDelta(currAngle, _startPtrAngle);
      _turn(_startVisualDeg + delta);
    }, { passive: false });

    const _endDrag = () => {
      if (!_dragging) return;
      _dragging = false;
      _ptr.center = false; _ptr.active = false;
      if (typeof requestRender === 'function') requestRender();
    };
    svg.addEventListener('pointerup', _endDrag);
    svg.addEventListener('pointercancel', _endDrag);

    svg.addEventListener('keydown', e => {
      if (_isDisabled() || !_brush) return;
      const delta = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!delta) return;
      e.preventDefault();
      _turn(_rot + delta);
    });
  }

  function edge(a, w, h, cut = 128) {
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x] >= cut ? 1 : 0, o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] >= cut && on(x - 1, y) + on(x + 1, y) + on(x, y - 1) + on(x, y + 1) < 4) o[y * w + x] = 1;
    return o;
  }
  const TOP = 1024, CROSS = 28;
  let _box = null, _made = '';
  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function tipImage(b) {
    const m = b.tipRawMask;
    if (!m) {
      if (b.atelier && !b.tipCalc && !b.rib && !b._loaded && typeof AtelierLib !== 'undefined') { AtelierLib.ensure(b).then(() => requestRender(), () => {}); return null; }
      return typeof baseTip === 'function' ? baseTip(b) : null;
    }
    if (_tipCache.has(m)) return _tipCache.get(m);
    const c = canvasOf(m.w, m.h), x = c.getContext('2d'), d = x.createImageData(m.w, m.h); for (let i = 0; i < m.w * m.h; i++) d.data[i * 4 + 3] = m.a[i];
    x.putImageData(d, 0, 0); _tipCache.set(m, c); return c;
  }
  // Live brushes have no plain stamp. Their head is drawn once per setting and reused.
  const HEAD = 384, _heads = new Map();
  function liveHead(b) {
    const stamp = BrushShelf.live(b).tip || null;
    const key = JSON.stringify([settings.hair?.[b.id], b.wcs, b.tipName, b.tipFit, b.tipGeometry]);
    let h = _heads.get(b.id);
    if (!h) _heads.set(b.id, h = { img: null, key: '', stamp: null });
    if (h.key === key && h.stamp === stamp) {
      // While the dial turns, reuse the picture and redraw it once the angle rests.
      if (h.angle !== b.angle && h.want !== b.angle) { h.want = b.angle; clearTimeout(h.timer); h.timer = setTimeout(() => { h.key = ''; requestRender(); }, 150); }
      return h;
    }
    h.key = key; h.stamp = stamp; clearTimeout(h.timer);
    (h.view ||= HairView.prepare(b)).then(view => {
      if (h.key !== key || h.stamp !== stamp) return;
      const c = canvasOf(HEAD, HEAD), x = c.getContext('2d', { willReadFrequently: true });
      view.paint(x, HEAD, HEAD, 'section', stamp);
      const d = x.getImageData(0, 0, HEAD, HEAD);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 40 ? 255 : 0;
      x.putImageData(d, 0, 0); h.img = c; h.angle = h.want = b.angle; requestRender();
    }).catch(() => { h.view = null; });
    return h;
  }
  const _ids = new WeakMap(); let _next = 0;
  const idOf = img => { if (!_ids.has(img)) _ids.set(img, ++_next); return _ids.get(img); };
  // Heads that turn with the stroke: follow it with the same easing as the engine.
  const _way = { brush: null, stroke: null, state: {} };
  function follow(e) {
    if (!stroke || !(stroke.brush.wc || stroke.brush.oil)) return;
    if (_way.stroke !== stroke) Object.assign(_way, { stroke, brush: stroke.brush, state: {} });
    const p = HairLab.config(stroke.brush), at = toDoc(e.clientX - VL, e.clientY - VT);
    if (p.enabled && !HairLab.held(p)) HairLab.advance(_way.state, p, at.x, at.y, stroke.size, e.pressure || .5);
  }
  function wayOf(b) {
    if (_way.brush !== b) return 0;
    const p = HairLab.config(b); return p.enabled && !HairLab.held(p) ? _way.state.angle || 0 : 0;
  }
  function box() {
    if (_box) return _box; const v = document.getElementById('view'); if (!v) return null;
    _box = canvasOf(1, 1); _box.id = 'tipEdge'; v.after(_box); return _box;
  }
  const hide = () => { if (_box) _box.style.display = 'none'; };

  function paint(c, t) {
    const key = t ? [t.b.id, Math.round(t.size), t.aspect.toFixed(3), t.angle.toFixed(2), (t.view || 0).toFixed(2), !!t.flip, idOf(t.img)].join() : 'x'; if (key === _made) return; _made = key;
    if (!t) { c.width = c.height = CROSS; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, CROSS / 2, CROSS, 1); x.fillRect(CROSS / 2, 0, 1, CROSS); return; }
    const k = Math.min(1, TOP / t.size), D = Math.max(1, t.size * k), im = t.img, u = D / Math.max(im.width, im.height), n = Math.ceil(D * Math.max(1, t.aspect) * 1.42) + 4; c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(n / 2, n / 2); if (t.view) x.rotate(t.view); if (t.flip) x.scale(1, -1); x.rotate(t.angle); x.scale(1, t.aspect); x.drawImage(im, -im.width * u / 2, -im.height * u / 2, im.width * u, im.height * u); x.setTransform(1, 0, 0, 1, 0, 0);
    const d = x.getImageData(0, 0, n, n), a = new Uint8Array(n * n); let mx = 0; for (let i = 0; i < a.length; i++) { a[i] = d.data[i * 4 + 3]; if (a[i] > mx) mx = a[i]; }
    const e = edge(a, n, n, mx >= 128 ? 128 : Math.max(1, mx / 2));
    for (let i = 0; i < e.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = d.data[i * 4 + 3] = e[i] ? 255 : 0; } x.putImageData(d, 0, 0);
  }

  function _registerOverlay() {
    if (typeof overlayFns === 'undefined') {
      window.addEventListener('load', _registerOverlay, { once: true });
      return;
    }

    const sizeSlider = $('sizeSlider');
    if (sizeSlider) {
      sizeSlider.addEventListener('pointerdown', () => {
        _ptr.center = true; _ptr.active = true;
      }, { passive: true });
      const _sliderEnd = () => {
        _ptr.center = false; _ptr.active = false;
        if (typeof requestRender === 'function') requestRender();
      };
      sizeSlider.addEventListener('pointerup', _sliderEnd, { passive: true });
      sizeSlider.addEventListener('pointercancel', _sliderEnd, { passive: true });
    }

    // Use the same stamp and crosshair before and during a stroke.
    const canvas = $('view');
    function leavePreview() {
      if (!_ptr.center) { _ptr.active = false; hide(); }
    }
    // Tell the inputs apart by contact, not by name: a finger or palm has gone through
    // pointerdown and is in contacts, a hovering pencil has not, whatever type it reports.
    const touching = e => e.pointerId != null && contacts.has(e.pointerId);
    function role(e) {
      if (stroke && stroke.pid === e.pointerId) return 'draw';
      if (touching(e) || e.buttons) return 'rest';
      // A palm read as a drawing finger must not hide the pencil above it.
      return stroke && stroke.ptype === 'pen' ? 'rest' : 'hover';
    }
    let hoverAt = -1e9, hovers = 0;
    function track(e) {
      const is = role(e);
      if (_ptr.center || is === 'rest') return;
      if (is === 'draw' && stroke.ptype === 'touch' && performance.now() - hoverAt < 300) return;
      const x = e.clientX - VL, y = e.clientY - VT, inside = x >= 0 && y >= 0 && x <= VW && y <= VH;
      if (!inside || (is === 'hover' && e.target !== canvas && document.elementFromPoint(e.clientX, e.clientY) !== canvas)) { report(e, is, 'off'); return leavePreview(); }
      if (is === 'hover') { hoverAt = performance.now(); hovers++; }
      _ptr.x = e.clientX; _ptr.y = e.clientY; _ptr.by = e.pointerId;
      _ptr.active = true;
      if (!mode()) { report(e, is, 'disabled'); return hide(); }
      if (is === 'draw') follow(e);
      if (is === 'hover' && doc) _overlayDraw(null, viewScale(viewM)); else requestRender();
      report(e, is, _box && _box.style.display !== 'none' ? 'shown' : 'tool');
    }
    function leave(e) {
      if (stroke && stroke.ptype === 'pen' && stroke.pid !== e.pointerId) return;
      if (e.pointerType === 'touch' && e.pointerId !== _ptr.by) return;
      leavePreview();
    }
    // Input display (settings): what the canvas really receives from the pencil in the air.
    const WHY = { shown: '\ubaa8\uc591 \ud45c\uc2dc\ub428', off: '\uce94\ubc84\uc2a4 \ubc16', disabled: '\ubbf8\ub9ac\ubcf4\uae30 \uaebc\uc9d0', tool: '\uc774 \ub3c4\uad6c\ub294 \ud45c\uc2dc \uc5c6\uc74c' };
    let info = null;
    function report(e, is, why) {
      if (!settings.showInput) { if (info) info.hidden = true; return; }
      if (!info) { info = document.createElement('div'); info.id = 'hoverInfo'; document.body.append(info); }
      info.hidden = false;
      const n = { pencil: 0, finger: 0, palm: 0 }; for (const c of contacts.values()) n[c.kind] = (n[c.kind] || 0) + 1;
      info.textContent = `\uacf5\uc911 \uc2e0\ud638 ${hovers}\ud68c \u00b7 ${e ? `${e.pointerType || 'mouse'} ${e.type} \u00b7 ${WHY[why]}` : '\ub300\uae30 \uc911'} \u00b7 \ub2ff\uc740 \uc190\uac00\ub77d ${n.finger} \u00b7 \uc190\ubc14\ub2e5 ${n.palm} \u00b7 \ud39c\uc2ac ${n.pencil}`;
    }
    for (const name of ['pointermove', 'pointerover'])
      document.addEventListener(name, track, { passive: true, capture: true });
    // While a palm or finger rests on the screen, WebKit sends Pencil hover only as
    // mousemove and drops the pointermove (PointerCaptureController::pointerEventForMouseEvent).
    for (const name of ['mousemove', 'mouseover']) document.addEventListener(name, e => {
      if (_ptr.active && Math.abs(_ptr.x - e.clientX) < 1 && Math.abs(_ptr.y - e.clientY) < 1) return;
      track(e);
    }, { passive: true, capture: true });
    for (const name of ['pointerdown', 'pointerup', 'pointercancel']) document.addEventListener(name, () => report(null), { passive: true });
    $('optShowInput')?.addEventListener('change', () => report(null));
    report(null);
    canvas.addEventListener('mouseleave', () => { if (!stroke) leavePreview(); }, { passive: true });
    for (const name of ['pointerleave', 'pointercancel'])
      canvas.addEventListener(name, leave, { passive: true });
    window.addEventListener('blur', leavePreview);
    document.addEventListener('visibilitychange', leavePreview);

    document.addEventListener('pointerup', leave, { passive: true });
    document.addEventListener('pointerleave', () => {
      if (!_ptr.center) { _ptr.active = false; hide(); }
    }, { passive: true });

    overlayFns.push(_overlayDraw);
  }

  const mode = () => typeof settings === 'undefined' ? 0 : settings.brushPreview | 0;
  const DRAWS = ['brush', 'live', 'eraser', 'smudge', 'vector', 'vecEraser'];

  function _overlayDraw(ctx, scale) {
    if (!mode() || !_ptr.active || typeof T !== 'function' || typeof brushById !== 'function' || typeof tool === 'undefined' || !DRAWS.includes(tool)) return hide();
    const curB = brushById(T().brushId); if (curB && curB !== _brush && !_ptr.center) { _sync(curB); _updateDialUI(0, 0); _applyDisabled(_isDisabled()); }
    const b = curB || _brush, c = box(); if (!b || !c) return;
    const st = typeof stroke !== 'undefined' && stroke && stroke.brush === b ? stroke.tipNow : null;

    const live = b.wc || b.oil; let head;
    const img = mode() !== 1 || ['vector', 'vecEraser'].includes(tool) || b.rib ? null : live ? (head = liveHead(b)).img : tipImage(b);
    const full = (st ? st.size : T().size) * scale * DPR / (img && live ? HairView.SCALE[b.wc ? 'wc' : 'oil'] : 1);
    paint(c, img && { b, img, size: Math.max(1, full), aspect: live ? 1 : st ? st.squash : b.aspect || 1, view: live ? Math.atan2(viewM.b, viewM.a) : 0, flip: !!live && viewM.a * viewM.d < viewM.b * viewM.c, angle: live ? wayOf(b) + (b.angle || 0) - (head.angle || 0) : st ? st.angle : asgOf(b) * (b.angle || 0) });
    const z = img ? Math.max(1, full / TOP) : 1, x = _ptr.center ? VL + VW / 2 : _ptr.x, y = _ptr.center ? VT + VH / 2 : _ptr.y, w = c.width * z;
    Object.assign(c.style, { display: 'block', width: w / DPR + 'px', height: w / DPR + 'px', transform: `translate(${Math.round(x * DPR - w / 2) / DPR}px, ${Math.round(y * DPR - w / 2) / DPR}px)` });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _registerOverlay);
  } else {
    setTimeout(_registerOverlay, 0);
  }

  return { update, edge };
})();
