'use strict';

const $ = id => document.getElementById(id);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// Safari's fingerprinting protection shifts pixels of an area drawn with shapes when it is first read, and copying such
// a canvas marks the target too. One read before the copy keeps the shift off the layer's other pixels.
const settle = c => { try { c.getContext('2d').getImageData(0, 0, 1, 1); } catch (err) { console.warn('화소 읽기', err); } return c; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
const DPR = Math.min(window.devicePixelRatio || 1, 2);

const view = $('view');
const vctx = view.getContext('2d');

const ENGINE = new URLSearchParams(location.search).get('engine') === '2d' ? '2d' : 'gl';

const useGL = ENGINE === 'gl' && typeof GPUView !== 'undefined' && typeof GLStroke !== 'undefined' && GPUView.init(view);

// Hidden stand-ins until the Classic brushes are ready. They are not listed.
const DEFAULT_BRUSHES = [
  { id: 'ink',    name: '잉크 펜',     spacing: 0.05, stream: 0.35, hard: 0.96, flow: 1,    jitter: 0,    pSize: 0.85, pOpac: 0,   grain: 0,   tilt: 0 },
  { id: 'soft',   name: '소프트',      spacing: 0.06, stream: 0.15, hard: 0.15, flow: 0.25, jitter: 0,    pSize: 0.3,  pOpac: 0.6, grain: 0,   tilt: 0 },
];

const OldName = (() => {
  const w = 'fr' + 'esco', W = w.toUpperCase(), key = new RegExp(`^${w}(Sens|Cat|Rev)?$`), kt = /^ktw(?=[_-])/;
  const str = s => s.includes(W + '_') ? s.replaceAll(W + '_', 'ATELIER_') : s === 'Fr' + 'esco' ? 'Atelier' : kt.test(s) ? s.replace(kt, 'mat') : s;
  const name = k => key.test(k) ? 'atelier' + k.slice(w.length) : str(k);
  const fix = v => {
    if (typeof v === 'string') return str(v);
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) { const o = {}; for (const [k, x] of Object.entries(v)) { const n = name(k); if (n !== k && n in v) continue; o[n] = k === 'name' ? x : fix(x); } return o; }
    return v;
  };
  return { fix, store: w };
})();
const store = {
  load(k, d) { try { const v = OldName.fix(JSON.parse(localStorage.getItem('palette.' + k))); return v ?? d; } catch { return d; } },
  save(k, v) { try { localStorage.setItem('palette.' + k, JSON.stringify(v)); } catch (err) { console.error('설정 저장', err); if (typeof document !== 'undefined' && document.getElementById('toast')) toast('설정을 저장하지 못했어요 (기기 저장 공간을 확인하세요)'); } },
};
const brushOverrides = store.load('brushes', {});

if (!store.load('dialRev', 0)) { for (const o of Object.values(brushOverrides)) delete o.angle; store.save('brushes', brushOverrides); store.save('dialRev', 1); }

const BRUSH_RESET = 1;
{
  const s = store.load('settings', {});
  if ((s.brushReset || 0) < BRUSH_RESET && Object.keys(brushOverrides).length + Object.keys(s.brushMem || {}).length) {
    if (!store.load('brushBackup', null)) store.save('brushBackup', { brushes: { ...brushOverrides }, brushMem: s.brushMem || {}, tools: s.tools || {} });
    for (const k of Object.keys(brushOverrides)) delete brushOverrides[k];
    store.save('brushes', brushOverrides);
  }
}

const BRUSH_KEYS = ['spacing', 'smudgeSpacing', 'stream', 'smoothing', 'hard', 'flow', 'jitter', 'pSize', 'pOpac', 'grainDepth', 'texDepth', 'grainScale',
  'sizeJ', 'opacJ', 'flowJ', 'texDepthJ', 'scatter', 'angle', 'ctl', 'infl', 'wcs', 'oilReload',
  'rotJ', 'angleMode', 'flipX', 'flipY', 'tiltScale0', 'tiltStretch', 'tilt',
  'blendMode', 'scatterBoth', 'cnt', 'cntJ',
  'colorJitter', 'colorJitterStroke',
  'mix'];
let brushTool = 'brush';
const overrideKey = (b, t = brushTool) => t === 'brush' ? b.id : t + '|' + b.id;
function keepOrig(b) { b._orig = {}; for (const k of BRUSH_KEYS) b._orig[k] = b[k]; return b; }
function applyBrushValues(b) {
  const o = brushOverrides[overrideKey(b)] || {};
  if (b.sizePT && o.ctl?.sz?.k === 3 && !o.ctl.sz.v) o.ctl.sz.k = 4;
  for (const k of BRUSH_KEYS) b[k] = o[k] ?? b._orig[k];
  if (b.atelier) {
    if (b.smoothing != null) b.smoothing = Math.round(b.stream * 100);
    if (b.texDepth != null && b.grainDepth != null) b.texDepth = b.grainDepth;
  }
  return b;
}
const BRUSHES = DEFAULT_BRUSHES.map(b => applyBrushValues(keepOrig({...b})));

if (typeof WC_SPECS !== 'undefined') for (const [wc, name, size] of [['basic', '기본 수채화 효과', 130], ['round', '수채화 효과 원형 디테일', 60], ['flat', '수채화 효과 워시 플랫', 180], ['soft', '수채화 효과 워시 소프트', 180], ['splatter', '수채화 효과 젖은 뿌리기', 260]])
  BRUSHES.push(applyBrushValues(keepOrig({ id: 'wc-' + wc, wc, name, size, spacing: 0.03, stream: 0, hard: 0.6, flow: 1, jitter: 0, pSize: 0.5, pOpac: 0.5, grain: 0, tilt: 0 })));

if (typeof Oil !== 'undefined') for (const [k, o] of Object.entries(Oil.SPECS))
  BRUSHES.push(applyBrushValues(keepOrig({ id: 'oil-' + k, oil: k, name: o.name, size: Oil.SIZE, spacing: 0.03, stream: 0, hard: 0.6, flow: Oil.FLOW, jitter: 0, pSize: o.sizeP, pOpac: 0.5, grain: 0, tilt: 0 })));
if(typeof HairLab!=='undefined') HairLab.add(BRUSHES,b=>BRUSHES.push(applyBrushValues(keepOrig(b))));
const brushById = id => BRUSHES.find(b => b.id === id) || (typeof VecTool !== 'undefined' && VecTool.brush(id)) || BRUSHES[0];
// Removed in 0.1.28: the 25 simple brushes that shared names with Classic ones.
const isRetired = id => /^(ink|mono|pencil|chalk|marker|paint|soft|air|pc-.*)$/.test(id);
const STARTERS = { brush: ['fr:BASIC.HARD_ROUND_VARIABLE', 'ink'], eraser: ['fr:ERASERS.SOFT_ROUND_VARIABLE', 'soft'], smudge: ['fr:BASIC.SOFT_ROUND_VARIABLE', 'soft'] };
const starterBrush = toolId => { const [classic, spare] = STARTERS[toolId] || STARTERS.brush; return BRUSHES.some(b => b.id === classic) ? classic : spare; };
function replaceRetired() {
  let n = 0;
  for (const [id, t] of Object.entries(settings.tools)) {
    if (!STARTERS[id] || !isRetired(t.brushId) || isRetired(starterBrush(id))) continue;
    const { size, opacity } = t; t.brushId = starterBrush(id); applyBrushDefaults(brushById(t.brushId), id);
    Object.assign(t, { size, opacity }); n++;
  }
  if (n) saveSettings();
}

function soundSettings(base, raw) {
  const obj = v => v && typeof v === 'object' && !Array.isArray(v), out = { ...base, ...(obj(raw) ? raw : {}) }, hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  for (const k of Object.keys(base)) if (base[k] !== null && (typeof out[k] !== typeof base[k] || out[k] === null || Array.isArray(out[k]) !== Array.isArray(base[k]) || typeof out[k] === 'number' && !Number.isFinite(out[k])) && !(k === 'atelierSens' && out[k] === 'c')) out[k] = base[k];
  for (const k of ['color', 'color2']) if (!hex(out[k])) out[k] = base[k];
  out.recent = out.recent.filter(c => obj(c) ? 'id' in c && Array.isArray(c.d) : typeof c === 'string' && /^#[0-9a-f]{6,8}$/i.test(c));
  if (out.swatch && !(obj(out.swatch) && Array.isArray(out.swatch.d))) out.swatch = null;
  // Bristle settings are written as settings.hair[brushId][field]; anything else there would throw on the first slider move.
  if (!obj(out.hair)) delete out.hair; else for (const k of Object.keys(out.hair)) if (!obj(out.hair[k])) delete out.hair[k];
  out.tools = { ...base.tools, ...out.tools };
  for (const [k, t] of Object.entries(out.tools)) {
    const d = base.tools[k]; if (!obj(t) || typeof t.brushId !== 'string') { if (d) out.tools[k] = d; else delete out.tools[k]; continue; }
    if (!(t.size > 0 && t.size < 1e5)) t.size = d ? d.size : 14; if (!(t.opacity >= 0 && t.opacity <= 1)) t.opacity = d ? d.opacity : 1;
  }
  return out;
}
const settings = soundSettings({
  fingerDraw: true, penSeen: false, quickShape: true, oilMix: 0.5, curve: 1, atelierSens: 6, symmetry: 'off', palmSize: 70, showInput: false, brushPreview: 1, tiltFix: null, fingerTool: 'draw', fingerHold: 'none',
  recent: ['#000000', '#ffffff', '#e8483b', '#2f6fdb'],
  color: '#000000', color2: '#ffffff',
  tools: {
    brush:  { brushId: 'ink',  size: 14, opacity: 1 },
    smudge: { brushId: 'soft', size: 60, opacity: 0.5 },
    live:   { brushId: 'wc-soft', size: 180, opacity: 1 },
    eraser: { brushId: 'soft', size: 60, opacity: 1 },
  },
}, store.load('settings', {}));
const saveSettings = () => { store.save('settings', settings); HairLab.changed(); };

function matchAtelier(s) {
  if (s.atelierRev >= 2) return false;
  const was = s.atelierRev; s.atelierRev = 2; if (s.atelierSens == null) s.atelierSens = 1;
  if (was !== 1) return true;
  const back = { 'fr:BASIC.HARD_ROUND': [0.5, 1], 'fr:DRY_MEDIA.CONTE_CRAYON': [0.35, 0.7] };
  const fix = (id, o) => { const v = back[id]; if (v && o.flow != null && Math.abs(o.flow - v[0]) < 1e-6) o.flow = v[1]; };
  for (const t of Object.values(s.tools || {})) fix(t.flowId, t);
  for (const [k, m] of Object.entries(s.brushMem || {})) fix(k.slice(k.indexOf('|') + 1), m);
  return true;
}
if (matchAtelier(settings)) saveSettings();

function matchIpad(s) {
  if (s.ipadRev >= 2) return false;
  const first = !s.ipadRev; if (!first && s.atelierSens === 1) s.sensReset = true;
  s.ipadRev = 2; if (s.atelierSens == null || s.atelierSens === 1) s.atelierSens = 6;
  if (first && s.color === '#1b1b1f') s.color = '#000000';
  return true;
}
if (matchIpad(settings)) saveSettings();
if (settings.showBrushPreview != null) { settings.brushPreview = settings.showBrushPreview ? 1 : 0; delete settings.showBrushPreview; saveSettings(); }
// Off used to be the default and was saved with every other setting, so turn it on once.
if (!settings.previewRev) { settings.previewRev = 1; if (!settings.brushPreview) settings.brushPreview = 1; saveSettings(); }
if (new URLSearchParams(location.search).get('preview') === 'stamp') {
  settings.brushPreview = 1;
  saveSettings();
  const url = new URL(location.href);
  url.searchParams.delete('preview');
  window.history.replaceState(window.history.state, '', url);
}


if ((settings.wcRev || 0) < 1) { settings.wcRev = 1; settings.water = 0.6; Object.assign(settings.tools.live, { brushId: 'wc-soft', size: 180, opacity: 1 }); saveSettings(); }
if (settings.wcRev < 2) { settings.wcRev = 2; const k = 'live|' + settings.tools.live.brushId, t = settings.tools.live, w = t.brushId.startsWith('oil-') ? { mix: settings.oilMix ?? .5 } : { water: settings.water ?? .6 }; settings.brushMem = { ...settings.brushMem, [k]: { size: t.size, opacity: t.opacity, ...settings.brushMem?.[k], ...w } }; saveSettings(); }

{ const b = brushById(settings.tools.live.brushId); if (!b.wc && !b.oil) { Object.assign(settings.tools.live, settings.tools.live.brushId === 'paint' ? { brushId: 'oil-flat', size: 130, opacity: 0.449 } : { brushId: 'wc-soft', size: 180, opacity: 1 }); saveSettings(); } }
let tool = 'brush';
const BRUSH_TOOLS = new Set(['brush', 'smudge', 'eraser', 'live', 'vector']);

const toolKey = () => typeof VecTool !== 'undefined' ? VecTool.key() : tool;
const T = () => (settings.tools[toolKey()] ||= ['vector', 'vecEraser'].includes(toolKey()) ? { brushId: 'vec:basicRound', size: 8, opacity: 1 } : { brushId: 'ink', size: 14, opacity: tool === 'smudge' ? 0.5 : 1 });

let doc = null;
let strokeBuf, work, backup, sctx, wctx, bctx;
let layerSeq = 1;
let viewM = new DOMMatrix();
let flipped = false;

function newLayer(name) {
  const c = mk(doc.w, doc.h);
  return { id: layerSeq++, name: name || `레이어 ${layerSeq - 1}`, canvas: c, ctx: c.getContext('2d'), fresh: true,
           visible: true, opacity: 1, blend: 'source-over', alphaLock: false, gid: null };
}
function maxLayers(w = doc.w, h = doc.h) {

  return clamp(Math.floor(700e6 / (w * h * 4)) - 6, 3, 64);
}
function setupDoc(w, h, name) {
  if (typeof Liquify !== 'undefined' && Liquify.on) selectTool('brush');
  doc = { id: 'd' + Date.now().toString(36), name: name || '무제', w, h, bg: '#ffffff', bgVisible: true, layers: [], active: 0, recent: [] };
  layerSeq = 1;
  allocBuffers();
  doc.layers.push(newLayer());
  history.clear();
  initialView();
  refreshAll();
  DocGuard.claim(doc);
}
function allocBuffers() {
  if (typeof GPUView !== 'undefined') GPUView.clear();
  for (const c of [strokeBuf, work, backup, tmpBuf, grpBuf]) if (c) c.width = c.height = 1; // free the old ones now, not at the next collection
  strokeBuf = mk(doc.w, doc.h); sctx = strokeBuf.getContext('2d');
  work = mk(doc.w, doc.h); wctx = work.getContext('2d');
  backup = mk(doc.w, doc.h); bctx = backup.getContext('2d');
  tmpBuf = mk(doc.w, doc.h); tctx = tmpBuf.getContext('2d');
  grpBuf = mk(doc.w, doc.h); gctx = grpBuf.getContext('2d');
  selection = null; floatState = null; if (typeof Liquify !== 'undefined' && Liquify.on) { Liquify.end(false); setTimeout(() => { if (tool === 'liquify') selectTool('brush'); }); }
  if (typeof onDocChanged === 'function') onDocChanged();
}
let tmpBuf, tctx, grpBuf, gctx;
let selection = null;
let floatState = null;
const activeLayer = () => doc.layers[doc.active];

const history = {
  undo: [], redo: [], bytes: 0, LIMIT_BYTES: 450e6, LIMIT_N: 80,
  clear() { this.undo = []; this.redo = []; this.bytes = 0; updateUndoButtons(); },
  push(e) {
    e.bytes = e.bytes || 0;
    this.undo.push(e); this.bytes += e.bytes;
    for (const r of this.redo) this.bytes -= r.bytes; this.redo = [];
    while ((this.bytes > this.LIMIT_BYTES || this.undo.length > this.LIMIT_N) && this.undo.length > 1) {
      this.bytes -= this.undo.shift().bytes;
    }
    updateUndoButtons(); scheduleAutosave();
  },

  doUndo() { if (historyHeld(false)) return; liveBake(); const e = this.undo.pop(); if (!e) return; if (typeof LiveWC !== 'undefined') LiveWC.undone(activeLayer()); e.undo(); this.redo.push(e); while (this.undo.at(-1)?.join) { const j = this.undo.pop(); j.undo(); this.redo.push(j); } after(e.label, '실행 취소'); },
  doRedo() { if (historyHeld(true)) return; liveBake(); let e = this.redo.pop(); if (!e) return; e.redo(); this.undo.push(e); while (e.join && this.redo.length) { e = this.redo.pop(); e.redo(); this.undo.push(e); } after(e.label, '다시 실행'); },
};
// The undo button and the keyboard still work while the pen is down. Undo then finishes the open
// stroke and takes back that one, so Redo can return it. Redo waits: finishing a stroke empties its list.
// True: nothing to do. Every wrapper of doUndo and doRedo asks first.
function historyHeld(redo) {
  if (extActive) return true;
  const st = stroke; if (!st) return false;
  if (redo || st.kind) return true;
  let top = history.undo.at(-1);
  endStroke(); if (stroke) return true;
  if (st.mode === 'live') { top = history.undo.at(-1); liveBake(); } // the wash before it was recorded on its own
  return history.undo.at(-1) === top;
}
function after(label, verb) { toast(`${verb}${label ? ': ' + label : ''}`); updateUndoButtons(); refreshAll(); scheduleAutosave(); }
function updateUndoButtons() {
  const pending = typeof LiveWC !== 'undefined' && LiveWC.layer;
  $('btnUndo').style.opacity = pending || history.undo.length ? 1 : .35;
  $('btnRedo').style.opacity = !pending && history.redo.length ? 1 : .35;
}
// Which brush laid the paint of each pixel (layer.by, one byte). Brushes keep their own way of mixing on their
// own paint; only over another brush's paint do the live brushes make sure the later stroke reads as the upper one.
// 1..16 oil brushes, 32.. watercolour brushes, OTHER pixel brushes and fills, LEFT paint nobody can name any more
// (moved, filtered). 0 has no record: OTHER on a layer painted in this session, LEFT on an opened or merged one (layer.unsure).
const Makers = (() => {
  const OTHER = 255, LEFT = 254, washes = [];
  function of(b) {
    const hair = HairLab.config(b), on = hair?.enabled ? hair : null;
    if (b.oil) return Oil.brushNo(b.oil, on);
    return wash(b.wc + '|' + (on ? on.shape + '|' + on.layout : ''));
  }
  function wash(k) { let i = washes.indexOf(k); if (i < 0) i = washes.push(k) - 1; return 32 + Math.min(i, 200); }
  // Marks the pixels that differ between two images of rect r. A wash keeps spreading, so paint that was
  // there already needs a clear change.
  function mark(by, W, r, a, b, who) {
    const wash = who >= 32 && who < LEFT, A = Math.abs;
    for (let y = 0, i = 0; y < r.h; y++) for (let x = 0, k = (r.y + y) * W + r.x; x < r.w; x++, k++, i += 4) {
      const p = a[i + 3], q = b[i + 3]; if (p === q && a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
      if (Math.max(A(p - q) * 255, A(a[i] * p - b[i] * q), A(a[i + 1] * p - b[i + 1] * q), A(a[i + 2] * p - b[i + 2] * q)) >= (wash && (p || by[k]) ? 2550 : 255)) by[k] = q ? who : 0;
    }
  }
  // Saved form: the record deflated, with the names of the washes, whose numbers are only given out per session.
  // A layer without a record saves that nothing of it is in doubt; one in doubt saves nothing, like older files.
  const packs = new WeakMap(), run = (bytes, S, how) => new Response(new Blob([bytes]).stream().pipeThrough(new S(how))).arrayBuffer().then(b => new Uint8Array(b));
  function pack(L) {
    const w = L.canvas.width, h = L.canvas.height, by = fits(L), base = { v: 1, w, h, ...(L.unsure ? { unsure: true } : {}) };
    if (!by) return L.unsure || L.by || L.fresh ? null : base;
    if (typeof CompressionStream === 'undefined') return null;
    if (!packs.has(by)) packs.set(by, run(by.slice(), CompressionStream, 'deflate').catch(err => { console.warn('붓 기록 압축 실패', err); packs.delete(by); return null; }));
    const names = washes.slice(); return packs.get(by).then(data => data && { ...base, washes: names, data });
  }
  // null: nothing usable was saved, so the layer opens as one in doubt.
  async function unpack(p, w, h) {
    if (!p || p.v !== 1 || p.w !== w || p.h !== h) return null; if (!p.data) return { unsure: !!p.unsure };
    if (typeof DecompressionStream === 'undefined' || !Array.isArray(p.washes)) return null;
    try {
      const by = await run(p.data, DecompressionStream, 'deflate'); if (by.length !== w * h) return null;
      const to = Uint8Array.from({ length: 256 }, (_, i) => i < 32 || i >= LEFT ? i : typeof p.washes[i - 32] === 'string' ? wash(p.washes[i - 32]) : LEFT);
      for (let i = 0; i < by.length; i++) by[i] = to[by[i]];
      return { by, unsure: !!p.unsure };
    } catch (err) { console.warn('붓 기록을 읽지 못했어요', err); return null; }
  }
  const cut = (by, W, r) => { const o = new Uint8Array(r.w * r.h); for (let y = 0; y < r.h; y++) { const s = (r.y + y) * W + r.x; o.set(by.subarray(s, s + r.w), y * r.w); } return o; };
  const fits = (L, by = L.by) => by && by.length === L.canvas.width * L.canvas.height ? by : null;
  return { OTHER, LEFT, of, pack, unpack,
    get: L => fits(L), other: L => L.unsure ? LEFT : OTHER,
    // The record as it will be once `img` (not yet recorded) lies on the layer.
    ahead(L, r, before, after, who) { const W = L.canvas.width, by = fits(L)?.slice() || new Uint8Array(W * L.canvas.height); mark(by, W, r, before.data, after.data, who); return by; },
    note(L, r, before, after, who) {
      if (L.isMask || !fits(L) && who >= LEFT) return null;
      const W = L.canvas.width; if (!fits(L)) L.by = new Uint8Array(W * L.canvas.height);
      packs.delete(L.by); const was = cut(L.by, W, r); mark(L.by, W, r, before.data, after.data, who); const now = cut(L.by, W, r);
      const put = v => { const by = fits(L); packs.delete(by); if (by) for (let y = 0; y < r.h; y++) by.set(v.subarray(y * r.w, (y + 1) * r.w), (r.y + y) * W + r.x); };
      return { bytes: 2 * was.length, undo: () => put(was), redo: () => put(now) };
    },
    copy(S, L) { if (fits(S) && S.by.length === L.canvas.width * L.canvas.height) L.by = S.by.slice(); if (S.unsure || S.by && !L.by) L.unsure = true; },
    move(by, W, H, g) {
      if (!by || by.length !== W * H) return undefined; const o = new Uint8Array(g.w * g.h), [a, b, d, e, f, k] = g.m;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = by[y * W + x]; if (!v) continue; const X = Math.floor(a * (x + .5) + d * (y + .5) + f), Y = Math.floor(b * (x + .5) + e * (y + .5) + k); if (X >= 0 && Y >= 0 && X < g.w && Y < g.h) o[Y * g.w + X] = v; }
      return o;
    } };
})();
function pixelEntry(layer, r, before, afterImg, label, who = !label || label === '채우기' || label === '모양 채우기' ? Makers.OTHER : Makers.LEFT) {

  const k = label && label !== '라이브 브러시' && r.x === 0 && r.y === 0 && r.w === layer.canvas.width && r.h === layer.canvas.height && typeof LiveWC !== 'undefined' && LiveWC.waterOf ? LiveWC.waterOf(layer) : null;
  if (k) LiveWC.setWater(layer, null);
  const kind = typeof VecLayer !== 'undefined' ? VecLayer.note(layer) : null;
  const maker = Makers.note(layer, r, before, afterImg, who);
  return { label, bytes: before.data.length * 2 + (maker?.bytes || 0),
    undo: () => { layer.ctx.putImageData(before, r.x, r.y); maker?.undo(); if (kind) kind.undo(); if (k) LiveWC.setWater(layer, k); },
    redo: () => { layer.ctx.putImageData(afterImg, r.x, r.y); maker?.redo(); if (kind) kind.redo(); if (k) LiveWC.setWater(layer, null); } };
}
function snapshotLayerOp(label, fn) {
  layerStructOp(label, fn);
}
function propEntry(layer, key, from, to, label) {
  if (from === to) return;
  history.push({ label, undo: () => { layer[key] = from; }, redo: () => { layer[key] = to; } });
}

const tipCache = new Map();
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const strokeClock = () => (window.__replayT != null ? window.__replayT : performance.now());
function atelierStep(x) { let a = (Math.imul(x, 0x41a7) + Math.imul((x / 0x1f31d) | 0, -0x7fffffff)) | 0; if (a < 0) a = (a + 0x7fffffff) | 0; return a; }

const atelierSeedSeq = { x: 1 };
function atelierSeed() { if (atelierSeed.keep != null) return atelierSeed.keep; for (let i = 0; i < 3; i++) atelierSeedSeq.x = atelierStep(atelierSeedSeq.x); return Math.fround(atelierSeedSeq.x) | 0; }
function atelierGen(seed) { return { s: seed, k: 0, u() { this.s = atelierStep(this.s); return Math.fround(Math.fround(this.s) * 4.656612873077393e-10); } }; }

function atelierDraws(g, both, fx, fy, color, mix) {
  const hsv = color ? [g.u(), g.u(), g.u()] : null, s0 = g.s;
  const fl = g.u(), op = g.u(), size = g.u(), pos = g.k ? g.u() : null, dir = g.k && both ? g.u() : null;
  const round = g.u(), ang = g.u(), rx = fx ? g.u() : null, ry = fy ? g.u() : null, td = g.u(), u = g.u(), wet = mix ? g.u() : null, mx = mix ? g.u() : null;
  return { fl, op, size, pos, dir, round, ang, rx, ry, td, wet, mx, u, hsv, s0 };
}

function varyTipColor({h,s,v}, j, r) {
  const vary = (x, a, u) => Math.max(0,x-a)*(1-u) + Math.min(1,x+a)*u;
  if (s > 0) {
    s = j.purity <= 0 ? s*(1+j.purity) : s+(1-s)*j.purity;
    h = (h + 360*j.hue*(r[0]-.5) + 360) % 360;
    s = vary(s,j.saturation,r[1]);
  }
  return hsvToHex({h,s,v:vary(v,j.brightness,r[2])});
}
function baseTip(b) {
  if (b.shape) return b.shape;
  const key = `base|${b.id}|${b.hard}|${b.grain}`;
  if (tipCache.has(key)) return tipCache.get(key);
  const S = 128, c = mk(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), r = rng(b.id.length * 977 + 13);
  const h = Math.min(b.hard, 0.97);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const d = Math.hypot(px + 0.5 - S / 2, py + 0.5 - S / 2) / (S / 2);
    let a = 0;
    if (d < 1) { if (d <= h) a = 1; else { const t = (d - h) / (1 - h); a = 1 - t * t * (3 - 2 * t); } }
    if (b.grain) { const n = r(); a *= 1 - b.grain * (n * n * 0.6 + n * 0.4); }
    const i = (py * S + px) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  tipCache.set(key, c);
  return c;
}
function coloredTip(b, color) {
  const roll = !!(b.grainRoll && b.grainTex);
  const key = `col|${typeof Swatch !== 'undefined' && !color.endsWith('!') ? Swatch.key : ''}|${b.id}|${b.hard}|${b.grain}|${color}|${roll ? b.grainScale + '|' + b.grainDepth : ''}`;
  if (tipCache.has(key)) { const v = tipCache.get(key); tipCache.delete(key); tipCache.set(key, v); return v; }
  while (tipCache.size >= 48) tipCache.delete(tipCache.keys().next().value);
  const sw = typeof Swatch !== 'undefined' ? Swatch.of(b, color.endsWith('!')) : b.reservoirMask, base = baseTip(b), rv = sw && resvCanvas(sw), c = rv ? mk(256, 256) : mk(base.width, base.height), x = c.getContext('2d');
  x.drawImage(base, 0, 0, c.width, c.height);
  if (roll) {

    const g = b.grainTex, gc = mk(g.width, g.height), gx = gc.getContext('2d');
    gx.fillStyle = `rgba(255,255,255,${1 - (b.grainDepth ?? 0.7)})`; gx.fillRect(0, 0, gc.width, gc.height); gx.drawImage(g, 0, 0);
    const pat = x.createPattern(gc, 'repeat');

    pat.setTransform(new DOMMatrix().scale(c.width / g.width * (b.grainScale || 1)));
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = pat; x.fillRect(0, 0, c.width, c.height);
  }
  x.globalCompositeOperation = 'source-in';
  if (rv) {
    c._multi = true;
    const w = b.shape && b.tipW ? b.tipW / Math.max(b.tipW, b.tipH) * c.width : c.width, h = b.shape && b.tipH ? b.tipH / Math.max(b.tipW, b.tipH) * c.height : c.height;
    x.drawImage(rv, (c.width - w) / 2, (c.height - h) / 2, w, h);
    if (color === '#000000!' || color === '#ffffff!') { x.fillStyle = color.replace('!', ''); x.fillRect(0, 0, c.width, c.height); }
  } else { x.fillStyle = color.replace('!', ''); x.fillRect(0, 0, c.width, c.height); }
  tipCache.set(key, c);
  return c;
}
function resvCanvas(m) {
  if (m._cv) return m._cv;
  const c = mk(m.w, m.h), x = c.getContext('2d'), im = x.createImageData(m.w, m.h), d = im.data, s = m.px;
  for (let i = 0; i < s.length; i += 4) { const a = s[i + 3]; if (a) { d[i] = s[i] * 255 / a + 0.5; d[i + 1] = s[i + 1] * 255 / a + 0.5; d[i + 2] = s[i + 2] * 255 / a + 0.5; d[i + 3] = a; } }
  x.putImageData(im, 0, 0); return m._cv = c;
}

function tipFor(tip, size) {
  let t = tip;
  while (t.width > 24 && t.width / 2 >= size) {
    if (!t._half) {
      const h = mk(Math.ceil(t.width / 2), Math.ceil(t.height / 2)), hx = h.getContext('2d');
      hx.imageSmoothingQuality = 'high'; hx.drawImage(t, 0, 0, h.width, h.height); t._half = h;
    }
    t = t._half;
  }
  return t;
}

const usesCalcTip = b => !!(b && b.tipCalc && !b.tipName && !ProcGen.activeGeometry(b.tipGeometry));

function calcTipCanvas(tip, size, k) {
  const S = size <= 32 ? 64 : size <= 96 ? 128 : 256, q = Math.round(Math.log(Math.abs(k)) * 50), key = S + '|' + q, m = tip._calc || (tip._calc = new Map());
  let c = m.get(key);
  if (c) { m.delete(key); m.set(key, c); return c; }
  while (m.size >= 24) m.delete(m.keys().next().value);
  c = mk(S, S); const x = c.getContext('2d'), img = x.createImageData(S, S), kq = Math.exp(q / 50);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) img.data[(py * S + px) * 4 + 3] = 255 * BrushIO.calcTipAlpha(Math.hypot(px + 0.5 - S / 2, py + 0.5 - S / 2) / (S / 2), kq) + 0.5;
  x.putImageData(img, 0, 0);
  x.globalCompositeOperation = 'source-in'; if (tip._multi) x.drawImage(tip, 0, 0, S, S); else { x.imageSmoothingEnabled = false; x.drawImage(tip, tip.width >> 1, tip.height >> 1, 1, 1, 0, 0, S, S); }
  m.set(key, c); return c;
}

let stroke = null;
const curveP = p => Math.pow(clamp(p, 0, 1), settings.curve);

const ATELIER_PCURVE = [[0, 0.075342, 0.743873], [0.522831, 0.497717, 0.935834], [1, 1, 1.11103]];
const ATELIER_PSENS = [
  [[0.00231481, 0.101852, 3.19479], [0.12037, 0.456019, 2.61041], [0.534722, 0.9375, 0.316282], [1, 1, 0.0433514]],
  [[0.0000378839, 0.169203, 1.15883], [0.428759, 0.627646, 0.890333], [1, 1, 0.532583]],
  [[0.00298836, 0.0294005, 1.40151], [0.423766, 0.572497, 1.05908], [1, 1, 0.583297]],
  [[0, 0, 0.763059], [0.512278, 0.432694, 1.00782], [1, 1, 1.24085]],
  [[0, 0, 0.735063], [0.420588, 0.330112, 0.884519], [0.746724, 0.666455, 1.20896], [1, 1, 1.37091]],
  [[0, 0, 0.538591], [0.387452, 0.251587, 0.870824], [0.741958, 0.647391, 1.30386], [1, 1, 1.39779]],

  [[0, 0.0577, 1.2505], [0.4637, 0.5854, 0.9696], [1, 1, 0.6603]]];
const atelierPtsOk = c => Array.isArray(c) && c.length > 1 && c.every((q, i) => Array.isArray(q) && q.length === 3 && q.every(Number.isFinite) && (!i || q[0] > c[i - 1][0])) ? c : null;
const atelierCurve = p => atelierEval(settings.atelierSens === 'c' && atelierPtsOk(settings.atelierPts) || ATELIER_PSENS[settings.atelierSens] || ATELIER_PCURVE, p);
function atelierEval(c, p) {
  let y;
  if (!(p > c[0][0])) y = c[0][1];
  else if (!(p < c[c.length - 1][0])) y = c[c.length - 1][1];
  else {
    let i = 0; while (c[i + 1][0] <= p) i++;
    const [x0, y0, m0] = c[i], [x1, y1, m1] = c[i + 1], h = x1 - x0, t = (p - x0) / h, t2 = t * t, t3 = t2 * t;
    y = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 * h + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1 * h;
  }
  return clamp(y, 0, 1);
}

const IPAD_PEN_GAIN = 1.57;
const atelierPenP = p => settings.curve === 1 ? atelierCurve(clamp(settings.atelierSens === 6 || settings.atelierSens === 'c' && settings.atelierPtsGain ? p * IPAD_PEN_GAIN : p, 0, 1)) : curveP(p);

const atelierP = p => (0.13 + 0.87 * Math.pow(p, 0.6)) * (p < 0.35 ? Math.pow(p / 0.35, 0.8) : 1);

const tiltSizeK = size => size < 150 ? 1 : size <= 300 ? 0.8 : 0.6;

const trueTilt = b => b.ctl && b.ctl.sz ? b.ctl.sz.k === 4 : !!b.sizePT;
function dabParams(st, p, tiltInfo, R) {
  const rnd = k => R ? R[k] : Math.random();
  const b = st.brush, pc = b.atelier ? p : curveP(p);

  const alt = tiltInfo && tiltInfo.alt != null ? clamp(tiltInfo.alt, 0, 90) : 90;

  const C = b.ctl || {}, inp = c => c.k === 1 ? 1 - Math.min(1, (st.k || 0) / Math.max(1, c.n || 25)) : c.k === 2 ? pc : c.k === 3 ? alt / 90 : 1;

  const pS = C.sz ? (C.sz.k ? 1 - C.sz.min : 0) : b.pSize, sPT = trueTilt(b), tSt = C.sz ? (C.sz.k >= 3 ? b.tiltScale0 || 0 : 0) : b.tiltStretch;
  const pf = C.sz && C.sz.k < 2 ? inp(C.sz) : sPT ? clamp(((1 - alt / 90) + pc) * 0.5, 0, 1) : pc;
  const pO = C.op ? (C.op.k ? 1 - C.op.min : 0) : b.pOpac, iO = C.op ? inp(C.op) : pc, pW = C.fl ? (C.fl.k ? 1 - C.fl.min : 0) : b.pFlow || 0, iW = C.fl ? inp(C.fl) : pc, tW = C.fl ? 0 : b.tFlow;
  let size = st.size * Math.max(b.minSize || 0, 1 - pS * (1 - pf));
  // Smudging puts its strength in st.flow (beginStroke), for plain brushes too.
  const flow = (b.atelier || st.mode === 'smudge') && st.flow != null ? st.flow : b.flow;
  let alpha = flow * (1 - pO * (1 - iO)) * (1 - pW * (1 - iW));
  if (tW) alpha *= 1 - tW * (1 - alt / 90);
  if (st.tailK != null) size *= st.tailK;

  const tk = tiltInfo && tiltInfo.alt != null ? clamp(tiltInfo.alt / 90, 0, 1) : 1;

  const sk = sPT ? (tSt ? 1 + tSt * Math.fround((b.sizeResp || 5) * tiltSizeK(st.size)) * clamp((50 - alt) / 35, 0, 1) : 1)
    : tSt && tiltInfo && tiltInfo.alt != null ? (1 - tk) * tSt + 1 : 1;
  if (b.sizeTilt != null) size *= b.sizeTilt + (1 - b.sizeTilt) * tk;
  else if (b.tiltSize && tiltInfo) size *= 1 + (b.tiltSize - 1) * clamp(tiltInfo.mag / 90, 0, 1);

  if (b.sizeJ) {
    if (b.atelier) {
      const dmin = C.sz ? C.sz.min : b.sizeMin ?? (b.pSize > 0 ? 1 - b.pSize : 0), f0 = pS > 0 ? pf : 1, f = f0 * (1 - b.sizeJ * rnd('size'));
      size *= ((1 - f) * dmin + f) / Math.max(1e-4, (1 - f0) * dmin + f0);
    } else size *= 1 - b.sizeJ * Math.random();
  }

  const rOp = b.opacJ ? rnd('op') : 0, rFl = b.flowJ ? rnd('fl') : 0;
  const opJ = 1 - (b.opacJ || 0) * rOp, flJ = 1 - (b.flowJ || 0) * rFl;
  alpha *= opJ * flJ;

  if (b.taperStart && (b.taperSize || b.taperOpac) && st.ptype === 'pen' && st.dist != null) {
    const len = b.taperStart * Math.max(60, st.size * 6), t = Math.min(1, st.dist / len), e = 1 - (1 - t) * (1 - t);
    size *= 1 - (b.taperSize || 0) * (1 - e); alpha *= 1 - (b.taperOpac || 0) * (1 - e);
  }

  const asg = b.atelier ? -1 : 1;
  const ang0 = asg * (b.angle || 0) * (b.angleMode === 'tilt' ? (b.angleTilt || 0) + (1 - (b.angleTilt || 0)) * tk : 1);
  const th2 = b.angleMode === 'azTilt' ? (tiltInfo && tiltInfo.azF != null ? asg * (Math.PI / 2 - tiltInfo.azF) : 0)
    : b.angleMode === 'pressure' ? asg * 2 * Math.PI * ((1 - (b.angleMin || 0)) * pc + (b.angleMin || 0))
    : b.angleMode === 'fade' ? asg * 2 * Math.PI * ((1 - (b.angleMin || 0)) * inp({ k: 1, n: b.ctl0?.n?.an }) + (b.angleMin || 0)) : null;

  const pR = sPT ? 0 : b.pRound || 0;
  let squash = (b.aspect || 1) * (1 - pR * (1 - pc)), angle = ang0 + (b.angleMode === 'dir' ? (st.dir || 0) : b.angleMode === 'dir0' ? (st.dir0 ?? st.dir ?? 0) : 0)
    + (b.angleMode === 'azimuth' && tiltInfo ? tiltInfo.az : 0) + (th2 || 0);
  const rj = b.rotJ ?? (b.grain > 0 && !b.shape ? Math.PI : 0);
  if (rj && (st.mode !== 'smudge' || st.mixr)) angle += asg * (rnd('ang') * 2 - 1) * rj;

  const sa = sk !== 1 ? (th2 != null ? th2 : angle - ang0) + Math.PI / 2 : 0;
  if (b.tilt && tiltInfo && tiltInfo.mag > 25) {
    const t = clamp((tiltInfo.mag - 25) / 45, 0, 1) * b.tilt;
    size *= 1 + 2.2 * t; alpha *= 1 - 0.55 * t; squash *= 1 - 0.55 * t; angle = tiltInfo.az;
  }

  if (b.roundJ) {
    if (b.atelier) {
      const mr = b.minRound ?? 0, f0 = pR > 0 ? pc : 1, f = f0 + (rnd('round') * 2 - 1) * b.roundJ;
      squash *= ((1 - f) * mr + f) / Math.max(1e-4, (1 - f0) * mr + f0);
    } else squash *= Math.max(b.minRound ?? 0.25, 1 - b.roundJ * Math.random());
  }

  let td = 0;
  if (b.texEach) {
    const D = b.texDepth ?? 0.5, M = C.tx ? C.tx.min : b.texMinDepth || 0, inv = b.texMode !== 'Hght' && b.texMode !== 'linearHeight';
    let f = 1, ctl = false;
    if (b.texDepthCtl === 'pressure') { f = pc; ctl = true; }
    else if (b.texDepthCtl === 'tilt' && tiltInfo) {

      f = clamp((tiltInfo.alt ?? 90) / 90, 0, 1); ctl = true;
    }
    if (C.tx) { f = inp(C.tx); ctl = !!C.tx.k; }
    f = Math.max(0, f);
    if (ctl && inv) f = 1 - f;
    const r = b.texDepthJ ? rnd('td') : 0;
    td = f > 0 ? D * (M + (1 - M) * f * (1 - (b.texDepthJ || 0) * r)) : D * M;
  }

  const fdyn = (f, J, m, r) => {
    if (!(f > 0)) return m;
    let g = f;
    if (J) { const a = Math.max(J * f, J * (1 - f)), lo = Math.min(a, f), up = Math.min(a, 1 - f); g = (f - lo) * (1 - r) + (f + up) * r; }
    return (1 - g) * m + g;
  };
  const F = b.atelier ? clamp(fdyn(pO > 0 ? iO : 1, b.opacJ || 0, pO > 0 ? 1 - pO : C.op ? C.op.min : b.opacityMin ?? 0, rOp), 0, 1) : 1;
  const fm = pW > 0 ? 1 - pW : C.fl ? C.fl.min : b.flowMin ?? 0;
  const fa = b.atelier ? clamp(flow * fm + (1 - fm) * fdyn(flow * (pW > 0 ? iW : tW ? alt / 90 : 1), b.flowJ || 0, 0, rFl), 0, 1) : alpha;
  if (b.atelier) {
    const old = clamp((1 - pO * (1 - iO)) * opJ, 0, 1) * clamp(flow * (1 - pW * (1 - iW)) * flJ, 0, 1);
    alpha = old > 0 ? alpha * F * fa / old : F * fa;
  }

  let Fk = 1, sz = size;
  if (!b.atelier) sz = Math.max(0.6, size);
  else if (b.tipRawMask) sz = Math.max(0.25, size);
  else if ((st.size || b.size) >= 4) { if (size < 2) { Fk = Math.max(size - 1.25, 0) ** 2; sz = 2; } }
  else if (size < 1) { Fk = size * size; sz = 1; }
  return { size: sz, alpha: clamp(alpha * Fk, 0, 1), fa, F: F * Fk, F0: F, squash, angle, pc, td, sk, sa, lean: sPT && b.atelier && b.angleMode === 'azTilt' && tiltInfo && tiltInfo.azF != null && b.tipW && b.tipH ? leanOff(sz, b.tipW / b.tipH, th2 - angle, -th2, sk, squash) : null, dualF: sPT ? pf : 1, cnK: C.cn ? inp(C.cn) : null };
}

function dab(st, x, y, p, tiltInfo) {
  if (st.pdx != null) st.dist += Math.hypot(x - st.pdx, y - st.pdy);
  st.pdx = x; st.pdy = y; st.k = (st.k ?? -1) + 1;
  const b = st.brush, g = st.frg;
  if (st.oilr) {
    const q = Oil.pose(b.oil, st.size, p, st.ptype === 'pen', tiltInfo && tiltInfo.alt, tiltInfo && tiltInfo.azF, st.vAt || 0, st.dyn), rot = b.angle || 0, r = q.size * (st.hairMotion?1:.5) + 3 + ProcGen.liveRadius(st.size,b.tipGeometry?.soft||0);
    st.stepSize = q.size; growBox(st, x, y, r); Oil.add({ b: 0, x, y, force: st.force, size: q.size, press: q.press, load:p, time:st.inT, alt: q.alt, az: q.az, rot, flip: false });
    if (st.sym) { mirrorPoints(st.sym, x, y, q.az).forEach((m, i) => { growBox(st, m.x, m.y, r); Oil.add({ b: i + 1, x: m.x, y: m.y, force: st.force, size: q.size, press: q.press, load:p, time:st.inT, alt: q.alt, az: m.a, face: m.flip ? m.a + q.az : m.a - q.az, ax: m.flip ? -m.a - 2 * q.az : 2 * q.az - m.a, rot, flip: m.flip }); }); }
    return;
  }

  const flx = !!(b.tipDyn && b.flipX), fly = !!(b.tipDyn && b.flipY), draws = () => atelierDraws(g, !!b.scatterBoth, flx, fly, b.colorJitter, b.mix);
  const rB1 = g ? g.u() : null, R0 = g ? draws() : null;
  const dp = st.tipNow = dabParams(st, p, tiltInfo, R0);
  if (b.jitter) { const j = dp.size * b.jitter; x += (Math.random() - 0.5) * j; y += (Math.random() - 0.5) * j; }
  if (g && ((st.mode === 'smudge' && !st.mixr) || st.mode === 'live')) { g.k++; st.stepSize = dp.size; }
  if (st.mode === 'smudge' && !st.mixr) { growBox(st, x, y, dp.size / 2 + 2); return smudgeDab(st, x, y, dp); }
  if (st.mode === 'live') { growBox(st, x, y, dp.size / 2 + 2); LiveWC.deposit(x, y, st.size, p, st.rgb, st.water, st.opacity, tiltInfo && tiltInfo.azF != null ? tiltInfo.azF : 0, st.evT, st.dyn); return; }
  if (st.gl && b.dual && GLStroke.dualOn && (!b.atelier || st.dlx == null)) dualWalk(st, x, y, dp, dp.pc, tiltInfo);

  let n = 1;

  if (b.cnt) { const v = b.cnt * (dp.cnK ?? (b.cntP ? dp.pc : b.cntT && tiltInfo && tiltInfo.alt != null ? clamp(tiltInfo.alt / 90, 0, 1) : 1)) * (1 - (b.cntJ || 0) * (g ? rB1 : Math.random())); n = g ? Math.max(1, Math.ceil(v)) : Math.max(1, Math.round(v)); }
  else if (b.count) n = Math.max(1, Math.round(b.count * 16));
  const rj = b.rotJ ?? 0;

  const scP = b.scatterP && !b.atelier;
  const sc = b.scatter ? b.scatter * (scP ? dp.pc : 1) * dp.size : 0;
  const ux = Math.cos(st.dir || 0), uy = Math.sin(st.dir || 0);
  let maxSize = 0;
  for (let i = 0; i < n; i++) {

    const R = !g ? null : i ? draws() : R0, di = R && i ? dabParams(st, p, tiltInfo, R) : dp;

    if (R && b.atelier && (di.fa < 0.01 || di.F0 < 0.01)) { g.s = R.s0; g.u(); if (!(di.fa < 0.01)) g.u(); continue; }
    let px = x, py = y;

    const sci = R && i ? (b.scatter ? b.scatter * (scP ? di.pc : 1) * di.size : 0) : sc;
    if (sci && (!R || R.pos != null)) { const o = scatterOff(sci, b.scatterBoth, ux, uy, R && R.pos, R && R.dir); px += o[0]; py += o[1]; }
    const rec = { x: px, y: py, size: di.size, alpha: di.alpha, fa: di.fa, F: di.F, squash: di.squash, d: st.dist, td: di.td, nz: R ? R.u : 0,

      angle: R || !i ? di.angle : dp.angle + (Math.random() * 2 - 1) * (b.cnt ? rj : (rj || Math.PI)),

      fx: (!!b.fixedFlipX && !b.atelier) !== !!(b.flipX && (R ? R.rx != null && R.rx >= 0.5 : Math.random() < 0.5)), fy: (!!b.fixedFlipY && !b.atelier) !== !!(b.flipY && (R ? R.ry != null && R.ry >= 0.5 : Math.random() < 0.5)), sk: di.sk, sa: di.sa };
    if (di.lean) { rec.x += di.lean[0]; rec.y += di.lean[1]; }
    if (st.mixr && b.mix && st.mode !== 'smudge') {
      const v = (base, [c, min, j], r) => { const f = base * (c === 2 ? di.pc : 1), a = j ? Math.max(j * f, j * (1 - f)) : 0; return clamp(base * min + (1 - min) * (f > 0 ? (f - Math.min(a, f)) * (1 - r) + (f + Math.min(a, 1 - f)) * r : 0), 0, 1); };
      rec.wet = v(b.mix.wet, b.mix.wetD, R.wet); rec.mix = v(b.mix.mix, b.mix.mixD, R.mx);
    }
    if (st.colorBase && R?.hsv) rec.tint = varyTipColor(st.colorBase, b.colorJitter, R.hsv);
    if (st.dabs && st.dabs.length < 40000) st.dabs.push(rec);
    stampRec(st, rec, 1, 1);
    maxSize = Math.max(maxSize, rec.size);
  }
  if (g) { g.k++; st.stepSize = maxSize; }
}

function leanOff(size, ratio, A, B, sk, round) {
  const w = size * Math.min(ratio, 1) / 2, h = -size / Math.max(ratio, 1) / 2 * round, s = Math.sin(A), c = Math.cos(A), S = Math.sin(B), C = Math.cos(B), a = -0.6 * s, b = 0.6 * c;
  const u = a * c * w - b * s * h, v = sk * (a * s * w + b * c * h);
  return [C * u - S * v, -(S * u + C * v)];
}

function scatterOff(sc, both, ux, uy, r1, r2) {

  const f = r1 == null ? 1 : -1, m = ((r1 ?? Math.random()) * 2 - 1) * sc * 0.5;
  if (!both) return [-uy * m * f, ux * m * f];
  const t = (r2 ?? Math.random()) * Math.PI * 0.5, c = Math.cos(t) * f, s = Math.sin(t);
  return [m * (-uy * c + ux * s), m * (ux * c + uy * s)];
}

function dualWalk(st, x, y, dp, pEnd, tEnd) {

  const d = st.brush.dual, k = st.size / (st.brush.dmtr || st.brush.size || st.size), fr = !!st.brush.atelier;
  const p0 = st.dlp ?? pEnd ?? 1, p1 = pEnd ?? p0;

  const a1 = tEnd && tEnd.alt != null ? tEnd.alt : null, a0 = st.dla ?? a1, altAt = f => a1 == null ? null : a0 + (a1 - a0) * f;

  const dsAt = (q, a) => fr ? d.size * k * (trueTilt(st.brush) ? dabParams(st, q, a != null ? { alt: a } : null) : dabParams(st, q, null)).dualF : Math.max(1, d.size * k * (dp && dp.dualF != null ? dp.dualF : 1));
  const stepOf = q => Math.max(st.minStep || 1, q * d.spacing * (d.spacingK || 1));
  let ds = dsAt(p0, a0), step = fr && st.dstep != null ? st.dstep : stepOf(ds);
  if (st.dlx == null) { st.dlx = x; st.dly = y; st.dcarry = step; }
  const dx = x - st.dlx, dy = y - st.dly, dist = Math.hypot(dx, dy);
  let since = st.dcarry, t = 0, guard = 0;
  while (since + (dist - t) >= step && guard++ < 4000) {
    t += step - since; since = 0;
    const f = dist > 0 ? Math.min(1, t / dist) : 0, cx = st.dlx + dx * f, cy = st.dly + dy * f;
    const al = altAt(f), dsk = fr && trueTilt(st.brush) && al != null ? 1 + clamp((50 - al) / 35, 0, 1) : 1;
    if (fr) ds = dsAt(p0 + (p1 - p0) * f, al);
    const ux = dist > 0 ? dx / dist : 1, uy = dist > 0 ? dy / dist : 0, sc = d.scatter * ds;

    const gd = st.frgD;
    if (gd) gd.u();
    for (let i = 0; i < d.cnt; i++) {

      const R = gd ? atelierDraws(gd, !!d.both, !!d.flip, !!d.flipY) : null;
      let px = cx, py = cy;
      if (sc && (!R || R.pos != null)) { const o = scatterOff(sc, d.both, ux, uy, R && R.pos, R && R.dir); px += o[0]; py += o[1]; }

      const fxs = d.flip && (R ? R.rx >= 0.5 : Math.random() < 0.5) ? -1 : 1, ang = d.angle + (R ? R.ang * 2 : Math.random()) * Math.PI * 2;

      const fm = st.brush.atelier ? -1 : 1;

      const dasp = st.brush.atelier ? (d.flipY && R?.ry >= 0.5 ? -1 : 1) : d.aspect;
      const cb = BrushIO.calcBase(ds), ct = d.calcHard != null ? BrushIO.calcTip(cb, d.calcHard, dsk, cb) : null, dz = ct ? ct.size : ds, dk = ct ? ct.k : 0;
      const dsa = fm * (ang - d.angle) + Math.PI / 2;
      GLStroke.addDual(px, py, dz, 1, fm * ang, fxs, dasp, dk, dsk, dsa);
      if (st.sym) for (const m of mirrorPoints(st.sym, px, py, fm * ang)) { const a = tipTurn(m); GLStroke.addDual(m.x, m.y, dz, 1, a, m.flip ? -fxs : fxs, dasp, dk, dsk, m.flip ? m.a + fm * ang - dsa : dsa + m.a - fm * ang); }
    }
    if (gd) gd.k++;
    if (fr) step = st.dstep = stepOf(ds);
    if (dist <= 0) break;
  }
  st.dcarry = since + (dist - t); st.dlx = x; st.dly = y; st.dlp = p1; st.dla = a1;
}
function growBox(st, x, y, r) { const bb = st.bbox; bb.x0 = Math.min(bb.x0, x - r); bb.y0 = Math.min(bb.y0, y - r); bb.x1 = Math.max(bb.x1, x + r); bb.y1 = Math.max(bb.y1, y + r);
  const d = st.dirty; if (d) { d.x0 = Math.min(d.x0, x - r); d.y0 = Math.min(d.y0, y - r); d.x1 = Math.max(d.x1, x + r); d.y1 = Math.max(d.y1, y + r); } }

function eraseCappedDab(ctx, tip, size, amount, ceiling, px, py, radius) {
  const ratio = amount / Math.max(ceiling, 1e-4);
  const half = size / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  if (ratio <= 1) {
    ctx.globalAlpha = ratio;
    ctx.drawImage(tip,-half,-half,size,size);
  } else {

    const x = Math.max(0, Math.floor(px-radius)), y = Math.max(0, Math.floor(py-radius));
    const w = Math.min(doc.w, Math.ceil(px+radius))-x, h = Math.min(doc.h, Math.ceil(py+radius))-y;
    if (w <= 0 || h <= 0) { ctx.restore(); return; }
    tctx.save();
    tctx.clearRect(x,y,w,h);
    tctx.setTransform(ctx.getTransform());
    const steps = Math.ceil(Math.log2(ratio));
    tctx.globalAlpha = ratio / (2 ** steps);
    tctx.drawImage(tip,-half,-half,size,size);
    tctx.resetTransform();
    tctx.globalCompositeOperation = 'lighter';
    tctx.globalAlpha = 1;
    for (let i=0; i<steps; i++) tctx.drawImage(tmpBuf,x,y,w,h,x,y,w,h);
    tctx.restore();
    ctx.save();
    ctx.resetTransform();
    ctx.globalAlpha = 1;
    ctx.drawImage(tmpBuf,x,y,w,h,x,y,w,h);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = amount;
  ctx.drawImage(tip,-half,-half,size,size);
  ctx.restore();
}

function minTipK(b, size, px = 1) {
  const r = b.aspect || 1; if (!b.atelier || !b.tipRawMask || r >= 1) return 1;
  const H = size / Math.max(1, b.tipW / b.tipH);
  return Math.max(r, Math.min(1, 3 * px / H)) / r;
}

const dabReach = (size, squash, sk) => size / 2 * Math.max(1, sk) * Math.max(1, Math.abs(squash)) * Math.SQRT2 + 2;

function stampRec(st, rec, kS, kA) {
  const calc = usesCalcTip(st.brush) && !(st.mixr && st.mode === 'smudge') ? BrushIO.calcTip(rec.size * kS, st.brush.hard, rec.sk || 1, st.size) : null;
  if (rec.size * kS < 0.3) return;
  const size = calc ? calc.size : rec.size * kS * (st.mixr && usesCalcTip(st.brush) ? 1 + .56 * (1 - st.brush.hard) : st.brush.tipScale || 1), ck = calc ? calc.k : 0;
  const squash = rec.squash * minTipK(st.brush, size, st.minStep || 1);
  if (st.mixr) {
    const sk = rec.sk || 1, r = dabReach(size, squash, sk), b = st.brush, base = { size, depth: rec.td, rate: st.smN++ ? rec.fa : 0, wet: rec.wet, mix: rec.mix, flow: rec.fa, gap: b.spacing, sk };
    growBox(st, rec.x, rec.y, r); Mixer.add({ ...base, b: 0, x: rec.x, y: rec.y, ang: rec.angle, sx: rec.fx ? -1 : 1, sy: rec.fy ? -squash : squash, sa: rec.sa });
    if (st.sym) { const mk = sk !== 1 ? mirrorPoints(st.sym, rec.x, rec.y, rec.sa) : null; mirrorPoints(st.sym, rec.x, rec.y, rec.angle).forEach((m, i) => { growBox(st, m.x, m.y, r); Mixer.add({ ...base, b: i + 1, x: m.x, y: m.y, ang: tipTurn(m), sx: (m.flip !== rec.fx) ? -1 : 1, sy: rec.fy ? -squash : squash, sa: mk ? mk[i].a : 0 }); }); }
    return;
  }
  if (st.gl) {
    const fc = st.fcap && rec.F != null;
    const sk = rec.sk || 1, r = dabReach(size, squash, sk), a = (fc ? rec.fa : rec.alpha) * kA, F = fc ? rec.F : 1, sq = rec.fy ? -squash : squash;
    growBox(st, rec.x, rec.y, r); GLStroke.add(rec.x, rec.y, size, a, rec.angle, rec.fx ? -1 : 1, sq, rec.td, sk, rec.sa, F, undefined, rec.nz, rec.tint, ck);
    if (st.sym) {
      const ms = mirrorPoints(st.sym, rec.x, rec.y, rec.angle), mk = sk !== 1 ? mirrorPoints(st.sym, rec.x, rec.y, rec.sa) : null;
      ms.forEach((m, i) => { growBox(st, m.x, m.y, r); GLStroke.add(m.x, m.y, size, a, tipTurn(m), (m.flip !== rec.fx) ? -1 : 1, sq, rec.td, sk, mk ? mk[i].a : 0, F, undefined, rec.nz, rec.tint, ck); });
    }
    return;
  }
  const source = rec.tint ? coloredTip(st.brush, rec.tint) : st.tip;
  const tip = calc ? tipFor(calcTipCanvas(source, size, ck), size) : tipFor(source, size), sk = rec.sk || 1, r = dabReach(size, squash, sk);
  const one = (px, py, ang, flip, sa) => {
    growBox(st, px, py, r);
    sctx.globalAlpha = rec.alpha * kA;

    if (sk !== 1) { const c = Math.cos(sa), s = Math.sin(sa), e = sk - 1; sctx.setTransform(1 + e * c * c, e * c * s, e * c * s, 1 + e * s * s, px, py); }
    else sctx.setTransform(1, 0, 0, 1, px, py);
    sctx.rotate(ang); sctx.scale((flip !== rec.fx) ? -1 : 1, rec.fy ? -squash : squash);
    if (st.mode === 'erase' && st.brush.atelier && rec.F < 1 && rec.fa != null) {
      eraseCappedDab(sctx, tip, size, rec.fa * kA, rec.F, px, py, r);
    } else sctx.drawImage(tip, -size / 2, -size / 2, size, size);
  };
  one(rec.x, rec.y, rec.angle, false, rec.sa);
  if (st.sym) {
    const mk = sk !== 1 ? mirrorPoints(st.sym, rec.x, rec.y, rec.sa) : null;
    mirrorPoints(st.sym, rec.x, rec.y, rec.angle).forEach((m, i) => one(m.x, m.y, tipTurn(m), m.flip, mk ? mk[i].a : 0));
  }
  sctx.setTransform(1, 0, 0, 1, 0, 0);
}

function applyEndTaper(st) {
  const b = st.brush;
  if (st.oilr || st.mixr || st.ribr || !(b.taperEnd && (b.taperSize || b.taperOpac)) || st.ptype !== 'pen' || !st.dabs || st.dabs.length < 3 || st.dabs.length >= 40000 || st.shape) return;
  const total = st.dist, len = b.taperEnd * Math.max(60, st.size * 6);
  const bb = st.bbox;
  if (st.gl) GLStroke.clear(true); else sctx.clearRect(Math.floor(bb.x0) - 1, Math.floor(bb.y0) - 1, Math.ceil(bb.x1 - bb.x0) + 3, Math.ceil(bb.y1 - bb.y0) + 3);
  for (const rec of st.dabs) {
    const t = Math.min(1, (total - rec.d) / len), e = 1 - (1 - t) * (1 - t);
    stampRec(st, rec, 1 - (b.taperSize || 0) * (1 - e), 1 - (b.taperOpac || 0) * (1 - e));
  }
}

const symCenter = () => doc.symC || { x: doc.w / 2, y: doc.h / 2 };

const SYM_MODES = { v: [0, 1, 0], h: [0, 1, 1], quad: [0, 2, 0], m3: [0, 3, 0], m4: [0, 4, 0], m5: [0, 5, 0], m6: [0, 6, 0],
  r2: [1, 2, 0], r2h: [1, 2, 1], r3: [1, 3, 0], r4: [1, 4, 0], r5: [1, 5, 0], r6: [1, 6, 0], diag: [0, 1, 0] };

const symAngle = mode => doc.symA ?? (mode === 'diag' ? Math.atan2(doc.h, doc.w) : SYM_MODES[mode][2] ? 0 : -Math.PI / 2);

function symMaps(mode) {
  const spec = SYM_MODES[mode], out = []; if (!spec) return out;
  const [type, n] = spec, th = symAngle(mode), r0 = v => Math.abs(v) < 1e-12 ? 0 : v;
  const add = (t, flip) => out.push({ c: r0(Math.cos(t)), s: r0(Math.sin(t)), t, flip });
  if (!type) add(2 * th, true);
  for (let i = 1; i < n; i++) { if (!type) add(2 * (th + i * Math.PI / n), true); add(2 * Math.PI * i / n, false); }
  return out;
}
const symCount = mode => mode ? symMaps(mode).length + 1 : 1;

const tipTurn = m => m.flip ? m.a + Math.PI : m.a;
function mirrorPoints(mode, x, y, a) {
  const { x: cx, y: cy } = symCenter(), dx = x - cx, dy = y - cy;
  return symMaps(mode).map(({ c, s, t, flip }) => flip ? { x: cx + c * dx + s * dy, y: cy + s * dx - c * dy, a: t - a, flip } : { x: cx + c * dx - s * dy, y: cy + s * dx + c * dy, a: t + a, flip });
}

function smudgeRegion(source, left, top, d, stamp) {
  const x = Math.max(0, Math.floor(left)), y = Math.max(0, Math.floor(top));
  const w = Math.min(doc.w, Math.ceil(left + d)) - x;
  const h = Math.min(doc.h, Math.ceil(top + d)) - y;
  if (w <= 0 || h <= 0) return null;
  tctx.save();
  tctx.beginPath(); tctx.rect(x,y,w,h); tctx.clip();
  tctx.globalAlpha = 1;
  tctx.globalCompositeOperation = 'copy';
  if (stamp) tctx.drawImage(source,left,top,d,d);
  else tctx.drawImage(source,x,y,w,h,x,y,w,h);
  tctx.globalCompositeOperation = 'destination-in';
  tctx.drawImage(selection.mask,x,y,w,h,x,y,w,h);
  tctx.restore();
  return {x,y,w,h};
}
function smudgePick(st, x, y, d) {
  const left = x-d/2, top = y-d/2, P = st.pick.width;
  if (selection && !smudgeRegion(st.layer.canvas,left,top,d,false)) return;
  st.pick.getContext('2d').drawImage(selection ? tmpBuf : st.layer.canvas,left,top,d,d,0,0,P,P);
}
function smudgeDab(st, x, y, dp) {
  const L = st.layer, P = st.pick.width, d = dp.size;
  const m = st.mask, mx = m.getContext('2d');
  mx.globalCompositeOperation = 'copy'; mx.globalAlpha = 1; mx.drawImage(st.pick, 0, 0);
  mx.globalCompositeOperation = 'destination-in'; mx.drawImage(st.tipBase, 0, 0, P, P);
  const r = selection && smudgeRegion(m,x-d/2,y-d/2,d,true);
  if (selection && !r) return;
  L.ctx.globalAlpha = dp.alpha * st.opacity;
  L.ctx.globalCompositeOperation = L.alphaLock ? 'source-atop' : 'source-over';
  if (r) L.ctx.drawImage(tmpBuf,r.x,r.y,r.w,r.h,r.x,r.y,r.w,r.h);
  else L.ctx.drawImage(m, x - d / 2, y - d / 2, d, d);
  L.ctx.globalAlpha = 1; L.ctx.globalCompositeOperation = 'source-over';
  const px = st.pick.getContext('2d');
  px.globalAlpha = 1 - st.opacity * 0.85; px.globalCompositeOperation = 'source-over';
  smudgePick(st,x,y,d);
}

const usesSmudge = mode => !!(useGL && mode === 'smudge' && typeof Mixer !== 'undefined' && Mixer.ready);
let smudgeTips = new WeakMap();
function rawTipOf(b) {
  if (b.tipRawMask) return b.tipRawMask;
  const c = baseTip(b); let r = smudgeTips.get(c);
  if (!r) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; r = { w: c.width, h: c.height, a }; smudgeTips.set(c, r); }
  return r;
}

const usesMixer = (b, mode, L) => !!(useGL && b && b.mix && b.tipRawMask && mode === 'paint' && !L.isMask && typeof Mixer !== 'undefined' && Mixer.ready);

function oilTap(st) {
  const f = st.first, t = f.tilt; st.first = null;
  const d = Oil.pose(st.brush.oil, st.size, f.p, st.ptype === 'pen', t && t.alt, t && t.azF, 0, st.dyn).size * 0.0013 * Math.SQRT1_2;
  for (let k = 3; k >= -3; k--) dab(st, f.x + d * k, f.y + d * k, f.p, t);
}
function flushFirst(st) { const f = st.first; if (f) { st.first = null; dab(st, f.x, f.y, f.p, f.tilt); } }
function strokeTo(st, x, y, p, tiltInfo) {
  const dx = x - st.lx, dy = y - st.ly, dist = Math.hypot(dx, dy);
  if (dist < 0.01) { st.lp = p; st.lv = st.vEnd; if (st.dd && st.dd.t && tiltInfo) st.lt = tiltInfo; return; }
  st.dir = Math.atan2(dy, dx); st.dir0 ??= st.dir;
  const vEnd = st.vEnd ?? 0, v0 = st.lv ?? vEnd; st.vAt = v0;
  flushFirst(st);

  const spacing = st.mode === 'smudge' ? (st.brush.smudgeSpacing ?? st.brush.spacing) : st.brush.spacing;
  const stepAt = pp => st.oilr ? Math.max(st.hairStep < 1 ? .5 : 1, (st.stepSize ?? st.size) * Oil.spacing(st.size) * st.hairStep) : Math.max(st.minStep || 0.35, (st.frg && st.stepSize != null ? st.stepSize : dabParams(st, pp, null).size) * spacing * (st.brush.spacingK || 1) * (st.brush.atelier ? st.brush.aspect || 1 : 1));

  let since = st.carry, traveled = 0, step = stepAt(st.lp);
  const t0 = st.dd && st.dd.t && tiltInfo ? st.lt : null;
  const tiltK = k => t0 ? { ...tiltInfo, alt: t0.alt + (tiltInfo.alt - t0.alt) * k, azF: t0.azF != null && tiltInfo.azF != null ? t0.azF + (tiltInfo.azF - t0.azF) * k : null } : tiltInfo;
  while (traveled + (step - since) <= dist) {
    traveled += step - since; since = 0;
    const k = traveled / dist, pp = st.lp + (p - st.lp) * k;
    st.vAt = v0 + (vEnd - v0) * k; dab(st, st.lx + dx * k, st.ly + dy * k, pp, tiltK(k));
    step = stepAt(pp);
  }
  st.carry = since + (dist - traveled);
  if (st.gl && st.brush.atelier && st.brush.dual && st.dlx != null && GLStroke.dualOn && st.mode !== 'smudge' && st.mode !== 'live') dualWalk(st, x, y, null, p, tiltInfo);
  st.lx = x; st.ly = y; st.lp = p; st.lv = vEnd; if (st.dd && st.dd.t && tiltInfo) st.lt = tiltInfo;
}

function usesBrushFlow(toolId, brush) {
  return !!brush?.atelier && toolId !== 'smudge' && toolId !== 'live';
}

const inkAlpha = L => L && L.isMask || typeof Swatch !== 'undefined' && Swatch.on ? 1 : settings.vecA ?? 1;
function strokeLevels(toolId, brush, cfg) {
  const flow = usesBrushFlow(toolId, brush);
  return {
    opacity: flow ? (brush.opacity ?? 1) : cfg.opacity,
    flow: flow && cfg.flowId === brush.id && cfg.flow != null ? cfg.flow : brush.atelier ? brush.flow : null
  };
}

function beginWatercolor(layer, wc, sel = null, set = null) {
  if (typeof LiveWC === 'undefined' || typeof GPUView === 'undefined' || typeof GLStroke === 'undefined') return false;
  try {
    if (!GPUView.ready && !GPUView.init(view)) return false;
    return GPUView.ready && LiveWC.ok && LiveWC.begin(layer, doc.w, doc.h, wc, settings.symmetry && settings.symmetry !== 'off' ? symMaps(settings.symmetry).map(m => ({ ...m, cx: symCenter().x, cy: symCenter().y })) : [], sel, set, typeof Swatch !== 'undefined' ? Swatch.paint() : null);
  } catch (err) {
    console.error('수채화 초기화 실패', err);
    return false;
  }
}

function beginStroke(pid, ptype, pt, p, tiltInfo, time) {
  if (typeof VecTool !== 'undefined') { const v = VecTool.before(); if (v === false) return; if (v) return VecTool.begin(pid, ptype, pt, p, tiltInfo, time); }
  const L0 = activeLayer(), L = paintTarget();
  if (L.adjustment) return toast('픽셀 레이어나 조정 레이어의 마스크를 선택하세요');
  if (L.text) return toast('텍스트 레이어예요 — 레이어 패널에서 래스터화한 뒤 칠하세요');
  if (layerLocked('잠긴 레이어에 드로잉할 수 없음')) return;
  if (!L0.visible) { toast('숨겨진 레이어에는 그릴 수 없어요'); return; }
  const wipe = typeof TouchKey !== 'undefined' && TouchKey.wipe;
  if ((tool === 'eraser' || wipe) && L.alphaLock) {
    toast('지우개를 사용하려면 레이어의 알파 잠금을 해제하세요.');
    return;
  }
  const cfg = T(), b = brushById(cfg.brushId);
  let mode = tool === 'eraser' || wipe || (L.isMask && Masks.hide && tool === 'brush') ? 'erase' : tool === 'smudge' ? 'smudge' : tool === 'live' ? 'live' : 'paint';
  if (L.isMask && mode === 'live') { toast('마스크에는 픽셀 브러시나 지우개를 선택하세요'); return; }
  const oil = mode === 'live' && !!b.oil;
  if (mode === 'live' && (oil ? oilSet(b).medium : settings.wcMedium)?.transparency >= 100) return;
  if (oil && !(useGL && typeof Oil !== 'undefined' && Oil.ok)) return toast('유화를 쓰려면 WebGL 2 그래픽 엔진이 필요해요.');
  if (oil && !Oil.ready(b.oil)) { Oil.prepare(b.oil).catch(err => toast(err.message)); return toast('유화 붓을 준비하는 중이에요. 잠시 뒤 다시 그어 주세요.'); }
  const rib = !!b.rib && (mode === 'paint' || mode === 'erase');
  if (rib && !(useGL && typeof Ribbon !== 'undefined' && Ribbon.ok)) return toast('이 브러시를 쓰려면 WebGL 2 그래픽 엔진이 필요해요.');
  if (rib && !Ribbon.ready(b.rib)) { Ribbon.prepare(b.rib).catch(err => toast(err.message)); return toast('브러시를 준비하는 중이에요. 잠시 뒤 다시 그어 주세요.'); }
  let wetStart = null;

  let sel = selection ? selection.mask : null;
  if (typeof PaintInside !== 'undefined' && PaintInside.on && mode !== 'smudge' && !L.isMask) { const r = PaintInside.clip(pt); if (r === false) return; if (r) sel = r; }
  if (oil) mode = 'paint';

  if (typeof LiveWC !== 'undefined' && LiveWC.layer && (mode !== 'live' || LiveWC.layer !== L || LiveWC.clip !== sel || LiveWC.translucent || ProcGen.activeGeometry(b.tipGeometry)?.soft > 0 || settings.wcMedium?.transparency > 0)) bakeWet();
  if (mode === 'live') {
    const continuing = typeof LiveWC !== 'undefined' && LiveWC.layer === L;
    if (typeof LiveWC !== 'undefined' && LiveWC.ok && !LiveWC.ready(b.wc)) { LiveWC.prepare(b.wc).catch(err => toast(err.message)); return toast('수채 붓을 준비하는 중이에요. 잠시 뒤 다시 그어 주세요.'); }
    if (!beginWatercolor(L, b.wc, sel, { ...b.wcs, hair:HairLab.config(b), spectral:settings.spectral!==false, medium: settings.wcMedium, angle: b.angle || 0, material: BrushShelf.live(b) })) { toast('수채화를 시작할 수 없어요. WebGL 2 지원과 그래픽 메모리를 확인하세요.'); return; }
    const who = Makers.of(b), lastWho = wetWho; wetWho = who; let by = Makers.get(L);
    if (continuing) {
      try {
        const prior = LiveWC.peek((l,r) => l.ctx.getImageData(r.x,r.y,r.w,r.h), L.alphaLock);
        if (prior) {
          prior.water = LiveWC.keepWater?.() ?? null; prior.who = lastWho;
          sincePrevious(prior); by = Makers.ahead(L, prior.rect, prior.before, prior.after, lastWho);
          const backup = LiveWC.checkpoint(prior.rect);
          if (backup) wetStart = {prior, backup};
          else recordWetStroke(prior);
        }
      } catch (err) {
        console.error(err);
        toast('직전 수채화 획을 읽지 못해 새 획을 시작할 수 없어요.');
        return;
      }
    } else wetPrevious = null;
    LiveWC.makers?.(by, who, Makers.other(L));
  }
  const fd = b.atelier || oil || (b.wc && mode === 'live');
  const p0 = fd ? (ptype === 'pen' ? atelierPenP(p) : 0.5) : p;

  const seed = b.atelier ? atelierSeed() : null, frg = seed != null ? atelierGen(seed) : null;
  const inkA = mode === 'erase' || mode === 'smudge' ? 1 : inkAlpha(L);
  const ink = frg && b.colorJitterStroke && mode === 'paint' && !L.isMask ? varyTipColor(hexToHsv(settings.color), b.colorJitterStroke, [frg.u(), frg.u(), frg.u()]) : settings.color;
  stroke = { pid, ptype, mode, brush: b, hairMotion:(oil||mode==="live")&&HairLab.config(b).enabled, size: b.atelier && usesCalcTip(b) ? BrushIO.calcBase(cfg.size) : cfg.size, ...strokeLevels(tool, b, cfg), layer: L, sel, sym: mode === 'smudge' || settings.symmetry === 'off' ? null : settings.symmetry,
    tip: coloredTip(b, mode === 'erase' || L.isMask ? (mode === 'erase' ? '#000000!' : '#ffffff!') : ink),
    bbox: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
    lx: pt.x, ly: pt.y, lp: p0, carry: 0, sx: pt.x, sy: pt.y, sp: p0, raw: [pt], pSum: p, pN: 1,
    shape: null, stillT: null, anchor: null, startTime: performance.now(), dist: 0, pdx: null, pdy: null, dabs: [],
    dirty: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity } };
  if (mode === 'paint' && !rib && !oil && !usesMixer(b, mode, L) && brushBlend(b) !== 'dissolve') stroke.opacity *= inkA;

  if (b.colorJitter && !(typeof Swatch !== 'undefined' ? Swatch.of(b, false) : b.multi) && mode === 'paint' && !L.isMask) stroke.colorBase = hexToHsv(settings.color);
  stroke.minStep = fd ? 1 : 0.35;

  if (rib || oil || mode === 'live') { stroke.dyn = DynRange.of(b); stroke.raw1 = DynRange.has(b) && DynRange.values(b).ps <= 0.4; }

  if (frg) { stroke.seed0 = seed; stroke.frg = frg; stroke.frgD = atelierGen((seed + 1) | 0); stroke.frg0 = [frg.s, (seed + 1) | 0]; }

  if (fd && (ptype !== 'pen' || rib)) atelierVelP(stroke, pt, strokeClock());

  if (rib) pt = penLean(b, pt, tiltInfo);
  if (fd && (mode === 'paint' || mode === 'erase' || mode === 'live' || usesSmudge(mode))) stroke.dd = { x: pt.x, y: pt.y, vx: 0, vy: 0, tx: pt.x, ty: pt.y, p: p0, vp: 0, tp: p0, pd: ptype === 'pen' ? p0 : (p0 + 1) / 2, k: atelierDDk(b), cap: ptype === 'pen' ? 5 : 0.8, taper: ptype === 'pen', L: 0,

    t: tiltInfo && tiltInfo.alt != null ? { a: tiltInfo.alt, va: 0, ta: tiltInfo.alt, z: tiltInfo.azF ?? null, vz: 0, tz: tiltInfo.azF ?? null } : null };
  if (stroke.dd) stroke.slop = { d: 0, x: pt.x, y: pt.y, t: time ?? strokeClock() };
  if (mode === 'live') {
    stroke.rgb = hexRGB(settings.color); stroke.rgb.push(typeof TouchKey !== 'undefined' && TouchKey.dry ? 0 : inkA);
    stroke.wetStart = wetStart;
    stroke.water = settings.water ?? 0.6;
  }
  else if (oil) {
    const n = symCount(stroke.sym);
    stroke.oilMedium = Oil.medium(oilSet(b).medium);
    stroke.hairStep = HairLab.stride(HairLab.config(b));
    stroke.who = Makers.of(b);
    stroke.oilr = Oil.begin(L, doc.w, doc.h, { brush: b.id, who: stroke.who, by: Makers.get(L), other: Makers.other(L), kind: b.oil, size:stroke.size, hair:HairLab.config(b), spectral:settings.spectral!==false, medium:stroke.oilMedium, material: BrushShelf.live(b), flow: stroke.opacity, mix: settings.oilMix ?? Oil.MIX, reload: b.oilReload !== false, fiber: oilSet(b).fiber, col: hexRGB(settings.color), inkA, swt: typeof Swatch !== 'undefined' ? Swatch.paint(512) : null, dry: typeof TouchKey !== 'undefined' && TouchKey.dry, lock: L.alphaLock, sel, count: n });
    if (!stroke.oilr) { stroke = null; return toast('유화를 시작할 수 없어요. 그래픽 메모리를 확인하세요.'); }
  }
  else if (rib) {
    const maps = [(x, y) => [x, y], ...(stroke.sym ? mirrorPoints(stroke.sym, 0, 0, 0).map((_, i) => (x, y) => { const m = mirrorPoints(stroke.sym, x, y, 0)[i]; return [m.x, m.y]; }) : [])].map(f => { const o = f(0, 0), u = f(1, 0), v = f(0, 1); return [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], ...o]; });
    stroke.ribr = Ribbon.begin(L, doc.w, doc.h, { kind: b.rib, material: BrushShelf.live(b), inkA, col: L.isMask ? [1, 1, 1] : hexRGB(settings.color), lock: L.alphaLock, sel, erase: mode === 'erase', mask: !!L.isMask, opacity: stroke.opacity, maps, blend: mode === 'paint' && !L.isMask ? brushBlend(b) : strokeBlend(stroke) });
    if (!stroke.ribr) { stroke = null; return toast('획을 시작할 수 없어요. 그래픽 메모리를 확인하세요.'); }
    stroke.rt0 = time ?? strokeClock(); stroke.run = 0; stroke.sAlt = tiltInfo && tiltInfo.alt != null ? tiltInfo.alt : null; startClock(stroke, pt, time); const A = Ribbon.tapAttr(b.rib, stroke.size, stroke.flow, { p: p0, v: ptype === 'pen' ? 0 : -1 }, stroke.dyn);
    growBox(stroke, pt.x, pt.y, A[0]); Ribbon.dot(pt.x, pt.y, A); requestRender(); return;
  }
  else if (usesSmudge(mode)) {
    const raw = usesCalcTip(b) ? null : rawTipOf(b), k = raw ? Math.max(raw.w, raw.h) : 1, hasTex = b.texEach && b.grainTex; stroke.smN = 0; stroke.flow = stroke.opacity;
    stroke.mixr = Mixer.begin(L, doc.w, doc.h, { id: 'smudge', clean: true, load: 0, smudge: { hard: raw ? -1 : b.hard }, tipRaw: raw, radius: stroke.size / 2 * (raw ? Math.hypot(raw.w / k, raw.h / k) : 1), count: 1,
      tex: hasTex ? b.grainTex : null, texMode: b.texMode, texScale: b.grainScale || 1, bright: b.texBright, contrast: b.texContrast, invert: !!b.texInvT, col: [0, 0, 0], lock: L.alphaLock, sel });
    if (!stroke.mixr) { stroke = null; return toast('스머지를 시작할 수 없어요. 그래픽 메모리를 확인하세요.'); }
  }
  else if (usesMixer(b, mode, L)) {

    const k = Math.max(b.tipW, b.tipH), n = symCount(stroke.sym), hasTex = b.texEach && b.grainTex;
    stroke.mixr = Mixer.begin(L, doc.w, doc.h, { id: `${b.id}|${stroke.size}|${n}`, clean: b.mix.clean, load: b.mix.load, tipRaw: b.tipRawMask, radius: stroke.size / 2 * Math.hypot(b.tipW / k, b.tipH / k), count: n,
      tex: hasTex ? b.grainTex : null, texMode: b.texMode, texScale: b.grainScale || 1, bright: b.texBright, contrast: b.texContrast, invert: !!b.texInvT,
      inkA, col: hexRGB(ink), swt: typeof Swatch !== 'undefined' ? Swatch.paint(512) : null, lock: L.alphaLock, sel });
    if (!stroke.mixr) { stroke = null; return toast('혼합 브러시를 시작할 수 없어요. 그래픽 메모리를 확인하세요.'); }
  }
  else if (useGL && mode !== 'smudge') {

    const gopt = { colorJitter: !!stroke.colorBase };
    if ((b.texEach || b.texStroke) && b.grainTex && !b.grainRoll) Object.assign(gopt, { tex: b.grainTex, texMode: b.texMode, texScale: b.grainScale || 1, bright: b.texBright, contrast: b.texContrast,
      texStroke: !b.texEach, texDepth: b.texDepth, invert: !!b.texInvT, texCenter: !!b.atelier });
    if (b.dual && b.dualShape) Object.assign(gopt, { dualTip: b.dualShape, dualMode: b.dual.mode });
    const cover = mode === 'erase' || !!L.isMask, sw = typeof Swatch !== 'undefined' ? Swatch.of(b, cover) : b.reservoirMask; if (sw) Object.assign(gopt, { resv: sw, resvAlpha: cover });
    if (mode === 'paint' && brushBlend(b) === 'dissolve') Object.assign(gopt, { dissolve: true, inkA });
    if (b.wetEdges) gopt.wetEdges = true;
    if (b.noise) gopt.noise = true;

    if (b.atelier) Object.assign(gopt, { stampRule: true, tipRaw: b.tipRawMask || null, dualRaw: b.dual && b.dualShape ? b.dualRawMask || null : null,
      tipRGB: hexRGB(mode === 'erase' || L.isMask ? (mode === 'erase' ? '#000000' : '#ffffff') : ink) });

    if (b.atelier && (b.pOpac > 0 || b.opacJ > 0 || b.ctl?.op?.k || (usesCalcTip(b) && (b.pSize > 0 || b.sizeJ > 0 || b.ctl?.sz?.k || stroke.size < 2)))) Object.assign(gopt, { fcap: true,
      col: hexRGB(mode === 'erase' || L.isMask ? (mode === 'erase' ? '#000000' : '#ffffff') : ink) });
    stroke.gl = GLStroke.begin(doc.w, doc.h, stroke.tip, gopt);
    stroke.fcap = !!(stroke.gl && gopt.fcap);
  }
  if (mode === 'smudge' && !stroke.mixr) {
    bctx.globalCompositeOperation = 'copy'; bctx.drawImage(L.canvas, 0, 0); bctx.globalCompositeOperation = 'source-over';
    const P = clamp(Math.round(cfg.size), 8, 160);
    stroke.pick = mk(P, P); stroke.mask = mk(P, P); stroke.tipBase = baseTip(b);
    smudgePick(stroke,pt.x,pt.y,cfg.size);
  } else {
    wctx.globalCompositeOperation = 'copy'; wctx.globalAlpha = 1; wctx.drawImage(L.canvas, 0, 0);
    wctx.globalCompositeOperation = 'source-over';
  }
  if (stroke.dd) stroke.lp = stroke.dd.pd;
  if (stroke.dd && stroke.dd.t) stroke.lt = tiltInfo;
  stroke.sAlt = tiltInfo && tiltInfo.alt != null ? tiltInfo.alt : null;
  if (fd) startClock(stroke, pt, time);
  if (stroke.dd) stroke.first = { x: pt.x, y: pt.y, p: stroke.lp, tilt: tiltInfo };
  else dab(stroke, pt.x, pt.y, stroke.lp, tiltInfo);
  requestRender();
}

function leaveSlop(st, pt, p, tiltInfo, now) {
  const s = st.slop, pen = st.ptype === 'pen'; s.d += Math.hypot(pt.x - s.x, pt.y - s.y) * viewScale(viewM); s.x = pt.x; s.y = pt.y;
  if (!(pen ? s.d > 6 || now - s.t > 200 : s.d >= 10)) return false;
  st.slop = null; if (!pen) return true;
  const D = st.dd, q = atelierPenP(p); D.p = D.tp = D.pd = st.sp = st.lp = q; st.pT = now;
  if (D.t && tiltInfo && tiltInfo.alt != null) { D.t.a = D.t.ta = st.sAlt = tiltInfo.alt; D.t.z = D.t.tz = tiltInfo.azF ?? null; }
  if (st.first) { st.first.p = q; st.first.tilt = tiltInfo; }
  return true;
}

function overCircle(W, r) {
  const L = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), n = W.length, c = W[n - 1];
  for (let i = 0; i < n - 1; i++) {
    const a = W[i], z = L(a, c); if (z > 2 * r) return true;
    for (let j = i + 1; j < n - 1; j++) {
      const b = W[j], x = L(a, b), y = L(b, c), m = Math.max(x, y, z), S = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
      if (S > 1e-9 && x * x + y * y + z * z > 2 * m * m && x * y * z / (4 * S) > r) return true;
    }
  }
  return false;
}
function moveStroke(pt, p, tiltInfo, screenPt, t, batch = t) {
  const st = stroke; if (!st) return; if (st.trim) return VecTool.move(st, pt);
  if (st.aid && !st.aidSend) { st.aidSend = true; try { Aids.feed(st, p, screenPt, t, batch, moveStroke); } finally { st.aidSend = false; } return; }
  if (st.axis && !st.axisSend) return AxisSnap.feed(st, pt, p, tiltInfo, screenPt, t, batch);
  if (st.vec && !st.shape) { const n = st.raw.length; VecTool.move(st, pt, p, tiltInfo, t); if (st.raw.length === n) return; }
  st.evT = batch ?? null;

  if (st.dd && !st.vec) {
    const q = st.raw[st.raw.length - 1], now = t ?? strokeClock();
    if (q && q.x === pt.x && q.y === pt.y) return;
    if (st.inT != null && now - st.inT <= 1 && !st.aid) return;
    if (st.slop && !leaveSlop(st, pt, p, tiltInfo, now)) return;
    st.inT = now;
  }
  if (!st.vec || st.shape) { st.raw.push(pt); st.pSum += p; st.pN++; }

  if (screenPt) {
    const tr = st.trail || (st.trail = []), now = t ?? strokeClock();
    tr.push({ x: screenPt.x, y: screenPt.y, t: now });
    while (tr.length > 2 && now - tr[0].t > 60) tr.shift();
    st.lastTilt = tiltInfo;
  }
  if (st.shape === 'ellipse') return;
  if (st.shape === 'line') { drawShape(st, [{ x: st.raw[0].x, y: st.raw[0].y }, pt]); requestRender(); return; }

  if (settings.quickShape && !st.aid && st.mode !== 'smudge' && st.mode !== 'live') {

    const now = t ?? strokeClock(), W = st.still ||= [], had = W[0]; W.push({ x: screenPt.x, y: screenPt.y, t: now }); while (overCircle(W, 4)) W.shift(); if (W.length > 300) W.splice(1, 1);
    if (W[0] !== had) { clearTimeout(st.stillT); st.stillT = setTimeout(() => { if (stroke === st) snapShape(st); }, Math.max(0, 1000 - (now - W[0].t))); }
  }
  if (st.vec) return;

  const s = st.brush.stream;
  st.sx += (pt.x - st.sx) * (1 - s); st.sy += (pt.y - st.sy) * (1 - s);
  if ((st.brush.atelier || st.oilr || st.mode === 'live') && st.ptype === 'pen') {

    const now = t ?? strokeClock(), dt = st.pT != null ? Math.max(0, now - st.pT) : 0; st.pT = now;
    const d = Math.min(1, dt / 300);

    if (st.ribr || st.dyn) st.velNow = atelierVelP(st, pt, now) ?? st.velNow ?? 0.05;
    // The adjusted pressure tops out early, so the scraping knife reads the pen itself.
    if (st.oilr) st.force = (st.force ?? p) + (p - (st.force ?? p)) * (d / (d + 0.4));
    if (st.raw1) st.sp = atelierPenP(p);
    else st.sp += (atelierPenP(p) - st.sp) * (d / (d + 0.4));
    if (tiltInfo && tiltInfo.alt != null) {
      st.sAlt = st.sAlt == null ? tiltInfo.alt : st.sAlt + (tiltInfo.alt - st.sAlt) * (d / (d + 0.4));
      tiltInfo = { ...tiltInfo, alt: st.sAlt }; st.lastTilt = tiltInfo;
    }
  } else if (st.brush.atelier || st.oilr || st.mode === 'live') {
    const r = atelierVelP(st, pt, t ?? strokeClock());
    if (r == null) { st.raw.pop(); st.pSum -= p; st.pN--; return; }
    st.sp = r;
  } else st.sp += (p - st.sp) * (1 - s * 0.5);
  if (st.dd) {
    const r = st.raw, q = r[r.length - 2]; if (q) { const l = Math.hypot(pt.x - q.x, pt.y - q.y); st.dd.L += l; if (st.ribr) { const dt = Math.max(1e-3, (st.inT - (st.runT ?? st.rt0)) / 1000); st.runT = st.inT; ddRate(st.dd, dt); st.run += Math.tanh(l / dt * (0.1 / 60)) * dt; } }
    const q2 = penLean(st.brush, pt, tiltInfo); ddFeed(st, q2.x, q2.y, st.sp, tiltInfo);
  } else strokeTo(st, st.sx, st.sy, st.sp, tiltInfo);
  requestRender();
}

const ATELIER_VMAX = 4;

function startClock(st, pt, time) { const t = time ?? strokeClock(); if (st.ptype === 'pen') st.pT = t; st.vel = null; atelierVelP(st, pt, t); }
function atelierVelP(st, sp, now) {
  const V = st.vel || (st.vel = { first: true, t: null, x: 0, y: 0, v: NaN, vn: 0, r: null });
  if (V.t == null) { V.t = now; V.x = sp.x; V.y = sp.y; return null; }
  const dt = now - V.t;
  if (V.first && dt < 1) return null;
  if (dt === 0) return null;
  let v = Math.hypot(sp.x - V.x, sp.y - V.y) * viewScale(viewM);
  if (v === 0 && V.v > 0) { V.v = 0; return null; }
  v /= dt;
  if (V.first) v *= Math.pow(clamp((v - 0.5) * 0.5, 0, 1), 2.2) * 0.95 + 0.05;
  V.v = v; V.t = now; V.x = sp.x; V.y = sp.y;
  let vn = v / (st.vmax || ATELIER_VMAX);
  if (!V.first) vn = (vn + V.vn) * 0.5;
  V.vn = vn;
  let r = clamp(vn, 0, 1) * 0.95 + 0.05;
  const d = Math.min(1, dt / 20);
  if (!V.first && V.r != null && !st.raw1 && !st.vec) r = V.r + d / (d + 0.6) * (r - V.r);
  V.r = r; V.first = false;
  return r;
}

const ATELIER_DD_W = 0.2, ATELIER_DD_KATTR = 0.05;

function atelierDDk(b) { if (b.wc || b.oil) return ATELIER_DD_W; const s = clamp((b.smoothing ?? 1) / 100, 0, 1) + 0.5; return Math.max(0.5 * ATELIER_DD_W * (Math.pow(s, 12) + s * s), 0.005); }

function ddRate(D, dt) { D.hz = Math.min(1 / (dt + 1.1920929e-7), 400); D.rate = D.hz * 0.2 + (D.rate ?? 90) * 0.8; }
function ddStep(x, v, p0, p1, k) {
  const tau = Math.sqrt(k), d = p1 - p0, A = x - p0 + 2 * tau * d, B = v - d + A / tau, E = Math.exp(-1 / tau);
  return [p0 - 2 * tau * d + d + (A + B) * E, d + E * ((1 - 1 / tau) * B - A / tau)];
}

function ddCount(c, tol) {
  const m = Math.max(Math.hypot(c[0] - 2 * c[2] + c[4], c[1] - 2 * c[3] + c[5]), Math.hypot(c[2] - 2 * c[4] + c[6], c[3] - 2 * c[5] + c[7]));
  return clamp(Math.ceil(Math.sqrt(0.75 * m / tol)), 1, 512);
}
function ddAt(c, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c[0] + b * c[2] + d * c[4] + e * c[6], a * c[1] + b * c[3] + d * c[5] + e * c[7]];
}
function ddPoly(c, tol) {
  const n = ddCount(c, tol), Q = []; let len = 0, px = c[0], py = c[1];
  for (let i = 1; i <= n; i++) { const [x, y] = ddAt(c, i / n); len += Math.hypot(x - px, y - py); px = x; py = y; Q.push([x, y, len]); }
  return Q;
}

const liveTiltSize = alt => alt == null ? 1 : 1 + clamp((35 - alt) / 15, 0, 1);
function ddEmit(st, c, p0, p1, tiltAt, v0 = 0, v1 = 0) {
  const Q = ddPoly(c, 0.5), len = Q[Q.length - 1][2];
  if (st.mode === 'live') {
    flushFirst(st);
    const tk = k => { const t = tiltAt(k); return liveTiltSize(t && t.alt); }, k0 = tk(0), k1 = tk(1), R = st.size * (st.hairMotion?1.6:.5) * Math.max(k0, k1) + 2;
    for (const [x, y] of Q) { growBox(st, x, y, R); if (st.sym) for (const m of mirrorPoints(st.sym, x, y, 0)) growBox(st, m.x, m.y, R); }
    const az = k => { const t = tiltAt(k); return t && t.azF != null ? t.azF : 0; }; LiveWC.curve(c, st.size, p0, p1, az(0), az(1), st.rgb, st.water, st.opacity, st.evT, !!st.tail, k0, k1, st.dyn, v0, v1, st.inT);
    return;
  }
  for (const [x, y, l] of Q) { const k = len > 1e-9 ? l / len : 1; st.vEnd = v0 + (v1 - v0) * k; strokeTo(st, x, y, Math.max(0, p0 + (p1 - p0) * k), tiltAt(k)); }
}

function ddFeed(st, tx, ty, tp, tiltInfo, out) {
  const D = st.dd;

  if (!out) {
    D.k0 ??= D.k;
    const g = D.rate != null ? D.rate / 60 : 1, d = Math.hypot(tx - D.tx, ty - D.ty) * viewScale(viewM) * (D.rate != null ? D.hz / 60 : 1);
    D.ka = ATELIER_DD_KATTR * g; D.k = D.k0 * g * (d < 10 ? 50 / (Math.max(0, (d - 0.5) / 9.5) * 49 + 1) : 1);
  }
  if (st.ribr && !st.ribA) ribStart(st, tp, tiltInfo);

  let v0 = 0;
  if (st.dyn && !st.ribr && st.ptype === 'pen') { if (D.vs == null) { D.vs = D.tvs = st.velNow; D.vvs = 0; } v0 = D.vs; if (!out) { [D.vs, D.vvs] = ddStep(D.vs, D.vvs, D.tvs, st.velNow, D.ka); D.tvs = st.velNow; } }
  const [x, vx] = ddStep(D.x, D.vx, D.tx, tx, D.k), [y, vy] = ddStep(D.y, D.vy, D.ty, ty, D.k);
  const [p, vp] = ddStep(D.p, D.vp, D.tp, tp, D.ka);
  const T = D.t, T0 = T && [T.a, T.z];
  if (T && !out) {
    const ta = tiltInfo && tiltInfo.alt != null ? tiltInfo.alt : T.ta, tz = tiltInfo ? tiltInfo.azF ?? null : T.tz;
    [T.a, T.va] = ddStep(T.a, T.va, T.ta, ta, D.ka); T.ta = ta;

    if (T.z != null && tz != null) { [T.z, T.vz] = ddStep(T.z, T.vz, T.tz, tz, D.ka); T.tz = tz; } else T.z = T.tz = null;
  }
  const tiltAt = k => T && tiltInfo ? { ...tiltInfo, alt: T0[0] + (T.a - T0[0]) * k, azF: T.z != null ? T0[1] + (T.z - T0[1]) * k : null } : tiltInfo;

  const x0 = D.x, y0 = D.y, p0 = D.pd ?? D.p, c1x = x0 + D.vx / 3, c1y = y0 + D.vy / 3, c2x = x - vx / 3, c2y = y - vy / 3;

  if (out) out.push({ c: [x0, y0, c1x, c1y, c2x, c2y, x, y], tiltAt });
  else if (st.ribr) { Object.assign(D, { p }); ribSeg(st, [x0, y0, c1x, c1y, c2x, c2y, x, y]); }
  else ddEmit(st, [x0, y0, c1x, c1y, c2x, c2y, x, y], p0, p, tiltAt, v0, D.vs || 0);
  Object.assign(D, { x, y, vx, vy, p, vp, tx, ty, tp, pd: p });
  if (st.cusp && !out && ribCusp(st, false)) ddFeed(st, tx, ty, tp, tiltInfo);
}

function ddTail(st, tiltInfo) {
  if (st.cusp) { const { tx, ty, tp } = st.dd; if (ribCusp(st, true)) ddFeed(st, tx, ty, tp, tiltInfo); }
  const D = st.dd, v = Math.hypot(D.vx, D.vy);
  if (!(v > 1e-6)) return;
  if (st.ribr) D.cap = Ribbon.SPECS[st.brush.rib].cap;
  const lim = 0.5 / viewScale(viewM), pb = D.p;
  const f = Math.min(D.L / v, D.cap), tx = D.tx + D.vx * f, ty = D.ty + D.vy * f, pts = [];
  for (let i = 0; i < 200 && D.vx * D.vx + D.vy * D.vy > lim; i++) ddFeed(st, tx, ty, D.tp, tiltInfo, pts);
  if (st.ribr) return ribTail(st, pts, v);

  const L = pts.reduce((s, q) => s + ddLen(q.c), 0);
  if (!(L > 1.19e-7)) return;
  const seg = ddSplit(pts, L * 0.0625);
  let cum = 0, w0 = 1;
  for (const g of seg) {
    cum += ddLen(g.c);
    const w = D.taper ? 1 - Math.pow(Math.min(1, cum / L), 1.5) : 1;
    ddEmit(st, g.c, pb * w0, pb * w, k => g.q.tiltAt(g.t0 + (g.t1 - g.t0) * k), D.vs || 0, D.vs || 0); w0 = w;
  }
}
const ddLen = c => { const Q = ddPoly(c, 0.001); return Q[Q.length - 1][2]; };

function ddSplit(pts, s) {
  const seg = []; let left = s;
  for (const q of pts) {
    const Q = ddPoly(q.c, s * 0.25), n = Q.length; let rest = q.c, t0 = 0, px = q.c[0], py = q.c[1];
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(Q[i][0] - px, Q[i][1] - py); let at = 0;
      while (d - at >= left && d > 0) {
        at += left; left = s;
        const t = (i + at / d) / n; if (!(t > 0.01 && t < 0.99)) continue;
        const k = (t - t0) / (1 - t0), m = (a, b) => a + (b - a) * k, r = rest;
        const a = [m(r[0], r[2]), m(r[1], r[3])], b = [m(r[2], r[4]), m(r[3], r[5])], c = [m(r[4], r[6]), m(r[5], r[7])];
        const e = [m(a[0], b[0]), m(a[1], b[1])], f = [m(b[0], c[0]), m(b[1], c[1])], g = [m(e[0], f[0]), m(e[1], f[1])];
        seg.push({ c: [r[0], r[1], ...a, ...e, ...g], t0, t1: t, q });
        rest = [...g, ...f, ...c, r[6], r[7]]; t0 = t;
      }
      left -= d - at; px = Q[i][0]; py = Q[i][1];
    }
    seg.push({ c: rest, t0, t1: 1, q });
  }
  return seg;
}

const ribNow = (st, len) => { const D = st.dd; return { p: D.p, v: D.vs, a: D.t ? D.t.a : 90, z: D.t ? D.t.z : null, len, t: len ? Math.max(0, (st.inT - st.rt0) / 1000) : 0, run: len ? st.run : 0 }; };
function ribAttr(st, len, q = ribNow(st, len)) {
  const k = st.brush.rib; return Ribbon.head(k, Ribbon.dyn(k, st.size, st.flow, { p: q.p, v: q.v, alt: q.a * Math.PI / 180, az: q.z }, st.dyn), q.len, q.t, st.size, q.run);
}
function ribStart(st, tp, tilt) {
  const D = st.dd; D.p = D.tp = tp; D.vp = 0; D.vs = D.tvs = st.ptype === 'pen' ? st.velNow : -1; D.vvs = 0; if (D.t && tilt && tilt.alt != null) D.t.a = D.t.ta = tilt.alt;
  st.ribQ = ribNow(st, 0); st.ribA = ribAttr(st, 0); st.cusp = null;
}
function ribSeg(st, c) {
  const D = st.dd; if (D.vs >= 0) { [D.vs, D.vvs] = ddStep(D.vs, D.vvs, D.tvs, st.velNow, D.ka); D.tvs = st.velNow; }
  const q = ribNow(st, D.L), A = ribAttr(st, D.L, q); ribPut(st, c, st.ribA, A, Infinity); st.ribLast = { c, A0: st.ribA, A1: A };
  if (st.brush.rib !== 'markerChisel') Ribbon.settle(1); else (st.cusp ||= { segs: [], cut: false, stat: { n: 0, m: 0 } }).segs.push({ c, A0: st.ribA, A1: A, q0: st.ribQ, q1: q });
  st.ribA = A; st.ribQ = q;
}

function ribCusp(st, end) {
  const H = st.cusp, D = st.dd; if (!H || !H.segs.length) return false;
  const cs = H.segs.map(s => s.c), r = Ribbon.cusp(cs, 0.5 / viewScale(viewM), !H.cut, end, H.stat);
  if (!r.hit) {
    const n = end ? 0 : Math.min(r.from, H.segs.length - 1);
    if (n > 0) { const T = Ribbon.trace(cs); H.stat = Ribbon.bendMean(cs, T, T.start(n), H.stat); H.segs.splice(0, n); H.cut = true; }
    Ribbon.settle(H.segs.length); return false;
  }
  const h = r.hit, s = H.segs[h.k], m = k => s.q0[k] == null || s.q1[k] == null ? s.q1[k] : s.q0[k] + (s.q1[k] - s.q0[k]) * h.t, q = {}; for (const k in s.q1) q[k] = m(k);
  const A0 = H.segs[0].A0, A = ribAttr(st, q.len, q); ribPut(st, h.c, A0, A, 0); Ribbon.swap(h.c, A0, A);
  st.ribLast = { c: h.c, A0, A1: A }; st.ribA = A; st.ribQ = q; st.cusp = null;
  Object.assign(D, { x: h.x, y: h.y, tx: h.x, ty: h.y, vx: h.vx, vy: h.vy, p: q.p, tp: q.p, pd: q.p, vp: 0, vs: q.v, tvs: q.v, vvs: 0 }); if (D.t) Object.assign(D.t, { a: q.a, ta: q.a, va: 0, z: q.z, tz: q.z, vz: 0 });
  return true;
}
function ribPut(st, c, A0, A1, keep = 1) {
  const r = Math.max(A0[0], A1[0], A0[3], A1[3]) / 2 + 2; if (keep) Ribbon.curve(c, A0, A1, keep);
  for (let i = 0; i < 8; i += 2) { growBox(st, c[i], c[i + 1], r); if (st.sym) for (const m of mirrorPoints(st.sym, c[i], c[i + 1], 0)) growBox(st, m.x, m.y, r); }
}

function ribTail(st, pts, v) {
  const h = st.ribLast; if (!h) return; const k = st.brush.rib, A1 = h.A1, all = [{ c: h.c, h: true }, ...pts], L = all.reduce((s, q) => s + ddLen(q.c), 0), mixA = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  if (!(L > 1e-6)) return;
  const seg = k === 'pen' || k === 'markerChisel' ? all.map(q => ({ c: q.c, t0: 0, t1: 1, q })) : ddSplit(all, L / 8), px = 0.5 / viewScale(viewM), out = []; let cum = 0;
  const at = (g, t) => Ribbon.tail(k, g.q.h ? mixA(h.A0, A1, t) : A1, Math.min(1, cum / L), Math.max(0, L - cum), v, px);
  for (const g of seg) { const a = at(g, g.t0); cum += ddLen(g.c); const b = at(g, g.t1); out.push({ c: g.c, A0: a, A1: b }); ribPut(st, g.c, a, b, 0); }
  Ribbon.finish(out);
}

const TAIL_MS = 35, TAIL_MAX_PX = 90;
function liftTail(st) {
  if (st.ptype !== 'pen' || st.mode === 'live' || st.mode === 'erase' || !st.brush.atelier || !st.trail || st.trail.length < 2) return;
  const tr = st.trail, a = tr[0], z = tr[tr.length - 1], dt = z.t - a.t;
  if (!(dt > 0) || strokeClock() - z.t > 50) return;
  const vx = (z.x - a.x) / dt, vy = (z.y - a.y) / dt, v = Math.hypot(vx, vy);
  const lenPx = Math.min(v * TAIL_MS, TAIL_MAX_PX), len = lenPx / viewScale(viewM);
  if (len < 1 || !(st.size > 0)) return;
  const ux = vx / v, uy = vy / v;

  const p0 = toDoc(z.x, z.y), p1 = toDoc(z.x + ux * lenPx, z.y + uy * lenPx);
  const n = clamp(Math.ceil(len / Math.max(1, st.size * 0.1)), 4, 200);
  const p = st.sp, tilt = st.lastTilt || null;
  for (let i = 1; i <= n; i++) {
    const t = i / n; st.tailK = 1 - Math.pow(t, 1.5);
    if (st.tailK < 0.02) break;
    strokeTo(st, p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, p, tilt);
  }
  st.tailK = null;
}

function drawShape(st, pts, closed) {
  if (st.vec) return VecTool.shape(st, pts, closed);
  if (st.ribr) {
    Ribbon.restart(); st.redrawAll = true; st.cusp = null; const D = st.dd, A = Ribbon.dyn(st.brush.rib, st.size, st.flow, { p: D.p, v: D.vs ?? -1, alt: D.t ? D.t.a * Math.PI / 180 : Math.PI / 2, az: D.t ? D.t.z : null }, st.dyn);
    const q = closed ? [...pts, pts[0]] : pts; for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i]; if (a.x !== b.x || a.y !== b.y) ribPut(st, [a.x, a.y, a.x, a.y, b.x, b.y, b.x, b.y], A, A); } return;
  }
  if (st.oilr) { Oil.restart(); st.stepSize = null; } else if (st.mixr) Mixer.restart(); else if (st.gl) GLStroke.clear(); else sctx.clearRect(0, 0, doc.w, doc.h);
  st.first = null; st.dir0 = null; st.dabs = []; st.dist = 0; st.k = null; st.pdx = null; st.redrawAll = true; st.dlx = null; st.dstep = null; st.dlp = null; st.dla = null;

  if (st.frg0) { st.frg.s = st.frg0[0]; st.frg.k = 0; st.frgD.s = st.frg0[1]; st.frgD.k = 0; st.stepSize = null; }
  const avgP = st.pSum / st.pN;
  st.lx = pts[0].x; st.ly = pts[0].y; st.lp = avgP; st.carry = 0;
  dab(st, st.lx, st.ly, avgP, null);
  for (let i = 1; i < pts.length; i++) strokeTo(st, pts[i].x, pts[i].y, avgP, null);
  if (closed) strokeTo(st, pts[0].x, pts[0].y, avgP, null);
}

function snapShape(st) {
  const pts = st.raw; if (pts.length < 4) return;
  const S = pts[0], E = pts[pts.length - 1];
  let len = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i]; if (i) len += Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y);
    x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
  }
  const chord = Math.hypot(E.x - S.x, E.y - S.y), ext = Math.max(x1 - x0, y1 - y0);
  if (len < 10) return;
  if (chord / len > 0.86) { st.shape = 'line'; drawShape(st, [S, E]); toast('선'); }
  else if (chord < ext * 0.3) {
    st.shape = 'ellipse';
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
    const circ = Math.abs(rx - ry) / Math.max(rx, ry) < 0.15; const R = (rx + ry) / 2;
    const n = Math.max(48, Math.ceil(Math.PI * (rx + ry) / 3)), ring = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; ring.push({ x: cx + Math.cos(a) * (circ ? R : rx), y: cy + Math.sin(a) * (circ ? R : ry) }); }
    drawShape(st, ring); toast(circ ? '원' : '타원');
  }
  requestRender();
}

function strokeRect(st) {
  const b = st.bbox;
  const x = clamp(Math.floor(b.x0), 0, doc.w), y = clamp(Math.floor(b.y0), 0, doc.h);
  const x1 = clamp(Math.ceil(b.x1), 0, doc.w), y1 = clamp(Math.ceil(b.y1), 0, doc.h);
  return { x, y, w: x1 - x, h: y1 - y };
}

function endStroke() {
  if (stroke && stroke.axis) AxisSnap.flush();
  const st = stroke; if (!st) return;
  clearTimeout(st.stillT);
  if (st.vec) return VecTool.end(st);

  if (st.slop && st.first) { st.first.x = st.slop.x; st.first.y = st.slop.y; }
  if (st.mode === 'live') {
    flushFirst(st); st.tail = true; st.evT = {}; ddTail(st, st.lastTilt || null); LiveWC.lift();
    if (st.wetStart) {
      st.wetStart.backup.release();
      recordWetStroke(st.wetStart.prior);
    }
    stroke = null;

    clearTimeout(retryT);
    scheduleAutosave();
    updateUndoButtons();
    requestRender();
    return;
  }
  if (st.gl && !GLStroke.ready && !glFallback(st)) return;
  if (!st.shape && (st.mode !== 'smudge' || st.mixr) && !st.kind) {
    if (st.dd) { if (st.oilr && st.first) oilTap(st); flushFirst(st); ddTail(st, st.lastTilt || null); }
    else { strokeTo(st, st.raw[st.raw.length - 1].x, st.raw[st.raw.length - 1].y, st.sp, null); liftTail(st); }
    applyEndTaper(st);
  }
  stroke = null;
  const r = strokeRect(st), L = st.layer;
  if (r.w <= 0 || r.h <= 0) { if (st.oilr) Oil.end(); else if (st.mixr) Mixer.end(); else if (st.ribr) Ribbon.end(); else if (st.gl) GLStroke.clear(); else sctx.clearRect(0, 0, doc.w, doc.h); requestRender(); return; }
  let before, afterImg;
  if (st.oilr) {
    before = L.ctx.getImageData(r.x, r.y, r.w, r.h); const res = Oil.result(r, before), w = doc.w, h = doc.h; Oil.end();
    if (!res) { toast('그래픽 메모리가 초기화돼 그리던 획을 취소했어요'); requestRender(); return; }
    if (res.image === before) { requestRender(); return; }
    L.ctx.putImageData(res.image, r.x, r.y); Oil.patch(L, w, h, r, res.oil.after); pushRecent(settings.color);
    const e = pixelEntry(L, r, before, res.image, '', st.who), { undo, redo } = e; e.bytes += r.w * r.h * 12 + (res.oil.before?.gloss?.length || 0) + (res.oil.after.gloss?.length || 0);
    const priorClock = L.oilClock, clock = Oil.clockAfter(priorClock, st.oilMedium.drying, L.oilDry);
    L.oilClock = clock;
    e.undo = () => { undo(); L.oilClock=priorClock; Oil.patch(L, w, h, r, res.oil.before); }; e.redo = () => { redo(); L.oilClock=clock; Oil.patch(L, w, h, r, res.oil.after); };
    coverWash(L, r, before, res, e);
    history.push(e); requestRender(); refreshLayerThumbs(); return;
  }
  if (st.mixr || st.ribr) {
    const E = st.mixr ? Mixer : Ribbon; before = L.ctx.getImageData(r.x, r.y, r.w, r.h); afterImg = E.result(r, before); E.end();
    if (!afterImg) { toast('그래픽 메모리가 초기화돼 그리던 획을 취소했어요'); requestRender(); return; }
    L.ctx.putImageData(afterImg, r.x, r.y); if (st.mode === 'paint' && !L.isMask) pushRecent(settings.color);
    history.push(pixelEntry(L, r, before, afterImg, '')); requestRender(); refreshLayerThumbs(); return;
  }
  if (st.mode === 'smudge') {
    before = bctx.getImageData(r.x, r.y, r.w, r.h);
  } else {
    before = L.ctx.getImageData(r.x, r.y, r.w, r.h);
    applyStrokeTo(L.ctx, st, r);
    if (st.gl) GLStroke.clear(); else sctx.clearRect(r.x, r.y, r.w, r.h);
    if (st.mode === 'paint' && !st.layer.isMask) pushRecent(settings.color);
  }
  afterImg = L.ctx.getImageData(r.x, r.y, r.w, r.h);
  history.push(pixelEntry(L, r, before, afterImg, ''));
  requestRender(); refreshLayerThumbs();
}

// Oil over a damp wash: the water under it stays put, also after undo, redo and rewetting.
function coverWash(L, r, before, res, e) {
  if (typeof LiveWC === 'undefined' || !LiveWC.coverWater) return;
  const wet = LiveWC.waterOf(L), dried = LiveWC.driedOf(L); if (!wet && !dried) return;
  let wet1 = null;
  try {
    const a = before.data, b = res.image.data, z0 = res.oil.before?.z, z1 = res.oil.after.z, mask = new Uint8Array(r.w * r.h);
    for (let i = 0, k = 0; i < mask.length; i++, k += 4) if (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2] || a[k + 3] !== b[k + 3] || z1[i] !== (z0 ? z0[i] : 0)) mask[i] = 255;
    wet1 = LiveWC.coverWater(wet, r, mask); if (wet1) wet1.used = true; // or making the next one may evict it on a large canvas
    const dried1 = LiveWC.coverWater(dried, r, mask); if (wet1 === wet && dried1 === dried) return;
    const set = (w, d) => { LiveWC.setWater(L, w); LiveWC.setDried(L, d); }, { undo, redo } = e;
    set(wet1, dried1); e.undo = () => { undo(); set(wet, dried); }; e.redo = () => { redo(); set(wet1, dried1); };
  } catch (err) { if (wet1 && wet1 !== wet) wet1.used = false; console.error('수채 물기를 덮지 못했어요', err); }
}
const brushBlend = b => b.blendMode || (b.rib && Ribbon.isMarker(b.rib) ? 'pigment' : b.dissolve ? 'dissolve' : b.paintMode === 'Mltp' ? 'multiply' : 'source-over');

function strokeBlend(st) {
  if (st.mode !== 'paint' || !st.brush || st.layer.isMask || st.kind) return 'source-over';
  const m = brushBlend(st.brush); return m === 'dissolve' ? 'source-over' : m;
}

function liveMode(st) {
  const lock = !!st.layer.alphaLock, blend = strokeBlend(st);
  if (st.mode === 'erase') return { mode: 2 };
  if (blend === 'source-over' || blend === 'pigment') return { mode: lock ? 1 : 0 };
  if (blend === 'clear') return { mode: 2 };
  return blend === 'behind' ? { mode: lock ? 1 : 4 } : { mode: 3, blend, lock };
}
// Whether this browser shifts pixels on reading: sixteen unlike pixels are drawn and compared once.
let readNoiseOn;
function readNoise() {
  if (readNoiseOn !== undefined) return readNoiseOn;
  try {
    const n = 4, c = mk(n, n), x = c.getContext('2d'), want = [];
    for (let i = 0; i < n * n; i++) { const v = [40 + i * 37 % 170, 60 + i * 71 % 150, 50 + i * 53 % 160]; want.push(v); x.fillStyle = `rgb(${v})`; x.fillRect(i % n, i / n | 0, 1, 1); }
    const d = x.getImageData(0, 0, n, n).data; readNoiseOn = want.some((v, i) => v.some((k, j) => d[i * 4 + j] !== k));
  } catch (err) { console.warn('화소 읽기', err); readNoiseOn = false; }
  return readNoiseOn;
}
function applyStrokeTo(ctx, st, r) {
  const selM = strokeSel(st); if (selM && !selM._settled) { settle(selM); selM._settled = true; }
  ctx.save();
  ctx.globalAlpha = st.opacity;
  const { mode, blend, lock } = liveMode(st), src = strokeSource(st, r), at = [r.x, r.y, r.w, r.h];
  if (src === tmpBuf ? src._grain : src === strokeBuf && readNoise()) settle(src);
  if (mode === 3 && lock) {
    const c = mk(r.w, r.h), x = c.getContext('2d', { willReadFrequently: true }), d = ctx.getImageData(...at), a = d.data.filter((_, i) => i % 4 === 3);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
    x.putImageData(d, 0, 0); Blend.draw(x, src, blend, st.opacity, ...at, 0, 0, r.w, r.h);
    const o = x.getImageData(0, 0, r.w, r.h); for (let i = 0; i < a.length; i++) o.data[i * 4 + 3] = a[i];
    ctx.putImageData(o, r.x, r.y);
  } else if (mode === 3) Blend.draw(ctx, src, blend === 'subtract' ? 'ink-subtract' : blend, st.opacity, ...at, ...at);
  else {
    ctx.globalCompositeOperation = ['source-over', 'source-atop', 'destination-out', '', 'destination-over'][mode];
    ctx.drawImage(src, ...at, ...at);
  }
  ctx.restore();
}

const grainCache = new Map();
function grainPattern(b, ox = 0, oy = 0) {
  const key = b.id + '|' + b.grainDepth;
  let pat = grainCache.get(key);
  if (!pat) {
    const g = b.grainTex, c = mk(g.width, g.height), x = c.getContext('2d');

    x.fillStyle = `rgba(255,255,255,${1 - (b.grainDepth ?? 0.7)})`; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(g, 0, 0);
    pat = sctx.createPattern(c, 'repeat'); pat._canvas = c; grainCache.set(key, pat);
  }

  pat.setTransform(new DOMMatrix().translate(ox, oy).scale((b.grainScale || 1) * (b.grainNative ? b.grainNative / b.grainTex.width : 1)));
  return pat;
}
const strokeSel = st => st.ignoreSelection ? null : st.sel !== undefined ? st.sel : selection ? selection.mask : null;
function strokeSource(st, r) {
  const useGrain = st.brush && st.brush.grainTex && !st.brush.grainRoll && !(st.gl && (st.brush.texEach || st.brush.texStroke)), selM = strokeSel(st), useSel = !!selM;
  let src = strokeBuf;
  if (st.gl) src = GLStroke.snapshot(r, doc.w, doc.h);
  if (!useGrain && !useSel) return src;
  tctx.save();
  tctx.globalCompositeOperation = 'source-over'; tctx.globalAlpha = 1;
  tctx.clearRect(r.x, r.y, r.w, r.h);
  tctx.drawImage(src, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  tctx.globalCompositeOperation = 'destination-in';
  if (useGrain) { tctx.fillStyle = st.brush.atelier ? grainPattern(st.brush, doc.w / 2, doc.h / 2) : grainPattern(st.brush); tctx.fillRect(r.x, r.y, r.w, r.h); }
  if (useSel) tctx.drawImage(selM, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  tctx.restore();
  tmpBuf._grain = useGrain;
  return tmpBuf;
}
function cancelStroke() { dropStroke(); if (typeof VecTool !== 'undefined') VecTool.unjoin(); }

function dropWet(L) {
  const prev = wetPrevious; LiveWC.discard(L); wetPrevious = null;
  if (prev && prev.layer === L) { L.ctx.putImageData(prev.after, prev.rect.x, prev.rect.y); refreshLayerThumbs(); }
}
function dropStroke() {
  const st = stroke; if (!st) return;
  clearTimeout(st.stillT); stroke = null;
  if (st.mode === 'live') {
    if (st.wetStart) {
      const {backup, prior} = st.wetStart;
      let restored = false;
      try { restored = backup.restore(); }
      catch (err) { console.error(err); }
      finally { backup.release(); }
      if (restored) { wetWho = prior.who; updateUndoButtons(); requestRender(); return; }
      recordWetStroke(prior);
    }

    dropWet(st.layer);
    updateUndoButtons();
    requestRender();
    return;
  }
  if (st.mode === 'smudge' && !st.mixr) { st.layer.ctx.globalCompositeOperation = 'copy'; st.layer.ctx.drawImage(backup, 0, 0); st.layer.ctx.globalCompositeOperation = 'source-over'; }
  if (st.oilr) Oil.end(); else if (st.mixr) Mixer.end(); else if (st.ribr) Ribbon.end(); else if (st.gl) GLStroke.clear(); else sctx.clearRect(0, 0, doc.w, doc.h);
  requestRender();
}

function glFallback(st) {
  st.gl = false;
  sctx.clearRect(0, 0, doc.w, doc.h);
  if (st.dabs && st.dabs.length < 40000) {
    for (const rec of st.dabs) stampRec(st, rec, 1, 1);
    st.redrawAll = true; requestRender();
    return true;
  }
  toast('그래픽 메모리가 초기화돼 그리던 획을 취소했어요');
  if (stroke === st) cancelStroke();
  return false;
}
if (typeof GPUView !== 'undefined') {
  GPUView.onLost = () => { fast = null; if (stroke && (stroke.mode === 'live' || stroke.mixr || stroke.oilr || stroke.ribr)) { cancelStroke(); toast('그래픽 메모리가 초기화돼 그리던 획을 취소했어요'); } else if (typeof LiveWC !== 'undefined' && LiveWC.layer) { dropWet(LiveWC.layer); toast('그래픽 메모리가 초기화돼 마르지 않은 마지막 획을 잃었어요'); } else if (stroke && stroke.gl) glFallback(stroke); requestRender(); };
  GPUView.onRestore = () => { fast = null; warmed.clear(); growFail = ''; if (doc) syncSliders(); requestRender(); };
}

let renderQueued = false, checker = null;
function requestRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(render); } }

let VW = innerWidth, VH = innerHeight, VL = 0, VT = 0, SX = DPR, SY = DPR;
function resize() {
  const r = view.getBoundingClientRect();
  VW = r.width || innerWidth; VH = r.height || innerHeight; VL = r.left; VT = r.top;
  view.width = Math.max(1, Math.round(VW * DPR)); view.height = Math.max(1, Math.round(VH * DPR));
  SX = view.width / VW; SY = view.height / VH;
  requestRender();
}
const spOf = e => ({ x: e.clientX - VL, y: e.clientY - VT });

let fast = null;
function fastEligible() {
  const st = stroke;
  if (!st || st.kind || !st.dirty || !doc || floatState) return false;
  if (settings.showInput && contacts.size) return false;
  if (paperOf()) return false;
  const Ls = doc.layers, i = Ls.indexOf(st.layer);
  if (i < 0 || st.layer.mask || Ls.some(L => (L.mask && L.maskOn !== false) || groupOf(L)) || st.layer.clip || (Ls[i + 1] && Ls[i + 1].clip)) return false;
  for (const L of Ls) if (L._preview || L.adjustment || overlayOf(L)) return false;
  for (let j = i + 1; j < Ls.length; j++) { const L = Ls[j]; if (L.visible && L.opacity > 0 && !L.clip && L.blend !== 'source-over') return false; }
  return true;
}
function screenFrame(ctx) {
  const m = viewM;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = Look.ws; ctx.fillRect(0, 0, view.width, view.height);
  ctx.setTransform(m.a * SX, m.b * SY, m.c * SX, m.d * SY, m.e * SX, m.f * SY);
  ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 18 * SX;
  ctx.fillStyle = doc.bgVisible ? doc.bg : '#fff'; ctx.fillRect(0, 0, doc.w, doc.h);
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  if (!doc.bgVisible) {
    if (!checker) { const c = mk(32, 32), x = c.getContext('2d'); x.fillStyle = '#ddd'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#bbb'; x.fillRect(0, 0, 16, 16); x.fillRect(16, 16, 16, 16); checker = vctx.createPattern(c, 'repeat'); }
    ctx.fillStyle = checker; ctx.fillRect(0, 0, doc.w, doc.h);
  }
}
function setViewT(ctx) { const m = viewM; ctx.setTransform(m.a * SX, m.b * SY, m.c * SX, m.d * SY, m.e * SX, m.f * SY); ctx.imageSmoothingEnabled = viewScale(m) * SX < 2; }

function homography(src, dst) {
  const A = [], B = [];
  for (let k = 0; k < 4; k++) {
    const [x, y] = src[k], [u, v] = dst[k];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
    const d = A[c][c]; if (Math.abs(d) < 1e-12) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / d; if (!f) continue; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; }
  }
  return [...B.map((b, i) => b / A[i][i]), 1];
}
function invert3(h) {
  const [a, b, c, d, e, f, g, k, l] = h, A = e * l - f * k, B = -(d * l - f * g), C = d * k - e * g, det = a * A + b * B + c * C;
  return [A / det, -(b * l - c * k) / det, (b * f - c * e) / det, B / det, (a * l - c * g) / det, -(a * f - c * d) / det, C / det, -(a * k - b * g) / det, (a * e - b * d) / det];
}
const floatPart = L => !floatState ? null : floatState.layer === L ? floatState : floatState.parts?.find(p => p.L === L) || null;
function floatH() { const f = floatState, b = f.bounds; return homography([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], f.quad.map(p => [p.x, p.y])); }
function drawFloatTo(ctx, exact, canvas = floatState.canvas) {
  const f = canvas === floatState.canvas ? floatState : { ...floatState, canvas };
  if (!f.quad) { ctx.save(); const m = f.m; ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); ctx.drawImage(f.canvas, 0, 0); ctx.restore(); return; }
  const H = floatH(); if (!H) return;
  if (exact) return drawWarpExact(ctx, f, H);

  if (!warpBuf || warpBuf.width !== doc.w || warpBuf.height !== doc.h) warpBuf = mk(doc.w, doc.h);
  const wx = warpBuf.getContext('2d'); wx.setTransform(1, 0, 0, 1, 0, 0); wx.clearRect(0, 0, doc.w, doc.h); wx.globalCompositeOperation = 'copy';
  const b = f.bounds, N = 16, P = (x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x0 = b.x + b.w * i / N, x1 = b.x + b.w * (i + 1) / N, y0 = b.y + b.h * j / N, y1 = b.y + b.h * (j + 1) / N;
    const s = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], d = s.map(([x, y]) => P(x, y));
    warpTri(wx, f.canvas, s[0], s[1], s[2], d[0], d[1], d[2]); warpTri(wx, f.canvas, s[0], s[2], s[3], d[0], d[2], d[3]);
  }
  wx.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(warpBuf, 0, 0); ctx.restore();
}
let warpBuf = null;
function warpTri(ctx, img, s0, s1, s2, d0, d1, d2) {
  const u1x = s1[0] - s0[0], u1y = s1[1] - s0[1], u2x = s2[0] - s0[0], u2y = s2[1] - s0[1], det = u1x * u2y - u2x * u1y; if (!det) return;
  const v1x = d1[0] - d0[0], v1y = d1[1] - d0[1], v2x = d2[0] - d0[0], v2y = d2[1] - d0[1];
  const a = (v1x * u2y - v2x * u1y) / det, c = (v2x * u1x - v1x * u2x) / det, b = (v1y * u2y - v2y * u1y) / det, d = (v2y * u1x - v1y * u2x) / det;
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3, g = q => { const dx = q[0] - cx, dy = q[1] - cy, n = Math.hypot(dx, dy) || 1; return [q[0] + dx / n * .6, q[1] + dy / n * .6]; };
  const e0 = g(d0), e1 = g(d1), e2 = g(d2);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.closePath(); ctx.clip();
  ctx.setTransform(a, b, c, d, d0[0] - a * s0[0] - c * s0[1], d0[1] - b * s0[0] - d * s0[1]); ctx.drawImage(img, 0, 0); ctx.restore();
}
function drawWarpExact(ctx, f, H) {
  const Hi = invert3(H), W = doc.w, Hh = doc.h, b = f.bounds;
  const xs = f.quad.map(p => p.x), ys = f.quad.map(p => p.y);

  const bx = Math.max(0, Math.floor(Math.min(...xs)) - 1), by = Math.max(0, Math.floor(Math.min(...ys)) - 1);
  const bw = Math.min(W, Math.ceil(Math.max(...xs)) + 1) - bx, bh = Math.min(Hh, Math.ceil(Math.max(...ys)) + 1) - by;
  if (bw <= 0 || bh <= 0) return;
  const src = f.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, Hh).data;
  const out = new ImageData(bw, bh), o = out.data;
  const x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
  const at = (x, y, c) => (x < x0 || y < y0 || x >= x1 || y >= y1) ? 0 : (c === 3 ? src[(y * W + x) * 4 + 3] : src[(y * W + x) * 4 + c] * src[(y * W + x) * 4 + 3] / 255);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const X = bx + x + .5, Y = by + y + .5, w = Hi[6] * X + Hi[7] * Y + Hi[8]; if (w <= 0) continue;
    const u = (Hi[0] * X + Hi[1] * Y + Hi[2]) / w - .5, v = (Hi[3] * X + Hi[4] * Y + Hi[5]) / w - .5;
    const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
    if (ix < x0 - 1 || iy < y0 - 1 || ix >= x1 || iy >= y1) continue;
    const px = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) px[c] = (at(ix, iy, c) * (1 - fx) + at(ix + 1, iy, c) * fx) * (1 - fy) + (at(ix, iy + 1, c) * (1 - fx) + at(ix + 1, iy + 1, c) * fx) * fy;
    const k = (y * bw + x) * 4, a = px[3];
    if (a <= 0) continue;
    o[k] = Math.round(px[0] * 255 / a); o[k + 1] = Math.round(px[1] * 255 / a); o[k + 2] = Math.round(px[2] * 255 / a); o[k + 3] = Math.round(a);
  }
  const t = mk(bw, bh); t.getContext('2d').putImageData(out, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(t, bx, by); ctx.restore();
}

const selectionHidden = () => typeof opts !== 'undefined' && !!opts.selHide;
function drawOverlays(ctx) {
  const scale = viewScale(viewM);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  SelView.sync();
  for (const f of overlayFns) f(ctx, scale);
}
function renderFast() {
  const st = stroke, L = st.layer, Ls = doc.layers, i = Ls.indexOf(L);
  const key = `${viewM.toString()}|${view.width}x${view.height}|${i}`;
  const src = st.mode === 'smudge' ? L.canvas : work;
  const updWork = r => {
    if (st.mode === 'smudge' || r.w <= 0 || r.h <= 0) return;
    wctx.globalCompositeOperation = 'source-over'; wctx.globalAlpha = 1;
    wctx.clearRect(r.x, r.y, r.w, r.h);
    wctx.drawImage(L.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    applyStrokeTo(wctx, st, r);
  };
  const reset = () => { const d = st.dirty; d.x0 = d.y0 = Infinity; d.x1 = d.y1 = -Infinity; };
  if (!fast || fast.st !== st || fast.key !== key || st.redrawAll) {

    const mkS = () => { const c = mk(view.width, view.height); return c; };
    const below = fast && fast.below && fast.below.width === view.width && fast.below.height === view.height ? fast.below : mkS();
    const above = fast && fast.above && fast.above.width === view.width && fast.above.height === view.height ? fast.above : mkS();
    const bx = below.getContext('2d'), ax = above.getContext('2d');
    screenFrame(bx);
    bx.save(); bx.beginPath(); bx.rect(0, 0, doc.w, doc.h); bx.clip(); setViewT(bx); drawLayers(bx, L => L.canvas, 0, i); bx.restore();
    ax.setTransform(1, 0, 0, 1, 0, 0); ax.globalAlpha = 1; ax.globalCompositeOperation = 'source-over'; ax.clearRect(0, 0, above.width, above.height);
    ax.save(); setViewT(ax); ax.beginPath(); ax.rect(0, 0, doc.w, doc.h); ax.clip(); drawLayers(ax, L => L.canvas, i + 1); ax.restore();
    fast = { st, key, below, above };
    st.redrawAll = false;
    updWork(strokeRect(st)); reset();
    vctx.save(); vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
    vctx.drawImage(below, 0, 0);
    setViewT(vctx); vctx.beginPath(); vctx.rect(0, 0, doc.w, doc.h); vctx.clip();
    if (L.visible && L.opacity > 0) { Blend.draw(vctx, src, L.blend, L.opacity); }
    vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over'; vctx.drawImage(above, 0, 0);
    setViewT(vctx); drawOverlays(vctx);
    vctx.restore();
    return true;
  }
  const d = st.dirty; if (!isFinite(d.x0)) return true;
  const r = { x: clamp(Math.floor(d.x0) - 1, 0, doc.w), y: clamp(Math.floor(d.y0) - 1, 0, doc.h) };
  r.w = clamp(Math.ceil(d.x1) + 2, 0, doc.w) - r.x; r.h = clamp(Math.ceil(d.y1) + 2, 0, doc.h) - r.y;
  reset(); if (r.w <= 0 || r.h <= 0) return true;
  updWork(r);

  const M = new DOMMatrix([viewM.a * SX, viewM.b * SY, viewM.c * SX, viewM.d * SY, viewM.e * SX, viewM.f * SY]);
  let sx0 = Infinity, sy0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
  for (const [cx, cy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
    const q = M.transformPoint(new DOMPoint(cx, cy)); sx0 = Math.min(sx0, q.x); sy0 = Math.min(sy0, q.y); sx1 = Math.max(sx1, q.x); sy1 = Math.max(sy1, q.y);
  }
  sx0 = Math.max(0, Math.floor(sx0) - 2); sy0 = Math.max(0, Math.floor(sy0) - 2);
  sx1 = Math.min(view.width, Math.ceil(sx1) + 2); sy1 = Math.min(view.height, Math.ceil(sy1) + 2);
  if (sx1 <= sx0 || sy1 <= sy0) return true;

  const inv = M.inverse();
  let dx0 = Infinity, dy0 = Infinity, dx1 = -Infinity, dy1 = -Infinity;
  for (const [cx, cy] of [[sx0, sy0], [sx1, sy0], [sx0, sy1], [sx1, sy1]]) {
    const q = inv.transformPoint(new DOMPoint(cx, cy)); dx0 = Math.min(dx0, q.x); dy0 = Math.min(dy0, q.y); dx1 = Math.max(dx1, q.x); dy1 = Math.max(dy1, q.y);
  }
  const ax0 = clamp(Math.floor(dx0) - 2, 0, doc.w), ay0 = clamp(Math.floor(dy0) - 2, 0, doc.h);
  const aw = clamp(Math.ceil(dx1) + 2, 0, doc.w) - ax0, ah = clamp(Math.ceil(dy1) + 2, 0, doc.h) - ay0;
  const sw = sx1 - sx0, sh = sy1 - sy0;
  vctx.save();
  vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.beginPath(); vctx.rect(sx0, sy0, sw, sh); vctx.clip();
  vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  vctx.drawImage(fast.below, sx0, sy0, sw, sh, sx0, sy0, sw, sh);
  setViewT(vctx);
  if (L.visible && L.opacity > 0 && aw > 0 && ah > 0) { Blend.draw(vctx, src, L.blend, L.opacity, ax0, ay0, aw, ah, ax0, ay0, aw, ah); }
  vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  vctx.drawImage(fast.above, sx0, sy0, sw, sh, sx0, sy0, sw, sh);
  setViewT(vctx); drawOverlays(vctx);
  vctx.restore();
  return true;
}

const PAPERS = [['', '없음'], ['canvas_paper0', '종이 1'], ['canvas_paper1', '종이 2'], ['canvas_paper2', '종이 3'], ['canvas_paper3', '종이 4 (매끈)'],
  ['canvas_paper0_fiber012', '종이 1 + 섬유'], ['canvas_paper1_fiber012', '종이 2 + 섬유'], ['canvas_paper2_fiber012', '종이 3 + 섬유'],
  ['canvas_fiber0', '섬유 1'], ['canvas_fiber1', '섬유 2'], ['canvas_fiber2', '섬유 3'], ['fiber', '고운 섬유'], ['canvas_disp_fabric', '직물'],
  ['watercolor_texture_264dpi_512x512', '수채 종이'], ['mat-iris-canvas-1', '캔버스'], ['mat_gem_seamless', '캔버스 (고운)'],
  ['mat_gem_1', '거친 결 1'], ['mat_gem_2', '거친 결 2'], ['mat_gem_3', '거친 결 3'], ['mat_gem_4', '거친 결 4'], ['mat_gem_5', '거친 결 5']];
const paperAssets = new Map();
function paperAsset(id) {
  if (!id) return null;
  let a = paperAssets.get(id);
  if (!a) {
    a = { loading: true }; paperAssets.set(id, a);
    const img = new Image();
    img.onload = () => { const c = mk(img.naturalWidth, img.naturalHeight); c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0); c.__gpuRepeat = true; c.__gpuMips = true; paperAssets.set(id, { canvas: c, shades: new Map() }); requestRender(); };
    img.onerror = () => { paperAssets.set(id, { error: true }); toast('종이 질감 파일이 없어요 (assets/studio/paper)'); requestRender(); };
    BrushPack.image(img, `assets/studio/paper/${id}.png`);
  }
  return a.canvas ? a : null;
}
const paperOf = () => { const p = doc && doc.paper; if (!p || !p.id || !(p.strength > 0)) return null; const a = paperAsset(p.id); return a ? { a, canvas: a.canvas, strength: p.strength, scale: p.scale || 1 } : null; };

function paperShadePattern(ctx, P) {
  const key = P.strength.toFixed(3);
  let c = P.a.shades.get(key);
  if (!c) {
    const src = P.a.canvas; c = mk(src.width, src.height); const x = c.getContext('2d');
    const im = src.getContext('2d').getImageData(0, 0, src.width, src.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255, l = ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) * a + (1 - a);
      d[i] = d[i + 1] = d[i + 2] = Math.round(255 * (1 - P.strength * (1 - l))); d[i + 3] = 255;
    }
    x.putImageData(im, 0, 0); P.a.shades.clear(); P.a.shades.set(key, c);
  }
  const pat = ctx.createPattern(c, 'repeat'); pat.setTransform(new DOMMatrix().scale(P.scale));
  return pat;
}
function drawPaper2D(ctx) {
  const P = paperOf(); if (!P) return;
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = paperShadePattern(ctx, P); ctx.fillRect(0, 0, doc.w, doc.h); ctx.restore();
}

const objIds = new WeakMap(); let objSeq = 1;
const oid = o => { if (!o) return 0; let v = objIds.get(o); if (!v) { v = objSeq++; objIds.set(o, v); } return v; };
function hexRGB(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0xffffff; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

let wetPrevious = null, wetWho = 0; // wetWho: the brush of the wash being painted
// `before` comes from the canvas, which does not hold the earlier strokes of a wash that is still wet.
function sincePrevious({layer, rect, before}) {
  const prev = wetPrevious; if (!prev || prev.layer !== layer) return;
  const dx = prev.rect.x - rect.x, dy = prev.rect.y - rect.y;
  for (let y = 0; y < prev.rect.h; y++) {
    const offset = y * prev.rect.w * 4;
    before.data.set(prev.after.data.subarray(offset, offset + prev.rect.w * 4),
      ((dy + y) * rect.w + dx) * 4);
  }
}
function recordWetStroke({layer, rect, before, after, water = null, who = wetWho}) {
  const prev = wetPrevious, own = prev && prev.layer === layer, W = typeof LiveWC !== 'undefined' && LiveWC.setWater ? LiveWC : null;
  const w0 = own ? prev.water : W ? W.waterOf(layer) : null;
  sincePrevious({layer, rect, before});
  const e = pixelEntry(layer, rect, before, after, '라이브 브러시', who);
  history.push(W ? { ...e, undo: () => { e.undo(); W.setWater(layer, w0); }, redo: () => { e.redo(); W.setWater(layer, water); } } : e);
  wetPrevious = {layer, rect, after, water};
}

// Every layer or pixel command calls this first. A stroke still under the pen ends here, so that it
// lands on the layer it was drawn on and comes before the command in the history. Then the wash dries.
function liveBake() {
  const st = stroke; if (st && st.pid != null && !st.kind) endStroke();
  return bakeWet();
}
function bakeWet() {
  if (typeof LiveWC === 'undefined' || !LiveWC.layer) return;
  const res = LiveWC.bake((L, r) => L.ctx.getImageData(r.x, r.y, r.w, r.h), LiveWC.layer.alphaLock);
  if (!res) { requestRender(); return false; }
  res.layer.ctx.putImageData(res.after, res.rect.x, res.rect.y);
  recordWetStroke(res); LiveWC.setWater?.(res.layer, res.water);
  wetPrevious = null;
  requestRender(); if (typeof refreshLayerThumbs === 'function') refreshLayerThumbs();
  return true;
}
function gpuSrcOf(L) {
  const s = gpuSrcBase(L);
  if (L.adjustment) s.adjust = adjustmentParams(L.adjustment);
  if (L.mask && L.maskOn !== false) { s.mask = gpuSrcBase(maskTarget(L)); s.maskD = maskDens(L.mask); }
  const hi = typeof VecView !== 'undefined' && !L.isMask && VecView.source(L); if (hi) s.hi = hi;
  const ov = overlayOf(L); if (ov) s.overlay = [ov.rgb[0], ov.rgb[1], ov.rgb[2], ov.t];
  return s;
}
function gpuSrcBase(L) {
  if (typeof LiveWC !== 'undefined' && LiveWC.layer === L && LiveWC.texture) return { kind: 'tex', tex: LiveWC.texture };
  const fp = floatPart(L);
  if (fp) {
    const m = floatState.m;
    if (floatState.quad) { const i = invert3(floatH()); return { kind: 'float', layer: L.canvas, canvas: fp.canvas, inv: [i[0], i[3], i[6], i[1], i[4], i[7], i[2], i[5], i[8]] }; }
    return { kind: 'float', layer: L.canvas, canvas: fp.canvas, m: [m.a, m.b, m.c, m.d, m.e, m.f] };
  }
  const st = stroke;
  if (st && st.layer === L && (st.mode !== 'smudge' || st.mixr)) {
    if (st.oilr) return Oil.texture ? { kind: 'tex', tex: Oil.texture } : { kind: 'canvas', canvas: L.canvas };
    if (st.ribr) return Ribbon.texture ? { kind: 'tex', tex: Ribbon.texture } : { kind: 'canvas', canvas: L.canvas };
    if (st.mixr) return Mixer.texture ? { kind: 'tex', tex: Mixer.texture } : { kind: 'canvas', canvas: L.canvas };
    const md = liveMode(st);
    if (st.gl) {
      const b = st.brush, useGrain = b && b.grainTex && !b.grainRoll && !b.texEach && !b.texStroke;
      let grain = null;
      if (useGrain) { const pat = grainPattern(b); grain = { canvas: pat._canvas, scale: (b.grainScale || 1) * (b.grainNative ? b.grainNative / b.grainTex.width : 1) }; }
      return { kind: 'live', layer: L.canvas, strokeTex: GLStroke.texture, op: st.opacity, ...md, grain,
        sel: strokeSel(st) };
    }
    const r = strokeRect(st);
    if (r.w > 0 && r.h > 0) return { kind: 'live', layer: L.canvas, strokeCanvas: strokeSource(st, r), rect: r, op: st.opacity, ...md };
  }
  if (L._preview) return { kind: 'canvas', canvas: L._preview };
  return { kind: 'canvas', canvas: L.canvas };
}
function renderGPU() {
  const st = stroke;
  let extra = null;
  if (typeof LiveWC !== 'undefined' && LiveWC.layer) {
    LiveWC.step(); const bb = LiveWC.bbox; if (isFinite(bb.x0)) extra = { ...bb };
    if (LiveWC.wet || (st && st.mode === 'live')) requestRender();
    else { bakeWet(); return; }
  }
  if (st && st.oilr) { Oil.flush(); const d = Oil.takeDirty(); if (isFinite(d.x0)) extra = d; }
  else if (st && st.ribr) { Ribbon.flush(); const d = Ribbon.takeDirty(); if (isFinite(d.x0)) extra = d; }
  else if (st && st.mixr) { Mixer.flush(); const d = Mixer.takeDirty(); if (isFinite(d.x0)) extra = d; }
  else if (st && st.gl) { GLStroke.flush(); const d = GLStroke.takeDirty(); if (isFinite(d.x0)) extra = extra ? { x0: Math.min(extra.x0, d.x0), y0: Math.min(extra.y0, d.y0), x1: Math.max(extra.x1, d.x1), y1: Math.max(extra.y1, d.y1) } : d; }
  else if (st && st.mode !== 'smudge' && st.mode !== 'live' && st.layer) { const r = strokeRect(st); extra = st.vec ? st.fresh || null : { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h }; }
  const sig = [doc.w, doc.h, doc.bg, doc.bgVisible, typeof LiveWC !== 'undefined' ? LiveWC.version : 0, oid(st), st ? st.gl : '', oid(floatState), floatState ? floatState.m.toString() + JSON.stringify(floatState.quad || null) : '', oid(selection),
    ...doc.layers.map(L => `${L.id}:${L.visible ? 1 : 0}:${L.opacity}:${L.blend}:${L.clip ? 1 : 0}:${L.alphaLock ? 1 : 0}:${oid(L.canvas)}:${oid(L._preview)}:${oid(L.mask)}:${L.maskOn === false ? 0 : 1}:${L.mask ? maskDens(L.mask) : 1}:${L.gid || ''}`), JSON.stringify(doc.groups || {}), ...doc.layers.map(L => JSON.stringify(L.adjustment)), ...doc.layers.map(L => JSON.stringify(L.overlay))].join('|');
  const m = viewM, M = [m.a * SX, m.b * SY, m.c * SX, m.d * SY, m.e * SX, m.f * SY];
  const crisp = typeof VecView !== 'undefined' && VecView.sync(true).length;
  const okR = GPUView.render({ doc, hi: crisp && VecView.hi, layers: crisp ? doc.layers.slice(0, VecView.low()) : doc.layers, groups: doc.groups || null, srcOf: gpuSrcOf, M, scale: viewScale(m), devScale: Math.hypot(M[0], M[1]),
    viewW: view.width, viewH: view.height, extraDirty: extra, sig: sig + (maskRed() ? '|red' : '') + (crisp ? VecView.hi ? '|hi' + VecView.V + VecView.list.map(L => L.id) : '|crisp' + VecView.low() : ''), maskView: maskRed() ? gpuSrcBase(paintTarget()) : null, maskD: maskRed() ? maskDens(activeLayer().mask) : 1, bg: hexRGB(doc.bg), checker: !doc.bgVisible, shadowSigma: 9 * SX, paper: paperOf() });
  if (!okR) { requestRender(); return; }

  vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  vctx.clearRect(0, 0, view.width, view.height);
  if (crisp) VecView.draw(vctx);
  vctx.save(); setViewT(vctx); drawOverlays(vctx); vctx.restore();
  if (settings.showInput && contacts.size) drawContacts();
  growLive();
}

function render() {
  if (stroke && stroke.axis) AxisSnap.flush();
  if (stroke && stroke.vec) VecTool.flush();
  renderQueued = false;
  if (floatState && floatMates().length) syncMate();
  if (doc && (useGL || (typeof LiveWC !== 'undefined' && LiveWC.layer)) && GPUView.ready) { renderGPU(); return; }
  if (stroke && fastEligible()) { if (renderFast()) return; }
  if (fast && (!stroke || fast.st !== stroke)) fast = null;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  vctx.fillStyle = Look.ws; vctx.fillRect(0, 0, view.width, view.height);
  if (!doc) return;
  const m = viewM;
  vctx.setTransform(m.a * SX, m.b * SY, m.c * SX, m.d * SY, m.e * SX, m.f * SY);
  const scale = Math.hypot(m.a, m.b);
  vctx.imageSmoothingEnabled = scale * SX < 2;
  vctx.shadowColor = 'rgba(0,0,0,.18)'; vctx.shadowBlur = 18 * SX;
  vctx.fillStyle = doc.bgVisible ? doc.bg : '#fff'; vctx.fillRect(0, 0, doc.w, doc.h);
  vctx.shadowBlur = 0; vctx.shadowColor = 'transparent';
  if (!doc.bgVisible) {
    if (!checker) { const c = mk(32, 32), x = c.getContext('2d'); x.fillStyle = '#ddd'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#bbb'; x.fillRect(0, 0, 16, 16); x.fillRect(16, 16, 16, 16); checker = vctx.createPattern(c, 'repeat'); }
    vctx.fillStyle = checker; vctx.fillRect(0, 0, doc.w, doc.h);
  }

  vctx.save(); vctx.beginPath(); vctx.rect(0, 0, doc.w, doc.h); vctx.clip();
  const crisp = typeof VecView !== 'undefined' && !stroke && VecView.sync().length;
  if (crisp) drawLayers(vctx, liveSource, 0, VecView.low()); else drawLayers(vctx, liveSource);
  if (maskRed()) drawMaskRed(vctx, liveSource(paintTarget()));
  drawPaper2D(vctx);
  vctx.restore();
  if (crisp) VecView.draw(vctx);
  vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  SelView.sync();
  for (const f of overlayFns) f(vctx, scale);
  if (settings.showInput && contacts.size) drawContacts();
}

function drawContacts() {
  vctx.setTransform(SX, 0, 0, SY, 0, 0); vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  const COL = { pencil: '#ff7a3c', finger: '#2f8cff', palm: '#ff3b3b' }, NAME = { pencil: '펜슬', finger: '손가락', palm: '손바닥' };
  for (const c of contacts.values()) {
    const r = Math.max(12, (c.size || 0) / 2);
    vctx.lineWidth = 3; vctx.strokeStyle = COL[c.kind]; vctx.fillStyle = COL[c.kind] + '33';
    vctx.beginPath(); vctx.arc(c.x, c.y, r, 0, Math.PI * 2); vctx.fill(); vctx.stroke();
    vctx.font = 'bold 13px -apple-system, sans-serif'; vctx.fillStyle = '#fff'; vctx.strokeStyle = '#000'; vctx.lineWidth = 3;

    const deg = r => Math.round(r * 180 / Math.PI);
    const label = NAME[c.kind] + (c.kind !== 'pencil' ? ` ${Math.round(c.size || 0)}`
      : c.p != null ? ` 필압 ${c.p.toFixed(2)} · tilt ${c.tx ?? '-'}/${c.ty ?? '-'} · 기울기 ${Math.round(Math.min(90, Math.hypot(c.tx || 0, c.ty || 0)))}°`
        + (c.alt != null ? ` · alt ${deg(c.alt)}°` : '') : '');
    vctx.strokeText(label, c.x + r + 6, c.y - r); vctx.fillText(label, c.x + r + 6, c.y - r);
  }
}
const overlayFns = [];

function liveSource(L) {
  if (stroke && stroke.layer === L && stroke.mode !== 'smudge') {
    const r = strokeRect(stroke);
    if (r.w > 0 && r.h > 0) {

      wctx.globalCompositeOperation = 'source-over'; wctx.globalAlpha = 1;
      wctx.clearRect(r.x, r.y, r.w, r.h);
      wctx.drawImage(L.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
      applyStrokeTo(wctx, stroke, r);
    }
    return work;
  }
  if (floatPart(L)) {
    wctx.save(); wctx.globalCompositeOperation = 'source-over'; wctx.globalAlpha = 1;
    wctx.clearRect(0, 0, doc.w, doc.h); wctx.drawImage(L.canvas, 0, 0);
    drawFloatTo(wctx, false, floatPart(L).canvas); wctx.restore();
    return work;
  }
  if (L._preview) return L._preview;
  return L.canvas;
}

function maskTarget(L) {
  if (!L.mask._proxy || L.mask._proxy.owner !== L) L.mask._proxy = { id: L.id + ':m', get name() { return L.name + ' 마스크'; }, canvas: L.mask, ctx: L.mask.getContext('2d'),
    visible: true, opacity: 1, blend: 'source-over', alphaLock: false, clip: false, isMask: true, owner: L };
  return L.mask._proxy;
}
function paintTarget() { const L = activeLayer(); return L.mask && doc.maskEdit ? maskTarget(L) : L; }

const maskRed = () => !!(doc && doc.maskEdit && activeLayer().mask && activeLayer().maskOn !== false && settings.maskView !== 'layers');

const maskDens = m => m._dens ?? 1;
function maskEff(m, src = m) {
  const d = maskDens(m); if (d >= 1) return src; const c = mk(src.width, src.height), x = c.getContext('2d');
  x.fillStyle = `rgba(255,255,255,${1 - d})`; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter'; x.globalAlpha = d; x.drawImage(src, 0, 0); return c;
}
let redBuf = null;
function drawMaskRed(ctx, m) {
  const W = ctx.canvas.width, H = ctx.canvas.height; if (!redBuf || redBuf.width !== W || redBuf.height !== H) redBuf = mk(W, H);
  const x = redBuf.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H);
  x.setTransform(ctx.getTransform()); x.fillStyle = 'rgba(255,0,0,.5)'; x.fillRect(0, 0, doc.w, doc.h);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(m, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = maskDens(activeLayer().mask); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(redBuf, 0, 0); ctx.restore();
}
const maskBufs = [null, null];

function overlayOf(L) {
  const o = L && !L.adjustment && L.overlay;
  if (!o || typeof o.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(o.color)) return null;
  const t = Number(o.opacity);
  if (!(t > 0)) return null;
  const n = parseInt(o.color.slice(1), 16);
  return { color: o.color, t: Math.min(1, t), rgb: [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255] };
}
function maskedSrc(L, srcOf, k) {
  const src = srcOf(L), ov = overlayOf(L), masked = L.mask && L.maskOn !== false;
  if (!masked && !ov) return src;
  let b = maskBufs[k]; if (!b || b.width !== doc.w || b.height !== doc.h) b = maskBufs[k] = mk(doc.w, doc.h);
  const x = b.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  x.globalCompositeOperation = 'copy'; x.drawImage(src, 0, 0);
  if (masked) { x.globalCompositeOperation = 'destination-in'; x.drawImage(maskEff(L.mask, srcOf(maskTarget(L))), 0, 0); }
  if (ov) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = ov.t; x.fillStyle = ov.color; x.fillRect(0, 0, doc.w, doc.h); }
  x.restore();
  return b;
}

const groupOf = L => (L.gid && doc.groups && doc.groups[L.gid]) || null;
let folderBuf = null;

let adjustCurve = null;
function brightnessContrastCurve(brightness, contrast) {
  const B = Math.max(-150, Math.min(150, brightness || 0)), C = Math.max(-50, Math.min(100, contrast || 0));
  if (adjustCurve && adjustCurve.B === B && adjustCurve.C === C) return adjustCurve;
  const Y = Math.abs(B * 0.02), k = C * 0.00095;
  const parts = [Math.min(2, Y), Math.max(0, Y - 2)].filter(y => y > 0).map(y => {
    const g = Math.pow(Math.pow(2, 1 / 2.2), y), e = Math.max(0.1, 1 / ((g - 1) * 12 + 1)), x0 = 0.5 / g, w = 1 - x0;
    return x => {
      if (x < x0) return x * g;
      const t = (x - x0) / w, u = 1 - t;
      return (2 - t + u - w * e * u) * t * t + (w * g * t + (2 - u + t) * 0.5) * u * u;
    };
  });
  const inverse = (f, y) => {
    let x0 = 0, f0 = f(0), x1 = 1, f1 = f(1);
    for (let i = 0; i < 30 && Math.abs(f1 - f0) >= 1e-10; i++) { const x = Math.max(0, Math.min(1, (y - f1) * (x1 - x0) / (f1 - f0) + x1)); x0 = x1; f0 = f1; x1 = x; f1 = f(x); }
    return x1;
  };
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let x = i / 255;
    if (B > 0) for (const f of parts) x = f(x);
    else for (const f of parts.slice().reverse()) x = inverse(f, x);
    const q = x > 0.5 ? (x - 0.75) * 4 : (x - 0.25) * 4;
    lut[i] = Math.max(0, Math.min(1, x + (x > 0.5 ? 1 - q * q : q * q - 1) * k));
  }
  return adjustCurve = { B, C, lut };
}

const ADJUST_DEFAULT = { hueSaturation: () => [...Array(21).fill(0), 45, 25, 0, 0], colorBalance: () => [...Array(9).fill(0), 1] };
const adjustInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : 0)));

function hueSaturationTable(v) {
  const N = 1537, T = Math.trunc, t = new Float32Array(N * 4);
  const k = s => s < 1 ? T(s * 256 / 100) + 256 : Math.min(32767, T(65280 / (255 - T(s * 254 / 100))));
  const K = k(v[1]), H = T(v[0] * 12288 / 180);
  for (let i = 0; i < N; i++) { t[i * 4] = H; t[i * 4 + 1] = K; }
  const w = new Int32Array(N);
  const ramp = (a, b, from, to) => {
    if (a === b) { w[a] = from; return; }
    const e = a <= b ? b : b + N, n = e - a, d = to - from, r = d < 0 ? -(n >> 1) : n >> 1;
    for (let i = a; i <= e; i++) w[i % N] = T(((i - a) * d + r) / n) + from;
  };
  const add = (ch, val, p, lo, hi) => {
    if (!val) return;
    w.fill(0);
    if (p[0] !== p[1]) ramp(p[0], p[1], 0, val);
    ramp(p[1], p[2], val, val);
    if (p[2] !== p[3]) ramp(p[2], p[3], val, 0);
    for (let i = p[0], e = p[0] < p[3] ? p[3] : p[3] + N; i <= e; i++) { const j = (i % N) * 4 + ch; t[j] = Math.max(lo, Math.min(hi, t[j] + w[i % N])); }
  };
  for (let r = 0; r < 6; r++) {
    const p = [315, 345, 15, 45].map(d => T(((r * 60 + d) % 360 * 1536 + 179) / 359)), [h, s, l] = v.slice(3 + r * 3, 6 + r * 3);
    add(0, T((h * 8192 + 491580) / 120) - 4096, p, -32768, 32767);
    add(1, Math.min(32767, (k(s) * K + 128 >> 8) - K), p, 0, 32767);
    add(2, T((l * 8192 + 50) / 100), p, -8192, 8192);
  }
  for (let i = 0; i < N; i++) t[i * 4] = (t[i * 4] + i * 16 + 98304) % 24576;
  return t;
}

function colorBalanceTable(v) {
  const T = Math.trunc, t = new Float32Array(1024), rnd = x => Math.floor(x + 0.5);
  const keep = !!v[9], max = i => Math.max(v[i], v[i + 1], v[i + 2]), min = i => Math.min(v[i], v[i + 1], v[i + 2]);
  for (let c = 0; c < 3; c++) {
    const lo = keep ? max(0) - v[c] : Math.max(0, -v[c]), hi = keep ? 255 + min(6) - v[6 + c] : Math.min(255, 255 - v[6 + c]);
    const m = v[3 + c] + (keep ? -T((max(3) + min(3)) / 2) : T((v[c] + v[6 + c]) / 2)), g = rnd(Math.pow(2, m / 100) * 100), n = hi - lo;
    const gamma = new Float64Array(256);
    if (g !== 100) {
      const e = 100 / g;
      for (let i = 1; i < 256; i++) gamma[i] = Math.floor(Math.pow(i / 255, e) * 255 + 0.5);
      if (g > 100) {
        const q = rnd(255 * Math.pow(2, 1 + 1 / (e * (e - 1)))), y = gamma[q] || 0;
        if (q >= 2) for (let i = 1; i < q; i++) { const x = i / q; gamma[i] = Math.floor(x * x * (y * (3 - 2 * x) - y * e * (1 - x)) + q * Math.pow(2, 1 / e) * x * (1 - x) * (1 - x) + 0.5); }
      }
    }
    for (let x = 0; x < 256; x++) {
      const y = x <= lo ? 0 : x >= hi ? 255 : g === 100 || n < 2 ? T(((x - lo) * 255 + (n >> 1)) / n) : gamma[T(((x - lo) * 255 + (n >> 1)) / n)];
      t[x * 4 + c] = Math.max(0, Math.min(255, y)) / 255;
    }
  }
  return t;
}
const adjustTables = new Map();
function adjustTable(a) {
  const hs = a.type === 'hueSaturation', d = ADJUST_DEFAULT[a.type](), src = Array.isArray(a.v) ? a.v : d;
  const v = d.map((x, i) => {
    const n = Number.isFinite(src[i]) ? src[i] : x;
    if (!hs) return i === 9 ? +!!n : adjustInt(n, -100, 100);
    return i === 24 ? +!!n : i === 21 ? adjustInt(n, 0, 360) : i === 22 ? adjustInt(n, 0, 100) : i < 21 && i % 3 === 0 ? adjustInt(n, -180, 180) : adjustInt(n, -100, 100);
  });
  const key = a.type + v.join();
  let r = adjustTables.get(key);
  if (r) return r;
  if (!hs) r = { kind: 3, lut: colorBalanceTable(v), width: 256, idle: v.slice(0, 9).every(x => !x) };
  else if (v[24]) r = { kind: 4, colorize: v.slice(21, 24) };
  else r = { kind: 2, lut: hueSaturationTable(v), width: 1537, light: v[2], idle: v.slice(0, 21).every(x => !x) };
  if (adjustTables.size >= 12) adjustTables.delete(adjustTables.keys().next().value);
  adjustTables.set(key, r);
  return r;
}

function hueSaturationPixel(P, c) {
  const lift = L => { const k = L / 100; for (let j = 0; j < 3; j++) c[j] = L > 0 ? c[j] * (1 - k) + k : c[j] * (1 + k); };
  const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
  if (P.kind === 4) {
    const [H, S, L] = P.colorize, k = L / 100, u = L > 0 ? 1 - k : 1 + k;
    let y = (Math.max(c[0], c[1], c[2]) + Math.min(c[0], c[1], c[2])) / 2; y = L > 0 ? y * u + k : y * u;
    const D = S * 0.02 * u * (y > 0.5 ? 1 - y : y); if (D === 1) y = 0.5;
    const h = H / 360, b = y - D / 2, f = x => { if (x < 0) x += 1; x = x > 0.5 ? x - 2 / 3 : 1 / 3 - x; return clamp(x * 6); };
    c[0] = clamp(b + D * clamp((H > 180 ? h - 2 / 3 : 1 / 3 - h) * 6)); c[1] = clamp(b + D * f(h - 1 / 3));
    c[2] = clamp(b + D * f((h < 1 / 3 ? h + 2 / 3 : h - 1 / 3) - 1 / 3)); return;
  }
  lift(P.light);
  const [r, g, b] = c, M = Math.max(r, g, b), m = Math.min(r, g, b); let d = M - m, s = M + m, h = 0;
  if (d) { h = M === r ? (g - b) / d : M === g ? 2 + (b - r) / d : 4 + (r - g) / d; h = (h < 0 ? h + 6 : h) / 6; }
  const t = P.lut, n = h * 1536, i = Math.min(1536, Math.floor(n)), q = Math.min(1536, Math.floor(h * 1537)) * 4;
  const dl = t[q + 2] * d / 8192; d -= Math.abs(dl); s += dl;
  const D = t[q + 1] * d / 256;
  let v0 = t[i * 4], e = t[(i + 1) % 1537 * 4] - v0;
  if (e > 18432) { v0 += 24576; e -= 24576; } else if (e < -18432) e += 24576;
  let H = v0 + e * (n - i); if (H < 0) H += 24576; if (H > 24576) H -= 24576;
  const o = (s - D) / 2, z = H / 4096, up = x => clamp(o + D * x), a = clamp(o), w = clamp(D + o);
  if (z < 1) { c[0] = w; c[1] = up(z); c[2] = a; } else if (z < 2) { c[0] = up(2 - z); c[1] = w; c[2] = a; }
  else if (z < 3) { c[0] = a; c[1] = w; c[2] = up(z - 2); } else if (z < 4) { c[0] = a; c[1] = up(4 - z); c[2] = w; }
  else if (z < 5) { c[0] = up(z - 4); c[1] = a; c[2] = w; } else { c[0] = w; c[1] = a; c[2] = up(6 - z); }
}

function adjustmentParams(a) {
  if (a.type === 'hueSaturation' || a.type === 'colorBalance') return adjustTable(a);
  if (a.type !== 'brightnessContrast') return null;
  if (a.curve) return brightnessContrastCurve(a.brightness, a.contrast);
  const pct = v => Number.isFinite(v) ? Math.max(-100, Math.min(100, v)) / 100 : 0;
  const c = pct(a.contrast);
  return [1 + c, pct(a.brightness) - c / 2];
}
function adjustPixels(ctx, L, srcOf) {
  const params = adjustmentParams(L.adjustment);
  if (!params) return;
  const kind = params.kind || 1, lut = params.lut, [gain, bias] = lut || kind > 1 ? [1, 0] : params;
  if (kind > 1 ? params.idle : lut ? !params.B && !params.C : gain === 1 && !bias) return;
  const c = [0, 0, 0];
  const mask = L.mask && L.maskOn !== false
    ? srcOf(maskTarget(L)).getContext('2d').getImageData(0, 0, doc.w, doc.h).data : null, dens = mask ? maskDens(L.mask) : 1;
  const img = ctx.getImageData(0, 0, doc.w, doc.h), p = img.data;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i+3]) continue;
    const t = L.opacity * (mask ? 1 - dens * (1 - mask[i+3] / 255) : 1);
    if (kind > 1) {
      for (let j = 0; j < 3; j++) c[j] = kind === 3 ? lut[p[i + j] * 4 + j] : p[i + j] / 255;
      if (kind !== 3) hueSaturationPixel(params, c);
      for (let j = 0; j < 3; j++) p[i + j] += (c[j] * 255 - p[i + j]) * t;
      continue;
    }
    for (let j = i; j < i + 3; j++) {
      const v = lut ? lut[p[j]] * 255 : Math.min(255, Math.max(0, p[j] * gain + bias * 255));
      p[j] += (v - p[j]) * t;
    }
  }
  ctx.putImageData(img, 0, 0);
}
let adjustmentBuf = null;
function drawLayers(ctx, srcOf = L => L.canvas, from = 0, to = doc.layers.length, inGroup = false, list = null) {
  const Ls = list || doc.layers.slice(0, to);
  if (!list && Ls.some(L => L.adjustment && L.visible)) {
    if (!adjustmentBuf || adjustmentBuf.width !== doc.w || adjustmentBuf.height !== doc.h) adjustmentBuf = mk(doc.w, doc.h);
    const ax = adjustmentBuf.getContext('2d', { willReadFrequently: true });
    ax.clearRect(0, 0, doc.w, doc.h);

    if (doc.bgVisible && from === 0) { ax.fillStyle = doc.bg; ax.fillRect(0, 0, doc.w, doc.h); }
    drawLayers(ax, srcOf, from, to, false, Ls);
    ctx.drawImage(adjustmentBuf, 0, 0);
    return;
  }
  for (let i = from; i < Ls.length; i++) {
    const L = Ls[i];
    const G = !inGroup && groupOf(L);

    if (G && !(G.visible !== false && G.blend === 'passthrough' && (G.opacity ?? 1) === 1)) {
      let k = i + 1; while (k < Ls.length && Ls[k].gid === L.gid) k++;
      if (G.visible !== false && (G.opacity ?? 1) > 0) {
        if (!folderBuf || folderBuf.width !== doc.w || folderBuf.height !== doc.h) folderBuf = mk(doc.w, doc.h);
        const fb = folderBuf, fx = fb.getContext('2d');
        fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, doc.w, doc.h);
        drawLayers(fx, srcOf, 0, 0, true, Ls.slice(i, k));
        Blend.draw(ctx, fb, G.blend === 'passthrough' ? 'source-over' : G.blend || 'source-over', G.opacity ?? 1);
      }
      i = k - 1; continue;
    }
    let j = i + 1; while (!L.adjustment && j < Ls.length && Ls[j].clip && (Ls[j].gid ?? null) === (L.gid ?? null)) j++;
    const clips = Ls.slice(i + 1, j).filter(c => c.visible && c.opacity > 0);
    const next = j - 1;
    if (!L.visible || L.opacity <= 0) { i = next; continue; }
    if (L.adjustment) { adjustPixels(ctx, L, srcOf); i = next; continue; }
    const src = maskedSrc(L, srcOf, 0);
    if (!clips.length) {
      Blend.draw(ctx, src, L.blend, L.opacity);
      i = next; continue;
    }
    gctx.save(); gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.globalCompositeOperation = 'source-over'; gctx.globalAlpha = 1;
    gctx.clearRect(0, 0, doc.w, doc.h); gctx.drawImage(src, 0, 0);

    const special = clips.some(c => c.blend !== 'source-over');
    if (special) opaqueClipBase(gctx, doc.w, doc.h);
    for (const c of clips) {
      if (c.adjustment) { adjustPixels(gctx, c, srcOf); continue; }
      Blend.draw(gctx, maskedSrc(c, srcOf, 1), c.blend === 'source-over' ? 'source-atop' : c.blend, c.opacity);
    }
    if (special) { gctx.globalAlpha = 1; gctx.globalCompositeOperation = 'destination-in'; gctx.drawImage(src, 0, 0); }
    gctx.restore();
    Blend.draw(ctx, grpBuf, L.blend, L.opacity);
    i = next;
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function opaqueClipBase(ctx, width, height) {

  for (let y = 0; y < height; y += 128) {
    const strip = ctx.getImageData(0, y, width, Math.min(128, height - y));
    for (let i = 3; i < strip.data.length; i += 4) strip.data[i] = 255;
    ctx.putImageData(strip, 0, y);
  }
}

function initialView() { centerView(1 / DPR); }
function fitView(w = doc.w, h = doc.h) {
  const top = 44, left = 120, right = 150, pad = 24, aw = VW - left - right - pad * 2, ah = VH - top - pad * 2;
  centerView(Math.min(aw / w, ah / h));
}
function centerView(s) {
  const top = 44, left = 120, right = 150;
  viewM = new DOMMatrix().translate(left + (VW - left - right) / 2, top + (VH - top) / 2).scale(s).translate(-doc.w / 2, -doc.h / 2);
  if (flipped) viewM = viewM.translate(doc.w, 0).scale(-1, 1);
  requestRender();
}
const toDoc = (sx, sy) => { const p = viewM.inverse().transformPoint(new DOMPoint(sx, sy)); return { x: p.x, y: p.y }; };
const viewScale = m => Math.hypot(m.a, m.b);
const ZOOM = { min: .05, max: 64 };
function clampScale(m) {
  const s = viewScale(m), now = viewScale(viewM);
  return s > ZOOM.max && s > now || s < ZOOM.min && s < now ? null : m;
}
function zoomTo(pct) {
  const k = clamp(pct / 100 / DPR, ZOOM.min, ZOOM.max) / viewScale(viewM), x = VW / 2, y = VH / 2;
  viewM = new DOMMatrix().translate(x, y).scale(k).translate(-x, -y).multiply(viewM); requestRender();
}

const touches = new Map();
let gesture = null;
let session = null;
let single = null;
let picking = null;
let eyedropMode = false;

const penTilt = e => {
  if (e.pointerType !== 'pen') return null;
  const tx = e.tiltX || 0, ty = e.tiltY || 0;
  const mag = Math.min(90, Math.hypot(tx, ty));

  const r = Math.PI / 180, alt = typeof e.altitudeAngle === 'number' ? e.altitudeAngle / r
    : (tx || ty ? Math.atan(1 / Math.hypot(Math.tan(tx * r), Math.tan(ty * r))) / r : 90);

  const azF = tx || ty ? Math.atan2(Math.tan(ty * r), Math.tan(tx * r)) : null;
  return { mag, az: Math.atan2(ty, tx), alt, azF };
};

const fixTilt = (info, m) => { const az = info && info.azF != null ? info.azF : 0; return m > 0 ? { mag: m, az, alt: 90 - m, azF: az } : { mag: 0, az: 0, alt: 90, azF: null }; };

const docTilt = i => { const m = viewM, a = i && i.azF != null ? Math.atan2(m.b, m.a) : 0; return a && m.a * m.d - m.b * m.c > 0 ? { ...i, azF: i.azF - a } : i; };

const penLean = (b, pt, t) => { if (b.rib !== 'pencil' || !t || t.azF == null) return pt; const d = 7 * (1 - t.alt / 90) / viewScale(viewM); return { ...pt, x: pt.x - Math.cos(t.azF) * d, y: pt.y - Math.sin(t.azF) * d }; };
const tiltOf = e => {
  const info = penTilt(e);
  if (settings.tiltFix) return fixTilt(info, settings.tiltFix.m);
  if (info && typeof PenTool !== 'undefined') PenTool.onPenTilt(info);
  return info;
};
const pressureOf = e => {
  if (e.pointerType === 'pen') return e.pressure > 0 ? e.pressure : 0.05;
  return 1;
};

const palms = new Map();
const contacts = new Map();
let penActive = false, penUpAt = 0;
const touchSizes = [];
function contactSize(e) {
  let s = Math.max(e.width || 0, e.height || 0);
  const now = performance.now();
  for (const t of touchSizes) if (now - t.t < 200 && Math.abs(t.x - e.clientX) < 4 && Math.abs(t.y - e.clientY) < 4) s = Math.max(s, t.size);
  return s;
}

const HOLD_SLOP = 14, DRAW_SLOP = 12;
const holdMs = () => { const ms = (settings.holdSec ?? .5) * 1000; return settings.fingerHold && settings.fingerHold !== 'none' ? Math.max(900, ms) : ms; }, holdOn = () => settings.holdPick !== false;

let held = null;
const altTool = t => t && t !== 'none' && t !== 'draw' && BRUSH_TOOLS.has(tool) ? t : null;
function altReady(t) {
  const c = t && settings.tools[t], b = c && brushById(c.brushId); if (!b || !b.atelier || b._loaded || typeof AtelierLib === 'undefined') return true;
  AtelierLib.ensure(b).catch(err => console.error(err)); return false;
}

function drawAs(t, fn) {
  if (!t || t === tool) return fn(); if (!altReady(t)) return toast('브러시를 준비하는 중이에요. 잠시 뒤 다시 그어 주세요.');
  const k = tool; tool = t; try { return fn(); } finally { tool = k; }
}

const HELD_MS = 250, HAND_REACH = 450, HAND_CONE = 50 * Math.PI / 180;
function heldFinger(sp, tilt) {
  if (held != null) return true; if (touches.size !== 1 || gesture || (session && session.max > 1)) return false;
  const [id, t] = [...touches][0], c = contacts.get(id), now = performance.now(), dx = t.x - sp.x, dy = t.y - sp.y;
  if ((single && single.id === id && single.panning) || (session && session.drew) || Math.hypot(t.x - t.sx, t.y - t.sy) > HOLD_SLOP || !session || now - session.t0 < HELD_MS || (c && c.size >= settings.palmSize * 0.8)) return false;
  const hand = tilt && tilt.azF != null ? tilt.azF : Math.PI / 4, off = Math.atan2(Math.sin(Math.atan2(dy, dx) - hand), Math.cos(Math.atan2(dy, dx) - hand));
  if (Math.hypot(dx, dy) < HAND_REACH && Math.abs(off) < HAND_CONE) return false;
  held = id; return true;
}
let hold = null;
function beginHeld(h) {
  session && (session.drew = true); if (PenLog.on) PenLog.down(h.e);
  drawAs(altTool(settings.fingerTool), () => startDraw(h.id, 'touch', toDoc(h.sp.x, h.sp.y), 1, docTilt(tiltOf(h.e)), h.sp, h.e));
  for (const [e, sp] of h.evs) if (stroke && stroke.pid === h.id) moveStroke(toDoc(sp.x, sp.y), pressureOf(e), docTilt(tiltOf(e)), sp, window.__replayT ?? e.timeStamp);
}
function dropHold() { if (hold) { clearTimeout(hold.timer); hold = null; } }
const holding = id => !!((single && single.id === id && !single.panning) || (picking && picking.id === id) || (hold && hold.id === id));
function palmReason(size, sp) {
  if (size >= settings.palmSize) return 'size';
  if (penActive || performance.now() - penUpAt < 500) return 'pen';
  for (const p of palms.values()) if (Math.hypot(p.x - sp.x, p.y - sp.y) < 140) return 'near';
  return null;
}
function markContact(id, sp, kind, size) { contacts.set(id, { x: sp.x, y: sp.y, kind, size }); if (settings.showInput) requestRender(); }
// Up or cancel can go missing (app switch, system gesture). A contact left behind would keep
// its marker on screen and the slow render path on while the input overlay is shown. No id: all.
// It would also leave its stroke open, which blocks saving, and keep fingers from moving the canvas.
function dropContact(id) {
  for (const k of id == null ? [...contacts.keys()] : [id]) {
    const c = contacts.get(k); if (c) pointerEnd({ type: 'lostpointercapture', pointerId: k, pointerType: c.kind === 'pencil' ? 'pen' : 'touch' });
  }
}
// A new pencil, or a touch that is the first one down, means older ones of its kind are gone.
function dropStale(e) {
  dropContact(e.pointerId);
  for (const [id, c] of [...contacts]) if (e.pointerType === 'pen' ? c.kind === 'pencil' : e.isPrimary && c.kind !== 'pencil') dropContact(id);
}

function demoteToPalm(id) {
  const t = touches.get(id); if (!t) return;
  touches.delete(id); palms.set(id, { x: t.x, y: t.y, why: 'demoted', t: performance.now() });
  if (contacts.has(id)) contacts.get(id).kind = 'palm';
  if (stroke && stroke.pid === id) { if (performance.now() - stroke.startTime < 400) cancelStroke(); else endStroke(); }
  if (extActive && extActive.pid === id) { const h = extActive.h; extActive = null; h.cancel && h.cancel(); }
  if (single && single.id === id) { clearTimeout(single.timer); single = null; }
  if (picking && picking.id === id) endPick(false);
  if (hold && hold.id === id) dropHold();
  if (gesture && gesture.ids.includes(id)) { endGesture(false); if (touches.size >= 2) startGesture(); }
  if (session && touches.size === 0) session = null;
  requestRender();
}

function promoteToFinger(id) {
  const p = palms.get(id); if (!p) return;
  palms.delete(id); touches.set(id, { x: p.x, y: p.y, sx: p.x, sy: p.y });
  if (contacts.has(id)) contacts.get(id).kind = 'finger';
  if (!session) session = { t0: performance.now(), max: 0, moved: false, drew: false };
  session.max = Math.max(session.max, touches.size);
  if (touches.size === 2 && !gesture) startGesture();
}

function readTouchSizes(e) {
  const now = performance.now();
  for (const t of e.changedTouches) {
    if (t.touchType === 'stylus') continue;
    const size = 2 * Math.max(t.radiusX || 0, t.radiusY || 0);
    touchSizes.push({ x: t.clientX, y: t.clientY, size, t: now });
    for (const [id, tt] of touches) if (size >= settings.palmSize * (holding(id) ? 1.6 : 1) && !(gesture && gesture.ids.includes(id)) && Math.hypot(tt.x + VL - t.clientX, tt.y + VT - t.clientY) < 6) demoteToPalm(id);
    for (const [id, c] of contacts) if (c.kind !== 'pencil' && Math.hypot(c.x + VL - t.clientX, c.y + VT - t.clientY) < 6) c.size = Math.max(c.size, size);
  }
  while (touchSizes.length > 40 || (touchSizes.length && now - touchSizes[0].t > 300)) touchSizes.shift();
}
view.addEventListener('touchmove', e => { e.preventDefault(); readTouchSizes(e); }, { passive: false });

const extTools = {};
let extActive = null;
function startDraw(pid, ptype, pt, p, tiltInfo, sp, e) {
  const h = extTools[tool];
  if (h) liveBake();
  if (h) { extActive = { pid, ptype, h }; h.down(pt, sp, e); requestRender(); return; }

  const aid = typeof Aids !== 'undefined' && Aids.on && BRUSH_TOOLS.has(tool), grab = aid && Aids.grab(sp);
  if (grab) { extActive = { pid, ptype, h: grab }; requestRender(); return; }
  const at = aid && Aids.start(sp);
  const go = () => beginStroke(pid, ptype, at ? at.pt : pt, p, at ? Aids.FLAT : tiltInfo, window.__replayT ?? e.timeStamp);
  if (typeof TouchKey !== 'undefined' && TouchKey.swap) drawAs('eraser', go); else go();
  if (!stroke && typeof VecTool !== 'undefined') VecTool.unjoin();
  if (!at && stroke && stroke.pid === pid && !stroke.trim && typeof AxisSnap !== 'undefined' && AxisSnap.on()) AxisSnap.attach(stroke, pt, () => { if (typeof TouchKey !== 'undefined' && TouchKey.swap) drawAs('eraser', go); else go(); });
  if (at && stroke && stroke.pid === pid) { at.t = window.__replayT ?? e.timeStamp; stroke.aid = at; }
}

function anyPanelOpen() { return [...document.querySelectorAll('.panel:not(.pinned)')].some(p => !p.classList.contains('hidden')); }

view.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (e.pointerType !== 'mouse') dropStale(e);
  if (anyPanelOpen()) { closePanels(); return; }
  try { view.setPointerCapture(e.pointerId); } catch {}
  const sp = spOf(e);

  if (e.pointerType === 'mouse') return;

  if (e.pointerType === 'pen') {
    if (!settings.penSeen) {
      settings.penSeen = true; settings.fingerDraw = false; saveSettings(); syncOptions();
      toast('Apple Pencil 감지 — 손가락은 제스처 전용으로 바뀝니다');
    }
    penActive = true; markContact(e.pointerId, sp, 'pencil', 0);
    if (stroke && stroke.ptype === 'touch') cancelStroke();
    const alt = altTool(settings.fingerHold), use = alt && heldFinger(sp, penTilt(e)) ? alt : null; dropHold();
    for (const id of [...touches.keys()]) demoteToPalm(id);
    endGesture(false); single = null;
    if (eyedropMode) return startPick(e.pointerId, sp);
    if (PenLog.on) PenLog.down(e);
    if (use) toast(use === 'eraser' ? '손가락 + 펜슬: 지우개' : '손가락 + 펜슬: 스머지');
    return drawAs(use, () => startDraw(e.pointerId, 'pen', toDoc(sp.x, sp.y), pressureOf(e), docTilt(tiltOf(e)), sp, e));
  }

  const size = contactSize(e), why = palmReason(size, sp);
  if (why) {
    palms.set(e.pointerId, { x: sp.x, y: sp.y, why, t: performance.now(), size }); markContact(e.pointerId, sp, 'palm', size);

    if (!penActive) {
      const now = performance.now(), big = v => v >= settings.palmSize * 1.6;
      if (!big(size)) for (const [id, p] of palms) if (id !== e.pointerId && p.why !== 'demoted' && now - p.t < 250 && !big(p.size || 0)) { promoteToFinger(id); promoteToFinger(e.pointerId); break; }
      if (!big(size) && palms.has(e.pointerId) && touches.size === 2 && session && now - session.t0 < 250) promoteToFinger(e.pointerId);
    }
    return;
  }

  if (!penActive) for (const [id, p] of [...palms]) if (p.why !== 'demoted' && performance.now() - p.t < 250 && (p.size || 0) < settings.palmSize * 1.6) promoteToFinger(id);
  markContact(e.pointerId, sp, 'finger', size);
  touches.set(e.pointerId, { x: sp.x, y: sp.y, sx: sp.x, sy: sp.y });
  if (!session) session = { t0: performance.now(), max: 0, moved: false, drew: false };
  session.max = Math.max(session.max, touches.size);

  if (touches.size === 1) {
    if (eyedropMode) return startPick(e.pointerId, sp);
    if (settings.fingerDraw && (settings.fingerTool === 'draw' || BRUSH_TOOLS.has(tool))) {
      if (extTools[tool]) { session.drew = true; return startDraw(e.pointerId, 'touch', toDoc(sp.x, sp.y), 1, docTilt(tiltOf(e)), sp, e); }

      dropHold(); const id = e.pointerId;
      hold = { id, sx: sp.x, sy: sp.y, e, sp, evs: [], timer: setTimeout(() => { if (!holdOn()) return; hold = null; if (touches.has(id)) startPick(id, touches.get(id)); }, holdMs()) };
      return;
    }
    single = { id: e.pointerId, sx: sp.x, sy: sp.y, M0: viewM, panning: false, aid: typeof Aids !== 'undefined' && Aids.on && Aids.body(sp) ? Aids.grab(sp) : null,
      timer: setTimeout(() => { if (holdOn() && single && !single.panning) { const id = single.id; single = null; startPick(id, touches.get(id) || sp); } }, holdMs()) };
    return;
  }

  if (extActive && extActive.ptype === 'touch') { const h = extActive.h; extActive = null; h.cancel && h.cancel(); }
  if (stroke && stroke.ptype === 'touch') {

    if (performance.now() - stroke.startTime < 300) { cancelStroke(); session.drew = false; } else endStroke();
  }
  if (single) { clearTimeout(single.timer); if (single.aid) single.aid.cancel(); single = null; } dropHold();
  if (picking && picking.touch) endPick(false);
  if (touches.size === 2) startGesture();
});

view.addEventListener('pointermove', e => {
  e.preventDefault();
  const sp = spOf(e);
  const ct = contacts.get(e.pointerId);
  if (ct) { ct.x = sp.x; ct.y = sp.y; if (e.pointerType === 'touch') ct.size = Math.max(ct.size, contactSize(e));
    if (e.pointerType === 'pen') { ct.p = e.pressure; ct.tx = e.tiltX; ct.ty = e.tiltY; ct.alt = e.altitudeAngle; ct.az = e.azimuthAngle; } if (settings.showInput) requestRender(); }
  if (palms.has(e.pointerId)) { const p = palms.get(e.pointerId); p.x = sp.x; p.y = sp.y; return; }

  if (e.pointerType === 'touch' && touches.has(e.pointerId) && !(gesture && gesture.ids.includes(e.pointerId)) && contactSize(e) >= settings.palmSize * (holding(e.pointerId) ? 1.6 : 1)) { demoteToPalm(e.pointerId); return; }
  if (e.pointerType === 'mouse') return;
  if (picking && picking.id === e.pointerId) return movePick(sp);
  if (extActive && extActive.pid === e.pointerId) { extActive.h.move(toDoc(sp.x, sp.y), sp, e); return; }
  if (hold && hold.id === e.pointerId) {
    const t = touches.get(hold.id); if (t) { t.x = sp.x; t.y = sp.y; } hold.evs.push([e, sp]);
    if (Math.hypot(sp.x - hold.sx, sp.y - hold.sy) > DRAW_SLOP) { const h = hold; if (ct && ct.size >= settings.palmSize) { demoteToPalm(h.id); return; } dropHold(); beginHeld(h); } return;
  }
  if (stroke && stroke.pid === e.pointerId) {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (PenLog.on) PenLog.move(e, evs.length ? evs : [e]);
    for (const ce of (evs.length ? evs : [e])) {
      const cp = spOf(ce), n0 = stroke ? stroke.raw.length : 0;
      moveStroke(toDoc(cp.x, cp.y), pressureOf(ce), docTilt(tiltOf(ce)), cp, window.__replayT != null ? window.__replayT : ce.timeStamp, window.__replayT != null ? window.__replayT : e.timeStamp);
      if (PenLog.on) PenLog.sample(ce, !!stroke && stroke.raw.length > n0, stroke && stroke.sp);
    }
    return;
  }
  const t = touches.get(e.pointerId);
  if (!t) return;
  t.x = sp.x; t.y = sp.y;
  if (Math.hypot(t.x - t.sx, t.y - t.sy) > 12 && session) session.moved = true;
  if (gesture) return updateGesture();
  if (single && single.id === e.pointerId) {
    if (!single.panning && Math.hypot(sp.x - single.sx, sp.y - single.sy) > HOLD_SLOP) { single.panning = true; clearTimeout(single.timer); }
    if (single.panning && single.aid) single.aid.move(toDoc(sp.x, sp.y));
    else if (single.panning) { viewM = new DOMMatrix().translate(sp.x - single.sx, sp.y - single.sy).multiply(single.M0); requestRender(); }
  }
});

function pointerEnd(e) {
  if (PenLog.on) penLogEnd(e);
  if (contacts.delete(e.pointerId) && settings.showInput) requestRender();
  if (e.pointerType === 'pen') { penActive = false; penUpAt = performance.now(); }
  if (held === e.pointerId) held = null;
  if (hold && hold.id === e.pointerId) { const h = hold; dropHold(); if (e.type === 'pointerup' && !settings.penSeen && settings.fingerTool === 'draw') beginHeld(h); }
  if (palms.delete(e.pointerId)) return;
  if (e.pointerType === 'mouse') return;

  const isCancel = e.type !== 'pointerup';
  if (picking && picking.id === e.pointerId) endPick(!isCancel);
  // The system can cancel a pointer in the middle of drawing. Only a stroke too short to miss is dropped.
  if (stroke && stroke.pid === e.pointerId) { if (stroke.trim ? isCancel : e.type === 'pointercancel' && performance.now() - stroke.startTime < 400) cancelStroke(); else endStroke(); }
  if (extActive && extActive.pid === e.pointerId) {
    const h = extActive.h; extActive = null;
    if (isCancel) { h.cancel && h.cancel(); requestRender(); }
    else { const up = spOf(e); h.up(toDoc(up.x, up.y), up, e); }
  }
  if (e.pointerType !== 'touch') return;
  touches.delete(e.pointerId);
  if (single && single.id === e.pointerId) { clearTimeout(single.timer); if (single.aid) single.aid.up(); single = null; }
  if (gesture && touches.size < 2) endGesture(true);
  if (touches.size === 0 && session) {
    const dt = performance.now() - session.t0;
    if (e.type !== 'lostpointercapture' && !session.moved && !session.drew && dt < 350 && settings.tapUndo !== false) {
      if (session.max === 2) history.doUndo();
      else if (session.max === 3) history.doRedo();
    }
    session = null;
  }
}
view.addEventListener('pointerup', pointerEnd);
view.addEventListener('pointercancel', pointerEnd);
view.addEventListener('lostpointercapture', e => dropContact(e.pointerId));
document.addEventListener('visibilitychange', () => { if (document.hidden) dropContact(); });
window.addEventListener('pagehide', () => dropContact());
view.addEventListener('contextmenu', e => e.preventDefault());

view.addEventListener('touchstart', e => { e.preventDefault(); readTouchSizes(e); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());

function penLogEnd(e) {
  const st = stroke && stroke.pid === e.pointerId ? stroke : null;
  const s = PenLog.end(e, { tool, brush: st && st.brush ? st.brush.id || st.brush.name : null, size: st ? st.size : null,
    zoom: viewScale(viewM), view: [viewM.a, viewM.b, viewM.c, viewM.d, viewM.e, viewM.f], origin: [VL, VT], tiltFix: settings.tiltFix });
  if (s) toast(`신호 ${s.samples}개 · 초당 ${s.hz == null ? '?' : Math.round(s.hz)}개 · 버림 ${s.dropped}개`);
}

function startGesture() {
  const [a, b] = [...touches.values()];
  gesture = { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, ids: [...touches.keys()].slice(0, 2), M0: viewM, t0: performance.now(), k: 1,
    aid: typeof Aids !== 'undefined' && Aids.on ? Aids.twoStart(a, b) : null };
}
function updateGesture() {
  const ta = touches.get(gesture.ids[0]), tb = touches.get(gesture.ids[1]);
  if (!ta || !tb) return;
  if (gesture.aid) return Aids.twoMove(gesture.aid, ta, tb);
  const p1 = gesture.a, p2 = gesture.b;
  const v0x = p2.x - p1.x, v0y = p2.y - p1.y, v1x = tb.x - ta.x, v1y = tb.y - ta.y;
  const k = Math.hypot(v1x, v1y) / Math.max(1, Math.hypot(v0x, v0y));
  const ang = (Math.atan2(v1y, v1x) - Math.atan2(v0y, v0x)) * 180 / Math.PI;
  const m = new DOMMatrix().translate(ta.x, ta.y).rotate(ang).scale(k).translate(-p1.x, -p1.y).multiply(gesture.M0);
  if (clampScale(m)) { viewM = m; gesture.k = k; requestRender(); }
}
function endGesture(evaluate) {
  if (!gesture) return;
  const g = gesture; gesture = null;
  if (g.aid) return Aids.twoEnd();
  if (!evaluate) return;

  if (performance.now() - g.t0 < 350 && g.k < 0.65) { fitView(); return; }

  const rot = Math.atan2(viewM.b, viewM.a) * 180 / Math.PI, near = Math.round(rot / 90) * 90;
  if (Math.abs(rot - near) < 5 && Math.abs(rot - near) > 0.01) {
    const cx = VW / 2, cy = VH / 2;
    viewM = new DOMMatrix().translate(cx, cy).rotate(near - rot).translate(-cx, -cy).multiply(viewM);
    requestRender();
  }
}

const sampler = mk(1, 1), samplerCtx = sampler.getContext('2d', { willReadFrequently: true });
function sampleAt(x, y, src) {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return null;
  const c = samplerCtx;
  c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.fillStyle = doc.bgVisible ? doc.bg : '#ffffff'; c.fillRect(0, 0, 1, 1);
  c.globalCompositeOperation = 'source-over';
  c.setTransform(1, 0, 0, 1, -x, -y); drawLayers(c, src); c.setTransform(1, 0, 0, 1, 0, 0);
  // Safari may shift the pixel by up to 3 when 2D reads it, so the GPU copy is taken first and used while it agrees with that.
  const g = typeof GPUView !== 'undefined' && GPUView.ready ? GPUView.pixel(sampler) : null; let d = c.getImageData(0, 0, 1, 1).data;
  if (g && [0, 1, 2].every(i => Math.abs(g[i] - d[i]) <= 3)) d = g;
  return '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
}

const LOUPE = 88, LOUPE_ZOOM = 4;
function startPick(id, sp) { closePanels(); picking = { id, touch: touches.has(id), color: null, src: null }; if (typeof LiveWC !== 'undefined' && LiveWC.layer) try { picking.src = exportSrcOf(); } catch (err) { console.error(err); } movePick(sp); }

const PICK_AREA = 84;
const pickMulti = () => tool === 'brush' && (eyedropMode && !!opts.eyeMulti || typeof TouchKey !== 'undefined' && TouchKey.first);
function pickArea(sp, src) {
  const n = Swatch.sampleSize(PICK_AREA, viewScale(viewM)), k = n / PICK_AREA, c = mk(n, n), x = c.getContext('2d', { willReadFrequently: true }), m = new DOMMatrix().scale(k).translate(PICK_AREA / 2 - sp.x, PICK_AREA / 2 - sp.y).multiply(viewM);
  x.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); if (doc.bgVisible) { x.fillStyle = doc.bg; x.fillRect(0, 0, doc.w, doc.h); }
  x.save(); x.beginPath(); x.rect(0, 0, doc.w, doc.h); x.clip(); drawLayers(x, src); x.restore(); return c;
}
function movePick(sp) {
  const p = toDoc(sp.x, sp.y), src = picking.src || (L => L.canvas), col = sampleAt(p.x, p.y, src), l = $('loupe'), c = $('loupeView'), x = c.getContext('2d');
  l.style.display = 'block'; l.style.left = (sp.x + VL) + 'px'; l.style.top = (sp.y + VT) + 'px';
  l.classList.toggle('below', sp.y + VT < 160);
  const n = Math.max(3, Math.ceil(LOUPE / LOUPE_ZOOM / viewScale(viewM)) | 1), h = n >> 1, X = Math.floor(p.x) - h, Y = Math.floor(p.y) - h, t = movePick.t && movePick.t.width === n ? movePick.t : (movePick.t = mk(n, n)), y = t.getContext('2d', { willReadFrequently: true });
  y.setTransform(1, 0, 0, 1, 0, 0); y.globalAlpha = 1; y.globalCompositeOperation = 'source-over'; y.fillStyle = Look.ws; y.fillRect(0, 0, n, n); y.fillStyle = doc.bgVisible ? doc.bg : '#ffffff'; y.fillRect(-X, -Y, doc.w, doc.h);
  y.setTransform(1, 0, 0, 1, -X, -Y); drawLayers(y, src); y.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = false; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(t, 0, 0, c.width, c.height);
  picking.sp = sp; const many = pickMulti(); l.classList.toggle('many', many);
  if (many) { const a = pickArea(sp, src); x.imageSmoothingEnabled = true; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(a, 0, 0, c.width, c.height); picking.area = a; } else picking.area = null;
  if (col) { const v = hexToHsv(col); picking.color = col; l.style.setProperty('--pick', col); $('pickHsb').style.display = 'flex'; $('pickHsb').style.setProperty('--pick', col); $('pickVals').textContent = [v.h, v.s * 100, v.v * 100].map(Math.round).join('  '); }
}
function endPick(apply) {
  $('loupe').style.display = $('pickHsb').style.display = 'none';
  if (apply && picking && picking.area && picking.color) Swatch.sample(picking.area).catch(err => { console.error('여러 색 스포이트', err); toast('여러 색을 저장하지 못했어요'); });
  else if (apply && picking && picking.color) { setColor(picking.color); pushRecent(picking.color); }
  picking = null; eyedropMode = false; $('btnEyedrop').classList.remove('on'); eyeBar();
}

let eyeWas = null;
function eyeBar() {
  if (eyedropMode && tool === 'brush') {
    if (!eyeWas) eyeWas = { hidden: $('toolOpts').classList.contains('hidden'), refresh: refreshBar };
    const it = (label, v) => ({ label, on: () => !!opts.eyeMulti === v, act: () => { opts.eyeMulti = v; saveOpts(); } });
    refreshBar = () => optsBar([it('단색 스포이드', false), it('다색 스포이드', true)]); refreshBar();
  } else if (eyeWas) { const w = eyeWas; eyeWas = null; refreshBar = w.refresh; if (w.hidden) $('toolOpts').classList.add('hidden'); else refreshBar(); }
}

let hsv = hexToHsv(settings.color), colorTo = null;
const toInner = () => colorTo === 'inner' && tool === 'vector' && !$('panelColor').classList.contains('hidden');
function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join(''); }
function hexToHsv(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return { h, s: mx ? d / mx : 0, v: mx };
}
function hsvToHex({ h, s, v }) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return rgbToHex(f(5) * 255, f(3) * 255, f(1) * 255);
}
function setColor(hex, fromPicker, keep) {
  if (!keep && toInner()) {
    settings.vecInnerA = VecTool.ink().ia; settings.vecInner = settings.vecInnerLast = hex.toLowerCase(); saveSettings(); if (!fromPicker) hsv = hexToHsv(hex);
    if (document.activeElement !== $('hexInput')) $('hexInput').value = hex; syncColorNums(); drawPicker(); if (window.syncInner) syncInner(); return;
  }
  if (!keep && typeof Swatch !== 'undefined' && settings.swatch) Swatch.drop();
  settings.color = hex.toLowerCase(); saveSettings();
  const many = typeof Swatch !== 'undefined' && Swatch.on, chip = many ? `#fff url(${Swatch.url()}) center / cover` : settings.color; if (many) hex = Swatch.hex;
  $('chipMain').style.background = chip; $('chipSub').style.background = window.colorWash ? colorWash(settings.color2, settings.color2A ?? 1) : settings.color2;
  if (!fromPicker) hsv = hexToHsv(hex);
  $('colorChip').style.background = $('colorPreview').style.background = chip;
  if (document.activeElement !== $('hexInput')) $('hexInput').value = hex;
  syncColorNums();
  drawPicker(); if (window.syncInner) syncInner();
}

function syncColorNums() {
  const els = [0, 1, 2].map(i => $('cn' + i)); if (els.some(e => !e)) return;
  const sp = settings.colorSpace || 'hsb', vals = sp === 'rgb' ? hexToRgb(typeof Swatch !== 'undefined' && Swatch.on ? Swatch.hex : toInner() ? VecTool.ink().inner : settings.color) : [Math.round(hsv.h) % 360, Math.round(hsv.s * 100), Math.round(hsv.v * 100)];
  const max = sp === 'rgb' ? [255, 255, 255] : [359, 100, 100];
  els.forEach((e, i) => { e.min = 0; e.max = max[i]; if (document.activeElement !== e) e.value = vals[i]; });
  $('colorSpace').value = sp;
}
function colorFromNums() {
  const v = [0, 1, 2].map(i => Number($('cn' + i).value)); if (v.some(x => !Number.isFinite(x))) return;
  if (Swatch.on) return (settings.colorSpace || 'hsb') === 'rgb' ? Swatch.set(0, v.map(x => clamp(x, 0, 255) / 255)) : Swatch.set(1, [clamp(v[0], 0, 359.99), clamp(v[1], 0, 100) / 100, clamp(v[2], 0, 100) / 100]);
  if ((settings.colorSpace || 'hsb') === 'rgb') setColor(rgbToHex(...v.map(x => clamp(x, 0, 255))));
  else { hsv = { h: clamp(v[0], 0, 359.99), s: clamp(v[1], 0, 100) / 100, v: clamp(v[2], 0, 100) / 100 }; setColor(hsvToHex(hsv), true); }
}
for (let i = 0; i < 3; i++) $('cn' + i).addEventListener('change', colorFromNums);
$('colorSpace').onchange = e => { settings.colorSpace = e.target.value; Swatch.mode(e.target.value === 'rgb' ? 0 : 1); saveSettings(); syncColorNums(); };

const withAlpha = (h, a) => a < 1 ? h + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0') : h;
const recents = () => doc ? doc.recent ||= settings.recent.slice() : [];
function pushRecent(hex) {
  const c = Swatch.on && hex === settings.color ? Swatch.entry() : hex;
  const e = typeof c === 'string' ? withAlpha(c, toInner() && hex !== settings.color ? VecTool.ink().ia : settings.vecA ?? 1) : c, list = recents();
  if (list[0] && Swatch.same(list[0], e)) return;
  doc.recent = Swatch.recentAdd(list, e); dirty = true; editSeq++; scheduleAutosave();
  if (!$('panelColor').classList.contains('hidden')) drawRecent();
}

const WHEEL = { in: .764, sq: .469 };
function wheelHit(x, y) {
  const r = Math.hypot(x, y); if (r >= WHEEL.in - .06 && r <= 1.08) return 'ring';
  return Math.max(Math.abs(x), Math.abs(y)) <= WHEEL.sq + .08 ? 'sv' : null;
}
const wheelHue = (x, y) => (Math.atan2(-y, x) * 180 / Math.PI + 360) % 360;
let ringImg = null;
function drawPicker() {
  const cv = $('colorWheel'), x = cv.getContext('2d'), W = cv.width, R = W / 2 - 2, c = W / 2, q = R * WHEEL.sq;
  if (!ringImg) {
    ringImg = mk(W, W); const y = ringImg.getContext('2d'); y.lineWidth = R * (1 - WHEEL.in); y.translate(c, c);
    for (let i = 0; i < 360; i++) { y.strokeStyle = hsvToHex({ h: i, s: 1, v: 1 }); y.beginPath(); y.arc(0, 0, R * (1 + WHEEL.in) / 2, -(i + 1.1) * Math.PI / 180, -(i - .1) * Math.PI / 180); y.stroke(); }
  }
  x.clearRect(0, 0, W, W); x.drawImage(ringImg, 0, 0);
  x.fillStyle = hsvToHex({ h: hsv.h, s: 1, v: 1 }); x.fillRect(c - q, c - q, 2 * q, 2 * q);
  let g = x.createLinearGradient(c - q, 0, c + q, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(c - q, c - q, 2 * q, 2 * q);
  g = x.createLinearGradient(0, c - q, 0, c + q); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(c - q, c - q, 2 * q, 2 * q);
  const dot = (px, py, fill) => { x.beginPath(); x.arc(px, py, W * .032, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); x.lineWidth = W * .008; x.strokeStyle = '#fff'; x.stroke(); x.beginPath(); x.arc(px, py, W * .037, 0, Math.PI * 2); x.lineWidth = 1; x.strokeStyle = 'rgba(0,0,0,.35)'; x.stroke(); };
  const t = hsv.h * Math.PI / 180, m = R * (1 + WHEEL.in) / 2;
  if (!(typeof Swatch !== 'undefined' && Swatch.on)) dot(c + m * Math.cos(t), c - m * Math.sin(t), hsvToHex({ h: hsv.h, s: 1, v: 1 })), dot(c - q + 2 * q * hsv.s, c + q - 2 * q * hsv.v, hsvToHex(hsv));
  const H = i => `hsl(${i * 60} 100% 50%)`, at = o => hsvToHex({ ...hsv, ...o });
  const bars = { hsH: [hsv.h, [0, 1, 2, 3, 4, 5, 6].map(H)], hsS: [hsv.s * 100, [at({ s: 0 }), at({ s: 1 })]], hsB: [hsv.v * 100, ['#000', at({ v: 1 })]] };
  for (const [id, [v, cs]] of Object.entries(bars)) { const el = $(id); if (document.activeElement !== el) el.value = v; el.style.background = `linear-gradient(90deg, ${cs.join(',')})`; }
}
for (const [id, k, n] of [['hsH', 'h', 1], ['hsS', 's', 100], ['hsB', 'v', 100]]) $(id).oninput = e => { hsv[k] = Math.min(+e.target.value, k === 'h' ? 359.99 : 100) / n; if (Swatch.on) Swatch.set(1, [hsv.h, hsv.s, hsv.v]); else setColor(hsvToHex(hsv), true); };
$('chipWhite').onclick = () => setColor('#ffffff'); $('chipBlack').onclick = () => setColor('#000000');
function drawRecent() {
  const box = $('recentColors'); box.innerHTML = '';
  const add = document.createElement('button'); add.textContent = '＋'; add.title = '지금 색을 최근 색에 넣기'; add.onclick = () => pushRecent(toInner() ? VecTool.ink().inner : settings.color); box.appendChild(add);
  for (const c of recents()) {
    const s = typeof c !== 'string'; if (s && tool !== 'brush') continue;
    const d = document.createElement('div'); d.style.background = s ? `#fff url(${c.url}) center / cover` : window.colorWash ? colorWash(c.slice(0, 7), c.length > 7 ? parseInt(c.slice(7), 16) / 255 : 1) : c; if (s) d.title = '다색 견본';
    d.onclick = () => { if (s) return Swatch.pick(c); const a = c.length > 7 ? parseInt(c.slice(7), 16) / 255 : 1, inn = toInner(); setColor(c.slice(0, 7)); settings[inn ? 'vecInnerA' : 'vecA'] = a; saveSettings(); window.syncInner?.(); }; box.appendChild(d);
  }
}
function bindDrag(el, fn) {
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); fn(e); el._drag = true; });
  el.addEventListener('pointermove', e => { if (el._drag) fn(e); });
  el.addEventListener('pointerup', () => { el._drag = false; });
  el.addEventListener('pointercancel', () => { el._drag = false; });
}
{ let part = null;
  const el = $('colorWheel'), pos = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; };
  el.addEventListener('pointerdown', e => { part = wheelHit(...pos(e)); }, true);
  bindDrag(el, e => {
    if (!part) return; const [x, y] = pos(e);
    if (part === 'ring') hsv.h = Math.min(wheelHue(x, y), 359.99); else { hsv.s = clamp(x / WHEEL.sq / 2 + .5, 0, 1); hsv.v = clamp(.5 - y / WHEEL.sq / 2, 0, 1); }
    setColor(hsvToHex(hsv), true);
  });
}
function swapColors() { const a = settings.color, b = settings.color2; const p = settings.vecA ?? 1; settings.vecA = settings.color2A ?? 1; settings.color2A = p; settings.color2 = a; setColor(b); window.syncInner?.(); }
$('swapColors').onclick = swapColors;
$('chipSub').onclick = swapColors;
$('hexInput').addEventListener('change', e => { const v = e.target.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) setColor(v[0] === '#' ? v : '#' + v); });

const WC_MAX = { basic: 512, round: 512, flat: 512 };
function sizeRange(b = brushById(T().brushId), id = tool) {
  if (b.vec) return [0.5, 500];
  if (b.oil || b.wc) return [3, WC_MAX[b.wc] || 1024];
  const M = b.rib ? (Ribbon.isMarker(b.rib) ? 512 : 80) : b.sizeMax;
  return !M ? [1, 1000] : id === 'smudge' ? [5, Math.max(5, Math.min(M, 1024))] : [1, M];
}

const SIZE_V = [0, 0.2, 0.6, 0.8, 1], SIZE_P = [0.1, 1, 10, 20, 100], SIZE_V2 = [0, 0.5, 0.9, 1], SIZE_P2 = [0.1, 2, 10, 100];
function lerpTable(x, X, Y) { let i = 1; while (i < X.length - 1 && x >= X[i]) i++; return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]); }
const vToSize = (v, [m, M] = sizeRange()) => { const w = M - m >= 1500; return m + (M - m) * (lerpTable(clamp(v, 0, 1), w ? SIZE_V2 : SIZE_V, w ? SIZE_P2 : SIZE_P) - 0.1) / 99.9; };
const sizeToV = (s, [m, M] = sizeRange()) => { const w = M - m >= 1500; return lerpTable(clamp((s - m) / (M - m), 0, 1) * 99.9 + 0.1, w ? SIZE_P2 : SIZE_P, w ? SIZE_V2 : SIZE_V); };
function syncSliders() { if (typeof BrushLib !== 'undefined') { const b = brushById(T().brushId); $('bsUpdate').classList.toggle('hidden', !b.saved || !BrushLib.changed(b)); }
  if (window.syncInsideUI) syncInsideUI();
  const c = T();
  const sv = sizeToV(c.size);
  $('sizeSlider').querySelector('.fill').style.height = (sv * 100) + '%';
  $('sizeSlider').querySelector('.val').textContent = (c.size < 10 || brushById(c.brushId).vec ? c.size.toFixed(1) : Math.round(c.size)) + 'px';

  const fb = brushById(c.brushId), fr = usesBrushFlow(tool, fb), levels = strokeLevels(tool, fb, c), v = fr ? levels.flow : levels.opacity;

  const lab = tool === 'smudge' ? '강도' : (tool === 'live' && !!fb.wc) ? '물감량' : (fr || tool === 'live') ? '흐름' : '불투명도', os = $('opacitySlider');
  os.dataset.label = lab; os.title = lab; os.setAttribute('aria-label', lab); $('opacityLab').textContent = lab;
  $('opacitySlider').querySelector('.fill').style.height = (v * 100) + '%';
  $('opacitySlider').querySelector('.val').textContent = Math.round(v * 100) + '%';
  if (fr) $('bsFlow').value = v;

  if (fb.vec) fb.stream = VecTool.opts(fb).smoothing;
  if (window.syncInner) syncInner();
  const live = tool === 'live', wc = live && !!fb.wc, oil = live && !!fb.oil, l3 = wc ? '물의 양' : oil ? '페인트 혼합' : '스무딩', sm = wc ? settings.water ?? 0.6 : oil ? settings.oilMix ?? 0.5 : clamp(fb.stream || 0, 0, 1), ss = $('smoothSlider');
  ss.dataset.label = l3; ss.title = l3; $('smoothLab').textContent = l3;
  if (wc && typeof LiveWC !== 'undefined') LiveWC.prepare(fb.wc).then(() => setTimeout(() => { warmLive(fb); growLive(); }, 60)).catch(err => toast(err.message));
  if (oil) Oil.prepare(fb.oil).then(() => setTimeout(warmLive, 60, fb)).catch(err => toast(err.message));
  if (fb.rib && typeof Ribbon !== 'undefined') Ribbon.prepare(fb.rib).catch(err => toast(err.message));
  ss.querySelector('.fill').style.height = (sm * 100) + '%'; ss.querySelector('.val').textContent = Math.round(sm * 100) + '%';
  if (typeof BrushDial !== 'undefined') BrushDial.update(fb);
  if (typeof PenTool !== 'undefined') PenTool.setNoTiltBrush(!usesTilt(fb));
}

const usesTilt = b => !!(b.oil || b.wc || (b.rib && b.rib !== 'pen') || b.tilt || b.tiltStretch || b.tiltSize || b.sizePT || b.sizeTilt != null || b.tFlow || b.cntT || b.texDepthCtl === 'tilt' || ['azTilt', 'azimuth', 'tilt'].includes(b.angleMode) || Object.values(b.ctl || {}).some(c => c && c.k >= 3));

const memKey = (b, id = toolKey()) => id + '|' + b.id;

const TOOL_START = { brush: { size: 14, opacity: 1 }, smudge: { size: 60, opacity: 0.5 }, live: { size: 180, opacity: 1 }, eraser: { size: 60, opacity: 1 } };
function rememberBrush() {
  const t = T(), b = brushById(t.brushId); if (!b) return;
  (settings.brushMem ||= {})[memKey(b)] = usesBrushFlow(tool, b) ? { size: t.size, flow: t.flowId === b.id && t.flow != null ? t.flow : b.flow } : { size: t.size, opacity: t.opacity, ...(b.oil ? { mix: settings.oilMix ?? .5 } : b.wc ? { water: settings.water ?? .6 } : null) };
}
async function resetBrush(b) {
  if (!b || !b.atelier && !b.wc && !b.oil) return;

  if (settings.brushMem) delete settings.brushMem[memKey(b)];
  if (settings.oilSet) delete settings.oilSet[b.id];
  const o = { ...brushOverrides[b.id] }; delete brushOverrides[overrideKey(b)];
  if (brushOverrides[b.id]) { delete brushOverrides[b.id].tipFit; delete brushOverrides[b.id].tipGeometry; delete brushOverrides[b.id].tipName; delete brushOverrides[b.id].texName; }
  store.save('brushes', brushOverrides);
  applyBrushValues(b); tipCache.clear(); grainCache.clear();
  if (b.custom) { delete b.tipFit; delete b.tipGeometry; delete b.tipName; delete b.texName; applyAtelierLook(b); await saveCustomBrushSoon(b,true); }
  else if ('tipGeometry' in o || 'tipName' in o || 'texName' in o) { delete b.tipFit; delete b.tipGeometry; delete b.tipName; delete b.texName; if (b._file) applyAtelierLook(b); else { b._loaded = false; await AtelierLib.ensure(b); } }
  applyBrushDefaults(b); syncSliders(); syncLiveOptions(); saveSettings(); buildBrushList(); requestRender();
}
function applyBrushDefaults(b, id = toolKey()) {
  if (!b) return;
  const t = id === toolKey() ? T() : settings.tools[id], m = settings.brushMem?.[memKey(b, id)], st = TOOL_START[id] || TOOL_START.brush;
  t.size = clamp(m?.size ?? b.size ?? st.size, ...sizeRange(b, id));
  if (b.oil) settings.oilMix = m?.mix ?? b.mix0 ?? .5; else if (b.wc) settings.water = m?.water ?? b.water0 ?? .6;
  if (!usesBrushFlow(id, b)) t.opacity = m?.opacity ?? (b.oil ? b.flow : b.op0 ?? st.opacity);
  if (!b.atelier) return;
  t.flow = m?.flow ?? b.flow; t.flowId = b.id;
}
bindDrag($('sizeSlider'), e => { const r = $('sizeSlider').getBoundingClientRect(); T().size = vToSize(clamp(1 - (e.clientY - r.top) / r.height, 0, 1)); if (brushById(T().brushId).vec) T().size = Math.round(T().size * 2) / 2; rememberBrush(); syncSliders(); saveSettings(); });
bindDrag($('opacitySlider'), e => { const r = $('opacitySlider').getBoundingClientRect(), v = clamp(1 - (e.clientY - r.top) / r.height, 0.01, 1), fb = brushById(T().brushId);
  if (usesBrushFlow(tool, fb)) { T().flow = v; T().flowId = fb.id; } else T().opacity = v; rememberBrush(); syncSliders(); saveSettings(); });

bindDrag($('smoothSlider'), e => { const r = $('smoothSlider').getBoundingClientRect();
  if (tool === 'live') { settings[brushById(T().brushId).oil ? 'oilMix' : 'water'] = Math.round(clamp(1 - (e.clientY - r.top) / r.height, 0, 1) * 100) / 100; rememberBrush(); syncLiveOptions(); syncSliders(); saveSettings(); return; }
  if (brushById(T().brushId).vec) { VecTool.setOpt('smoothing', Math.round(clamp(1 - (e.clientY - r.top) / r.height, 0, 1) * 100) / 100); syncSliders(); return; }
  setBrushValue(brushById(T().brushId), 'stream', Math.round(clamp(1 - (e.clientY - r.top) / r.height, 0, 0.95) * 100) / 100); $('bsStream').value = brushById(T().brushId).stream; syncSliders(); });

function rangeValue(el, fmt) {
  const out = document.createElement('output'), P = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  out.className = 'rv'; el.insertAdjacentElement('afterend', out);
  const f = fmt || (el.max !== '' && +el.max <= 1 ? v => Math.round(v * 100) + '%' : v => String(v)), show = () => { out.textContent = f(parseFloat(P.get.call(el))); };
  Object.defineProperty(el, 'value', { configurable: true, get() { return P.get.call(this); }, set(v) { P.set.call(this, v); show(); } });
  el.addEventListener('input', show); show();
}

function closePanels() {
  const adj = !$('panelAdjust').classList.contains('hidden');
  document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
  if (adj && typeof adjustClosed === 'function') adjustClosed();
}
function togglePanel(id) {
  const open = $(id).classList.contains('hidden'); closePanels();
  if (!open) return;
  $(id).classList.remove('hidden');
  if (id === 'panelLayers') buildLayerList();
  if (id === 'panelBrush' || id === 'panelBrushSet') buildBrushList();
  if (id === 'panelColor') { const hex = toInner() ? VecTool.ink().inner : typeof Swatch !== 'undefined' && Swatch.on ? null : settings.color; if (hex) { if (hsvToHex(hsv) !== hex) hsv = hexToHsv(hex); $('hexInput').value = hex; syncColorNums(); } drawPicker(); drawRecent(); if (window.syncInner) syncInner(); }
  if (id === 'panelActions' && window.syncDocSize) syncDocSize();
}

function finishBrushReset() {
  if ((settings.brushReset || 0) >= BRUSH_RESET) return;
  const use = [...BRUSH_TOOLS].filter(id => settings.tools[id]);
  if (use.some(id => !BRUSHES.some(b => b.id === settings.tools[id].brushId) && String(settings.tools[id].brushId).startsWith('fr:'))) return;
  settings.brushMem = {}; settings.brushReset = BRUSH_RESET;
  for (const id of use) applyBrushDefaults(brushById(settings.tools[id].brushId), id);
  saveSettings(); syncSliders();
}

function useToolValues(t) {
  if (t === brushTool) return;
  const from = brushTool; brushTool = t; let n = 0;
  for (const b of BRUSHES) if (b._orig && (brushOverrides[overrideKey(b, from)] || brushOverrides[overrideKey(b, t)])) { applyBrushValues(b); n++; }
  if (n) { tipCache.clear(); grainCache.clear(); }
}
function selectTool(t) {
  if (doc && doc.maskEdit && activeLayer().mask && MASK_OFF_TOOLS.has(t)) return toast('마스크를 편집하는 동안에는 쓸 수 없는 도구예요');

  if (tool === t) { if (BRUSH_TOOLS.has(t) && $('panelBrush').classList.contains('hidden')) togglePanel('panelBrush'); return; }
  if (eyedropMode) { eyedropMode = false; eyeWas = null; $('btnEyedrop').classList.remove('on'); }
  if (extTools[tool] && extTools[tool].leave) extTools[tool].leave();
  if (t === 'move') moveReturnTool = tool;
  tool = t; if (BRUSH_TOOLS.has(t)) useToolValues(t);
  if (BRUSH_TOOLS.has(t) && typeof AtelierLib !== 'undefined') { const fb = brushById(T().brushId); if (fb.atelier && !fb._loaded) AtelierLib.ensure(fb).then(() => requestRender()); }
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  syncSliders(); if (typeof Swatch !== 'undefined') Swatch.sync();
  $('toolOpts').classList.add('hidden');
  if (extTools[t] && extTools[t].enter) extTools[t].enter();
  if (!$('panelBrush').classList.contains('hidden')) { if (BRUSH_TOOLS.has(t)) buildBrushList(); else closePanels(); }
  requestRender();
}
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => {
  const t = b.dataset.tool;
  if (t === tool && BRUSH_TOOLS.has(t) &&
      ['panelBrush','panelBrushSet'].some(id => !$(id).classList.contains('hidden'))) return closePanels();
  if (t === tool && ['select','move','text'].includes(t)) return $('toolOpts').classList.toggle('hidden');
  selectTool(t);
});
$('btnLayers').onclick = () => togglePanel('panelLayers');
$('btnColor').onclick = () => togglePanel('panelColor');
$('btnActions').onclick = () => { togglePanel('panelActions'); if (doc && !$('panelActions').classList.contains('hidden')) $('exportFile').value = doc.name || ''; };

const APP_VERSION = '0.1.38';
$('appVer').textContent = `v${APP_VERSION} · ${useGL ? 'GPU' : ENGINE === 'gl' ? '2D (GPU 초기화 실패)' : '2D'} 엔진`;
BrushPack.ready.then(pack => { if (pack) $('appVer').textContent += ' · Classic'; });
$('btnUndo').onclick = () => history.doUndo();
$('btnRedo').onclick = () => history.doRedo();
$('btnEyedrop').onclick = () => { eyedropMode = !eyedropMode; $('btnEyedrop').classList.toggle('on', eyedropMode); eyeBar(); };

$('bsReset').onclick = () => resetBrush(brushById(T().brushId));
$('bsSaveNew').onclick = () => BrushLib.dialog(brushById(T().brushId)); $('bsUpdate').onclick = () => BrushLib.update(brushById(T().brushId));
const BS = { bsSpacing: 'spacing', bsStream: 'stream', bsHard: 'hard', bsFlow: 'flow', bsJitter: 'jitter', bsPSize: 'pSize', bsPOpac: 'pOpac' };

const brushMeta = { fav: [], hide: [], name: {}, ...store.load('brushMeta', {}) };
const brushName = b => brushMeta.name[b.id] || b.name;
const brushHidden = b => brushMeta.hide.includes(b.id);
function brushMark(kind, b, on) {
  const L = brushMeta[kind], i = L.indexOf(b.id); if ((i >= 0) === on) return;
  if (on) L.push(b.id); else L.splice(i, 1);
  store.save('brushMeta', brushMeta); buildBrushList();
}
function brushMenu(b, it) {
  const old = it.nextElementSibling; if (old && old.classList.contains('brush-menu')) { old.remove(); return; }
  document.querySelectorAll('.brush-menu').forEach(e => e.remove());
  const m = document.createElement('div'), add = (t, f) => { const x = document.createElement('button'); x.className = 'small'; x.textContent = t; x.onclick = f; m.appendChild(x); };
  m.className = 'brush-menu';
  const L = typeof BrushLib !== 'undefined'; if (L) for (const [t, f] of BrushLib.actions(b)) add(t, () => { m.remove(); f(); });
  if (!L || !b.custom) add('이름 바꾸기', () => { const n = prompt('브러시 이름 (비우면 원래 이름)', brushName(b)); if (n === null) return; if (n.trim() && n.trim() !== b.name) brushMeta.name[b.id] = n.trim(); else delete brushMeta.name[b.id]; store.save('brushMeta', brushMeta); buildBrushList(); });
  add(brushHidden(b) ? '다시 보이기' : '숨기기', () => brushMark('hide', b, !brushHidden(b)));
  if (L && b.custom) add('삭제', () => BrushLib.remove(b));
  if (b.vec) { const c = b.saved ? 'lib:' + b.lib : VecBrush.SPECS[b.vec].cat; if (VecTool.key() === 'vector' && VecTool.cat !== c) add('묶음에서 보기', () => { VecTool.cat = c; buildBrushList(); }); it.after(m); return; }
  const home = b.saved ? 'lib:' + b.lib : b.custom ? '__custom' : b.wc ? '__wc' : b.oil ? '__oil' : b.atelier ? b.category : '__own';
  if (settings.atelierCat !== home) add('묶음에서 보기', () => { settings.atelierCat = home; saveSettings(); buildBrushList(); });
  it.after(m);
}
function brushCard(b, cur) {
  const it = document.createElement('div'); it.className = 'brush-item' + (b.id === cur ? ' sel' : '');
  const th = b.rib ? `assets/studio/prev/rib-${b.rib}.png` : b.oil || b.wc ? `assets/studio/prev/${b.srcId || b.id}.png` : b.atelier && !(b.saved && !b.multi && !b.vec && b._loaded) && AtelierLib.thumbOf(b.srcId || b.id);
  if (th) { const im = document.createElement('img'); if (typeof th === 'string' && th.startsWith('assets/studio/')) BrushPack.image(im, th); else im.src = th; im.className = b.atelier ? 'thumb' : 'thumb prev'; it.appendChild(im); }
  else { const c = mk(260, 80); drawBrushPreview(c, b.saved ? { ...b, ...b._orig } : b); it.appendChild(c); }
  const n = document.createElement('div'); n.textContent = brushName(b); it.appendChild(n);
  const fav = brushMeta.fav.includes(b.id), tools = document.createElement('span'), tb = (t, title, f) => { const x = document.createElement('button'); x.textContent = t; x.title = title; x.onclick = ev => { ev.stopPropagation(); f(); }; tools.appendChild(x); return x; };
  tools.className = 'bk'; tb(fav ? '★' : '☆', '즐겨찾기', () => brushMark('fav', b, !fav)).classList.toggle('on', fav); tb('⋯', '브러시 관리', () => brushMenu(b, it)); it.appendChild(tools);
  it.onclick = async () => { if (b.atelier) await AtelierLib.ensure(b); if (!brushById(T().brushId).atelier) rememberBrush(); const was = T().brushId; T().brushId = b.id; if (b.multi && was !== b.id && tool === 'brush') await Swatch.use(b); applyBrushDefaults(b); if (b.ink && was !== b.id) setColor(b.ink); syncSliders(); saveSettings(); buildBrushList(); };
  if (b.custom && !b.saved) {
    const del = document.createElement('button'); del.className = 'del'; del.textContent = '✕'; del.title = '삭제';
    del.onclick = async ev => {
      ev.stopPropagation();
      if (!confirm(`'${b.name}' 브러시를 라이브러리에서 삭제할까요?`)) return;
      BRUSHES.splice(BRUSHES.indexOf(b), 1);
      await idbS('brushes', 'readwrite', st => st.delete(b.id));
      for (const m of [settings.brushMem || {}, brushOverrides]) for (const k of Object.keys(m)) if (k === b.id || k.endsWith('|' + b.id)) delete m[k];
      store.save('brushes', brushOverrides);
      for (const [id, t] of Object.entries(settings.tools)) if (t.brushId === b.id) { t.brushId = starterBrush(id); applyBrushDefaults(brushById(t.brushId), id); }
      syncSliders();
      saveSettings(); buildBrushList();
    };
    it.appendChild(del);
  }
  return it;
}

function setBrushValue(b, k, v) {
  b[k] = v;
  if (k === 'stream' && b.atelier) b.smoothing = v * 100;
  const key = overrideKey(b); brushOverrides[key] = { ...(brushOverrides[key] || {}), [k]: v }; store.save('brushes', brushOverrides);
  HairLab.changed();
}
$('liveShape').onclick=()=>{
  togglePanel('panelBrushSet');
  const fold=$('shapeMaterial'); fold.open=true;
  requestAnimationFrame(()=>fold.scrollIntoView({block:'start'}));
};
function buildBrushList() {
  $('liveShape').classList.toggle('hidden',tool!=='live');
  if (typeof VecTool !== 'undefined' && VecTool.panels()) return;
  const cur = T().brushId;
  const clist = $('customBrushList'); clist.innerHTML = '';
  for (const b of BRUSHES) if (b.custom && !b.saved && !b.wc && !b.oil && !brushHidden(b)) clist.appendChild(brushCard(b, cur));
  buildAtelierList(cur);
  $('customHead').classList.toggle('hidden', !BRUSHES.some(b => b.custom));
  const b = brushById(cur);
  HairLab.show(b);
  $('bsWater').classList.toggle('hidden', tool !== 'live' || !b.wc);
  $('bsOil').classList.toggle('hidden', tool !== 'live' || !b.oil);
  if (tool === 'live') {
    syncLiveOptions();
    const L = doc && activeLayer();
    if (L && b.oil) showOilState(L);
    if (L && b.wc) $('waterState').textContent = LiveWC.driedOf(L) ? '다시 적시기 가능' : '';
  }
  for (const [id, key] of Object.entries(BS)) {
    const k = key === 'spacing' && tool === 'smudge' && b.smudgeSpacing != null ? 'smudgeSpacing' : key;
    const el = $(id); el.value = k === 'flow' && usesBrushFlow(tool, b) ? strokeLevels(tool, b, T()).flow : b[k] ?? 0;
    el.disabled = k === 'hard' && !!b.shape && !usesCalcTip(b);
    el.oninput = () => {
      setBrushValue(b, k, parseFloat(el.value));
      if (k === 'flow' && usesBrushFlow(tool, b)) { T().flow = b.flow; T().flowId = b.id; rememberBrush(); saveSettings(); }
      syncSliders();
      if (k === 'hard') tipCache.clear();
    };
    el.onchange = () => buildBrushList();
  }
  $('bsSpacing').closest('label').classList.toggle('hidden', !!(b.wc || b.oil));
  for (const id of ['bsHard', 'bsJitter', 'bsPSize', 'bsPOpac', 'bsFlow']) $(id).closest('label').classList.toggle('hidden', !!(b.wc || b.oil || b.rib && id !== 'bsFlow' || tool === 'smudge' && (id === 'bsFlow' || id === 'bsPOpac')));
  $('bsReset').disabled = !b.atelier && !b.wc && !b.oil;
  buildShapePicker(b);
  if (typeof BrushCtl !== 'undefined') { BrushBasic.render(b); BrushInfl.render(b); BrushCtl.render(b); }
  if (typeof BrushDial !== 'undefined') BrushDial.update(b);
  if (typeof BrushShapeDyn !== 'undefined') BrushShapeDyn.render(b);
  if (typeof BrushScatterExt !== 'undefined') BrushScatterExt.render(b);
  if (typeof BrushColorDyn !== 'undefined') BrushColorDyn.render(b);
  if (typeof BrushMix !== 'undefined') BrushMix.render(b);
}

function buildAtelierList(cur) {
  const has = typeof AtelierLib !== 'undefined' && BRUSHES.some(b => b.atelier && !b.custom);
  $('atelierHead').classList.add('hidden'); $('atelierCats').classList.add('hidden');
  const curB = brushById(cur);
  const sel = $('brushSelRow'); sel.innerHTML = ''; const sc = brushCard(curB, null); sc.onclick = null; sel.appendChild(sc);
  $('brushPanelTitle').textContent = { brush: '픽셀 브러시', eraser: '지우개 브러시', smudge: '스머지', live: '라이브 브러시' }[tool] || '브러시';
  const cats = [];
  const live = tool === 'live';
  const mine = ids => ids.map(id => BRUSHES.find(b => b.id === id)).filter(b => b && !isRetired(b.id) && (b.saved ? BrushLib.shows(b) : live ? b.wc || b.oil : !b.wc && !b.oil && (!b.atelier || b.custom || AtelierLib.inTool(tool, b.category))));
  const favs = mine(brushMeta.fav).filter(b => !brushHidden(b)), hid = mine(brushMeta.hide);
  if (favs.length) cats.push(['__fav', '즐겨찾기', favs.length]);
  if (has && !live) for (const [k, n] of AtelierLib.CATS) { if (!AtelierLib.inTool(tool, k)) continue; const c = BRUSHES.filter(b => b.atelier && b.category === k && !brushHidden(b)).length; if (c) cats.push([k, n, c]); }
  if (live) cats.push(['__wc', '수채화', BRUSHES.filter(b => b.wc && !b.saved).length], ['__oil', '유화', BRUSHES.filter(b => b.oil && !b.saved).length]);
  if (!live && BRUSHES.some(b => b.custom && !b.saved)) cats.push(['__custom', '가져온 브러시', BRUSHES.filter(b => b.custom && !b.saved).length]);
  if (typeof BrushLib !== 'undefined') cats.unshift(...BrushLib.cats(toolKey()));
  if (hid.length) cats.push(['__hide', '숨긴 브러시', hid.length]);
  let cat = settings.atelierCat; if (cat && !cats.some(c => c[0] === cat)) cat = null;
  const nav = $('brushNav'); nav.innerHTML = '';
  const fl = $('atelierList'); fl.innerHTML = '';
  $('customHead').classList.add('hidden'); $('customBrushList').classList.toggle('hidden', cat !== '__custom');
  const go = k => { settings.atelierCat = k; saveSettings(); buildAtelierList(cur); $('panelBrush').scrollTop = 0; };
  const fst = !has && typeof AtelierLib !== 'undefined' && AtelierLib.status;
  if (fst) {
    const bt = document.createElement('button'); bt.className = 'cat-row'; bt.id = 'atelierStatus'; bt.textContent = fst.text; bt.disabled = !fst.fail;
    bt.onclick = () => AtelierLib.init(); nav.appendChild(bt);
  }
  if (!cat) {
    for (const [k, n, c] of cats) {
      const bt = document.createElement('button'); bt.className = 'cat-row';
      bt.innerHTML = '<span></span><span class="n"></span><span>›</span>'; bt.children[0].textContent = n; bt.children[1].textContent = c;
      bt.dataset.category = k; bt.onclick = () => go(k); nav.appendChild(bt);
    }
    return;
  }
  const back = document.createElement('button'); back.className = 'cat-back';
  back.textContent = '← 전체 목록  ·  ' + cats.find(c => c[0] === cat)[1]; back.onclick = () => go(null); nav.appendChild(back);
  if (cat === '__wc' || cat === '__oil') for (const b of BRUSHES.filter(b => (cat === '__wc' ? b.wc : b.oil) && !b.saved && !brushHidden(b))) fl.appendChild(brushCard(b, cur));
  if (cat === '__fav' || cat === '__hide') for (const b of cat === '__fav' ? favs : hid) fl.appendChild(brushCard(b, cur));
  if (cat.startsWith('lib:')) {
    const items = BrushLib.inLib(cat.slice(4), toolKey());
    for (const b of items) fl.appendChild(brushCard(b, cur));
    if (!items.length) {
      const save = document.createElement('button');
      save.className = 'cat-row';
      save.textContent = '현재 도구에 저장된 브러시가 없습니다. 현재 브러시 저장…';
      save.onclick = () => BrushLib.dialog(curB, false, 'my');
      fl.appendChild(save);
    }
  }
  else if (cat[0] !== '_') for (const b of BRUSHES.filter(b => b.atelier && b.category === cat && !brushHidden(b)).sort((a, c) => brushName(a).localeCompare(brushName(c), 'ko'))) fl.appendChild(brushCard(b, cur));
}

const TIP_LABEL = { round: '둥근 끝', chalk: '분필', charcoal: '목탄', bristle: '붓털', spatter: '스패터', stipple: '점묘', sponge: '스펀지', rake: '갈퀴', leaf: '잎', grass: '풀', star: '반짝이' };
const TEX_LABEL = { paper: '종이', noise: '노이즈', canvas: '캔버스 천', dots: '점 (하프톤)' };

function applyAtelierLook(b, tipOnly = false) {
  const f = b._file; if (!f) return;
  const selected = b.builtin === 'procgen' && f.shape && b.tipName === f.presetTip
    ? f.shape : (b.tipName?.startsWith('saved:') ? BrushShelf.canvas(b.tipName) : b.tipName === 'png' ? b.pngTip && BrushIO.maskRecordToCanvas(b.pngTip) : b.tipName && b.tipName !== 'round' ? ProcGen.tip(b.tipName, 7) : null);
  const src = b.tipName === undefined ? (b.tipCalc ? null : f.shape || b._nativeTip) : selected;
  const geometry = ProcGen.activeGeometry(b.tipGeometry);
  const original = geometry?.key === 'original';
  const originalTip = original && b.tipName === undefined
    ? f.shape || b._nativeTip || (Number.isFinite(b.hard) ? baseTip({...b,shape:null}) : null)
    : src;
  // A procedural round pixel brush already has a radial fade. Adjust its
  // hardness once rather than multiplying two falloffs on the same edge.
  const radial = original && b.hard > .15 && !b.atelier && !b.oil && !b.wc && !b.rib &&
    (b.tipName === 'round' || (b.tipName === undefined && !f.shape)) && Number.isFinite(b.hard);
  let outline = radial ? baseTip({...b,shape:null,
    hard:b.hard - (b.hard-.15)*b.tipGeometry.soft/100}) :
    ProcGen.fitTip(geometry,originalTip,b.tipFit);
  if (radial && geometry.strength < 100) {
    const raw = baseTip({...b,shape:null});
    const blended = mk(raw.width,raw.height), ctx=blended.getContext('2d');
    ctx.globalAlpha=1-geometry.strength/100;
    ctx.drawImage(raw,0,0);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=geometry.strength/100;
    ctx.drawImage(outline,0,0);
    outline=blended;
  }
  const tip = outline || selected;
  if (!outline && b.tipName === undefined) Object.assign(b, { shape: f.shape, tipRawMask: f.tipRawMask, tipW: f.tipW, tipH: f.tipH });
  else if (!tip) Object.assign(b, { shape: null, tipRawMask: null, tipW: undefined, tipH: undefined });
  else {
    const w = tip.width, h = tip.height, d = tip.getContext('2d').getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    Object.assign(b, { shape: tip, tipRawMask: { w, h, a }, tipW: w, tipH: h });
  }
  if (tipOnly) return;
  b.grainTex = b.texName === undefined ? f.grainTex : b.texName?.startsWith('saved:') ? BrushShelf.canvas(b.texName) : b.texName === 'png' ? b.pngTex && BrushIO.maskRecordToCanvas(b.pngTex) : b.texName ? ProcGen.pattern(b.texName, 5) : null;
}
const BrushShelf = (() => {
  const items = new Map();
  let db;
  async function transaction(write, fn) {
    if (!db) db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('palette-brush-materials', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('materials', {keyPath:'id'});
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return new Promise((resolve, reject) => {
      const tx = db.transaction('materials', write ? 'readwrite' : 'readonly');
      const req = fn(tx.objectStore('materials'));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  async function load() {
    const all = await transaction(false, s => s.getAll());
    for (const item of all) items.set(item.id, item);
  }
  function canvas(id) {
    const item = items.get(id);
    return item ? BrushIO.maskRecordToCanvas(item.mask) : null;
  }
  async function save(kind, c, name) {
    const mask = BrushIO.canvasToMask(c);
    if (!mask.a.some(Boolean)) throw Error('빈 이미지는 저장할 수 없어요');
    for (const item of items.values()) {
      const m = item.mask;
      if (item.kind === kind && m.w === mask.w && m.h === mask.h && m.a.every((a,i) => a === mask.a[i])) return item.id;
    }
    const id = 'saved:' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const label = name.slice(0,40);
    let title = label, i = 2;
    while ([...items.values()].some(x => x.kind === kind && x.title === title)) title = label + ' ' + i++;
    const item = {id, kind, title, mask, time:Date.now()};
    await transaction(true, s => s.add(item));
    items.set(id, item);
    return id;
  }
  function options(sel,kind) {
    for (const x of [...items.values()].filter(x => x.kind === kind).sort((a,b)=>b.time-a.time)) {
      sel.add(new Option('저장 · ' + x.title,x.id));
    }
  }
  function restore(b) {
    const o = brushOverrides[b.id] || {};
    if (!b._file) b._file = {presetTip:b.tipName,shape:b.origShape || b.shape,grainTex:b.origGrain || b.grainTex,tipRawMask:b.tipRawMask,tipW:b.tipW,tipH:b.tipH};
    if (!b.custom) {
      if (!("tipFit" in o) && !("tipGeometry" in o) && !("tipName" in o) && !("texName" in o)) return;
      if ('tipFit' in o) b.tipFit = o.tipFit;
      if ('tipGeometry' in o) b.tipGeometry = o.tipGeometry;
      if ('tipName' in o) b.tipName = o.tipName;
      if ('texName' in o) b.texName = o.texName;
    }
    if (b.tipGeometry || b.tipName !== undefined || b.texName !== undefined) applyAtelierLook(b);
  }
  const liveCache = new WeakMap();
  function live(b) {
    const geometry=ProcGen.activeGeometry(b.tipGeometry);
    const strength=Number.isFinite(b.tipGeometry?.strength) ? clamp(b.tipGeometry.strength,0,100) : 100;
    const soft = (b.wc || b.oil) && strength ? geometry?.soft || 0 : 0;
    const native = soft && b.tipGeometry.key === 'original' && b.tipName === undefined;
    const src = native ? null : geometry || b.tipName ? b.shape || ProcGen.tip('round',7) : null;
    const grain = b.texName ? b.grainTex : null;
    const depth = b.grainDepth ?? 0.7, scale = b.grainScale || 1;
    const prev = liveCache.get(b);
    if (prev && prev.src === src && prev.soft === soft && prev.strength === strength && prev.grain === grain && prev.depth === depth && prev.scale === scale && prev.texName === b.texName) return prev;
    const result = { src,grain,depth,scale,texName:b.texName,soft,strength };
    if (src) {
      // Build the unfeathered stamp. The final stroke receives softness once.
      let stamp = src;
      if (soft) {
        const raw = {...b,tipGeometry:b.tipGeometry.key==='original' ? null : {...b.tipGeometry,soft:0}};
        applyAtelierLook(raw,true);
        stamp = raw.shape || ProcGen.tip('round',7);
      }
      const c = mk(512,512), ctx = c.getContext('2d');
      ctx.fillStyle = 'black'; ctx.fillRect(0,0,512,512);
      ctx.drawImage(stamp,0,0,512,512);
      result.tip = c;
    }
    if (grain || b.texName === '') {
      const c = mk(512,512), ctx = c.getContext('2d');
      ctx.fillStyle = '#808080'; ctx.fillRect(0,0,512,512);
      if (grain) {
        const tile = mk(grain.width,grain.height), x = tile.getContext('2d');
        x.fillStyle = 'black'; x.fillRect(0,0,tile.width,tile.height); x.drawImage(grain,0,0);
        ctx.globalAlpha = depth; ctx.scale(scale,scale);
        ctx.fillStyle = ctx.createPattern(tile,'repeat'); ctx.fillRect(0,0,512/scale,512/scale);
      }
      result.paper = c;
    }
    liveCache.set(b,result);
    return result;
  }
  async function importItems(list) {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      const m = item?.mask;
      if (!m || typeof item.id !== 'string' || !/^saved:[0-9-]+$/.test(item.id) ||
          !['tip','tex'].includes(item.kind) || typeof item.title !== 'string' ||
          !(m.a instanceof Uint8Array) || ![m.w,m.h].every(n => Number.isInteger(n) && n > 0 && n <= 4096) ||
          m.w*m.h !== m.a.length || items.has(item.id)) continue;
      await transaction(true, s => s.add(item));
      items.set(item.id,item);
    }
  }
  async function source(b,kind) {
    const tip = kind === 'tip';
    const current = tip ? b.shape : b.grainTex;
    if (current) return current;
    const builtin = (tip ? b.tipName : b.texName) === undefined;
    if (builtin && (b.wc || b.oil || b.rib)) {
      let path;
      if (b.oil) path = 'oil/' + (tip ? 'oil_' + Oil.SPECS[b.oil].file : 'mat-iris-canvas-1');
      else if (b.wc) path = !tip ? 'paper/mat_gem_3' : WC_SPECS[b.wc].stamp ? 'stamp/' + WC_SPECS[b.wc].stamp : null;
      else if (!tip && b.rib !== 'pen') path = 'sketch/' + (b.rib === 'pencil' ? 'pencil_s2-50_30b' : 'marker_4');
      if (path) {
        const response = await BrushPack.asset('assets/studio/' + path + '.png');
        if (!response.ok) throw Error('missing material');
        return BrushIO.imageToMask(await response.blob(),tip ? 'shape' : 'grain');
      }
      if (tip && b.rib) {
        const w = 256, h = 256, a = new Uint8Array(w*h), data = Ribbon.tipLevel(b.rib,w);
        for (let i=0;i<a.length;i++) {
          const prev = i%w ? data[(i-1)*4] : 0;
          a[i] = Math.min(255,Math.round((data[i*4]-prev)*w*127.5));
        }
        return BrushIO.maskRecordToCanvas({w,h,a});
      }
    }
    return tip ? baseTip(b) : null;
  }
  // 내장 브러시는 원본 레코드만 읽어 현재 도구와 이미지 캐시를 유지한다.
  async function librarySource(b,kind) {
    if (!b.atelier || b.custom || b.rib || b.wc || b.oil) return source(b,kind);
    const rec = await idbS('atelier','readonly',s => s.get(b.id));
    if (!rec) return null;
    const mask = kind === 'tip' ? rec.tipRawMask || rec.shapeMask : rec.grainTexMask;
    if (mask) return BrushIO.maskRecordToCanvas(mask);
    return kind === 'tip' ? baseTip({...b,shape:null}) : null;
  }
  async function nativeTip(b) {
    if (b._nativeTip || !(b.oil || b.wc || b.rib) || (b.wc && !WC_SPECS[b.wc].stamp)) return;
    try {
      b._nativeTip = await source({...b,shape:null,tipName:undefined},'tip');
      if (b.tipGeometry && b._file) applyAtelierLook(b,true);
    } catch { toast('원본 붓끝을 불러오지 못해 단색으로 표시합니다'); }
  }
  return {load,canvas,save,options,restore,live,source,librarySource,nativeTip,importItems,exportItems:()=>[...items.values()]};
})();

async function edgePreviewSource(b) {
  // Resolve a clean copy once. Never feed an already softened mask back into the slider.
  const live=!!(b.oil || b.wc), native=b.tipName===undefined;
  const raw={...b,tipGeometry:null};
  if (raw._file) applyAtelierLook(raw,true);
  let tip=raw.shape;
  if (native && (live || b.rib)) {
    tip=b._nativeTip || await BrushShelf.source({...raw,shape:null},'tip');
  } else if (native && b.atelier && !b._loaded) {
    tip=await BrushShelf.librarySource(raw,'tip');
  }
  const round=!tip && !b.atelier && !live && !b.rib && b.hard>.15;
  tip ||= baseTip({...raw,shape:null,hard:Number.isFinite(b.hard)?b.hard:1});
  const radial=round ? g=>{
    const copy={...raw,tipGeometry:g,_file:raw._file||{shape:null}};
    applyAtelierLook(copy,true);
    return copy.shape || tip;
  } : null;
  const hair=live ? await HairView.prepare(b,native ? tip : null) : null;
  if (Math.max(tip.width,tip.height)>256) {
    const scale=256/Math.max(tip.width,tip.height);
    const small=mk(Math.max(1,Math.round(tip.width*scale)),Math.max(1,Math.round(tip.height*scale)));
    const ctx=small.getContext('2d');
    ctx.imageSmoothingQuality='high';ctx.drawImage(tip,0,0,small.width,small.height);
    tip=small;
  }
  return {tip,radial,hair,native,fit:b.tipFit,live,dropScale:native && b.wc==='splatter'?.14:1};
}

function buildShapePicker(b) {
  const tipSel = $('bsTip'), texSel = $('bsTex');
  const opt = (sel,v,label) => sel.add(new Option(label,v));
  tipSel.innerHTML = texSel.innerHTML = '';
  opt(tipSel,'orig','브러시 기본');
  opt(texSel,'orig','브러시 기본');
  opt(texSel,'none','없음');
  for (const [sel,kind] of [[tipSel,'tip'],[texSel,'tex']]) {
    opt(sel,'png','PNG 가져오기…');
    BrushShelf.options(sel,kind);
  }
  for (const k of ProcGen.TIP_KINDS) opt(tipSel,k,TIP_LABEL[k]);
  for (const k of ProcGen.TEX_STYLES) opt(texSel,k,TEX_LABEL[k]);
  tipSel.value = b.tipName || 'orig';
  texSel.value = b.texName === undefined ? 'orig' : b.texName || 'none';
  $('bsGrainDepth').value = b.grainDepth ?? 0.7; $('bsGrainScale').value = b.grainScale ?? 1;
  const persist = async () => {
    tipCache.clear(); grainCache.clear();
    if (b.custom) await saveCustomBrushSoon(b,true);
    else {
      const o = brushOverrides[b.id] ||= {};
      for (const k of ['tipFit','tipGeometry','tipName','texName']) if (b[k] === undefined) delete o[k]; else o[k] = b[k];
      store.save('brushes', brushOverrides);
    }
    buildBrushList();
  };
  const fit = $('bsTipFit');
  fit.hidden = !b.tipGeometry || b.tipGeometry.key === 'original';
  if (!fit.hidden) ProcGen.fitPicker(fit,b.tipFit,async value => {
    b.tipFit = value;
    applyAtelierLook(b,true);
    await persist();
    requestRender();
  });
  const refreshPreview = ProcGen.geometryPicker($('bsGeometry'), b.tipGeometry, async key => {
    if (b.atelier && !b._loaded) await AtelierLib.ensure(b);
    if (!b._file) BrushShelf.restore(b);
    if (key && !b._nativeTip && (b.oil || b.wc || b.rib)) await BrushShelf.nativeTip(b);
    if (key) b.tipGeometry = key;
    else delete b.tipGeometry;
    applyAtelierLook(b,true);
    await persist();
    requestRender();
  },$('bsTipEdge'),()=>edgePreviewSource(b),$('bsPreview'));
  HairLab.watch(refreshPreview);
  const pickPng = kind => new Promise(resolve => {
    const input = $('filePng'); input.value = '';
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return resolve(null);
      try {
        const c = await BrushIO.imageToMask(file,kind === 'tip'?'shape':'grain');
        resolve(await BrushShelf.save(kind,c,file.name.replace(/\.[^.]+$/,'')));
      } catch { toast('이미지를 읽거나 저장하지 못했어요'); resolve(null); }
    };
    input.click();
  });
  for (const [sel,kind,key] of [[tipSel,'tip','tipName'],[texSel,'tex','texName']]) {
    const applyChoice = async v => {
      if (v === 'png') v = await pickPng(kind);
      if (!v) return buildBrushList();
      if (b.atelier && !b._loaded) await AtelierLib.ensure(b);
      if (!b._file) BrushShelf.restore(b);
      if (kind === 'tip') {
        const next = ProcGen.switchTip(b.tipGeometry);
        if (next) b.tipGeometry = next;
        else delete b.tipGeometry;
        if (next && v === 'orig' && !b._nativeTip) await BrushShelf.nativeTip(b);
      }
      b[key] = v === 'orig' ? undefined : v === 'none' ? '' : v;
      applyAtelierLook(b);
      if (kind === 'tex' && b.texName && b.grainDepth == null) setBrushValue(b,'grainDepth',0.7);
      await persist();
    };
    sel.onchange = () => applyChoice(sel.value);
    sel.chooseMaterial = async src => {
      const canvas = await BrushShelf.librarySource(src,kind);
      if (!canvas) throw Error('missing material');
      const id = await BrushShelf.save(kind,canvas,brushName(src));
      await applyChoice(id);
    };
    const save = $(kind === 'tip' ? 'bsShareTip' : 'bsShareTex');
    save.disabled = kind === 'tex' && !b.grainTex && !(b.texName === undefined && (b.oil || b.wc || (b.rib && b.rib !== 'pen')));
    save.onclick = async () => {
      try {
        if (b.atelier && !b._loaded) await AtelierLib.ensure(b);
        const c = await BrushShelf.source(b,kind);
        if (!c) return;
        await BrushShelf.save(kind,c,brushName(b));
        buildBrushList();
        toast('공용 목록에 저장했어요');
      } catch { toast('저장하지 못했어요. 기기 저장 공간을 확인하세요'); }
    };
  }


  if (typeof BrushIcons !== 'undefined') BrushIcons.sync(b);
  $('bsGrainDepth').oninput = e => { setBrushValue(b, 'grainDepth', parseFloat(e.target.value)); if (b.atelier) b.texDepth = b.grainDepth; tipCache.clear(); grainCache.clear();refreshPreview(); };
  $('bsGrainScale').oninput = e => { setBrushValue(b, 'grainScale', parseFloat(e.target.value)); tipCache.clear(); grainCache.clear();refreshPreview(); };
}
const brushSaveT = new Map();
function saveCustomBrushSoon(b, immediate = false) {
  clearTimeout(brushSaveT.get(b.id));
  const save = async () => {
    try {
      const r = await BrushIO.toRecord({ ...b, ...b._orig });
      await idbS('brushes','readwrite',st => st.put(r));
    } catch { toast('브러시 설정을 저장하지 못했어요'); }
  };
  if (immediate) return save();
  brushSaveT.set(b.id,setTimeout(save,600));
}
async function loadCustomBrushes() {
  const recs = (await idbS('brushes', 'readonly', st => st.getAll())) || [];
  recs.sort((a, b) => (a.added || 0) - (b.added || 0));
  for (const r of recs) { try { const b = await BrushIO.fromRecord(r); if (b.atelier) { b._loaded = true; BrushIO.keepFile(b); applyAtelierLook(b); } else if (b.tipGeometry || b.tipName !== undefined || b.texName !== undefined) BrushShelf.restore(b); BRUSHES.push(applyBrushValues(keepOrig(b))); } catch (e) { console.warn('브러시 불러오기 실패', e); } }
}
$('brImport').onclick = () => $('fileBrush').click();
$('fileBrush').onchange = e => { const files = [...e.target.files]; e.target.value = ''; return importBrushFiles(files); };
async function importBrushFiles(files) {
  if (files.length === 1 && /\.brushpack$/i.test(files[0].name)) {
    if (dirty || stroke) return toast('작품을 먼저 저장한 뒤 다시 가져오세요');
    try {
      progress('Classic 브러시 준비 중…');
      await BrushPack.install(files[0]);
      alert('Classic 브러시를 설치했습니다. 앱을 다시 열면 적용됩니다.');
      if (!dirty && !stroke) location.reload();
    } catch (e) { toast(e.message); }
    finally { progress(null); }
    return;
  }
  let added = 0, firstId = null; const notes = [];
  for (const f of files) {
    try {
      progress(`${f.name} 읽는 중…`);
      const list = await BrushIO.importFile(f, notes);
      for (const b of list) {
        b.added = Date.now() + added;
        BRUSHES.push(keepOrig(b)); added++; firstId ||= b.id;
        const rec = await BrushIO.toRecord(b); delete rec._orig; await idbS('brushes', 'readwrite', st => st.put(rec));
      }
    } catch (err) { console.error(err); toast(`${f.name}: ${err.message}`); }
  }
  progress(null);
  if (notes.length) { console.info('브러시 가져오기 참고', notes); setTimeout(() => alert(`가져오기 참고 사항 (${notes.length}건)\n\n` + notes.slice(0, 15).join('\n') + (notes.length > 15 ? `\n… 외 ${notes.length - 15}건` : '')), 200); }
  if (added) {
    if (!BRUSH_TOOLS.has(tool)) selectTool('brush');
    if (!brushById(T().brushId).atelier) rememberBrush();
    T().brushId = firstId; applyBrushDefaults(brushById(firstId)); syncSliders(); saveSettings(); toast(`브러시 ${added}개를 라이브러리에 추가했어요`);
  }
  buildBrushList();
}
function drawBrushPreview(c, b) {

  const saved = sctx; sctx = c.getContext('2d');
  const st = { mode: 'paint', brush: b, size: b.id === 'air' || b.id === 'soft' ? 26 : b.shape ? 22 : 12, tip: coloredTip(b, '#ffffff'),
    bbox: { x0: 0, y0: 0, x1: 0, y1: 0 }, lx: 14, ly: 40, lp: 0.05, carry: 0 };
  for (let i = 1; i <= 60; i++) { const t = i / 60; strokeTo(st, 14 + t * 232, 40 + Math.sin(t * Math.PI * 2) * 22, Math.sin(t * Math.PI), { mag: 0, az: 0 }); }
  sctx = saved;
}

function buildLayerList() {
  const list = $('layerList'); list.innerHTML = ''; const gs = Multi.set ? null : Groups.on();
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i], it = document.createElement('div'), G0 = groupOf(L);
    if (G0 && doc.layers[i + 1]?.gid !== L.gid) {
      const h = document.createElement('div'), t = document.createElement('div'), v = document.createElement('input'); h.className = 'layer-item grp-head' + (gs === L.gid ? ' sel' : ''); t.className = 'name';
      t.textContent = `📁 ${G0.name}${G0.locked ? ' · 🔒잠김' : ''}`; v.type = 'checkbox'; v.checked = G0.visible !== false; h.append(t, v);
      v.onclick = ev => { ev.stopPropagation(); const on = v.checked; groupsOp(on ? '그룹 보이기' : '그룹 숨기기', () => { G0.visible = on; }); }; h.onclick = () => { if (!Multi.set) Groups.pick(L.gid); }; list.appendChild(h);
    }
    it.className = 'layer-item' + ((Multi.set ? Multi.set.has(L) : i === doc.active && !gs) ? ' sel' : '') + (G0 ? ' in-grp' : '');
    const th = mk(108, 80); th.dataset.lid = L.id; drawThumb(th, L); it.appendChild(th);
    const nm = document.createElement('div'); nm.className = 'name';
    const bo = [...$('lyBlend').options].find(o => o.value === L.blend), meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = `${Math.round(L.opacity * 100)}% · ${bo ? bo.textContent : L.blend}${L.locked ? ' · 🔒잠김' : ''}${L.alphaLock ? ' · 🔒α' : ''}${L.clip ? ' · ↳클리핑' : ''}${groupOf(L) ? ' · 📁' + groupOf(L).name : ''}${L.mask ? ' · 마스크' : ''}${overlayOf(L) ? ' · 오버레이' : ''}${L.text ? ' · 텍스트' : ''}${L.vec ? ' · 벡터' : ''}${L.ref ? ' · 참조' : ''}`;
    nm.append(document.createTextNode(L.name), meta);
    it.appendChild(nm);
    const vis = document.createElement('input'); vis.type = 'checkbox'; vis.checked = L.visible;
    vis.onclick = ev => { ev.stopPropagation(); const f = L.visible; L.visible = vis.checked; propEntry(L, 'visible', f, L.visible, '레이어 표시'); requestRender(); };
    it.appendChild(vis);
    it.onclick = () => { if (typeof TouchKey !== 'undefined' && TouchKey.tapLayer(L)) return; if (Multi.set) return Multi.toggle(L); Groups.sel = null; doc.active = i; doc.maskEdit = false; refreshAll(); };
    nm.ondblclick = () => { const n = askName('레이어 이름', L.name); if (n && n !== L.name) { const f = L.name; L.name = n; propEntry(L, 'name', f, n, '레이어 이름'); buildLayerList(); } };
    list.appendChild(it);
  }
  const L = activeLayer();
  const adj = L.adjustment;
  $('lyAdjustControls').hidden = adj?.type !== 'brightnessContrast';
  for (const [id, m, M] of adj?.curve ? [['lyBrightness', -150, 150], ['lyContrast', -50, 100]] : [['lyBrightness', -100, 100], ['lyContrast', -100, 100]]) { $(id).min = m; $(id).max = M; }
  $('lyBrightness').value = adj?.brightness ?? 0;
  $('lyContrast').value = adj?.contrast ?? 0;
  syncAdjustControls(adj);
  const ov = L.overlay;
  if ($('lyRaster')) { $('lyRaster').hidden = !L.text && !L.vec; $('lyRaster').textContent = L.vec ? '픽셀 레이어로 변환' : '텍스트 래스터화'; }
  $('lyOverlayOn').checked = !!ov; $('lyOverlayOn').disabled = $('lyOverlayColor').disabled = !!adj;
  if (ov && typeof ov.color === 'string') $('lyOverlayColor').value = ov.color;
  $('lyOverlayAmtRow').hidden = !ov || !!adj; $('lyOverlayAmt').value = ov?.opacity ?? 1;
  for (const id of ['lyBlend','lyAlpha','lyRef','lyMerge','lyFill','lyClear']) $(id).disabled = !!adj;
  if (!L.visible) $('lyBlend').disabled = true;
  if (L.locked) for (const id of ['lyBlend','lyAlpha','lyMerge','lyFill','lyClear','lyOverlayOn','lyOverlayColor']) $(id).disabled = true;
  if (L.vec) $('lyAlpha').disabled = true;
  $('lyOpacity').disabled = !!L.locked || !L.visible; $('lyDensRow').hidden = !L.mask; if (L.mask) { $('lyDens').value = maskDens(L.mask); $('lyDens').disabled = !!L.locked || !L.visible; }
  $('lyLock').textContent = L.locked ? '잠금 해제' : '레이어 잠그기'; $('lyLock').classList.toggle('on', !!L.locked);
  $('lyOpacity').value = L.opacity; $('lyBlend').value = L.blend;
  $('lyAlpha').classList.toggle('on', L.alphaLock);
  $('lyClip').classList.toggle('on', !!L.clip);

  const G1 = gs && doc.groups[gs]; $('lyBlendPass').hidden = !G1;
  for (const id of ['lyAlpha', 'lyClip', 'lyRef', 'lyFill', 'lyRaster', 'lyClear', 'lyUp', 'lyDown', 'lyOverlayOn', 'lyOverlayColor']) if (G1) $(id).disabled = true; else if (['lyClip', 'lyRaster', 'lyUp', 'lyDown'].includes(id)) $(id).disabled = false;
  if (G1) {
    $('lyOpacity').value = G1.opacity ?? 1; $('lyBlend').value = G1.blend || 'source-over'; $('lyOpacity').disabled = $('lyBlend').disabled = !!G1.locked || G1.visible === false; $('lyMerge').disabled = false; $('lyDensRow').hidden = true;
    $('lyAlpha').classList.remove('on'); $('lyClip').classList.remove('on'); $('lyLock').textContent = G1.locked ? '그룹 잠금 해제' : '그룹 잠그기'; $('lyLock').classList.toggle('on', !!G1.locked);
    for (const id of ['lyAdjustControls', 'lyAdjustTable', 'lyOverlayAmtRow']) $(id).hidden = true;
  }
  $('lyMerge').textContent = G1 ? '그룹 병합' : '아래와 병합'; $('lyOverlayRow').hidden = !!G1;
  $('bgColor').value = doc.bg; $('bgVisible').checked = doc.bgVisible; syncPaperUI();
  $('lyAdd').title = `레이어 추가 (최대 ${maxLayers()})`;
}
function drawThumb(c, L) { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); const s = Math.min(c.width / doc.w, c.height / doc.h); x.drawImage(L.canvas, (c.width - doc.w * s) / 2, (c.height - doc.h * s) / 2, doc.w * s, doc.h * s); }
let thumbT = null;
function refreshLayerThumbs() {
  if ($('panelLayers').classList.contains('hidden')) return;
  clearTimeout(thumbT);
  thumbT = setTimeout(() => document.querySelectorAll('#layerList canvas').forEach(c => { const L = doc.layers.find(l => l.id == c.dataset.lid); if (L) drawThumb(c, L); }), 150);
}
function refreshAll() { requestRender(); if (!$('panelLayers').classList.contains('hidden')) buildLayerList(); updateUndoButtons(); }

function groupsOp(label, fn) {
  const snap = () => ({ g: JSON.parse(JSON.stringify(doc.groups || {})), ids: new Map(doc.layers.map(l => [l, l.gid || null])) });
  const put = st => { doc.groups = JSON.parse(JSON.stringify(st.g)); for (const [l, g] of st.ids) l.gid = g; };
  const a = snap(); fn(); const b = snap();
  history.push({ label, bytes: 0, undo: () => put(a), redo: () => put(b) }); refreshAll();
}
const Groups = {

  sel: null,
  on() { const g = this.sel; return g && doc && doc.groups?.[g] && activeLayer()?.gid === g ? g : null; },
  pick(id) { liveBake(); const Ls = doc.layers; let i = Ls.length - 1; while (i >= 0 && Ls[i].gid !== id) i--; if (i < 0) return; doc.active = i; doc.maskEdit = false; this.sel = id; refreshAll(); },
  enter() { this.sel = null; refreshAll(); },

  place() {
    const g = this.on(), i = doc.active, gid = g ? null : activeLayer().gid || null, up = doc.layers[i + 1]; let at = i + 1; if (g) while (doc.layers[at]?.gid === g) at++;
    return { at, gid, clip: !g && !!(up && up.clip && (up.gid || null) === gid) };
  },

  out(label = '레이어 추가') { if (!this.on()) return true; if (doc.layers.length >= maxLayers()) { toast('레이어 한도 도달'); return false; } layerStructOp(label, () => { const p = this.place(), N = newLayer(); doc.layers.splice(p.at, 0, N); doc.active = p.at; this.sel = null; }); refreshAll(); return true; },
  make() {
    const L = activeLayer(); if (L.gid) return toast('이미 그룹 안에 있어요');
    groupsOp('그룹 만들기', () => { Groups.sel = L.gid = Groups.create(); });
  },
  create() {
    doc.groups ||= {}; let n = 1; while (Object.values(doc.groups).some(g => g.name === `그룹 ${n}`)) n++;
    const id = 'g' + Date.now().toString(36); doc.groups[id] = { name: `그룹 ${n}`, visible: true, opacity: 1, blend: 'passthrough' }; return id;
  },
  joinBelow() {
    const L = activeLayer(), i = doc.active; if (!L.gid) return toast('먼저 그룹을 만들어요'); if (i <= 0) return toast('아래 레이어가 없어요');
    groupsOp('그룹에 넣기', () => { doc.layers[i - 1].gid = L.gid; });
  },
  leave() {
    const L = activeLayer(); if (!L.gid) return;
    layerStructOp('그룹에서 빼기', () => { const Ls = doc.layers, g = L.gid; let top = Ls.indexOf(L); while (top + 1 < Ls.length && Ls[top + 1].gid === g) top++;
      Ls.splice(Ls.indexOf(L), 1); Ls.splice(top, 0, L); doc.active = top; L.gid = null; Groups.prune(); });
    refreshAll();
  },
  ungroup() { const L = activeLayer(), id = L.gid; if (!id) return; const low = doc.layers.findIndex(l => l.gid === id); layerStructOp('그룹 풀기', () => { for (const l of doc.layers) if (l.gid === id) l.gid = null; delete doc.groups[id]; doc.active = low; }); refreshAll(); },
  span() { const id = activeLayer().gid, a = doc.layers.findIndex(l => l.gid === id); let b = a; while (doc.layers[b + 1]?.gid === id) b++; return [id, a, b + 1]; },
  duplicate() {
    if (!activeLayer().gid) return; const [id, a, b] = this.span(); if (doc.layers.length + b - a > maxLayers()) return toast('레이어 한도 도달');
    layerStructOp('그룹 복제', () => {
      const n = 'g' + Date.now().toString(36) + 'c', at = doc.active - a; doc.groups[n] = { ...cpData(doc.groups[id]), name: doc.groups[id].name + ' 사본' };
      doc.layers.splice(b, 0, ...doc.layers.slice(a, b).map(l => Object.assign(copyLayer(l, l.name), { gid: n }))); doc.active = b + at; if (Groups.sel) Groups.sel = n;
    }); refreshAll();
  },
  remove() {
    if (!activeLayer().gid) return; const [, a, b] = this.span(); if (b - a >= doc.layers.length) return toast('마지막 레이어는 삭제할 수 없어요');
    layerStructOp('그룹 삭제', () => { doc.layers.splice(a, b - a); doc.active = Math.max(0, a - 1); Groups.prune(); }); refreshAll();
  },
  merge() {
    if (!activeLayer().gid) return; const [id, a, b] = this.span(), G = doc.groups[id], Ls = doc.layers.slice(a, b);
    if (G.locked || Ls.some(l => l.locked)) return toast('병합하지 않았어요 — 잠긴 그룹이나 레이어가 있어요'); liveBake();
    const m = mk(doc.w, doc.h), first = Ls.findIndex(l => !l.adjustment); if (first < 0) return toast('병합할 그림이 없어요');
    const vec = VecLayer.join(Ls); if (!vec) drawLayers(m.getContext('2d'), l => l.canvas, 0, 0, true, Ls);
    layerStructOp('그룹 병합', () => {
      const R = newLayer(/^그룹 \d+$/.test(G.name) ? undefined : G.name); if (vec) VecLayer.render(R, R.vec = vec); else R.ctx.drawImage(m, 0, 0);
      Object.assign(R, { unsure: true, fresh: false, opacity: G.opacity ?? 1, blend: !G.blend || G.blend === 'passthrough' ? 'source-over' : G.blend, visible: G.visible !== false, gid: null });
      doc.layers.splice(a, b - a, R); doc.active = a; doc.maskEdit = false; Groups.prune();
    }); refreshAll();
  },
  set(key, v, label) { const L = activeLayer(), G = groupOf(L); if (!G) return; groupsOp(label, () => { G[key] = v; }); },
  rename() { const G = groupOf(activeLayer()); if (!G) return; const n = askName('그룹 이름', G.name); if (n) this.set('name', n, '그룹 이름'); },
  prune() { if (!doc.groups) return; for (const id of Object.keys(doc.groups)) if (!doc.layers.some(l => l.gid === id)) delete doc.groups[id]; },
};

const Multi = {
  set: null,
  list() { return this.set && doc ? doc.layers.filter(l => this.set.has(l)) : []; },
  start() { Groups.sel = null; this.set = new Set([activeLayer()]); if (doc.maskEdit) doc.maskEdit = false; refreshAll(); },
  end() { this.set = null; refreshAll(); },
  toggle(L) {
    if (!this.set.has(L)) { this.set.add(L); doc.active = doc.layers.indexOf(L); }
    else if (this.list().length > 1) { this.set.delete(L); if (activeLayer() === L) doc.active = doc.layers.indexOf(this.list().at(-1)); }
    refreshAll();
  },

  replace(label, make) {
    const S = this.list(), top = S.at(-1), g = top.gid || null, keep = g && S.every(l => l.gid === g) ? g : null;
    layerStructOp(label, () => {
      const N = make(S, keep), rest = doc.layers.filter(l => !S.includes(l)); let at = doc.layers.indexOf(top) - S.length + 1;
      if (!keep) while (at < rest.length && at > 0 && rest[at].gid && rest[at].gid === rest[at - 1].gid) at++;
      rest.splice(at, 0, ...N); doc.layers = rest; doc.active = at + N.length - 1; doc.maskEdit = false; Groups.prune();
    });
  },
  locked() { return this.list().some(l => l.locked || groupOf(l)?.locked); },
  duplicate() {
    const S = this.list(); if (doc.layers.length + S.length > maxLayers()) return toast('레이어 한도 도달');
    let C; layerStructOp('레이어 복제', () => { C = S.map(l => copyLayer(l)); let at = doc.layers.indexOf(S.at(-1)) + 1; const g = S.at(-1).gid || null; for (const c of C) c.gid = g; doc.layers.splice(at, 0, ...C); doc.active = at + C.length - 1; });
    this.set = new Set(C); refreshAll();
  },
  remove() {
    const S = this.list(); if (S.length >= doc.layers.length) return toast('마지막 레이어는 삭제할 수 없어요');
    const low = doc.layers.indexOf(S[0]);
    layerStructOp('레이어 삭제', () => { doc.layers = doc.layers.filter(l => !S.includes(l)); doc.active = clamp(low - 1, 0, doc.layers.length - 1); doc.maskEdit = false; Groups.prune(); }); this.end();
  },
  group() {
    this.replace('그룹 만들기', S => { const id = Groups.create(); for (const l of S) l.gid = id; Groups.sel = id; return S; }); this.end();
  },
  merge() {
    const S = this.list(); if (S.length < 2) return toast('레이어를 둘 이상 고르세요'); if (this.locked()) return toast('병합하지 않았어요 — 잠긴 레이어가 있어요'); liveBake();
    const V = S.filter(l => l.visible && groupOf(l)?.visible !== false), m = mk(doc.w, doc.h); if (!V.some(l => !l.adjustment) && S.every(l => l.adjustment)) return toast('병합할 그림이 없어요');
    const clip = !!S[0].clip, vec = VecLayer.join(S.map(l => V.includes(l) ? l : Object.assign(Object.create(l), { visible: false })), clip), top = S.at(-1).name; if (S.some(l => !!l.clip !== clip)) return toast('클리핑 레이어와 아닌 레이어는 함께 병합할 수 없어요');
    if (V.length && !vec) drawLayers(m.getContext('2d'), l => l.canvas, 0, 0, true, V.map(l => Object.assign(Object.create(l), { gid: null, clip: false })));
    this.replace('선택 항목 병합', (_, keep) => { const R = newLayer(/^레이어 \d+$/.test(top) ? undefined : top); if (vec) VecLayer.render(R, R.vec = vec); else R.ctx.drawImage(m, 0, 0); Object.assign(R, { unsure: true, gid: keep, clip, fresh: false }); return [R]; }); this.end();
  },
  flag(key, label) {
    const S = this.list(), v = key === 'locked' ? !S.every(l => l.locked) : !S.some(l => l.visible), was = S.map(l => l[key]), put = f => S.forEach((l, i) => { l[key] = f(i); });
    put(() => v); history.push({ label, undo: () => put(i => was[i]), redo: () => put(() => v) }); refreshAll(); if (key === 'locked') toast(v ? '레이어 잠김' : '레이어 잠금 해제됨');
  },
};

function maskEntry(L, label, fromMask, toMask, fromOn, toOn, fromEdit, toEdit) {
  history.push({ label, bytes: 0,
    undo: () => { L.mask = fromMask; L.maskOn = fromOn; if (activeLayer() === L) doc.maskEdit = fromEdit; },
    redo: () => { L.mask = toMask; L.maskOn = toOn; if (activeLayer() === L) doc.maskEdit = toEdit; } });
}

function maskShows(m) {
  if (m._show === undefined) { const x = m.getContext('2d', { willReadFrequently: true }), a = (px, py) => x.getImageData(px, py, 1, 1).data[3] > 127 ? 1 : 0, r = m.width - 1, b = m.height - 1; m._show = a(0, 0) + a(r, 0) + a(0, b) + a(r, b) > 2; }
  return m._show;
}
const MASK_OFF_TOOLS = new Set(['live', 'vector', 'eraser', 'smudge', 'text']);
const Masks = {
  hide: false,
  enter(hide = false) { this.hide = hide; if (MASK_OFF_TOOLS.has(tool)) selectTool('brush'); },
  link() { const L = activeLayer(); if (!L.mask) return; const f = L.maskLinked !== false; L.maskLinked = !f; propEntry(L, 'maskLinked', f, !f, f ? '마스크 연결 해제' : '마스크 연결'); refreshAll(); toast(f ? '레이어 마스크 연결 해제됨' : '레이어 마스크 연결됨'); },
  add(shape = null) {
    liveBake(); const L = activeLayer(); if (L.mask) { this.edit(true); return; }
    const m = mk(doc.w, doc.h), x = m.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h);
    const from = shape || (selection && selection.mask); if (from) { x.globalCompositeOperation = 'destination-in'; x.drawImage(from, 0, 0); }
    m._show = !from; L.mask = m; L.maskOn = true; L.maskLinked = true; const fe = !!doc.maskEdit; doc.maskEdit = true; this.enter(!from);
    maskEntry(L, '마스크 만들기', null, m, true, true, fe, true);
    if (selection && !shape) { const s = selection, h = history.undo.at(-1), { undo, redo } = h; selection = null; h.undo = () => { undo(); selection = s; }; h.redo = () => { redo(); selection = null; }; }
    refreshAll(); toast('레이어 마스크 생성됨');
  },
  fromContents() {
    liveBake(); const L = activeLayer(); if (L.mask) return; if (L.adjustment) return toast('조정 레이어에는 그림이 없어요');
    const m = mk(doc.w, doc.h), x = m.getContext('2d'); x.drawImage(L.canvas, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h);
    m._show = false; L.mask = m; L.maskOn = true; L.maskLinked = true; const fe = !!doc.maskEdit; doc.maskEdit = true; this.enter();
    maskEntry(L, '내용으로 마스크 만들기', null, m, true, true, fe, true); refreshAll();
  },
  view(v) { settings.maskView = v; saveSettings(); requestRender(); },
  remove() { liveBake(); const L = activeLayer(); if (!L.mask) return; const m = L.mask, on = L.maskOn, fe = !!doc.maskEdit; L.mask = null; doc.maskEdit = false; maskEntry(L, '마스크 삭제', m, null, on, true, fe, false); refreshAll(); },
  toggle() { const L = activeLayer(); if (!L.mask) return; const f = L.maskOn !== false; L.maskOn = !f; maskEntry(L, f ? '마스크 끄기' : '마스크 켜기', L.mask, L.mask, f, !f, !!doc.maskEdit, !!doc.maskEdit); refreshAll(); },
  edit(on) { liveBake(); const L = activeLayer(); if (!L.mask) { doc.maskEdit = false; return; } doc.maskEdit = on ?? !doc.maskEdit; if (doc.maskEdit) this.enter(); refreshAll(); },
  invert() {
    liveBake(); const L = activeLayer(), f = L.mask; if (!f) return; const m = mk(doc.w, doc.h), x = m.getContext('2d'), on = L.maskOn, e = !!doc.maskEdit;
    x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h); x.globalCompositeOperation = 'destination-out'; x.drawImage(f, 0, 0);
    m._show = !maskShows(f); m._dens = f._dens; L.mask = m; this.hide = m._show;
    maskEntry(L, '마스크 반전', f, m, on, on, e, e); refreshAll();
  },
  apply() {
    liveBake(); const L = activeLayer(); if (!L.mask) return;
    if (L.adjustment) return toast('조정 범위를 유지하려면 마스크가 필요해요');
    if (L.text) return toast('텍스트 레이어는 래스터화한 뒤 마스크를 적용하세요');
    const before = L.ctx.getImageData(0, 0, doc.w, doc.h), m = L.mask, on = L.maskOn, fe = !!doc.maskEdit;
    L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-in'; L.ctx.drawImage(maskEff(m), 0, 0); L.ctx.restore();
    const after = L.ctx.getImageData(0, 0, doc.w, doc.h), pe = pixelEntry(L, { x: 0, y: 0, w: doc.w, h: doc.h }, before, after, '마스크 적용');
    L.mask = null; doc.maskEdit = false;
    history.push({ label: '마스크 적용', bytes: pe.bytes, undo: () => { pe.undo(); L.mask = m; L.maskOn = on; if (activeLayer() === L) doc.maskEdit = fe; }, redo: () => { pe.redo(); L.mask = null; if (activeLayer() === L) doc.maskEdit = false; } });
    refreshAll();
  },
};

function docGeometry(kind, w, h, o = {}) {
  const P = Math.PI;
  if (kind === 'flipH') return { w, h, m: [-1, 0, 0, 1, w, 0], dir: a => P - a };
  if (kind === 'flipV') return { w, h, m: [1, 0, 0, -1, 0, h], dir: a => -a };
  if (kind === 'cw') return { w: h, h: w, m: [0, 1, -1, 0, h, 0], dir: a => a + P / 2 };
  if (kind === 'ccw') return { w: h, h: w, m: [0, -1, 1, 0, 0, w], dir: a => a - P / 2 };
  const W = Math.round(o.w), H = Math.round(o.h);
  return { w: W, h: H, m: [1, 0, 0, 1, Math.floor((W - w) * (o.ax ?? .5)), Math.floor((H - h) * (o.ay ?? .5))], dir: a => a };
}
function moveOil(o, g) {
  const gloss = o.gloss ? new Uint8Array(g.w*g.h) : null;
  const n = g.w * g.h, c = new Uint8Array(n * 4), z = new Uint16Array(n), [a, b, d, e, f, k] = g.m, C = new Uint32Array(c.buffer), S = new Uint32Array(o.c.buffer, o.c.byteOffset, o.w * o.h);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const X = Math.floor(a * (x + .5) + d * (y + .5) + f), Y = Math.floor(b * (x + .5) + e * (y + .5) + k); if (X < 0 || Y < 0 || X >= g.w || Y >= g.h) continue;
    const i = y * o.w + x, j = Y * g.w + X; C[j] = S[i]; z[j] = o.z[i]; if (gloss) gloss[j]=o.gloss[i];
  }
  return { ...o, w: g.w, h: g.h, c, z, gloss, key: {} };
}
function docTransform(kind, label, o) {
  liveBake(); if (typeof Liquify !== 'undefined' && Liquify.on) selectTool('brush'); if (floatState && typeof commitFloat === 'function') commitFloat(); if (typeof textEdit !== 'undefined' && textEdit) endTextEdit();
  const g = docGeometry(kind, doc.w, doc.h, o), [a, b, c, d, e, f] = g.m, move = kind === 'size';
  if (g.w === doc.w && g.h === doc.h && move) return;
  const map = p => p && ({ ...p, x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f });
  const redraw = s => { const n = mk(g.w, g.h), x = n.getContext('2d'); x.imageSmoothingEnabled = false; x.setTransform(...g.m); x.drawImage(s, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); return n; };
  const redrawMask = s => {
    const n = redraw(s), x = n.getContext('2d'); n._show = maskShows(s); n._dens = s._dens; if (!move || !n._show) return n;
    const p = mk(g.w, g.h), y = p.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, g.w, g.h); y.setTransform(...g.m); y.clearRect(0, 0, doc.w, doc.h); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(p, 0, 0); return n;
  };
  const keys = ['canvas', 'ctx', 'mask', 'oil', 'by', 'text', 'textBox', 'vec'];
  const layerState = L => Object.fromEntries(keys.map(k => [k, L[k]])), docState = () => ({ w: doc.w, h: doc.h, symC: doc.symC, symA: doc.symA, persp: doc.persp });
  const list = doc.layers.slice(), was = list.map(layerState), dWas = docState(), selWas = selection, edWas = !!doc.maskEdit;
  const now = was.map(s => {
    const canvas = redraw(s.canvas), n = { canvas, ctx: canvas.getContext('2d'), mask: s.mask ? redrawMask(s.mask) : s.mask, oil: s.oil ? moveOil(s.oil, g) : s.oil, by: Makers.move(s.by, s.canvas.width, s.canvas.height, g) };
    if (s.vec) n.vec = VecBrush.moved(s.vec, VecBrush.from6(g.m));
    if (s.text && move) { n.text = { ...cpData(s.text), x: s.text.x + e, y: s.text.y + f }; n.textBox = undefined; }
    else if (s.text) { n.text = affineText(cpData(s.text), {a,b,c,d,e,f}); n.textBox = undefined; }
    return n;
  });
  const dNow = { w: g.w, h: g.h, symC: map(doc.symC), symA: doc.symA != null ? g.dir(doc.symA) : doc.symA, persp: doc.persp ? Object.fromEntries(Object.entries(doc.persp).map(([k, v]) => [k, Array.isArray(v) ? v.map(p => p && typeof p === 'object' ? map(p) : p) : v])) : doc.persp };
  const put = (ls, D) => {
    const c = viewM.transformPoint(new DOMPoint(doc.w / 2, doc.h / 2)); Object.assign(doc, D);
    list.forEach((L, i) => { for (const k of keys) { if (ls[i][k] === undefined) delete L[k]; else L[k] = ls[i][k]; } });
    allocBuffers(); for (const L of list) if (L.text) rasterizeText(L);
    if (D === dWas) { selection = selWas; if (activeLayer()?.mask) doc.maskEdit = edWas; }
    if (move) return fitView();
    const n = viewM.transformPoint(new DOMPoint(doc.w / 2, doc.h / 2)); viewM = new DOMMatrix().translate(c.x - n.x, c.y - n.y).multiply(viewM);
  };
  put(now, dNow);
  if (o && o.hold) return { was, g, list, layerState, back: () => put(was, dWas), entry: next => ({ label, bytes: list.length * (dWas.w * dWas.h + g.w * g.h) * 4, undo: () => put(was, dWas), redo: () => put(next, dNow) }) };
  history.push({ label, bytes: list.length * (dWas.w * dWas.h + g.w * g.h) * 4, undo: () => put(was, dWas), redo: () => put(now, dNow) });
  refreshAll();
}

const Clip = {
  data: null,
  copy(cut) { const ok = this.take(cut); if (ok && this.data.kind !== 'mask') this.send(this.flat()); return ok; },

  flat() {
    const D = this.data, W = doc.w, H = doc.h, c = mk(W, H), x = c.getContext('2d'), show = l => { if (l.visible !== false && !l.adjustment) { x.globalAlpha = l.opacity ?? 1; x.drawImage(l.canvas, 0, 0); } };
    if (D.kind === 'pixels') x.drawImage(D.canvas, 0, 0); else if (D.kind === 'layer') x.drawImage(D.layer.canvas, 0, 0); else D.layers.forEach(show);
    const b = contentBounds(c); if (!b) return null; const o = mk(b.w, b.h), y = o.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, b.w, b.h); y.drawImage(c, -b.x, -b.y); return o;
  },
  send(c) {
    if (!c || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined' || !navigator.userActivation?.isActive) return Promise.resolve(false);
    try { return navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(c) })]).then(() => true, e => { console.warn('기기 클립보드', e); return false; }); } catch (e) { console.warn('기기 클립보드', e); return Promise.resolve(false); }
  },

  async fromDevice() {
    if (!navigator.clipboard?.read) return toast('이 브라우저에서는 기기 클립보드를 읽을 수 없어요');
    let list; try { list = await navigator.clipboard.read(); } catch (e) { console.warn('기기 클립보드', e); return toast('클립보드를 읽지 못했어요. 붙여넣기를 허용해 주세요'); }
    for (const it of list) { const t = it.types.find(t => /^image\//.test(t)); if (t) { await placeImage(new File([await it.getType(t)], '붙여넣은 그림.' + (t.split('/')[1] || 'png').replace(/\W.*/, ''), { type: t })); return true; } }
    toast('클립보드에 그림이 없어요');
  },
  take(cut) {
    liveBake(); const L = activeLayer(), word = cut ? '잘라냈어요' : '복사했어요', done = what => { toast(`${what} ${word}`); return true; };
    if (Groups.on()) {
      const [id, a, b] = Groups.span(); if (cut && b - a >= doc.layers.length) { toast('마지막 레이어는 잘라낼 수 없어요'); return false; }
      this.data = { kind: 'group', g: cpData(doc.groups[id]), layers: doc.layers.slice(a, b).map(l => copyLayer(l, l.name)) }; if (cut) Groups.remove(); return done('그룹을');
    }
    if (L.mask && doc.maskEdit) {
      const c = mk(doc.w, doc.h); c.getContext('2d').drawImage(L.mask, 0, 0); c._show = maskShows(L.mask); this.data = { kind: 'mask', canvas: c };
      if (cut) Masks.remove(); return done('마스크를');
    }
    if (selection && !nonPixel(L)) {
      if (!L.visible || groupOf(L)?.visible === false) { toast('숨긴 레이어에서는 선택한 부분을 복사할 수 없어요'); return false; }
      if (cut && layerLocked()) return false;
      const c = mk(doc.w, doc.h), x = c.getContext('2d'); x.drawImage(L.canvas, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(selection.mask, 0, 0);
      if (maskIsEmpty(c)) { toast('선택 영역에 그림이 없어요'); return false; }
      this.data = { kind: 'pixels', canvas: c, name: L.name, ...(L.vec ? { vec: [VecBrush.cut(L.vec, VecLayer.selRings())] } : {}) }; if (cut) clearSelected(); return done('선택한 부분을');
    }
    if (cut && doc.layers.length < 2) { toast('마지막 레이어는 잘라낼 수 없어요'); return false; }
    this.data = { kind: 'layer', layer: copyLayer(L, L.name) }; if (cut) $('lyDel').onclick(); return done('레이어를');
  },
  paste() {
    const D = this.data; if (!D) return toast('붙여넣을 것이 없어요'); liveBake(); const A = activeLayer();
    if (D.kind === 'mask') {
      const m = mk(doc.w, doc.h), f = A.mask || null, on = A.maskOn, e = !!doc.maskEdit; m.getContext('2d').drawImage(D.canvas, 0, 0); m._show = D.canvas._show;
      A.mask = m; A.maskOn = true; maskEntry(A, '마스크 붙여넣기', f, m, on, true, e, e); refreshAll(); return;
    }
    if (doc.layers.length + (D.kind === 'group' ? D.layers.length - 1 : 0) >= maxLayers()) return toast('레이어 한도 도달');
    const p = Groups.place();
    if (D.kind === 'group') {
      let at = p.at; if (p.gid) while (doc.layers[at]?.gid === p.gid) at++;
      layerStructOp('그룹 붙여넣기', () => { const n = 'g' + Date.now().toString(36) + 'p'; (doc.groups ||= {})[n] = cpData(D.g); const C = D.layers.map(l => { const c = copyLayer(l, l.name); if (c.oil && (l.canvas.width !== doc.w || l.canvas.height !== doc.h)) delete c.oil; c.gid = n; return c; }); doc.layers.splice(at, 0, ...C); doc.active = at + C.length - 1; Groups.sel = n; }); refreshAll(); return;
    }
    let N;
    if (D.kind === 'pixels') { N = newLayer(D.name + ' 복사'); N.ctx.drawImage(D.canvas, 0, 0); N.unsure = true; if (D.vec) N.vec = D.vec; N.fresh = false; }
    else { N = copyLayer(D.layer, D.layer.name); if (N.oil && (D.layer.canvas.width !== doc.w || D.layer.canvas.height !== doc.h)) delete N.oil; }
    N.gid = p.gid;
    snapshotLayerOp('붙여넣기', () => { doc.layers.splice(p.at, 0, N); doc.active = p.at; Groups.sel = null; doc.maskEdit = false; }); refreshAll();
    if (!N.locked && N.visible && !nonPixel(N) && contentBounds(N.canvas)) { selection = null; selectTool('move'); }
  },
};

$('lyAdd').onclick = () => {
  if (doc.layers.length >= maxLayers()) return toast(`이 캔버스 크기에서는 레이어 ${maxLayers()}개까지 가능합니다`);
  addLayer();
};

function addLayer(kind) {
  if (doc.layers.length >= maxLayers()) return toast(`이 캔버스 크기에서는 레이어 ${maxLayers()}개까지 가능합니다`);
  snapshotLayerOp(kind === 'vector' ? '벡터 레이어 추가' : '레이어 추가', () => {
    const N = newLayer(), p = Groups.place(); N.gid = p.gid; N.clip = p.clip; if (kind) delete N.fresh; if (kind === 'vector') N.vec = []; doc.layers.splice(p.at, 0, N); doc.active = p.at; Groups.sel = null;
  });
  refreshAll(); if (kind === 'vector' && tool !== 'vector') selectTool('vector');
}
$('lyDup').onclick = () => {
  if (Groups.on()) return Groups.duplicate();
  if (doc.layers.length >= maxLayers()) return toast('레이어 한도 도달');
  snapshotLayerOp('레이어 복제', () => { doc.layers.splice(doc.active + 1, 0, copyLayer(activeLayer())); doc.active++; });
  refreshAll();
};
function copyLayer(S, name = S.name + ' 사본') {
    const L = newLayer(name); L.ctx.drawImage(S.canvas, 0, 0);
    if (S.mask) { L.mask = mk(doc.w, doc.h); L.mask.getContext('2d').drawImage(S.mask, 0, 0); L.mask._show = maskShows(S.mask); L.mask._dens = S.mask._dens; L.maskOn = S.maskOn; L.maskLinked = S.maskLinked; }
    if (S.oilClock) L.oilClock = {...S.oilClock};
    if (S.oilDry) L.oilDry = true;
    if (S.oil) L.oil = { ...S.oil, c: S.oil.c.slice(), z: S.oil.z.slice(), gloss:S.oil.gloss?.slice() };
    Makers.copy(S, L);
    if (S.overlay) L.overlay = cpData(S.overlay);
    if (S.adjustment) L.adjustment = cpData(S.adjustment);
    if (S.text) L.text = cpData(S.text);
    if (S.vec) L.vec = S.vec; L.fresh = !!S.fresh;
    Object.assign(L, { opacity: S.opacity, blend: S.blend, visible: S.visible, alphaLock: S.alphaLock, locked: S.locked, clip: S.clip, gid: S.gid || null });
    return L;
}
$('lyDel').onclick = () => {
  if (Groups.on()) return Groups.remove();
  if (doc.layers.length <= 1) return toast('마지막 레이어는 삭제할 수 없어요');
  layerStructOp('레이어 삭제', () => { doc.layers.splice(doc.active, 1); doc.active = Math.max(0, doc.active - 1); Groups.prune(); });
  refreshAll();
};

function layerStructOp(label, fn) {
  liveBake();
  const snap = () => ({ list: doc.layers.slice(), active: doc.active, sel: Groups.on(), edit: !!doc.maskEdit, g: JSON.parse(JSON.stringify(doc.groups || {})), ids: new Map(doc.layers.map(l => [l, l.gid || null])) });
  const put = st => { doc.layers = st.list.slice(); doc.active = st.active; Groups.sel = st.sel; doc.maskEdit = st.edit; doc.groups = JSON.parse(JSON.stringify(st.g)); for (const [l, g] of st.ids) l.gid = g; };
  const a = snap();
  fn();
  if (activeLayer() !== a.list[a.active]) doc.maskEdit = false;
  const b = snap();
  history.push({ label, bytes: 0, undo: () => put(a), redo: () => put(b) });
}

function moveLayer(dir) {
  const i = doc.active, Ls = doc.layers, L = Ls[i], n = i + dir;
  if (n < 0 || n >= Ls.length) return;
  const N = Ls[n];
  if (L.gid && N.gid !== L.gid) { layerStructOp('그룹에서 빼기', () => { L.gid = null; Groups.prune(); }); toast('그룹에서 뺐어요'); refreshAll(); return; }
  layerStructOp('레이어 이동', () => {
    let t = n;
    if (N.gid && N.gid !== L.gid) while (t + dir >= 0 && t + dir < Ls.length && Ls[t + dir].gid === N.gid) t += dir;
    Ls.splice(i, 1); Ls.splice(t, 0, L); doc.active = t;
  });
  refreshAll();
}

$('lySolo').onclick = () => {
  const g = Groups.on(), L = activeLayer(), Ls = doc.layers, me = l => g ? l.gid === g : l === L, a = new Map(Ls.map(l => [l, l.visible])), solo = Ls.every(l => me(l) ? g || l.visible : !l.visible), b = new Map(Ls.map(l => [l, solo || (g && me(l) ? l.visible : me(l))]));
  if (Ls.length < 2) return; const put = m => { for (const [l, v] of m) l.visible = v; }; put(b); history.push({ label: solo ? '모두 보이기' : '다른 레이어 숨기기', undo: () => put(a), redo: () => put(b) }); refreshAll();
};
$('lyUp').onclick = () => moveLayer(1);
$('lyDown').onclick = () => moveLayer(-1);

// A merge rewrites the lower layer and clears its lock, so a lock on either layer (or their group) stops it.
const mergeLocked = l => !!(l.locked || groupOf(l)?.locked);
function mergePlan(Ls, i, isLocked = l => !!l.locked) {
  if (i <= 0 || i >= Ls.length) return { ok: false, reason: '아래 레이어가 없어요' };
  const up = Ls[i], low = Ls[i - 1], above = Ls[i + 1];
  if (isLocked(up) || isLocked(low)) return { ok: false, reason: '잠긴 레이어는 병합할 수 없어요' };
  if (up.overlay || low.overlay) return { ok: false, reason: '색상 오버레이를 해제한 뒤 병합하세요' };
  if (up.adjustment || low.adjustment) return { ok: false, reason: '조정 레이어는 병합할 수 없어요' };
  if (up.text || low.text) return { ok: false, reason: '텍스트 레이어는 래스터화한 뒤 병합하세요' };
  if ((up.gid || null) !== (low.gid || null)) return { ok: false, reason: '두 레이어가 서로 다른 그룹이에요 (그룹 경계)' };
  if (above && above.clip && (above.gid || null) === (up.gid || null)) return { ok: false, reason: '위 레이어에 클리핑 레이어가 붙어 있어요' };
  const blend = low.blend;
  if (up.clip && low.clip) return { ok: true, kind: 'clips', clip: true, blend };
  if (low.clip) return { ok: false, reason: '아래 레이어만 클리핑이라 합치면 클리핑 범위가 바뀌어요' };
  return { ok: true, kind: up.clip ? 'clipped' : 'plain', clip: false, blend };
}
$('lyMerge').onclick = () => {
  if (Groups.on()) return Groups.merge();
  liveBake();
  const i = doc.active, plan = mergePlan(doc.layers, i, mergeLocked);
  if (!plan.ok) return toast(i <= 0 ? plan.reason : '병합하지 않았어요 — ' + plan.reason);
  const up = doc.layers[i], low = doc.layers[i - 1], src = L => L.canvas;
  const m = mk(doc.w, doc.h), mx = m.getContext('2d');
  if (plan.kind === 'clips') {
    for (const L of [low, up]) if (L.visible && L.opacity > 0) { Blend.draw(mx, maskedSrc(L, src, 0), L === up ? L.blend : 'source-over', L.opacity); }
    mx.globalAlpha = 1;
  } else drawLayers(mx, src, 0, 0, true, [low, up]);
  const before = low.ctx.getImageData(0, 0, doc.w, doc.h);
  const vec = !!up.clip === !!low.clip ? VecLayer.join([low, up], !!low.clip) || undefined : undefined;
  const metaKeys = ['by', 'unsure', 'visible', 'opacity', 'blend', 'clip', 'mask', 'maskOn', 'locked', 'vec', 'fresh'];
  const metaOf = () => Object.fromEntries(metaKeys.map(k => [k, low[k]]));
  const mBefore = metaOf(), beforeList = doc.layers.slice(), gBefore = JSON.stringify(doc.groups || {}), editBefore = !!doc.maskEdit;
  low.ctx.save(); low.ctx.setTransform(1, 0, 0, 1, 0, 0); low.ctx.globalAlpha = 1; low.ctx.globalCompositeOperation = 'copy'; low.ctx.drawImage(m, 0, 0); low.ctx.restore(); if (vec) VecLayer.render(low, vec);
  Object.assign(low, { visible: true, opacity: 1, blend: plan.blend, clip: plan.clip, mask: null, maskOn: true, locked: false, vec, fresh: false, by: undefined, unsure: true });
  const afterImg = low.ctx.getImageData(0, 0, doc.w, doc.h), mAfter = metaOf();
  doc.layers.splice(i, 1); doc.active = i - 1; doc.maskEdit = false; Groups.prune();
  const afterList = doc.layers.slice(), gAfter = JSON.stringify(doc.groups || {});
  history.push({ label: '병합', bytes: before.data.length * 2,
    undo: () => { low.ctx.putImageData(before, 0, 0); Object.assign(low, mBefore); doc.layers = beforeList.slice(); doc.active = i; doc.groups = JSON.parse(gBefore); doc.maskEdit = editBefore; },
    redo: () => { low.ctx.putImageData(afterImg, 0, 0); Object.assign(low, mAfter); doc.layers = afterList.slice(); doc.active = i - 1; doc.groups = JSON.parse(gAfter); doc.maskEdit = false; } });
  refreshAll();
};
$('lyAdjust').onchange = e => {
  const type = e.target.value, name = { brightnessContrast: '밝기·대비', hueSaturation: '색조·채도', colorBalance: '색 균형' }[type];
  e.target.value = '';
  if (!name) return;
  if (doc.layers.length >= maxLayers()) return toast('레이어 한도 도달');
  snapshotLayerOp(name + ' 추가', () => {
    const L = newLayer(name);
    const p = Groups.place(); L.gid = p.gid;
    L.adjustment = type === 'brightnessContrast' ? { type, brightness:0, contrast:0, curve:1 } : { type, v: ADJUST_DEFAULT[type]() };

    let pos = p.at;
    while (doc.layers[pos]?.clip && (doc.layers[pos].gid ?? null) === L.gid) pos++;
    doc.layers.splice(pos, 0, L);
    doc.active = pos; Groups.sel = null;
  });
  refreshAll();
};
for (const [id, key, label] of [['lyBrightness','brightness','밝기'],['lyContrast','contrast','대비']]) {
  bindOpacitySlider($(id), () => activeLayer().adjustment, (adj, from, value) => {
    adj[key] = value;
    propEntry(adj, key, from, value, label);
    refreshAll();
  }, key, 0);
}

const adjustGroup = { hueSaturation: 0, colorBalance: 3 };
const adjustBase = a => a.type === 'hueSaturation' && a.v[24] ? 21 : adjustGroup[a.type];
function syncAdjustControls(adj) {
  const on = !!adj && Array.isArray(adj.v), hs = on && adj.type === 'hueSaturation', color = hs && !!adj.v[24];
  $('lyAdjustTable').hidden = !on;
  if (!on) return;
  $('lyAdjHueRange').hidden = !hs || color; $('lyAdjTone').hidden = hs;
  $('lyAdjHueRange').value = adjustGroup.hueSaturation; $('lyAdjTone').value = adjustGroup.colorBalance;
  $('lyAdjFlagText').textContent = hs ? '채색' : '밝기 유지'; $('lyAdjFlag').checked = !!adj.v[hs ? 24 : 9];
  const base = adjustBase(adj), names = hs ? ['색조', '채도', '명도'] : ['청록 ↔ 빨강', '자홍 ↔ 초록', '노랑 ↔ 파랑'];
  const lim = hs ? (color ? [[0, 360], [0, 100], [-100, 100]] : [[-180, 180], [-100, 100], [-100, 100]]) : Array(3).fill([-100, 100]);
  for (let i = 0; i < 3; i++) { $('lyAdjName' + i).textContent = names[i]; const el = $('lyAdj' + i); [el.min, el.max] = lim[i]; el.value = adj.v[base + i]; }
}
for (const id of ['lyAdjHueRange', 'lyAdjTone']) $(id).onchange = e => { adjustGroup[activeLayer().adjustment.type] = +e.target.value; refreshAll(); };
$('lyAdjFlag').onchange = e => {
  const a = activeLayer().adjustment, k = a.type === 'hueSaturation' ? 24 : 9, from = a.v[k];
  a.v[k] = +e.target.checked; propEntry(a.v, k, from, a.v[k], k === 24 ? '채색' : '밝기 유지'); refreshAll();
};
for (let i = 0; i < 3; i++) {

  let last = null;
  bindOpacitySlider($('lyAdj' + i), () => {
    const a = activeLayer().adjustment; if (!a?.v) return null;
    const k = adjustBase(a) + i;
    if (!last || last.v !== a.v || last.k !== k) last = { v: a.v, k, get value() { return this.v[this.k]; }, set value(x) { this.v[this.k] = x; } };
    return last;
  }, (o, from, value) => { o.value = value; propEntry(o.v, o.k, from, value, $('lyAdjName' + i).textContent); refreshAll(); }, 'value', 0);
}

$('lyOverlayOn').onchange = e => {
  const L = activeLayer();
  if (L.adjustment) { e.target.checked = false; return toast('픽셀 레이어를 선택하세요'); }
  const prev = L.overlay || null, next = e.target.checked ? (prev || { color: /^#[0-9a-f]{6}$/i.test(settings.color) ? settings.color.toLowerCase() : '#0000ff', opacity: 1 }) : null;
  if (prev === next) return;
  const set = v => { if (v) L.overlay = v; else delete L.overlay; };
  set(next);
  history.push({ label: next ? '색상 오버레이 켜기' : '색상 오버레이 끄기', undo: () => set(prev), redo: () => set(next) });
  refreshAll();
};
{
  let pend = null;
  $('lyOverlayColor').oninput = e => {
    const o = activeLayer().overlay; if (!o) return;
    if (pend && pend.o !== o) pend = null;
    pend ??= { o, from: o.color };
    o.color = e.target.value; requestRender();
  };
  $('lyOverlayColor').onchange = e => {
    const o = activeLayer().overlay; if (!o) { pend = null; return; }
    const from = pend && pend.o === o ? pend.from : o.color; pend = null;
    o.color = e.target.value;
    propEntry(o, 'color', from, o.color, '오버레이 색'); refreshAll();
  };
}
bindOpacitySlider($('lyOverlayAmt'), () => activeLayer().overlay, (o, from, value) => {
  o.opacity = value;
  propEntry(o, 'opacity', from, value, '오버레이 강도');
  refreshAll();
});

function nonPixel(L) { if (L && !L.isMask && Groups.on() && L === activeLayer()) return true; if (L && L.text && !L.isMask) toast('텍스트 레이어예요 — 래스터화한 뒤 편집하세요'); return !!(L && (L.adjustment || (L.text && !L.isMask))); }

function layerLocked(msg = '잠긴 레이어예요') { if (!activeLayer().locked && !groupOf(activeLayer())?.locked) return false; toast(msg); return true; }
function fullPixelOp(label, fn) {
  if (layerLocked()) return;
  if (nonPixel(activeLayer())) return activeLayer().text ? undefined : toast('픽셀 레이어를 선택하세요');
  liveBake(); const L = activeLayer(), r = { x: 0, y: 0, w: doc.w, h: doc.h };
  const before = L.ctx.getImageData(0, 0, doc.w, doc.h); fn(L); const a = L.ctx.getImageData(0, 0, doc.w, doc.h);
  history.push(pixelEntry(L, r, before, a, label)); refreshAll();
}
$('lyClear').onclick = () => fullPixelOp('지우기', L => { if (L.vec) L._vec = []; L.ctx.clearRect(0, 0, doc.w, doc.h); });
$('lyFill').onclick = () => fullPixelOp('채우기', L => { if (L.vec) L._vec = [...L.vec, { k: 'r', q: VecLayer.rect(), color: settings.color, ...inkO(L) }]; L.ctx.save(); L.ctx.globalAlpha = inkAlpha(L); L.ctx.globalCompositeOperation = L.alphaLock ? 'source-atop' : 'source-over'; L.ctx.fillStyle = settings.color; L.ctx.fillRect(0, 0, doc.w, doc.h); L.ctx.restore(); });
$('lyLock').onclick = () => { if (Groups.on()) return $('grLock').onclick(); liveBake(); const L = activeLayer(), f = !!L.locked; L.locked = !f; propEntry(L, 'locked', f, !f, f ? '레이어 잠금 해제' : '레이어 잠금'); refreshAll(); toast(f ? '레이어 잠금 해제됨' : '레이어 잠김'); };
$('lyClip').onclick = () => { const L = activeLayer(), f = !!L.clip; L.clip = !f; propEntry(L, 'clip', f, !f, '클리핑 마스크'); refreshAll(); };
$('lyAlpha').onclick = () => { liveBake(); const L = activeLayer(), f = L.alphaLock; L.alphaLock = !f; propEntry(L, 'alphaLock', f, !f, '알파 잠금'); buildLayerList(); };
function bindOpacitySlider(el, target, commit, key = 'opacity', fallback = 1) {

  let pending = null;
  function cancel() {
    if (!pending) return;
    pending.item[key] = pending.from;
    pending = null;
    el.value = target()?.[key] ?? fallback;
    requestRender();
  }
  el.addEventListener('pointercancel', cancel);
  el.oninput = () => {
    const item = target(), value = el.valueAsNumber;
    if (pending && pending.item !== item) return cancel();
    if (!item || !Number.isFinite(value)) return;
    pending ??= {item, from:item[key] ?? fallback};
    item[key] = value;
    requestRender();
  };
  el.onchange = () => {
    if (pending && pending.item !== target()) return cancel();
    const item = target(), value = el.valueAsNumber;
    if (!item || !Number.isFinite(value)) return cancel();
    const from = pending ? pending.from : (item[key] ?? fallback);
    pending = null;
    item[key] = from;
    if (from !== value) commit(item, from, value);
  };
}
bindOpacitySlider($('lyOpacity'), () => Groups.on() ? groupOf(activeLayer()) : activeLayer(), (layer, from, value) => {
  if (Groups.on()) return Groups.set('opacity', value, '그룹 불투명도');
  layer.opacity = value;
  propEntry(layer, 'opacity', from, value, '불투명도');
  buildLayerList();
  requestRender();
});
bindOpacitySlider($('lyDens'), () => activeLayer().mask, (m, from, v) => { m._dens = v; propEntry(m, '_dens', from, v, '마스크 밀도'); refreshAll(); }, '_dens');
$('lyBlend').onchange = e => { if (Groups.on()) return Groups.set('blend', e.target.value, '그룹 혼합 모드'); const L = activeLayer(), f = L.blend; L.blend = e.target.value; propEntry(L, 'blend', f, L.blend, '혼합 모드'); refreshAll(); };
$('bgColor').oninput = e => { doc.bg = e.target.value; requestRender(); scheduleAutosave(); };
$('bgVisible').onchange = e => { doc.bgVisible = e.target.checked; requestRender(); scheduleAutosave(); };

$('paperSel').innerHTML = PAPERS.map(([id, n]) => `<option value="${id}">${n}</option>`).join('');
function syncPaperUI() {
  const p = doc.paper || {}; $('paperSel').value = p.id || '';
  $('paperStr').value = p.strength ?? 0.35; $('paperStrVal').textContent = Math.round((p.strength ?? 0.35) * 100) + '%';
  $('paperScale').value = p.scale ?? 1; $('paperScaleVal').textContent = (p.scale ?? 1).toFixed(2) + '×';
}
function setPaper(patch) { doc.paper = { id: '', strength: 0.35, scale: 1, ...(doc.paper || {}), ...patch }; if (!doc.paper.id) doc.paper = null; syncPaperUI(); requestRender(); scheduleAutosave(); }
$('paperSel').onchange = e => setPaper({ id: e.target.value });
$('paperStr').oninput = e => setPaper({ strength: parseFloat(e.target.value) });
$('paperScale').oninput = e => setPaper({ scale: parseFloat(e.target.value) });

// Store material controls together, independent of brush-specific water load.
(() => {
  const host = $('wcMedium'), rows = [];
  const medium = settings.wcMedium = {...WC_MEDIUM_DEFAULTS,...settings.wcMedium};
  delete medium.absorb;
  for (const [key,name] of Object.entries({
    transparency:'물감 투명도', drying:'건조 속도', viscosity:'물감 점도', sediment:'안료 침전', backrun:'백런 강도'
  })) {
    const label = document.createElement('label'), input = document.createElement('input');
    const out = document.createElement('span');
    Object.assign(input,{type:'range',min:0,max:100,step:1,value:Number.isFinite(medium[key]) ? medium[key] : WC_MEDIUM_DEFAULTS[key]});
    input.setAttribute('aria-label',name);
    input.oninput = () => {
      medium[key] = +input.value;
      out.textContent = input.value + '%' + (key === 'drying' ? ' · 약 ' + wcMediumParams(medium).seconds.toFixed(1) + '초' : '');
    };
    input.onchange = saveSettings;
    input.oninput();
    label.append(name+' ',out,input);
    label.className='paint-range';
    out.id='wcMaterial'+key+'Val';
    (key === 'drying' ? $('wcPaper') : host).append(label);
    rows.push([key,input]);
  }
  $('wcMediumReset').onclick = () => {
    for (const [key,input] of rows) { input.value=WC_MEDIUM_DEFAULTS[key]; input.oninput(); }
    saveSettings();
  };
})();

const wcGravityVector = (() => {
  const mode = $('wcMode'), power = $('wcPower'), degrees = $('wcDegrees'), dial = $('wcDial');
  const rad = Math.PI / 180, notice = $('wcNotice');
  let sample = null, zero = [0, 0], epoch = 0, timer;
  function direction() {
    if (mode.value === 'manual') return [+degrees.value, 1];
    if (mode.value !== 'tilt' || !sample) return [0, 0];
    const x = sample[0] - zero[0], y = sample[1] - zero[1];
    const rotation = screen.orientation?.angle ?? window.orientation ?? 0;
    return [Math.atan2(y, x) / rad - rotation, Math.min(1, Math.max(0, (Math.hypot(x,y) - .03) / .97))];
  }
  function display() {
    const [angle, amount] = direction(), a = (Math.round(angle) % 360 + 360) % 360;
    $('wcPowerVal').textContent = power.value + '%';
    $('wcArrow').style.transform = 'rotate(' + a + 'deg)';
    $('wcArrow').style.opacity = amount ? '1' : '0';
    $('wcReadout').textContent = amount ? a + '°' : sample ? '수평' : '감지 중…';
  }
  function point(e) {
    const b = dial.getBoundingClientRect(), x = e.clientX - b.left - b.width/2, y = e.clientY - b.top - b.height/2;
    if (Math.hypot(x,y) < 4) return;
    degrees.value = (360 + Math.round(Math.atan2(y,x)/rad)) % 360;
    display();
  }
  dial.onpointerdown = e => { dial.setPointerCapture(e.pointerId); point(e); };
  dial.onpointermove = e => { if (dial.hasPointerCapture(e.pointerId)) point(e); };
  degrees.oninput = power.oninput = display;
  $('wcZero').onclick = () => { if (sample) { zero = sample; display(); } };
  $('wcReset').onclick = () => { zero = [0,0]; display(); };
  function sense({beta, gamma}) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    clearTimeout(timer);
    const g = [Math.cos(beta*rad) * Math.sin(gamma*rad), Math.sin(beta*rad)];
    sample = sample ? g.map((v,i) => sample[i]*.75 + v*.25) : g;
    display();
  }
  function update() {
    const tilt = mode.value === 'tilt';
    $('wcGravity').hidden = mode.value === 'off';
    $('wcSensor').hidden = !tilt;
    $('wcAngleRow').hidden = degrees.hidden = dial.disabled = tilt;
    display();
  }
  mode.onchange = async () => {
    const id = ++epoch;
    window.removeEventListener('deviceorientation', sense);
    clearTimeout(timer); sample = null; notice.textContent = ''; update();
    if (mode.value !== 'tilt') return;
    function fallback() {
      if (id !== epoch) return;
      window.removeEventListener('deviceorientation', sense);
      mode.value = 'off'; update();
      notice.textContent = '기울기를 읽지 못해 자연 번짐으로 돌아왔어요. HTTPS와 동작 센서 권한을 확인하세요.';
    }
    try {
      const api = window.DeviceOrientationEvent;
      if (!api || (api.requestPermission && await api.requestPermission() !== 'granted')) return fallback();
      if (id !== epoch) return;
      window.addEventListener('deviceorientation', sense);
      timer = setTimeout(fallback, 5000);
    } catch { fallback(); }
  };
  update();
  return () => {
    const [a, amount] = direction(), gain = amount * power.value / 100;
    if (!gain) return [0,0];
    // Inverse view rotation/reflection, independent of zoom and translation.
    const m = viewM.inverse(), x = Math.cos(a*rad), y = Math.sin(a*rad);
    const dx = m.a*x + m.c*y, dy = m.b*x + m.d*y, n = Math.hypot(dx,dy);
    return n ? [gain*dx/n, gain*dy/n] : [0,0];
  };
})();

// Moisture belongs to the current layer and editing session, never to a brush preset.
function changeMoisture(oil, dry) {
  if (stroke) return toast('획을 먼저 마쳐 주세요.');
  const L = activeLayer();
  if (!L?.canvas || L.adjustment || L.text || paintTarget() !== L) return toast('편집 가능한 레이어를 선택해 주세요.');
  if (layerLocked()) return;
  const label = (oil ? '유화' : '수채화') + (dry ? ' 말리기' : ' 다시 적시기');
  try {
    if (liveBake() === false) return toast('먼저 수채화 획을 마쳐 주세요.');
    let undo, redo;
    if (oil) {
      const was = !!L.oilDry, clock = L.oilClock;
      if (dry ? was : !was && !clock) return toast(dry ? '이미 마른 상태예요.' : '이미 젖은 상태예요.');
      undo = () => { L.oilDry = was; L.oilClock=clock; };
      redo = () => { L.oilDry = dry; L.oilClock=null; };
    } else {
      const wet = LiveWC.waterOf(L), saved = LiveWC.driedOf(L);
      if (dry ? !wet : !saved) return toast(dry ? '젖은 수채 물감이 없어요.' : '복원할 수분 정보가 없어요.');
      const combined = LiveWC.combineWater(saved, wet);
      const set = (w, d) => {
        LiveWC.setWater(L, w);
        LiveWC.setDried(L, d);
      };
      undo = () => set(wet, saved);
      redo = () => dry ? set(null, combined) : set(combined, null);
    }
    redo();
    history.push({ label, undo, redo });
    closePanels();
    toast('현재 레이어 · ' + label + ' 완료');
  } catch (err) { toast(label + ' 실패 · ' + err.message); }
}
$('acDryWater').onclick = () => changeMoisture(false, true);
$('acWetWater').onclick = () => changeMoisture(false, false);
$('acDryOil').onclick = () => changeMoisture(true, true);
$('acWetOil').onclick = () => changeMoisture(true, false);

const oilSet = b => ({ fiber: true, ...b.oil0, ...((settings.oilSet || {})[b.id]) });
const setOil = (k, v) => { const b = brushById(settings.tools.live.brushId); if (!b.oil) return; settings.oilSet = { ...settings.oilSet, [b.id]: { ...oilSet(b), [k]: v } }; saveSettings(); };
function showOilState(layer) {
  const wet = Oil.wetness(layer);
  $('oilState').textContent = wet === 0 ? '마름 · 혼합 꺼짐' : layer.oilClock ? '건조 중 · 혼합 가능량 '+Math.ceil(wet*100)+'%' : '젖음';
}
const oilInputs = new Map();
for (const [key,name] of Object.entries({
  transparency:'물감 투명도', thickness:'물감 두께', viscosity:'점도', load:'물감 적재량', consumption:'물감 소모율',
  pickup:'안료 흡착력', bristles:'붓결 강도', tooth:'캔버스 요철', gloss:'광택', drying:'자동 건조 속도'
})) {
  const label=document.createElement('label'), input=document.createElement('input'), out=document.createElement('span');
  Object.assign(input,{type:'range',min:0,max:100,step:1});
  input.setAttribute('aria-label',name);
  input.oninput=()=>{
    const v=+input.value;
    out.textContent=key==='drying' ? v ? v+'% · 약 '+Oil.drySeconds(v)+'초' : '꺼짐' : v+'%';
  };
  input.onchange=()=> {
    const b=brushById(settings.tools.live.brushId);
    setOil('medium',{...Oil.medium(oilSet(b).medium),[key]:+input.value});
  };
  label.append(name+' ',out,input);
  label.className='paint-range';
  out.id='oilMaterial'+key+'Val';
  const group=key==='drying' ? 'oilDrying' : ['bristles','tooth','gloss'].includes(key) ? 'oilSurface' : 'oilMedium';
  $(group).append(label);
  oilInputs.set(key,input);
}
$('oilMediumReset').onclick=()=>{ setOil('medium',Oil.medium(brushById(settings.tools.live.brushId).oil0?.medium)); syncLiveOptions(); };
$('bsOil').addEventListener('toggle',()=>{
  const host=$('bsOil');
  clearInterval(host.oilTimer);
  if (host.open) host.oilTimer=setInterval(()=>{
    if (host.getClientRects().length && doc && activeLayer()) showOilState(activeLayer());
  },500);
});
$('optOilFiber').onchange = e => { setOil('fiber', e.target.value === '1'); syncLiveOptions(); };
function syncLiveOptions() {
  const lb = brushById(settings.tools.live.brushId), os = oilSet(lb);
  if (lb.oil) {
    const m = Oil.medium(os.medium);
    for (const [key,input] of oilInputs) {
      input.value=m[key];
      input.closest('label').hidden=input.disabled=key==='tooth' && !os.fiber;
      input.oninput();
    }
  }
  $('optOilFiber').value = os.fiber ? '1' : '0'; $('optOilFiber').disabled = !lb.oil;
  const mix = Math.round((settings.oilMix ?? 0.5) * 100);
  $('optOilMix').value = mix;
  $('optOilMixVal').textContent = mix + '%';
}
$('optOilMix').oninput = e => {
  settings.oilMix = Number(e.target.value) / 100; if (tool === 'live') rememberBrush(); syncSliders();
  syncLiveOptions();
  saveSettings();
};
function syncHold() { const s = settings.holdSec ?? .5; $('optHold').value = s; $('optHoldVal').textContent = s.toFixed(1) + '초'; $('optHoldPick').checked = holdOn(); $('optHoldRow').classList.toggle('hidden', !holdOn()); $('optTapUndo').checked = settings.tapUndo !== false; $('optQuickFmt').value = settings.quickFmt || 'jpg'; }
$('optHoldPick').onchange = e => { settings.holdPick = e.target.checked; saveSettings(); syncHold(); };
$('optHold').oninput = e => { settings.holdSec = Math.round(e.target.value * 10) / 10; saveSettings(); syncHold(); };
$('optTapUndo').onchange = e => { settings.tapUndo = e.target.checked; saveSettings(); };
$('optQuickFmt').onchange = e => { settings.quickFmt = e.target.value; saveSettings(); };
Look.init(settings, saveSettings, () => requestRender());
function syncOptions() { syncLiveOptions(); syncHold(); $('optFinger').value = settings.fingerDraw ? settings.fingerTool || 'draw' : 'none'; $('optFingerHold').value = settings.fingerHold || 'none'; $('optQuickShape').checked = settings.quickShape; $('optCurve').value = settings.curve; $('optAtelierSens').querySelector('option[value="c"]').hidden = !settings.atelierPts; $('optAtelierSens').value = settings.atelierSens == null ? 'd' : String(settings.atelierSens); $('optSym').value = settings.symmetry || 'off'; syncGridUI(); $('optPalm').value = settings.palmSize; $('optPalmVal').textContent = settings.palmSize + 'px'; $('optShowInput').checked = !!settings.showInput; const obp = $('optBrushPreview'); if (obp) obp.value = settings.brushPreview | 0; }
$('optPalm').oninput = e => { settings.palmSize = parseFloat(e.target.value); $('optPalmVal').textContent = settings.palmSize + 'px'; saveSettings(); };
$('optShowInput').onchange = e => { settings.showInput = e.target.checked; saveSettings(); requestRender(); };
{ const obp = $('optBrushPreview'); if (obp) obp.onchange = e => { settings.brushPreview = +e.target.value; saveSettings(); requestRender(); }; }

const PERSP = { p1: 1, p2: 2, p3: 3 };

const VP_COLORS = ['#2680eb', '#e68619', '#2d9d78'];
const gridColors = g => PERSP[g.kind] > 1 ? VP_COLORS.slice(0, PERSP[g.kind]).map((c, i) => (g.vp && g.vp[i]) || c) : [g.color];
function gridOf() {
  const g = Object.assign({ kind: 'off', color: '#8e8e8e', alpha: 0.4, snap: true }, settings.grid || {}), W = doc ? doc.w : 2048, p = !!PERSP[g.kind];
  g.min = Math.max(1, W * (p ? 0.022857 : 1 / 210)); g.max = 0.47619 * W; g.gap = p ? (g.psize ?? 0.43952) * W : g.size ?? W / 21; return g;
}

const vanishPoints = (n, d) => { const c = [d.w / 2, d.h / 2], s = d.persp && d.persp[n]; return s ? s.map(p => ({ ...p })) : (n === 1 ? [[0, 0]] : [[-0.75, 0], [0.75, 0], [0, 0.75]].slice(0, n)).map(([x, y]) => ({ x: c[0] + x * d.w, y: c[1] + y * d.h })); };

function vanishAngles(vp, base, gap, W, H) {
  const h = 0.47619 * W - (gap - Math.max(1, 0.022857 * W)); if (!(h > 0)) return [];
  const n0 = Math.ceil(Math.PI / 2 / Math.atan2(h, Math.hypot(W, H) / 2)), b = Math.min(Math.atan2(h, Math.hypot(vp.x - W / 2, vp.y - H / 2)), Math.PI / 2 / n0), n = Math.floor(Math.PI / b), out = [];
  for (let i = -n; i < n; i++) out.push(base + i * Math.PI / n); return out;
}
function syncGridUI() { const g = gridOf(); $('optGrid').value = g.kind; const s = $('optGridSize'); s.min = g.min; s.max = g.max; s.step = 'any'; s.value = g.gap; const p = !!PERSP[g.kind]; $('optGridName').textContent = p ? '격자 밀도' : '격자 간격'; $('optGridVal').textContent = p ? Math.round(100 * (g.gap - g.min) / (g.max - g.min)) + '%' : Math.round(g.gap * 10) / 10 + 'px'; { const C = gridColors(g); ['optGridColor', 'optGridColor2', 'optGridColor3'].forEach((id, i) => { $(id).hidden = i >= C.length; if (C[i]) $(id).value = C[i]; }); } $('optGridAlpha').value = g.alpha; $('optAxisRow').hidden = !p; $('optAxisSnap').checked = !!g.snap; $('optSnapRot').value = settings.snapRot ?? 45; $('optSnapGuide').checked = settings.snapGuide !== false; }
const setGrid = (k, v) => { settings.grid = { ...(settings.grid || {}), [k]: v }; saveSettings(); syncGridUI(); requestRender(); };
$('optGrid').onchange = e => setGrid('kind', e.target.value);
$('optGridSize').oninput = e => PERSP[gridOf().kind] ? setGrid('psize', +e.target.value / doc.w) : setGrid('size', +e.target.value);
['optGridColor', 'optGridColor2', 'optGridColor3'].forEach((id, i) => { $(id).oninput = e => { const g = gridOf(); if (!(PERSP[g.kind] > 1)) return setGrid('color', e.target.value); const v = [...(g.vp || [])]; v[i] = e.target.value; setGrid('vp', v); }; });
$('optAxisSnap').onchange = e => setGrid('snap', e.target.checked);
$('optGridAlpha').oninput = e => setGrid('alpha', +e.target.value);
$('optSnapRot').onchange = e => { settings.snapRot = +e.target.value; saveSettings(); };
$('optSnapGuide').onchange = e => { settings.snapGuide = e.target.checked; saveSettings(); };
overlayFns.push((ctx, scale) => {
  const g = gridOf(); if (g.kind === 'off' || !doc) return; if (+$('optGridSize').max !== g.max) syncGridUI();
  const s = Math.max(2, g.gap), W = doc.w, H = doc.h;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.globalAlpha = g.alpha; ctx.strokeStyle = g.color; ctx.lineWidth = 1 / scale; ctx.beginPath();
  if (PERSP[g.kind]) {
    const P = vanishPoints(PERSP[g.kind], doc), k = 2 * (Math.hypot(W, H) + Math.max(...P.map(p => Math.hypot(p.x - W / 2, p.y - H / 2)))), hz = P[1] ? Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x) : 0;
    const C = gridColors(g); P.forEach((p, i) => { ctx.beginPath(); ctx.strokeStyle = C[i]; for (const t of vanishAngles(p, i === 2 ? hz - Math.PI / 2 : i || !P[1] ? hz : hz + Math.PI, g.gap, W, H)) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(t) * k, p.y + Math.sin(t) * k); } ctx.stroke(); }); ctx.beginPath();
  } else if (g.kind === 'square') {
    for (let x = W / 2 % s; x < W; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = H / 2 % s; y < H; y += s) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  } else {
    const t = Math.tan(Math.PI / 6);
    for (let x = s; x < W; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    const step = 2 * s * t, span = W * t;
    for (let c = -span; c < H + span; c += step) { ctx.moveTo(0, c); ctx.lineTo(W, c + W * t); ctx.moveTo(0, c); ctx.lineTo(W, c - W * t); }
  }
  ctx.stroke(); ctx.restore();
});
$('optSym').onchange = e => { settings.symmetry = e.target.value; saveSettings(); requestRender(); toast(e.target.value === 'off' ? '대칭 끔' : '대칭 그리기 켬'); };
overlayFns.push((ctx, scale) => {
  const m = settings.symmetry; if (!m || m === 'off') return;
  const { x: cx, y: cy } = symCenter();
  ctx.save(); ctx.lineWidth = 1.5 / scale; ctx.strokeStyle = 'rgba(47,140,255,.8)'; ctx.setLineDash([8 / scale, 6 / scale]); ctx.beginPath();

  const spec = SYM_MODES[m]; if (spec) { const [type, n] = spec, th = symAngle(m), k = Math.hypot(doc.w, doc.h) * 2;
    for (let i = 0; i < n; i++) { const t = th + i * (type ? 2 : 1) * Math.PI / n, ux = Math.cos(t) * k, uy = Math.sin(t) * k; ctx.moveTo(type ? cx : cx - ux, type ? cy : cy - uy); ctx.lineTo(cx + ux, cy + uy); } }
  ctx.stroke(); ctx.restore();
});
$('optFinger').onchange = e => { const v = e.target.value; settings.fingerDraw = v !== 'none'; if (v !== 'none') settings.fingerTool = v; altReady(altTool(v)); saveSettings(); };
$('optFingerHold').onchange = e => { settings.fingerHold = e.target.value; held = null; altReady(altTool(settings.fingerHold)); saveSettings(); };
$('optQuickShape').onchange = e => { settings.quickShape = e.target.checked; saveSettings(); };
$('optCurve').oninput = e => { settings.curve = parseFloat(e.target.value); saveSettings(); };
$('optAtelierSens').onchange = e => { const v = e.target.value; settings.atelierSens = v === 'd' ? null : v === 'c' ? 'c' : +v; saveSettings(); };
$('acFit').onclick = () => { closePanels(); fitView(); };
$('acFlipH').onclick = () => { flipped = !flipped; closePanels(); fitView(); };
$('acSave').onclick = async () => {
  closePanels(); const r = await saveDoc();
  if (r.ok) toast('저장됨');
  else if (r.reason === 'busy') toast('그리는 중이라 저장을 잠시 미뤘어요');
  else if (r.reason === 'error' && !r.shown) toast('저장 실패 — 잠시 뒤 다시 시도해요');
};
$('acImport').onclick = () => $('fileImport').click();

async function decodeImage(f) {
  try { const b = await createImageBitmap(f); return { img: b, width: b.width, height: b.height }; } catch {           }
  if (!f.type && /\.svg$/i.test(f.name || '')) f = new File([f], f.name, { type: 'image/svg+xml' });
  const url = URL.createObjectURL(f), img = new Image();
  try { await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('이 이미지는 읽을 수 없어요')); img.src = url; }); } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
  return { img, width: img.naturalWidth || 1024, height: img.naturalHeight || 1024 };
}
$('fileImport').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await placeImage(f); } catch (err) { console.error(err); toast('가져오기 실패: ' + (err && err.message || err)); }
};
async function placeImage(f) {
  if (doc.layers.length >= maxLayers()) return toast('레이어 한도 도달');
  const bmp = await decodeImage(f);
  const s = Math.min(1, doc.w / bmp.width, doc.h / bmp.height);
  snapshotLayerOp('사진 가져오기', () => {
    const L = newLayer(f.name.replace(/\.[^.]+$/, '')); const p = Groups.place(); L.gid = p.gid; L.clip = p.clip; L.ctx.drawImage(bmp.img, (doc.w - bmp.width * s) / 2, (doc.h - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    doc.layers.splice(p.at, 0, L); doc.active = p.at; Groups.sel = null;
  });
  closePanels(); refreshAll();
}
function composite(scale = 1, srcOf = L => L.canvas) {
  const c = mk(Math.round(doc.w * scale), Math.round(doc.h * scale)), x = c.getContext('2d');
  x.scale(scale, scale);
  if (doc.bgVisible) { x.fillStyle = doc.bg; x.fillRect(0, 0, doc.w, doc.h); }
  drawLayers(x, srcOf);
  return c;
}
const toBlob = c => new Promise(r => c.toBlob(r, 'image/png'));

function exportSrcOf() {
  const extra = new Map();
  if (typeof LiveWC !== 'undefined' && LiveWC.layer) {
    if (typeof LiveWC.peek !== 'function') throw new Error('마르지 않은 물감을 읽을 수 없어요 (앱 파일 버전이 섞임 — 새로고침하거나 물감이 마른 뒤 다시 시도)');
    const L = LiveWC.layer, res = LiveWC.peek((l, r) => l.ctx.getImageData(r.x, r.y, r.w, r.h), L.alphaLock);
    if (res) { const c = mk(doc.w, doc.h), x = c.getContext('2d'); x.drawImage(L.canvas, 0, 0); x.putImageData(res.after, res.rect.x, res.rect.y); extra.set(L, c); }
  }
  for (const f of floatState ? floatState.parts || (floatState.layer ? [{ L: floatState.layer, canvas: floatState.canvas }] : []) : []) {
    const L = f.L, m = floatState.m, c = mk(doc.w, doc.h), x = c.getContext('2d');
    x.drawImage(extra.get(L) || L.canvas, 0, 0);
    if (floatState.quad) drawFloatTo(x, true, f.canvas);
    else { x.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); x.drawImage(f.canvas, 0, 0); }
    extra.set(L, c);
  }
  return L => extra.get(L) || L.canvas;
}

const exportName = n => String(n == null ? '' : n).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || '그림';

const exportFileName = () => { const el = typeof $ === 'function' ? $('exportFile') : null, v = el && typeof el.value === 'string' ? el.value.trim() : ''; return v || (doc && doc.name); };
let exporting = false, toDevice = false;
$('acExport').onclick = async () => {
  closePanels();
  if (exporting) return toast('내보내는 중이에요');
  exporting = true;
  try {
    const name = exportName(exportFileName());
    const srcOf = exportSrcOf();
    let blob = null;
    try { blob = await toBlob(composite(1, srcOf)); } catch (err) { console.error(err); }

    if (!blob) { toast('내보내기 실패 — PNG 를 만들지 못했어요 (그림이 너무 크거나 메모리 부족)'); return; }
    const file = new File([blob], `${name}.png`, { type: 'image/png' });
    if (!toDevice && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; console.error(err); if (err && err.name === 'NotAllowedError') return await shareOrDownload(blob, file.name, name); }
    }
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (err) { console.error(err); toast('내보내기 실패: ' + (err && err.message || err)); }
  finally { exporting = false; }
};

function psdSpec(srcOf) {
  const W = doc.w, H = doc.h, skipped = [], layers = [];
  for (const L of doc.layers) {
    if (L.adjustment) { skipped.push(L.name); continue; }
    const src = srcOf(L), c = mk(W, H), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0);
    const ov = overlayOf(L);
    if (ov) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = ov.t; x.fillStyle = ov.color; x.fillRect(0, 0, W, H); }
    const mask = L.mask ? maskEff(L.mask).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H) : null;
    layers.push({ name: L.name, data: x.getImageData(0, 0, W, H), opacity: L.opacity, blend: L.blend, visible: L.visible, clip: !!L.clip,
      alphaLock: !!L.alphaLock, mask, maskOn: L.maskOn !== false, gid: L.gid || null });
  }
  const comp = composite(1, srcOf).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H);
  return { spec: { w: W, h: H, bg: doc.bg, bgVisible: doc.bgVisible, layers, groups: doc.groups || {}, composite: comp }, skipped };
}
function askSave(name, size) {
  return new Promise(res => {
    const el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, box = el('div', { id: 'saveReady' }), end = v => { box.remove(); res(v); };
    box.append(el('div', {}, el('h3', { textContent: '파일이 준비됐어요' }), el('p', { className: 'hint', textContent: `${name} · ${(size / 1e6).toFixed(1)} MB` }),
      el('div', { className: 'row-btns' }, el('button', { textContent: '취소', onclick: () => end(false) }), el('button', { textContent: '파일에 저장 · 공유', className: 'primary', onclick: () => end(true) }))));
    document.body.append(box);
  });
}

async function shareOrDownload(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  if (!toDevice && navigator.canShare && navigator.canShare({ files: [file] })) {

    for (let i = 0; i < 2; i++) {
      if (i || (navigator.userActivation && !navigator.userActivation.isActive)) if (!await askSave(filename, blob.size)) return;
      try { await navigator.share({ files: [file], title }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; console.error(err); if (!err || err.name !== 'NotAllowedError') break; }
    }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

$('acToDevice').onclick = async () => {
  if (exporting) return toast('내보내는 중이에요');
  const k = $('devFmt').value; toDevice = true;
  try { await $({ png: 'acExport', jpg: 'acExportJpg', pdf: 'acExportPdf', psd: 'acExportPsd' }[k]).onclick(); } finally { toDevice = false; }
};

function flatCanvas(srcOf) {
  const c = composite(1, srcOf), f = mk(c.width, c.height), x = f.getContext('2d');
  x.fillStyle = doc.bgVisible ? doc.bg : '#ffffff'; x.fillRect(0, 0, f.width, f.height); x.drawImage(c, 0, 0);
  return f;
}
$('acExportJpg').onclick = async () => {
  closePanels();
  if (exporting) return toast('내보내는 중이에요');
  exporting = true;
  try {
    const name = exportName(exportFileName()), blob = await Jpg.blob(flatCanvas(exportSrcOf()), $('jpgQuality').value);
    await shareOrDownload(blob, `${name}.jpg`, name);
  } catch (err) { console.error(err); toast('JPG 내보내기 실패: ' + (err && err.message || err)); }
  finally { exporting = false; }
};

async function zlib(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }
async function pdfBlob(canvas, withAlpha) {
  const W = canvas.width, H = canvas.height, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const rgb = new Uint8Array(W * H * 3), a = withAlpha ? new Uint8Array(W * H) : null;
  for (let i = 0, j = 0; i < W * H; i++, j += 4) { rgb[i * 3] = d[j]; rgb[i * 3 + 1] = d[j + 1]; rgb[i * 3 + 2] = d[j + 2]; if (a) a[i] = d[j + 3]; }
  const img = await zlib(rgb), sm = a ? await zlib(a) : null, enc = new TextEncoder();
  const parts = [], offs = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, head, stream) => { offs[n] = len; put(`${n} 0 obj\n${head}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
  const content = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.length}${sm ? ' /SMask 6 0 R' : ''} >>`, img);
  obj(5, `<< /Length ${content.length} >>`, content);
  if (sm) obj(6, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${sm.length} >>`, sm);
  const n = sm ? 7 : 6, xref = len;
  put(`xref\n0 ${n}\n0000000000 65535 f \n`); for (let i = 1; i < n; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
$('acExportPdf').onclick = async () => {
  closePanels();
  if (exporting) return toast('내보내는 중이에요');
  exporting = true;
  try {
    if (typeof CompressionStream === 'undefined') return toast('이 브라우저는 PDF 압축을 지원하지 않아요');
    const name = exportName(exportFileName()), srcOf = exportSrcOf();
    const c = doc.bgVisible ? flatCanvas(srcOf) : composite(1, srcOf);
    await shareOrDownload(await pdfBlob(c, !doc.bgVisible), `${name}.pdf`, name);
  } catch (err) { console.error(err); toast('PDF 내보내기 실패: ' + (err && err.message || err)); }
  finally { exporting = false; }
};
$('acExportPsd').onclick = async () => {
  closePanels();
  if (exporting) return toast('내보내는 중이에요');
  exporting = true;
  try {
    const name = exportName(exportFileName()), srcOf = exportSrcOf();
    const { spec, skipped } = psdSpec(srcOf);
    const blob = PSD.write(spec);
    if (skipped.length) toast(`조정 레이어 ${skipped.length}개는 PSD 레이어로 넣지 않았어요 (합성 이미지에는 반영)`);
    await shareOrDownload(blob, `${name}.psd`, name);
  } catch (err) { console.error(err); toast('PSD 내보내기 실패: ' + (err && err.message || err)); }
  finally { exporting = false; }
};

let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open('palette-studio', 5);
    r.onupgradeneeded = () => {
      if (r.result.objectStoreNames.contains(OldName.store)) r.result.deleteObjectStore(OldName.store);
      for (const n of ['docs', 'templates', 'brushes', 'palettes', 'atelier']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' });
    };
    // The browser can close the connection (iPad in the background, a newer app in another tab). The next use opens it again.
    r.onsuccess = () => { const d = r.result; d.onclose = () => { dbP = null; }; d.onversionchange = () => { d.close(); dbP = null; }; res(d); };
    r.onerror = () => { dbP = null; rej(r.error || new Error('저장소(IndexedDB)를 열지 못했어요')); };
    r.onblocked = () => { console.warn('IndexedDB 열기 대기 중 (다른 탭이 옛 버전을 쓰는 중)'); toast('다른 탭에 열린 이 앱을 닫아 주세요 — 닫으면 이어서 열려요'); };
  });
  return dbP;
}

const idbErr = (what, e, rq) => { const x = e || (rq && rq.error); const err = new Error(`${what}: ${x ? (x.name + ' ' + (x.message || '')) : '이유 없음 (저장 공간 부족·사파리 제한일 수 있음)'}`); err.cause = x; return err; };

const isPlain = v => v && typeof v === 'object' && (v.constructor === Object || Object.getPrototypeOf(v) === null);
async function packBlobs(v) {
  if (v instanceof Blob) return { __blob: 1, type: v.type, buf: await v.arrayBuffer() };
  if (Array.isArray(v)) { const a = []; for (const x of v) a.push(await packBlobs(x)); return a; }
  if (isPlain(v)) { const o = {}; for (const k of Object.keys(v)) o[k] = await packBlobs(v[k]); return o; }
  return v;
}
function unpackBlobs(v) {
  if (isPlain(v) && v.__blob === 1 && v.buf instanceof ArrayBuffer) return new Blob([v.buf], { type: v.type || '' });
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = unpackBlobs(v[i]); return v; }
  if (isPlain(v)) { for (const k of Object.keys(v)) v[k] = unpackBlobs(v[k]); return v; }
  return v;
}
const dbGone = e => { const x = e && e.cause || e; return !!x && (x.name === 'InvalidStateError' || x.name !== 'QuotaExceededError' && /connection|closing/i.test(x.message || '')); };
async function onDb(job) {
  try { return await job(await db()); }
  catch (e) { if (!dbGone(e)) throw e; dbP = null; return job(await db()); }
}
async function idbS(store, mode, fn) {

  let ops = null;
  if (mode === 'readwrite') {
    ops = [];
    fn({ put: (v, k) => { ops.push(['put', v, k]); }, add: (v, k) => { ops.push(['add', v, k]); },
      delete: k => { ops.push(['delete', k]); }, clear: () => { ops.push(['clear']); } });
    for (const o of ops) if (o[0] === 'put' || o[0] === 'add') o[1] = await packBlobs(o[1]);
  }
  return onDb(d => new Promise((res, rej) => {
    const tx = d.transaction(store, mode), st = tx.objectStore(store);
    let rq = null;
    if (ops) for (const [op, v, k] of ops) rq = op === 'put' ? (k !== undefined ? st.put(v, k) : st.put(v)) : op === 'add' ? st.add(v) : op === 'delete' ? st.delete(v) : st.clear();
    else rq = fn(st);
    tx.oncomplete = () => res(rq ? unpackBlobs(rq.result) : undefined);
    tx.onerror = () => rej(idbErr(`저장소 '${store}' 쓰기 실패`, tx.error, rq));
    tx.onabort = () => rej(idbErr(`저장소 '${store}' 중단`, tx.error, rq));
  }));
}
const idb = (mode, fn) => idbS('docs', mode, fn);

async function idbList(store) {
  return onDb(d => new Promise((res, rej) => {
    const out = [], tx = d.transaction(store, 'readonly'), q = tx.objectStore(store).openCursor();
    q.onsuccess = () => {
      const c = q.result; if (!c) return;
      const { layers, ...meta } = c.value;
      out.push(unpackBlobs(meta)); c.continue();
    };
    tx.oncomplete = () => res(out);
    tx.onerror = () => rej(idbErr(`저장소 '${store}' 목록 읽기 실패`, tx.error, q));
    tx.onabort = () => rej(idbErr(`저장소 '${store}' 목록 중단`, tx.error, q));
  }));
}

let saving = null, dirty = false, autosaveT = null, editSeq = 0, editAt = 0, retryT = null, retryN = 0, loadingDoc = false, opening = false;
function scheduleAutosave() { dirty = true; editSeq++; editAt = performance.now(); clearTimeout(autosaveT); autosaveT = setTimeout(autosave, 4000); }
// Saving sets wet paint, and a slow wash spreads for up to 6 s. Let it dry first, but not for ever.
function autosave() {
  if (typeof LiveWC !== 'undefined' && LiveWC.layer && LiveWC.wet && performance.now() - editAt < 10000) { clearTimeout(autosaveT); autosaveT = setTimeout(autosave, 250); return; }
  return saveDoc();
}
// Liquify writes to the layer only when it closes. Until then its result is what gets saved.
const savedCanvas = L => (typeof Liquify !== 'undefined' && Liquify.result(L)) || L.canvas;
const layerMeta = L => ({ ...(L.mask ? { maskShow: maskShows(L.mask), ...(maskDens(L.mask) < 1 ? { maskDens: maskDens(L.mask) } : {}), maskLinked: L.maskLinked !== false } : {}), ...(L.text ? { text: cpData(L.text) } : {}), ...(L.vec ? { vec: VecBrush.pack(L.vec) } : L.fresh ? { fresh: true } : {}), ...(L.overlay ? { overlay: cpData(L.overlay) } : {}), ...(L.adjustment ? { adjustment: cpData(L.adjustment) } : {}), name: L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, alphaLock: L.alphaLock, ...(L.locked ? { locked: true } : {}), clip: !!L.clip, ref: !!L.ref, gid: L.gid || null });

const cpData = v => v == null ? null : JSON.parse(JSON.stringify(v));

function docRecordOf(d, id) {
  liveBake();
  const meta = { id: id || d.id, name: d.name, w: d.w, h: d.h, bg: d.bg, bgVisible: d.bgVisible, paper: cpData(d.paper), symC: cpData(d.symC), ...(d.symA != null ? { symA: d.symA } : {}), ...(d.ppi ? { ppi: d.ppi } : {}), ...(d.aids ? { aids: cpData(d.aids) } : {}), ...(d.persp ? { persp: cpData(d.persp) } : {}), groups: cpData(d.groups), ...(d.pinned ? { pinned: true } : {}), ...(d.dir ? { dir: d.dir } : {}), ...(d.recent ? { recent: cpData(d.recent) } : {}), active: d.active };
  const jobs = d.layers.map(L => ({ meta: layerMeta(L), png: toBlob(savedCanvas(L)), mask: L.mask ? toBlob(L.mask) : null, maskOn: L.maskOn !== false, by: Makers.pack(L) }));
  const thumbP = toBlob(composite(Math.min(1, 480 / Math.max(d.w, d.h)), savedCanvas));
  const need = (b, what) => { if (!b) throw new Error(what + ' 이미지를 만들지 못했어요'); return b; };
  return (async () => {
    const layers = [];
    for (const [i, j] of jobs.entries()) { const by = await j.by; layers.push({ ...j.meta, png: need(await j.png, `레이어 ${i + 1}`), mask: j.mask ? need(await j.mask, `레이어 ${i + 1} 마스크`) : null, maskOn: j.maskOn, ...(by ? { by } : {}) }); }
    return { ...meta, layers, thumb: need(await thumbP, '미리보기'), updated: Date.now() };
  })();
}
const docRecord = id => docRecordOf(doc, id);
function retrySave(ms) { clearTimeout(retryT); retryT = setTimeout(() => { retryT = null; if (dirty) autosave(); }, ms); }
// Two windows (Split View) or two tabs on one artwork. A window whose copy is older than what
// another window last saved writes a copy instead of overwriting it, so neither drawing is lost.
// A window that opens an artwork already open elsewhere is told so. The save mark is not under
// 'palette.' so backups and settings restore leave it alone.
const DocGuard = {
  token: null, free: null,
  key: id => 'palette-rev:' + id,
  rev(id) { try { return +localStorage.getItem(this.key(id)) || 0; } catch { return 0; } },
  mark(id, t) { try { localStorage.setItem(this.key(id), String(t)); } catch (err) { console.warn('저장 표시', err); } },
  stale(d) { return this.rev(d.id) > (d.base || 0); },
  claim(d) {
    const t = this.token = {}, free = this.free; this.free = null; if (free) free();
    const locks = typeof navigator !== 'undefined' && navigator.locks; if (!d || !locks) return;
    const id = d.id;
    locks.request('palette-open:' + id, { ifAvailable: true }, lock => {
      if (this.token !== t) return;
      if (!lock) { if (doc === d && d.id === id && !d.shared) { d.shared = true; toast('다른 창에서도 열려 있는 작품이에요.\n다른 창이 먼저 저장하면 여기서 고친 내용은 사본으로 저장돼요', 5000); } return; }
      return new Promise(res => { this.free = res; });
    }).catch(err => console.warn('작품 잠금', err));
  },
  drop(ids) { for (const id of ids) try { localStorage.removeItem(this.key(id)); } catch { } },
  // Check and write in one step across windows, so two saves cannot both pass the check. A window put to
  // sleep in the middle of a save would hold the lock for good, so waiting ends after a few seconds.
  WAIT: 5000,
  async write(id, job) {
    const locks = typeof navigator !== 'undefined' && navigator.locks; if (!locks) return job();
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), this.WAIT); let in_ = false;
    try { return await locks.request('palette-save:' + id, { signal: stop.signal }, () => { in_ = true; clearTimeout(t); return job(); }); }
    catch (err) { if (in_ || !stop.signal.aborted) throw err; console.warn('저장 잠금을 기다리지 않음'); return job(); }
    finally { clearTimeout(t); }
  },
};

async function saveDoc() {
  if (!doc) return { ok: false, reason: 'nodoc' };
  if (saving) {
    const r = await saving;
    if (!r.ok) return r;
    return dirty && doc ? saveDoc() : { ok: true };
  }
  if (stroke || floatState || loadingDoc) { retrySave(1000); return { ok: false, reason: 'busy' }; }
  try { liveBake(); } catch (err) { console.error(err); }
  const d = doc, seq = editSeq;
  let pending;
  try { pending = docRecordOf(d); } catch (err) { pending = Promise.reject(err); }
  saving = (async () => {
    try {
      const rec = await pending, from = d.id;
      await DocGuard.write(from, async () => {
        if (DocGuard.stale(d)) { rec.id = 'd' + Date.now().toString(36); rec.name = (rec.name || '') + ' (다른 창)'; }
        await idb('readwrite', st => st.put(rec));
        DocGuard.mark(rec.id, rec.updated);
      });
      if (rec.id !== from) { d.id = rec.id; d.name = rec.name; d.shared = false; if (doc === d) { DocGuard.claim(d); toast('다른 창에서 먼저 저장한 작품이라 이 창의 내용은 사본으로 저장했어요: ' + d.name, 5000); } }
      d.base = rec.updated;
      if (doc === d) { store.save('lastDoc', d.id); if (editSeq === seq) dirty = false; }
      retryN = 0; clearTimeout(retryT);
      return { ok: true };
    } catch (err) {
      console.error(err);
      const shown = retryN === 0;
      if (shown) { const m = '저장 실패: ' + (err && err.message || err); toast(m); if (window.__showErr) window.__showErr(m); }
      retrySave(Math.min(60000, 5000 * 2 ** retryN)); retryN++;
      return { ok: false, reason: 'error', shown };
    } finally { saving = null; }
  })();
  return saving;
}

async function settleSave() {
  if (!doc) return { ok: true };
  while (saving) await saving;
  if (doc && dirty && !stroke && !floatState) {
    const r = await saveDoc();
    if (!r.ok) return r;
    while (saving) await saving;
  }
  if (doc && (stroke || floatState)) return { ok: false, reason: 'busy' };
  if (doc && dirty) return { ok: false, reason: 'editing' };
  return { ok: true };
}
const leaveMsg = (r, what) => r.reason === 'busy' ? `그리는 중이라 ${what} 않았어요` : r.reason === 'editing' ? `편집이 이어져 ${what} 않았어요` : `저장되지 않아 ${what} 않았어요`;

async function loadRecord(rec, asNew) {
  if (opening) { toast('다른 작품을 여는 중이에요'); return false; }
  if (typeof Liquify !== 'undefined' && Liquify.on) selectTool('brush');
  if (typeof textEdit !== 'undefined' && textEdit) endTextEdit();
  opening = true;
  try {
    clearTimeout(autosaveT);
    const s = await settleSave();
    if (!s.ok) { toast(leaveMsg(s, '다른 작품을 열지')); return false; }
    clearTimeout(retryT); loadingDoc = true;
    const seq = editSeq;
    let staged;
    try { staged = await stageRecord(rec); }
    catch (err) { console.error(err); toast('열기 실패: ' + (err && err.message || err)); return false; }
    finally { loadingDoc = false; }
    if (editSeq !== seq || stroke || floatState) { toast('편집이 이어져 다른 작품을 열지 않았어요'); return false; }
    swapRecord(rec, asNew, staged);
  } finally { opening = false; }
  if (asNew) { dirty = true; editSeq++; await saveDoc(); }
  return true;
}

async function blobCanvas(blob, w, h) {
  const bmp = await createImageBitmap(blob), c = mk(w, h);
  c.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
  return c;
}
async function stageRecord(rec) {
  if (!rec || !Array.isArray(rec.layers) || !rec.layers.length || !(rec.w > 0) || !(rec.h > 0)) throw new Error('작품 기록이 손상됐어요');
  const out = [];
  for (const [i, l] of rec.layers.entries()) {
    if (!l || !l.png) throw new Error(`레이어 ${i + 1} 이미지가 없어요`);
    const canvas = await blobCanvas(l.png, rec.w, rec.h);
    const mask = l.mask ? await blobCanvas(l.mask, rec.w, rec.h) : null;
    out.push({ l, canvas, mask, by: l.by ? await Makers.unpack(l.by, rec.w, rec.h) : null });
  }
  return out;
}
const galDir = () => typeof Gallery !== 'undefined' ? Gallery.newDir : null;
function swapRecord(rec, asNew, staged) {
  doc = { id: asNew ? 'd' + Date.now().toString(36) : rec.id, name: asNew ? rec.name + ' (새 작품)' : rec.name,
    w: rec.w, h: rec.h, bg: rec.bg, bgVisible: rec.bgVisible, paper: (typeof OldName === 'undefined' ? rec.paper : OldName.fix(rec.paper)) || null, symC: rec.symC || null, symA: rec.symA ?? null, recent: Array.isArray(rec.recent) ? cpData(rec.recent) : undefined, aids: rec.aids || null, ppi: rec.ppi || null, persp: rec.persp || null, groups: rec.groups || null, pinned: !!rec.pinned, dir: (asNew ? galDir() : rec.dir) || null, layers: [], active: 0, base: asNew ? 0 : rec.updated || 0 };
  if (typeof Liquify !== 'undefined' && Liquify.on) Liquify.end(false);
  layerSeq = 1; allocBuffers();
  for (const { l, canvas, mask, by } of staged) {
    const L = { id: layerSeq++, name: l.name || `레이어 ${layerSeq - 1}`, canvas, ctx: canvas.getContext('2d'),
      visible: l.visible !== false, opacity: l.opacity ?? 1, blend: l.blend || 'source-over', alphaLock: !!l.alphaLock, locked: !!l.locked, clip: !!l.clip, ref: !!l.ref, gid: l.gid || null };
    if (l.overlay) L.overlay = cpData(l.overlay);
    if (l.text) L.text = cpData(l.text);
    if (l.vec) L.vec = VecBrush.unpack(l.vec); else if (l.fresh) L.fresh = true;
    if (by?.by) L.by = by.by; if (by ? by.unsure : !l.fresh) L.unsure = true;
    if (l.adjustment) L.adjustment = cpData(l.adjustment);
    if (mask) { L.mask = mask; L.maskOn = l.maskOn !== false; L.maskLinked = l.maskLinked !== false; if (typeof l.maskShow === 'boolean') mask._show = l.maskShow; if (l.maskDens >= 0) mask._dens = +l.maskDens; }
    doc.layers.push(L);
  }
  doc.active = clamp(rec.active || 0, 0, doc.layers.length - 1);

  for (const g in doc.groups || {}) if (doc.groups[g].motion) { delete doc.groups[g].motion; const F = doc.layers.filter(l => l.gid === g), k = F.includes(doc.layers[doc.active]) ? doc.layers[doc.active] : F[0]; for (const l of F) l.visible = l === k; }
  dirty = false;
  history.clear(); initialView(); refreshAll();
  store.save('lastDoc', doc.id);
  if (!loadingDoc) DocGuard.claim(doc);   // a gallery export opens other artworks for a moment: keep the open one's claim
}
// True when the record or a folder above it is in the trash.
async function inTrash(id) {
  for (let n = 0; id && n < 100; n++) { const r = await idb('readonly', st => st.get(id)); if (!r) return false; if (r.trashed) return true; id = r.dir; }
  return false;
}
// Saving an open drawing writes it without its trash mark, so a deleted one must not be reopened at start.
async function openLast(id) {
  const rec = await idb('readonly', st => st.get(id));
  if (!rec || rec.folder || rec.trashed || await inTrash(rec.dir)) { store.save('lastDoc', null); return false; }
  return loadRecord(rec, false);
}
async function openDoc(id, say) {
  const rec = await idb('readonly', st => st.get(id));
  if (!rec) { if (say) toast('작품을 찾지 못했어요'); return false; }
  return loadRecord(rec, false);
}

const warmed = new Set();
function warmLive(b) {
  const k = b.oil ? 'oil' : b.wc === 'basic' ? 'wc0' : 'wc1', wc = typeof LiveWC !== 'undefined' ? LiveWC : null;
  if (warmed.has(k) || stroke || loadingDoc || !doc || Oil.layer || (wc && wc.layer) || !GPUView.ready) return;
  warmed.add(k); const c = mk(64, 64), L = { canvas: c, ctx: c.getContext('2d') }, get = (l, r) => l.ctx.getImageData(r.x, r.y, r.w, r.h);
  try {
    if (b.oil) {
      if (!Oil.ready(b.oil) || !Oil.begin(L, 64, 64, { kind: b.oil, flow: 1, mix: .5, col: [0, 0, 0], dry: true, count: 1, size: 40 })) return warmed.delete(k);
      for (let i = 0; i < 12; i++) Oil.add({ b: 0, x: 20 + i, y: 32, size: 40, press: .5, alt: 1, az: 0, rot: 0, flip: false });
      Oil.flush(); Oil.result({ x: 0, y: 0, w: 64, h: 64 }, get(L, { x: 0, y: 0, w: 64, h: 64 })); Oil.end(); Oil.takeDirty();
    } else {
      if (!wc || !wc.ok || !wc.ready(b.wc) || !wc.begin(L, 64, 64, b.wc)) return warmed.delete(k);
      for (let i = 0; i < 3; i++) { const x = 16 + i * 8; wc.curve([x, 32, x + 3, 32, x + 5, 32, x + 8, 32], 24, .5, .5, 0, 0, [0, 0, 0], .6, 1, {}); wc.step(); }
      for (const t = performance.now(); performance.now() - t < 18;); wc.step(); wc.peek(get, false); wc.discard(L);
    }
  } catch (err) { console.error('미리 준비', err); if (b.oil) Oil.end(); else if (wc) wc.discard(L); }
  requestRender();
}
// The wash buffers at the size of the drawing, one per frame while nothing is being painted, so the first stroke finds
// them ready. A stroke that comes sooner makes the rest itself. After warmLive, which works at 64 x 64 and drops them.
let growing = false, growFail = '';
const canGrow = () => { if (!doc || stroke || loadingDoc || tool !== 'live' || typeof LiveWC === 'undefined' || !LiveWC.ok || LiveWC.layer || !GPUView.ready || !$('gallery').classList.contains('hidden')) return false; const b = brushById(T().brushId); return !!b.wc && warmed.has(b.wc === 'basic' ? 'wc0' : 'wc1') && growFail !== doc.w + 'x' + doc.h && !LiveWC.fits(doc.w, doc.h); };
function growLive() {
  if (growing || !canGrow()) return; growing = true;
  requestAnimationFrame(() => { growing = false; if (!canGrow()) return; try { if (LiveWC.grow(doc.w, doc.h)) growLive(); } catch (err) { growFail = doc.w + 'x' + doc.h; console.error('수채 버퍼 준비', err); } });
}
function saveOnLeave() { if (floatState && !stroke && typeof commitFloat === 'function') try { commitFloat(); } catch (err) { console.error(err); } if (dirty) saveDoc(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) saveOnLeave(); });
window.addEventListener('pagehide', saveOnLeave);

async function withStore(job) {
  while (saving) await saving;
  let done; saving = new Promise(r => { done = r; });
  try { return await job(); } finally { saving = null; done({ ok: true }); }
}

window.addEventListener('keydown', e => { if (document.body.classList.contains('busy')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
function progress(msg, free) { const p = $('importProgress'); document.body.classList.toggle('busy', msg != null && !free); if (msg == null) p.classList.add('hidden'); else { p.textContent = msg; p.classList.remove('hidden'); } }

async function recordFromParts(meta, parts) {
  const layers = [];
  const need = (b, what) => { if (!b) throw new Error(what + ' 이미지를 만들지 못했어요'); return b; };
  for (const [i, l] of parts.entries()) layers.push({ name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, alphaLock: !!l.alphaLock, clip: !!l.clip, gid: l.gid || null,
    png: need(await toBlob(l.canvas), `레이어 ${i + 1}`), mask: l.mask ? need(await toBlob(l.mask), `레이어 ${i + 1} 마스크`) : null, maskOn: l.maskOn !== false });
  const k = Math.min(1, 480 / Math.max(meta.w, meta.h)), c = mk(Math.round(meta.w * k), Math.round(meta.h * k)), x = c.getContext('2d');
  x.scale(k, k);
  if (meta.bgVisible) { x.fillStyle = meta.bg; x.fillRect(0, 0, meta.w, meta.h); }
  if (meta.compositeCanvas) {
    x.drawImage(meta.compositeCanvas, 0, 0);
    const { compositeCanvas, ...rest } = meta; void compositeCanvas;
    return { ...rest, active: Math.max(0, parts.length - 1), layers, thumb: need(await toBlob(c), '미리보기'), updated: Date.now() };
  }

  const g = mk(meta.w, meta.h), gx = g.getContext('2d');
  for (let i = 0; i < parts.length; i++) {
    const l = parts[i]; let j = i + 1; while (j < parts.length && parts[j].clip) j++;
    const clips = parts.slice(i + 1, j).filter(c => c.visible); const next = j - 1;
    if (!l.visible) { i = next; continue; }
    gx.globalCompositeOperation = 'copy'; gx.globalAlpha = 1; gx.drawImage(l.canvas, 0, 0);
    for (const c of clips) { Blend.draw(gx, c.canvas, c.blend === 'source-over' ? 'source-atop' : c.blend, c.opacity); }
    if (clips.some(c => c.blend !== 'source-over')) { gx.globalAlpha = 1; gx.globalCompositeOperation = 'destination-in'; gx.drawImage(l.canvas, 0, 0); }
    Blend.draw(x, g, l.blend, l.opacity);
    i = next;
  }
  return { ...meta, active: Math.max(0, parts.length - 1), layers, thumb: need(await toBlob(c), '미리보기'), updated: Date.now() };
}
// Shrinks an imported image until the device can hold it. The caller asks before using a smaller size.
function importFit(W0, H0, fits) {
  let w = W0, h = H0;
  while (Math.min(w, h) > 16 && !fits(w, h)) { w = Math.round(w * .8); h = Math.round(h * .8); }
  if (!fits(w, h)) return { error: `메모리가 부족해 ${W0} × ${H0} 이미지를 열 수 없어요 — 앱을 다시 연 뒤 시도해 주세요` };
  return { w, h, shrunk: w !== W0 || h !== H0 };
}
const importCancelled = () => Object.assign(new Error('가져오기를 취소했어요'), { cancelled: true });
const importFailed = err => toast(err && err.cancelled ? err.message : '가져오기 실패: ' + (err && err.message || err));
async function readImportFile(f) {
  if (/\.procreate$/i.test(f.name)) {
    progress('.procreate 읽는 중…');
    const r = await ArtFile.read(f, p => progress(`.procreate 레이어 읽는 중… ${Math.round(p * 100)}%`), checkImport);
    if (r.notes.length) console.info('그림 파일 가져오기 메모', r.notes);
    return r;
  }
  if (/\.psd$/i.test(f.name)) {
    progress('PSD 읽는 중…');
    const r = await PSD.read(f, checkImport);
    if (r.notes.length) { console.info('PSD 가져오기 메모', r.notes); toast(`PSD 메모 ${r.notes.length}건: ${r.notes[0]}`); }
    return r;
  }
  if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|heic|heif|gif|bmp|svg|avif|tiff?)$/i.test(f.name)) {
    const bmp = await decodeImage(f), fit = importFit(bmp.width, bmp.height, canvasFits);
    if (fit.error) throw new Error(fit.error);
    const { w, h } = fit;
    if (fit.shrunk && !confirm(`이 기기 메모리로는 ${bmp.width} × ${bmp.height} 이미지를 그대로 열 수 없어요.\n${w} × ${h}로 줄여서 가져올까요?`)) throw importCancelled();
    const c = mk(w, h); c.getContext('2d').drawImage(bmp.img, 0, 0, w, h);
    return { name: f.name.replace(/\.[^.]+$/, ''), w, h, bg: '#ffffff', bgVisible: true, notes: [],
      layers: [{ name: '이미지', canvas: c, visible: true, opacity: 1, blend: 'source-over' }] };
  }
  throw new Error('지원하는 형식: .procreate, .psd, PNG/JPG 이미지');
}
async function importAsDoc(f) {
  try {
    const r = await readImportFile(f);
    const rec = await recordFromParts({ id: 'd' + Date.now().toString(36), ...(galDir() ? { dir: galDir() } : {}), name: r.name, w: r.w, h: r.h, bg: r.bg, bgVisible: r.bgVisible, ...(r.groups ? { groups: r.groups } : {}), ...(r.composite ? { compositeCanvas: r.composite } : {}) }, r.layers);
    await idb('readwrite', st => st.put(rec));
    progress(null); $('gallery').classList.add('hidden');
    if (!await loadRecord(rec, false)) return showGallery();
    const lim = maxLayers();
    toast(r.layers.length > lim ? `레이어 ${r.layers.length}개 — 권장 한도(${lim})를 넘어 느릴 수 있어요` : `가져왔어요: ${r.name}` + (r.notes.length ? ` (참고 ${r.notes.length}건)` : ''));
    if (r.notes.length) setTimeout(() => alert('가져오기 참고 사항\n\n' + r.notes.join('\n')), 300);
  } catch (err) { console.error(err); progress(null); importFailed(err); }
}
async function importAsTemplate(f) {
  try {
    const r = await readImportFile(f);
    const rec = await recordFromParts({ id: 't' + Date.now().toString(36), name: r.name, w: r.w, h: r.h, bg: r.bg, bgVisible: r.bgVisible, ...(r.groups ? { groups: r.groups } : {}), ...(r.composite ? { compositeCanvas: r.composite } : {}) }, r.layers);
    await idbS('templates', 'readwrite', st => st.put(rec));
    progress(null); toast('템플릿으로 저장했어요: ' + r.name); showGallery();
  } catch (err) { console.error(err); progress(null); importFailed(err); }
}
$('galImport').onclick = () => $('fileDoc').click();
$('galImportTpl').onclick = () => $('fileTpl').click();
$('fileDoc').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) LocalFile.take([f]); };
$('fileTpl').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importAsTemplate(f); };
$('acTemplate').onclick = async () => {
  closePanels();
  const name = askName('템플릿 이름', doc.name); if (!name) return;
  try {
    const rec = await docRecord('t' + Date.now().toString(36)); rec.name = name;
    await idbS('templates', 'readwrite', st => st.put(rec)); toast('템플릿으로 저장했어요');
  } catch (err) { console.error(err); toast('템플릿 저장 실패: ' + (err && err.message || err)); }
};

function galleryCard(r, kind) {
  const card = document.createElement('div'); card.className = 'gal-card';

  const noThumb = () => { const ph = document.createElement('div'); ph.textContent = '미리보기 없음';
    ph.style.cssText = 'width:100%;aspect-ratio:4/3;background:var(--g-e9);border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:13px;color:#888';
    return ph; };
  if (r.thumb instanceof Blob && r.thumb.size > 0) {
    const img = document.createElement('img'), url = URL.createObjectURL(r.thumb);
    img.onload = () => URL.revokeObjectURL(url);
    img.onerror = () => { URL.revokeObjectURL(url); if (img.parentNode) img.replaceWith(noThumb()); };
    img.src = url; card.appendChild(img);
  } else card.appendChild(noThumb());
  const t = document.createElement('div'); t.className = 't';
  const label = document.createElement('span'); label.textContent = `${r.name} · ${r.w}×${r.h}`; t.appendChild(label);
  const storeName = kind === 'tpl' ? 'templates' : 'docs';
  const ren = document.createElement('button'); ren.textContent = '이름';

  ren.onclick = async ev => {
    ev.stopPropagation(); const n = askName('이름', r.name); if (!n) return;
    try {
      await withStore(async () => { const full = await idbS(storeName, 'readonly', st => st.get(r.id)); if (!full) return; full.name = n; await idbS(storeName, 'readwrite', st => st.put(full)); if (doc && doc.id === r.id) doc.name = n; });
    } catch (err) { console.error(err); toast('이름 바꾸기 실패: ' + (err && err.message || err)); }
    showGallery();
  };
  const del = document.createElement('button'); del.textContent = '삭제'; del.className = 'danger';
  del.onclick = async ev => {
    ev.stopPropagation(); if (kind !== 'tpl' && typeof Gallery !== 'undefined') return Gallery.trash([r.id]);
    if (!confirm(`'${r.name}'을(를) 삭제할까요? 되돌릴 수 없습니다.`)) return;
    while (saving) await saving;
    try { await idbS(storeName, 'readwrite', st => st.delete(r.id)); }
    catch (err) { console.error(err); toast('삭제 실패: ' + (err && err.message || err)); return; }
    if (kind !== 'tpl' && doc && doc.id === r.id) { doc = null; dirty = false; clearTimeout(autosaveT); clearTimeout(retryT); }
    showGallery();
  };

  const dup = document.createElement('button'); dup.textContent = '복제';
  dup.onclick = async ev => {
    ev.stopPropagation();
    while (saving) await saving;
    try {
      const full = await idbS(storeName, 'readonly', st => st.get(r.id)); if (!full) return showGallery();
      const copy = { ...full, id: (kind === 'tpl' ? 't' : 'd') + Date.now().toString(36), name: (full.name || '') + ' 사본', updated: Date.now() }; delete copy.pinned;
      await idbS(storeName, 'readwrite', st => st.put(copy));
    } catch (err) { console.error(err); toast('복제 실패: ' + (err && err.message || err)); }
    showGallery();
  };
  const pin = document.createElement('button'); pin.textContent = r.pinned ? '고정 해제' : '고정';
  pin.onclick = async ev => {
    ev.stopPropagation();
    try {
      await withStore(async () => {
        const full = await idbS(storeName, 'readonly', st => st.get(r.id)); if (!full) return;
        full.pinned = !full.pinned; if (!full.pinned) delete full.pinned;
        await idbS(storeName, 'readwrite', st => st.put(full));
        if (kind !== 'tpl' && doc && doc.id === r.id) doc.pinned = !!full.pinned;
      });
    } catch (err) { console.error(err); toast('고정 실패: ' + (err && err.message || err)); }
    showGallery();
  };
  if (r.pinned) label.textContent = '📌 ' + label.textContent;
  t.append(ren, dup, pin, del); card.appendChild(t);
  card.onclick = async () => {
    $('gallery').classList.add('hidden');
    let ok = true;
    try {
      if (kind === 'tpl') {
        const full = await idbS('templates', 'readonly', st => st.get(r.id));
        if (!full) toast('템플릿을 찾지 못했어요');
        ok = !!full && await loadRecord(full, true);
      } else if (!doc || doc.id !== r.id) ok = await openDoc(r.id, true);
    } catch (err) { console.error(err); toast('열기 실패: ' + (err && err.message || err)); ok = false; }
    if (!ok) $('gallery').classList.remove('hidden');
  };
  if (kind !== 'tpl' && typeof Gallery !== 'undefined') { card.dataset.id = r.id; Gallery.dress(card, t, r, { ren, dup, pin, del }); }
  else if (kind === 'tpl' && typeof Gallery !== 'undefined') {
    // 템플릿 카드도 작품 카드처럼 ⋯ 메뉴 하나만 둔다. 버튼 4개가 160 px 카드에 다 안 들어가 이름이 0 px로 줄고 '삭제'가 카드 밖으로 나가던 문제.
    const items = [ren, dup, pin, del].map(x => ({ label: x === ren ? '이름 바꾸기' : x.textContent, danger: x === del, run: () => x.onclick({ stopPropagation() {} }) }));
    for (const x of [ren, dup, pin, del]) x.remove();
    const more = document.createElement('button'); more.textContent = '⋯'; more.className = 'gal-more'; more.setAttribute('aria-label', '더 보기');
    more.onclick = ev => { ev.stopPropagation(); Gallery.menu(more, items); };
    t.appendChild(more); label.title = label.textContent;
  }
  return card;
}
async function showGallery() {
  if (typeof textEdit !== 'undefined' && textEdit) endTextEdit();
  if (typeof Liquify !== 'undefined' && Liquify.on) selectTool('brush');

  const s = await settleSave();
  // When storage is full the gallery is where space is freed. The drawing stays open and unsaved until another one replaces it.
  if (!s.ok && s.reason !== 'error') { toast(leaveMsg(s, '갤러리로 가지')); return; }
  closePanels(); $('gallery').classList.remove('hidden');

  const sortKey = (typeof settings !== 'undefined' && settings.galSort) || 'modified', dir = galDesc(sortKey) ? -1 : 1;
  const createdOf = r => { const t = /^[dtf][0-9a-z]+$/.test(r.id || '') ? parseInt(r.id.slice(1), 36) : NaN; return Number.isFinite(t) && t > 1e12 ? t : (r.updated || 0); };
  const galleryOrder = (a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    if (!!a.folder !== !!b.folder) return a.folder ? -1 : 1;
    if (sortKey === 'name') return dir * String(a.name || '').localeCompare(String(b.name || ''), 'ko');
    if (sortKey === 'created') return dir * (createdOf(a) - createdOf(b));
    return dir * ((a.updated || 0) - (b.updated || 0));
  };
  const fill = (grid, list, kind) => {
    list.sort(galleryOrder); grid.innerHTML = '';
    for (const r of list) { try { grid.appendChild(galleryCard(r, kind)); } catch (err) { console.error('갤러리 카드', r && r.id, err); } }
  };
  try {
    const docs = await idbList('docs');
    fill($('galGrid'), typeof Gallery !== 'undefined' ? Gallery.view(docs) : docs, 'doc');
    fill($('tplGrid'), await idbList('templates'), 'tpl');
  } catch (err) { console.error(err); toast('작품 목록을 읽지 못했어요: ' + (err && err.message || err)); }
}

function galDesc(k) { return k === 'name' ? !!(typeof settings !== 'undefined' ? settings : {}).galNameDesc : (typeof settings !== 'undefined' ? settings : {}).galDateDesc !== false; }
$('btnGallery').onclick = showGallery;
const galDirShow = () => { const d = galDesc(settings.galSort || 'modified'); $('galSortDir').textContent = d ? '↓' : '↑'; $('galSortDir').title = $('galSortDir').ariaLabel = d ? '내림차순' : '오름차순'; };
$('galSortDir').onclick = () => { const k = settings.galSort || 'modified', d = !galDesc(k); settings[k === 'name' ? 'galNameDesc' : 'galDateDesc'] = d; saveSettings(); galDirShow(); showGallery(); };
$('galSort').value = settings.galSort || 'modified'; galDirShow();
$('galSort').onchange = e => { settings.galSort = e.target.value; saveSettings(); galDirShow(); showGallery(); };

function screenDocSize() {
  let w = Math.round(screen.width * DPR), h = Math.round(screen.height * DPR);
  if (innerWidth > innerHeight !== w > h) [w, h] = [h, w];
  return [Math.max(256, Math.min(4096, w)), Math.max(256, Math.min(4096, h))];
}
function updateScreenOpt() { const o = $('newSize').querySelector('option[value="screen"]'); if (o) { const [w, h] = screenDocSize(); o.textContent = `아이패드 화면 (${w} × ${h})`; } }
updateScreenOpt(); addEventListener('resize', updateScreenOpt);
$('galClose').onclick = () => { if (!doc) setupDoc(...screenDocSize()); $('gallery').classList.add('hidden'); };

const UNIT_IN = { px: 0, in: 1, cm: 1 / 2.54, mm: 1 / 25.4 }, DEFAULT_PPI = 300;
function docPixels(w, h, unit, ppi) {
  // Pixel sizes do not use the resolution, so an empty or odd ppi box falls back to the app's usual 300.
  if (!UNIT_IN[unit] && !(ppi >= 1 && ppi < 30000)) ppi = DEFAULT_PPI;
  const k = UNIT_IN[unit] ? UNIT_IN[unit] * ppi : 1, W = Math.round(w * k), H = Math.round(h * k);
  if (!(ppi >= 1 && ppi < 30000)) return { error: '해상도는 1~29999 로 넣어 주세요' };
  if (!(W >= 100 && H >= 100 && W <= 8192 && H <= 8192)) return { error: '크기는 100~8192 픽셀이어야 해요' };
  return { w: W, h: H, ppi };
}
const customDocSize = () => docPixels(+$('newW').value, +$('newH').value, $('newUnit').value, +$('newPpi').value);
function customInfo() { const r = customDocSize(); $('newInfo').textContent = r.error || `${r.w} × ${r.h} 픽셀`; }
$('newSize').onchange = e => { $('newCustom').classList.toggle('hidden', e.target.value !== 'custom'); customInfo(); };
for (const id of ['newW', 'newH', 'newPpi']) $(id).oninput = customInfo;
$('newUnit').onchange = customInfo;

// Safari's fingerprinting protection shifts every value read back by up to 3, so an opaque pixel may read as 252.
// Side by side with maxLayers: seven canvases of this size alone are over the app's memory budget.
const heavySize = (w, h) => w * h * 28 > 700e6;
const MAX_AREA = 8192 * 8192; // Safari on iPad leaves larger canvases blank
function sizeProblem(w, h) {
  if (w * h > MAX_AREA) return `${w} × ${h} 크기는 너무 커서 열 수 없어요 (최대 8192 × 8192 넓이)`;
  return heavySize(w, h) && !confirm(`${w} × ${h} 크기는 메모리를 많이 써서 iPad에서는 앱이 꺼질 수 있어요. 계속할까요?`) ? '취소했어요' : null;
}
const checkImport = (w, h) => { const m = sizeProblem(w, h); if (m) throw new Error(m); };
function canvasFits(w, h) {
  // A drawing starts with one layer and the five buffers of allocBuffers, so all six have to be there at once.
  const all = [];
  try { for (let i = 0; i < 6; i++) { const c = mk(w, h), x = c.getContext('2d'); all.push(c); x.fillRect(w - 1, h - 1, 1, 1); if (x.getImageData(w - 1, h - 1, 1, 1).data[3] < 128) return false; } return true; }
  catch { return false; } finally { for (const c of all) c.width = c.height = 1; }
}
// For a new drawing that replaces the open one. setupDoc rebuilds the open drawing's five work buffers anyway, so they
// are emptied before the test, not held beside its six canvases. If the size does not fit they come back blank, as
// allocBuffers makes them. Only for a settled drawing: with a stroke or a float open the buffers are in use.
function newDocFits(w, h) {
  const held = doc ? [strokeBuf, work, backup, tmpBuf, grpBuf].filter(Boolean) : [];
  for (const c of held) c.width = c.height = 1;
  const ok = canvasFits(w, h);
  if (!ok) for (const c of held) { c.width = doc.w; c.height = doc.h; }
  return ok;
}
$('galNew').onclick = async () => {
  const v = $('newSize').value;
  let w, h;
  let ppi = null;
  if (v === 'screen') [w, h] = screenDocSize();
  else if (v === 'custom') { const r = customDocSize(); if (r.error) return toast(r.error); ({ w, h, ppi } = r); }
  else { const [size, p] = v.split('@'); [w, h] = size.split('x').map(Number); ppi = p ? +p : null; }
  const big = sizeProblem(w, h); if (big) return toast(big);
  if (opening) return toast('다른 작품을 여는 중이에요');
  const s = await settleSave();
  if (!s.ok && !(s.reason === 'error' && confirm('지금 그림을 저장하지 못했어요. 새 캔버스를 만들면 저장되지 않은 그림이 사라져요. 계속할까요?'))) { if (s.reason !== 'error') toast(leaveMsg(s, '새 캔버스를 만들지')); return; }
  if (!newDocFits(w, h)) return toast(`이 기기에서는 ${w} × ${h} 크기를 만들 수 없어요`);
  clearTimeout(retryT); dirty = false;
  setupDoc(w, h); if (ppi) doc.ppi = ppi; if (galDir()) doc.dir = galDir(); $('gallery').classList.add('hidden'); scheduleAutosave();
};

let toastT = null;
function toast(msg, ms = 1400) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
// Asks for a name. Spaces around it are dropped; a name of spaces alone would show as a blank title, so it is refused.
function askName(label, old) {
  const n = prompt(label, old); if (n == null) return null;
  const t = String(n).trim(); if (!t) { if (n) toast('공백만으로는 이름을 정할 수 없어요'); return null; }
  return t;
}

// Keys typed into a field belong to the text, not to the tool shortcuts.
const typingKey = e => e.isComposing || ['INPUT', 'TEXTAREA'].includes(e.target.tagName) || !!e.target.isContentEditable;
window.addEventListener('keydown', e => {
  if (typingKey(e)) return;
  const k = e.key.toLowerCase();
  if (e.metaKey && k === 'z') { e.preventDefault(); e.shiftKey ? history.doRedo() : history.doUndo(); }
  else if (k === 'v') selectTool('vector'); else if (k === 'b') selectTool('brush'); else if (k === 'e') selectTool('eraser'); else if (k === 's') selectTool('smudge');
  else if (k === '[') { T().size = Math.max(sizeRange()[0], T().size / 1.15); rememberBrush(); syncSliders(); } else if (k === ']') { T().size = Math.min(sizeRange()[1], T().size * 1.15); rememberBrush(); syncSliders(); }
  else if (k === '0') fitView();
  else if (k === 'x') swapColors();
});

const reMeasure = () => { resize(); requestAnimationFrame(resize); setTimeout(resize, 300); };
window.addEventListener('resize', reMeasure);
window.addEventListener('orientationchange', reMeasure);
if (window.visualViewport) visualViewport.addEventListener('resize', reMeasure);

(async function init() {
  resize(); setColor(settings.color, false, true); syncSliders(); syncOptions(); updateUndoButtons();
  try { await BrushShelf.load(); } catch { toast('공용 모양과 질감을 열지 못했어요'); }
  for (const b of BRUSHES) BrushShelf.restore(b);
  try { await loadCustomBrushes(); } catch (err) { console.error(err); }
  await Promise.all(BRUSHES.filter(b=>b.tipGeometry).map(BrushShelf.nativeTip));
  finishBrushReset();
  if (typeof AtelierLib !== 'undefined') AtelierLib.init().then(() => { Swatch.restore().catch(err => console.error('다색 견본', err)); if (settings.fingerDraw) altReady(altTool(settings.fingerTool)); altReady(altTool(settings.fingerHold)); }).catch(err => console.error('기본 브러시', err));
  if (settings.sensReset) { delete settings.sensReset; saveSettings(); setTimeout(() => toast('필압 감도를 아이패드 기준으로 바꿨어요 (설정에서 되돌릴 수 있어요)'), 1200); }
  const last = store.load('lastDoc', null);
  let ok = false;
  try { if (last) ok = await openLast(last); } catch (err) { console.error(err); }
  if (!ok) setupDoc(...screenDocSize());
  if (location.hash === '#gallery') {
    window.history.replaceState(null, '', location.pathname + location.search);
    await showGallery();
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
})();

window.__palette = { get doc() { return doc; }, history, settings, get viewM() { return viewM; } };
