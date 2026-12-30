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
  function box() {
    if (_box) return _box; const v = document.getElementById('view'); if (!v) return null;
    _box = canvasOf(1, 1); _box.id = 'tipEdge'; v.after(_box); return _box;
  }
  const hide = () => { if (_box) _box.style.display = 'none'; };

  function paint(c, t) {
    const key = t ? [t.b.id, Math.round(t.size), t.aspect.toFixed(3), t.angle.toFixed(2), idOf(t.img)].join() : 'x'; if (key === _made) return; _made = key;
    if (!t) { c.width = c.height = CROSS; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, CROSS / 2, CROSS, 1); x.fillRect(CROSS / 2, 0, 1, CROSS); return; }
    const k = Math.min(1, TOP / t.size), D = Math.max(1, t.size * k), im = t.img, u = D / Math.max(im.width, im.height), n = Math.ceil(D * Math.max(1, t.aspect) * 1.42) + 4; c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(n / 2, n / 2); x.rotate(t.angle); x.scale(1, t.aspect); x.drawImage(im, -im.width * u / 2, -im.height * u / 2, im.width * u, im.height * u); x.setTransform(1, 0, 0, 1, 0, 0);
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
    // Only the pointer that draws moves the preview; a resting palm must not.
    const other = e => stroke ? stroke.pid !== e.pointerId : e.pointerType === 'touch';
    const leave = e => { if (stroke ? stroke.pid === e.pointerId : e.pointerType !== 'touch' || e.pointerId === _ptr.by) leavePreview(); };
    function track(e) {
      if (_ptr.center || other(e)) return;
      if (e.target !== canvas && !stroke) return leavePreview();
      const x = e.clientX - VL, y = e.clientY - VT;
      if (x < 0 || y < 0 || x > VW || y > VH) return leavePreview();
      _ptr.x = e.clientX; _ptr.y = e.clientY; _ptr.by = e.pointerId;
      _ptr.active = true;
      if (!mode()) return hide();
      if (!stroke && !e.buttons && doc) {
        _overlayDraw(null, viewScale(viewM));
      } else requestRender();
    }
    canvas.addEventListener('pointerenter', e => {
      if (e.pointerType === 'pen' && !e.buttons) track(e);
    }, { passive: true });
    document.addEventListener('pointermove', track, { passive: true, capture: true });
    // While a palm or finger rests on the screen, WebKit sends Pencil hover only as
    // mousemove and drops the pointermove (PointerCaptureController::pointerEventForMouseEvent).
    document.addEventListener('mousemove', e => {
      if (stroke || e.buttons || (_ptr.active && Math.abs(_ptr.x - e.clientX) < 1 && Math.abs(_ptr.y - e.clientY) < 1)) return;
      track(e);
    }, { passive: true, capture: true });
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
    paint(c, img && { b, img, size: Math.max(1, full), aspect: live ? 1 : st ? st.squash : b.aspect || 1, angle: live ? Math.atan2(viewM.b, viewM.a) + (b.angle || 0) - (head.angle || 0) : st ? st.angle : asgOf(b) * (b.angle || 0) });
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
