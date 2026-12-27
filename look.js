'use strict';

const Look = {
  dark: false, right: false, ws: '#e1e1e1',
  mq: typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null,
  isDark(theme, sys) { return theme === 'dark' || (theme !== 'light' && !!sys); },
  apply(s) {
    this.dark = this.isDark(s.theme, this.mq && this.mq.matches); this.right = s.toolSide === 'right'; this.ws = this.dark ? '#252525' : '#e1e1e1';
    const r = document.documentElement; r.classList.toggle('dark', this.dark); r.classList.toggle('tool-right', this.right);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = this.dark ? '#323232' : '#f5f5f5';
  },

  beside(pop, btn, gap) {
    const r = btn.getBoundingClientRect(), L = r.left + r.width / 2 < innerWidth / 2;
    pop.style.left = L ? r.right + gap + 'px' : 'auto'; pop.style.right = L ? 'auto' : innerWidth - r.left + gap + 'px'; return r;
  },
  init(s, save, redraw) {
    const t = document.getElementById('optTheme'), p = document.getElementById('optToolSide');
    t.value = s.theme || 'system'; p.value = s.toolSide || 'left';
    const go = () => { this.apply(s); redraw(); };
    t.onchange = () => { s.theme = t.value; save(); go(); };
    p.onchange = () => {
      s.toolSide = p.value; const e = document.getElementById('penPanel'), w = e ? e.getBoundingClientRect().width : 0;
      if (e && w) { const x = Math.max(0, innerWidth - (parseFloat(e.style.left) || 0) - w); e.style.left = x + 'px'; if (s.penPanelPos) s.penPanelPos.x = x; }
      save(); go(); dispatchEvent(new Event('resize'));
    };
    if (this.mq && this.mq.addEventListener) this.mq.addEventListener('change', go);
    go();
  },
};
if (typeof document !== 'undefined') { try { Look.apply(JSON.parse(localStorage.getItem('palette.settings')) || {}); } catch { Look.apply({}); } }
if (typeof module !== 'undefined') module.exports = Look;
