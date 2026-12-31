'use strict';

const PenTool = (() => {
  const $ = id => document.getElementById(id);

  const TILT_MIN = 0, TILT_MAX = 90, STEP = 5;
  let tilt = 0, queued = false;
  const fixed = () => !!settings.tiltFix;
  const lim = m => Math.max(TILT_MIN, Math.min(TILT_MAX, m));

  function draw() {
    queued = false;
    const s = $('tiltSlider'), b = $('tiltModeBtn'), k = (tilt - TILT_MIN) / (TILT_MAX - TILT_MIN), txt = Math.round(tilt) + '°';
    if (s) { s.querySelector('.fill').style.height = k * 100 + '%'; s.querySelector('.val').textContent = txt; s.setAttribute('aria-valuenow', Math.round(tilt)); s.setAttribute('aria-valuetext', (fixed() ? '고정 ' : '자동 ') + txt); }
    sum(); if (b) { b.textContent = fixed() ? '고정' : '자동'; b.dataset.active = String(fixed()); b.setAttribute('aria-pressed', String(fixed())); }
  }
  function fix(m) { tilt = lim(m); settings.tiltFix = { m: tilt }; draw(); saveSettings(); }
  function auto() { settings.tiltFix = null; draw(); saveSettings(); }

  function initTilt() {
    const s = $('tiltSlider'), b = $('tiltModeBtn'); if (!s) return;
    let on = false;
    const at = e => { const r = s.getBoundingClientRect(); fix(TILT_MIN + (TILT_MAX - TILT_MIN) * (1 - (e.clientY - r.top) / r.height)); };
    s.addEventListener('pointerdown', e => { e.preventDefault(); s.setPointerCapture(e.pointerId); on = true; at(e); });
    s.addEventListener('pointermove', e => { if (on) at(e); });
    for (const t of ['pointerup', 'pointercancel']) s.addEventListener(t, () => { on = false; });
    s.addEventListener('keydown', e => {
      const d = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP }[e.key];
      if (d) fix(tilt + d); else if (e.key === 'Escape') auto(); else return;
      e.preventDefault();
    });
    if (b) b.addEventListener('click', () => fixed() ? auto() : fix(tilt));
  }

  const sum = () => { const m = $('penSum'), d = $('dialVal'); if (m) m.textContent = `회전 ${d ? d.textContent : ''}\n기울기 ${Math.round(tilt)}°`; };
  function fold(on) { settings.penPanelFold = on; const p = $('penPanel'), f = $('penFold'); p.classList.toggle('fold', on); if (f) f.setAttribute('aria-expanded', String(!on)); sum(); clampPos(); }
  const under = (s, w) => s.left > window.innerWidth / 2 ? s.right - w : s.left;

  // 패널이 놓일 세로 범위: 상단 막대 아래부터 화면 아래(홈 표시줄 안전 영역 + 8 px) 위까지.
  // CSS #penPanel의 scroll-margin에 적힌 env()·calc 값을 px로 읽는다. 읽지 못하면 예전처럼 0 ~ innerHeight.
  function band(p) { const cs = getComputedStyle(p); return [parseFloat(cs.scrollMarginTop) || 0, window.innerHeight - (parseFloat(cs.scrollMarginBottom) || 0)]; }
  function avoid(p, r, hi) {
    const s = $('sidebar').getBoundingClientRect(), x = parseFloat(p.style.left) || 0, y = parseFloat(p.style.top) || 0, G = 8;
    if (!s.width || x >= s.right || x + r.width <= s.left || y >= s.bottom || y + r.height <= s.top) return;
    if (s.bottom + G + r.height <= hi) { p.style.left = under(s, r.width) + 'px'; p.style.top = s.bottom + G + 'px'; } else p.style.left = (s.left > window.innerWidth / 2 ? s.left - G - r.width : s.right + G) + 'px';
  }
  function clampPos() {
    const p = $('penPanel'), r = p.getBoundingClientRect(); if (!r.width) return;
    const [lo, hi] = band(p);
    p.style.left = Math.max(0, Math.min(parseFloat(p.style.left) || 0, window.innerWidth - r.width)) + 'px';
    p.style.top = Math.max(lo, Math.min(parseFloat(p.style.top) || 0, hi - r.height)) + 'px';
    avoid(p, r, hi);
  }
  function initPos() {
    const p = $('penPanel'), g = p.querySelector('.pen-grip'), pos = settings.penPanelPos, sb = $('sidebar').getBoundingClientRect(); let from = null;
    p.style.left = (pos ? pos.x : under(sb, p.getBoundingClientRect().width)) + 'px'; p.style.top = (pos ? pos.y : sb.bottom + 8) + 'px'; clampPos();
    g.addEventListener('pointerdown', e => { e.preventDefault(); g.setPointerCapture(e.pointerId); from = [e.clientX - (parseFloat(p.style.left) || 0), e.clientY - (parseFloat(p.style.top) || 0)]; });
    g.addEventListener('pointermove', e => { if (from) { p.style.left = e.clientX - from[0] + 'px'; p.style.top = e.clientY - from[1] + 'px'; } });
    for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, () => { if (!from) return; from = null; clampPos(); settings.penPanelPos = { x: parseFloat(p.style.left), y: parseFloat(p.style.top) }; saveSettings(); });
    window.addEventListener('resize', clampPos);
    const f = $('penFold'); if (f) f.addEventListener('click', () => { fold(!settings.penPanelFold); saveSettings(); });
    if (typeof ResizeObserver !== 'undefined') { const o = new ResizeObserver(() => { if (!from) clampPos(); }); o.observe(p); o.observe($('sidebar')); }
    fold(!!settings.penPanelFold);
  }

  function onPenTilt(info) {
    if (fixed()) return;
    tilt = lim(90 - info.alt); if (!queued) { queued = true; requestAnimationFrame(draw); }
  }
  function setNoTiltBrush(no) { const n = $('tiltNote'); if (n) n.classList.toggle('hidden', !no); }

  document.addEventListener('DOMContentLoaded', () => { if (!$('penPanel')) return; if (fixed()) tilt = lim(settings.tiltFix.m); initPos(); initTilt(); draw(); });
  return { onPenTilt, setNoTiltBrush, sum };
})();
