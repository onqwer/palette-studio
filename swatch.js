

const Swatch = (() => {
  const IO = () => (typeof BrushIO !== 'undefined' ? BrushIO : require('./brushio.js'))._test, rf = x => Math.sign(x) * Math.round(Math.abs(x));

  function mean(px) {
    const { hsvInt } = IO(); let a = 0, r = 0, g = 0, b = 0, s = 0, v = 0;
    for (let i = 0; i < px.length; i += 4) { const k = px[i + 3]; if (!k) continue; const h = hsvInt(px[i], px[i + 1], px[i + 2]); a += k; r += k * px[i]; g += k * px[i + 1]; b += k * px[i + 2]; s += k * h[1]; v += k * h[2]; }
    const n = Math.max(a, 1) * 255, rgb = [r / n, g / n, b / n], M = Math.max(...rgb), d = M - Math.min(...rgb); let h = 0;
    if (d) { h = M === rgb[0] ? (rgb[1] - rgb[2]) / d : M === rgb[1] ? (rgb[2] - rgb[0]) / d + 2 : (rgb[0] - rgb[1]) / d + 4; h = (h * 60 + 360) % 360; }
    return { rgb, hsb: [h, s / n, v / n] };
  }
  const rate = (a, b) => b < a ? (a > 0 ? (b - a) / a : 0) : a < 1 ? (b - a) / (1 - a) : 0;
  const delta = (mode, m, to) => mode ? [(to[0] - m.hsb[0]) / 360, rate(m.hsb[1], to[1]), rate(m.hsb[2], to[2])] : to.map((v, k) => rate(m.rgb[k], v));
  function tint(px, mode, d) {
    const { d255, hsvAdjust } = IO(), A = mode ? [rf(d[0] * 1530), rf(d[1] * 255), rf(d[2] * 255)] : d.map(v => rf(v * 255)), on = A.some(Boolean), out = new Uint8Array(px.length);
    const T = mode ? null : A.map(k => Uint8Array.from({ length: 256 }, (_, x) => d255(k < 0 ? (k + 255) * x : (255 - k) * x + k * 255)));
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3]; if (!a) continue; let c = [px[i], px[i + 1], px[i + 2]]; if (on) c = mode ? hsvAdjust(c[0], c[1], c[2], A) : [T[0][c[0]], T[1][c[1]], T[2][c[2]]];
      out[i] = d255(c[0] * a); out[i + 1] = d255(c[1] * a); out[i + 2] = d255(c[2] * a); out[i + 3] = a;
    }
    return out;
  }
  const flat = p => { const o = new Uint8Array(p.length); for (let i = 0; i < p.length; i += 4) { const a = p[i + 3]; if (a) { for (let k = 0; k < 3; k++) o[i + k] = Math.min(255, Math.round(p[i + k] * 255 / a)); o[i + 3] = a; } } return o; };

  let raw = null, base = null, cur = null, ver = 0, wait = 0;
  const paints = new Map();
  let now = null; const on = () => !!cur && (tool === 'brush' || tool === 'live');
  function sync() { if (!settings.swatch) return; const s = settings.swatch; hsv = on() ? (([h, x, v]) => ({ h, s: x, v }))(s.v && s.mode ? s.v : now.hsb) : hexToHsv(settings.color); setColor(settings.color, true, true); }
  function build() { const s = settings.swatch; cur = { w: raw.w, h: raw.h, px: tint(raw.px, s.mode, s.d) }; now = mean(flat(cur.px)); ver++; sync(); }

  const picked = id => typeof id === 'string' && id.startsWith('pick:'), find = id => picked(id) ? { pickId: id } : brushById(id);
  const sampleSize = (view, scale) => clampN(Math.round(view / scale), 10, 400), clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  async function prune() {
    const use = new Set([settings.swatch, ...settings.recent, ...(typeof recents === 'function' ? recents() : [])].filter(x => x && picked(x.id)).map(x => x.id));
    for (const k of await idbS('atelier', 'readonly', st => st.getAllKeys())) if (picked(k) && !use.has(k)) await idbS('atelier', 'readwrite', st => st.delete(k));
  }
  async function load(b) {
    if (b && b.pickId) { const r = await idbS('atelier', 'readonly', st => st.get(b.pickId)); if (!r) return false; raw = { w: r.w, h: r.h, px: new Uint8Array(r.px), d: [0, 0, 0] }; base = mean(raw.px); return true; }
    if (typeof AtelierLib !== 'undefined') await AtelierLib.ensure(b); const m = b && b.reservoirMask; if (!m) return false;
    raw = { w: m.w, h: m.h, px: m.raw || flat(m.px), d: m.adj || [0, 0, 0] }; base = mean(raw.px); return true;
  }

  const same = (a, b) => typeof a === 'string' || typeof b === 'string' ? a === b : a.id === b.id && a.mode === b.mode && a.d.every((v, i) => v === b.d[i]);
  function recentAdd(list, c, max = 100) {
    const r = [c, ...list.filter(x => !same(x, c))], ids = [];
    return r.filter(x => { if (typeof x === 'string') return true; if (!ids.includes(x.id)) ids.push(x.id); return ids.indexOf(x.id) < 6; }).slice(0, max);
  }
  return { mean, delta, tint, flat, sync, same, recentAdd, sampleSize,

    async sample(c) {
      const id = 'pick:' + Date.now().toString(36), px = new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
      raw = { w: c.width, h: c.height, px, d: [0, 0, 0] }; base = mean(px); settings.swatch = { id, mode: (settings.colorSpace || 'hsb') === 'rgb' ? 0 : 1, d: [0, 0, 0] }; build(); saveSettings();
      await idbS('atelier', 'readwrite', st => st.put({ id, w: c.width, h: c.height, px: px.slice().buffer })); prune().catch(err => console.error('견본 정리', err));
    },
    entry() { const s = settings.swatch, c = mk(48, 48), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 48, 48); x.drawImage(resvCanvas(cur), 0, 0, 48, 48); return { id: s.id, mode: s.mode, d: [...s.d], ...(s.v ? { v: [...s.v] } : {}), url: c.toDataURL('image/jpeg', .7) }; },
    async pick(e) { const b = find(e.id); if (!b || !await load(b)) return toast('이 견본의 그림을 찾을 수 없어요'); settings.swatch = { id: e.id, mode: e.mode, d: [...e.d], ...(e.v ? { v: [...e.v] } : {}) }; build(); saveSettings(); },
    get on() { return on(); }, get hex() { return rgbToHex(...now.rgb.map(v => v * 255)); },
    get cur() { return cur; }, get key() { return cur ? 's' + ver : settings.swatch ? 's' : 'c'; },
    async use(b) { if (!await load(b)) return; settings.swatch = { id: b.id, mode: 1, d: raw.d }; build(); saveSettings(); },
    drop() { settings.swatch = null; cur = raw = base = null; ver++; },

    async restore() {
      const s = settings.swatch, b = s ? find(s.id) : brushById(settings.tools.brush.brushId); if (s === null || !b || !b.multi && !b.pickId) { if (s) this.drop(); return; }
      if (!s) return this.use(b); if (await load(b)) { if (settings.swatch === s) build(); } else if (b.pickId) this.drop();
    },
    set(mode, to) { if (!on()) return; settings.swatch = { ...settings.swatch, mode, d: delta(mode, base, to), v: to }; if (!wait) wait = requestAnimationFrame(() => { wait = 0; if (cur) build(); }); },
    mode(m) { if (on() && settings.swatch.mode !== m) { settings.swatch = { id: settings.swatch.id, mode: m, d: [0, 0, 0] }; build(); } },
    url() { const c = mk(64, 64); c.getContext('2d').drawImage(resvCanvas(cur), 0, 0, 64, 64); return c.toDataURL(); },

    paint(n = 0) {
      if (!on()) return null; const id = ver + '|' + n; if (paints.has(id)) return paints.get(id);
      for (const k of paints.keys()) if (!k.startsWith(ver + '|')) paints.delete(k);
      let r = { w: cur.w, h: cur.h, px: flat(cur.px), key: id };
      if (n) { const c = mk(n, n), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.drawImage(resvCanvas(cur), 0, 0, n, n); r = { w: n, h: n, px: new Uint8Array(x.getImageData(0, 0, n, n).data), key: id }; }
      paints.set(id, r); return r;
    },

    of(b, cover) { return cover ? b.reservoirMask || null : cur || (settings.swatch && b.reservoirMask) || null; } };
})();
if (typeof module !== 'undefined') module.exports = Swatch;
