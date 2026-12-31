const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
// A small model of WebKit's canvas readback noise (Source/WebCore/html/CanvasNoiseInjection.cpp, CanvasBase.cpp):
// script drawing marks a dirty box; the next read changes every visible pixel in that box whose neighbours differ,
// writes the change back into the canvas and clears the box. putImageData, and drawImage of a canvas with no pending
// change, do not mark the box.
function makeSim(noisy) {
  const parse = s => {
    if (Array.isArray(s)) return s;
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + [...s.slice(1)].map(h => h + h).join('');
    let m = /^#([0-9a-f]{6})$/i.exec(s); if (m) { const v = parseInt(m[1], 16); return [v >> 16, v >> 8 & 255, v & 255, 255]; }
    m = /^rgba?\(([^)]*)\)$/.exec(s); if (m) { const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], p.length > 3 ? Math.round(p[3] * 255) : 255]; }
    throw new Error('colour ' + s);
  };
  const reads = [];
  const hash = (c, salt) => { let h = salt >>> 0; for (const v of c) { h = Math.imul(h ^ v, 2654435761) >>> 0; h ^= h >>> 13; } return h; };
  const noiseOf = (c, max) => { const v = hash(c, 0x9e37) % (2 * max); return v < max ? v - max : v - max + 1; };
  const near = (a, b, t) => a.every((v, k) => Math.abs(v - b[k]) <= t);
  class Canvas {
    constructor(w, h, name) { this.width = w; this.height = h; this.name = name || ''; this.px = new Uint8ClampedArray(w * h * 4); this.dirty = null; this._ctx = null; }
    getContext() { return this._ctx || (this._ctx = new Ctx(this)); }
    get(x, y) { const i = (y * this.width + x) * 4; return [...this.px.subarray(i, i + 4)]; }
    set(x, y, c) { this.px.set(c, (y * this.width + x) * 4); }
    mark(x, y, w, h) {
      const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(this.width, Math.ceil(x + w)), y1 = Math.min(this.height, Math.ceil(y + h)); if (x1 <= x0 || y1 <= y0) return;
      const d = this.dirty; this.dirty = d ? { x0: Math.min(d.x0, x0), y0: Math.min(d.y0, y0), x1: Math.max(d.x1, x1), y1: Math.max(d.y1, y1) } : { x0, y0, x1, y1 };
    }
    flush() {
      const d = this.dirty; this.dirty = null; if (!d || !noisy) return;
      const W = d.x1 - d.x0, H = d.y1 - d.y0, buf = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) buf.push(this.get(d.x0 + x, d.y0 + y));
      const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H ? buf[y * W + x] : null;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = buf[y * W + x]; if (!c[3]) continue;
        const top = y === 0, bot = y === H - 1, lef = x === 0, rig = x === W - 1;
        let pairs = [];
        if ((top || bot) && (lef || rig)) pairs = [];
        else if (top || bot) pairs = [[[-1, 0], [1, 0]]];
        else if (lef || rig) pairs = [[[0, -1], [0, 1]]];
        else pairs = [[[-1, 0], [1, 0]], [[0, -1], [0, 1]], [[-1, -1], [1, 1]], [[1, -1], [-1, 1]]];
        let flat = false, related = false;
        for (const [[ax, ay], [bx, by]] of pairs) {
          const a = at(x + ax, y + ay), b = at(x + bx, y + by); if (!a || !b) continue;
          if (!near(a, c, 8) && !near(b, c, 8)) continue;
          if (near(a, c, 1) && near(b, c, 1) && near(a, b, 1)) flat = true; else related = true;
        }
        if (flat) continue;
        const n = noiseOf(c, related ? 1 : 3), out = [...c], black = !c[0] && !c[1] && !c[2];
        for (let k = black ? 3 : 0; k < 4; k++) out[k] = Math.max(0, Math.min(255, c[k] + n));
        this.set(d.x0 + x, d.y0 + y, out);
      }
    }
  }
  class Ctx {
    constructor(c) { this.canvas = c; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.fillStyle = '#000'; this.imageSmoothingEnabled = true; this.t = [1, 0, 0, 1, 0, 0]; this.stack = []; }
    save() { this.stack.push([this.globalAlpha, this.globalCompositeOperation, this.fillStyle, [...this.t]]); }
    restore() { [this.globalAlpha, this.globalCompositeOperation, this.fillStyle, this.t] = this.stack.pop(); }
    setTransform(a, b, c, d, e, f) { this.t = [a, b, c, d, e, f]; }
    translate(x, y) { this.t[4] += x; this.t[5] += y; }
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: this.t[4], f: this.t[5] }; }
    blendPx(x, y, s, cover) {
      const C = this.canvas; if (x < 0 || y < 0 || x >= C.width || y >= C.height) return;
      const d = C.get(x, y), op = this.globalCompositeOperation, sa = s[3] / 255 * this.globalAlpha * cover, da = d[3] / 255;
      let out;
      if (op === 'copy') out = [s[0], s[1], s[2], sa * 255];
      else if (op === 'destination-out') out = [d[0], d[1], d[2], da * (1 - sa) * 255];
      else if (op === 'destination-in') out = [d[0], d[1], d[2], da * sa * 255];
      else if (op === 'source-in') out = [s[0], s[1], s[2], sa * da * 255];
      else if (op === 'source-atop') { const a = da; out = a ? [0, 1, 2].map(k => s[k] * sa + d[k] * (1 - sa)).concat(a * 255) : d; }
      else { const a = sa + da * (1 - sa); out = a ? [0, 1, 2].map(k => (s[k] * sa + d[k] * da * (1 - sa)) / a).concat(a * 255) : [0, 0, 0, 0]; }
      C.set(x, y, out.map(Math.round));
    }
    fillRect(x, y, w, h) {
      x += this.t[4]; y += this.t[5]; const c = parse(this.fillStyle);
      for (let j = Math.max(0, y); j < Math.min(this.canvas.height, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.canvas.width, x + w); i++) this.blendPx(i, j, c, 1);
      this.canvas.mark(x, y, w, h);
    }
    clearRect(x, y, w, h) { x += this.t[4]; y += this.t[5]; for (let j = Math.max(0, y); j < Math.min(this.canvas.height, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.canvas.width, x + w); i++) this.canvas.set(i, j, [0, 0, 0, 0]); }
    drawImage(src, ...a) {
      let sx = 0, sy = 0, sw = src.width, sh = src.height, dx, dy;
      if (a.length === 2) [dx, dy] = a; else if (a.length === 4) [dx, dy] = a; else [sx, sy, sw, sh, dx, dy] = a;
      dx += this.t[4]; dy += this.t[5];
      for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) { if (sx + i >= src.width || sy + j >= src.height || sx + i < 0 || sy + j < 0) continue; this.blendPx(dx + i, dy + j, src.get(sx + i, sy + j), 1); }
      if (src.dirty) this.canvas.mark(dx, dy, sw, sh);
    }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    putImageData(img, dx, dy) { for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) { const k = (j * img.width + i) * 4; if (dx + i < this.canvas.width && dy + j < this.canvas.height) this.canvas.set(dx + i, dy + j, img.data.subarray(k, k + 4)); } }
    getImageData(x, y, w, h) {
      reads.push(this.canvas.name); this.canvas.flush();
      const data = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data.set(this.canvas.get(x + i, y + j), (j * w + i) * 4);
      return { width: w, height: h, data };
    }
  }
  return { Canvas, mk: (w, h, name) => new Canvas(w, h, name), reads };
}
const src = fs.readFileSync(require.resolve('../shapes.js'), 'utf8').replace(/\r/g, '');
const part = src.slice(src.indexOf('  function paint(erase) {'), src.indexOf('\n  function toSelection'));

const settle = c => { c.getContext('2d').getImageData(0, 0, 1, 1); return c; };
function run({ sel = false, noise = true, erase = false } = {}) {
  const sim = makeSim(noise), L = sim.mk(8, 8, "layer"), art = [];
  const img = L.getContext('2d').createImageData(8, 8);
  for (let i = 0; i < 64; i++) { const c = [20 + i * 53 % 200, 30 + i * 97 % 190, 40 + i * 29 % 180, 255]; art.push(c); img.data.set(c, i * 4); }
  L.getContext('2d').putImageData(img, 0, 0);
  const layer = { ctx: L.getContext('2d'), canvas: L, visible: true }, entries = [];
  let selection = null;
  if (sel) { const m = sim.mk(8, 8, 'mask'), mi = m.getContext('2d').createImageData(8, 8); mi.data.fill(255); m.getContext('2d').putImageData(mi, 0, 0); selection = { mask: m }; }
  const ctx = vm.createContext({
    mk: sim.mk, onThisDoc: () => true, cur: {}, doc: { w: 8, h: 8 }, settings: { color: '#c81e1e' }, selection,
    activeLayer: () => layer, bboxRect: () => ({ x: 1, y: 1, w: 6, h: 6 }), layerLocked: () => false, inkAlpha: () => 1,
    fillPaths: () => [{ fill: c => c.fillRect(1, 1, 2, 2) }, { fill: c => c.fillRect(5, 5, 2, 2) }],
    pixelEntry: (...a) => a, history: { push: e => entries.push(e) }, used() {}, refreshAll() {}, toast: m => { throw new Error(m); },
    readNoise: () => noise, settle,
  });
  vm.runInContext(part + '\nthis.paint = paint;', ctx);
  ctx.paint(erase);
  return { after: L.getContext('2d').getImageData(0, 0, 8, 8).data, art, entries };
}
const inShape = i => { const x = i % 8, y = i / 8 | 0; return (x >= 1 && x < 3 && y >= 1 && y < 3) || (x >= 5 && x < 7 && y >= 5 && y < 7); };
const px = (d, i) => [...d.subarray(i * 4, i * 4 + 4)];

for (const sel of [false, true]) for (const erase of [false, true]) test(`Shape ${erase ? 'erase' : 'fill'}${sel ? ' inside a selection' : ''} leaves the art around it alone under Safari readback noise`, () => {
  const { after, art, entries } = run({ sel, erase });
  assert.equal(entries.length, 1);
  for (let i = 0; i < 64; i++) {
    if (!inShape(i)) { assert.deepEqual(px(after, i), art[i], 'pixel ' + i); continue; }
    const g = px(after, i);
    if (erase) assert.ok(g[3] <= 3, 'erased ' + i);
    else assert.ok(Math.abs(g[0] - 200) <= 3 && Math.abs(g[1] - 30) <= 3 && Math.abs(g[2] - 30) <= 3, 'shape ' + i);
  }
});
test('Where reading back is exact the shape is still filled straight onto the layer', () => {
  const { after } = run({ noise: false });
  assert.deepEqual(px(after, 9), [200, 30, 30, 255]);
});
