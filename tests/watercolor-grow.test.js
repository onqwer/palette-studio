const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');

// LiveWC on a fake WebGL2 that counts the textures alive and can refuse a framebuffer.
function engine() {
  const live = new Set(), made = [], log = []; let id = 0, bound = null;
  const state = {bad: false, lost: false};
  const gl = new Proxy({}, {get(t, k) {
    if (typeof k === 'symbol') return undefined;
    if (/^[A-Z_0-9]+$/.test(k)) return /^TEXTURE0$/.test(k) ? 0x84C0 : k === 'COLOR_ATTACHMENT0' ? 0x8CE0 : k;
    if (k === 'getExtension') return () => ({});
    if (k === 'isContextLost') return () => state.lost;
    if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => true;
    if (k === 'getParameter') return () => 0;
    if (k === 'checkFramebufferStatus') return () => state.bad ? 'BAD' : 'FRAMEBUFFER_COMPLETE';
    if (k === 'createTexture') return () => { const x = {id: ++id}; live.add(x); return x; };
    if (k.startsWith('create') || k === 'getUniformLocation') return () => ({id: ++id});
    return (...a) => { log.push(k); if (k === 'bindTexture') bound = a[1]; if (k === 'deleteTexture') live.delete(a[0]); if (k === 'texStorage2D') made.push([a[2], a[3], a[4], bound]); };
  }});
  const ctx = {console, performance: {now: () => 0}, setTimeout, window: {}, settings: {}};
  vm.createContext(ctx);
  vm.runInContext('var ProcGen={liveRadius:()=>0};var packOilRgbPairs=()=>new Float32Array(192);var ATELIER_RGB_PAIRS=[];' + ['hair.js', 'dynrange.js', 'watercolor.js'].map(source).join('\n;\n') + ';this.LiveWC=LiveWC;', ctx);
  ctx.LiveWC.init(gl); made.length = log.length = 0;
  const canvas = {getContext: () => ({getImageData: () => ({data: new Uint8Array(4)})})};
  return {wc: ctx.LiveWC, live, made, log, state, base: live.size, layer: {canvas}};
}
const big = (made, w) => made.filter(m => m[1] >= w / 2);
const shape = made => made.map(m => m.slice(0, 3).join());

test('Watercolor: grow makes one buffer per call, writes it and sends it off', () => {
  const e = engine(); let calls = 0;
  for (;;) { const n = e.made.length; e.log.length = 0; const more = e.wc.grow(512, 384); calls++; if (!more) break;
    assert.equal(e.made.length, n + 1); assert.ok(e.log.includes('clearBufferfv') && e.log.indexOf('flush') > e.log.indexOf('clearBufferfv')); assert.ok(calls < 50); }
  assert.ok(e.wc.fits(512, 384)); assert.equal(e.wc.grow(512, 384), false);
  const ready = big(e.made, 512).length; assert.ok(e.wc.begin(e.layer, 512, 384, 'round'));
  const late = shape(big(e.made, 512).slice(ready)), cold = engine(); assert.ok(cold.wc.begin(cold.layer, 512, 384, 'round'));
  assert.equal(ready, 16); assert.equal(late.length, big(cold.made, 512).length - 16);
});

test('Watercolor: a stroke that comes early reuses what is ready and ends with the same buffers', () => {
  const cold = engine(); cold.wc.begin(cold.layer, 512, 384, 'round');
  for (const n of [1, 7, 16]) { const e = engine(); for (let i = 0; i < n; i++) e.wc.grow(512, 384);
    assert.ok(e.wc.begin(e.layer, 512, 384, 'round')); assert.deepEqual(shape(e.made).sort(), shape(cold.made).sort()); assert.equal(e.live.size, cold.live.size);
    assert.equal(e.wc.grow(900, 700), false, 'never while a wash is open'); }
});

test('Watercolor: another drawing size or a refused buffer leaves no texture behind', () => {
  const e = engine(); for (let i = 0; i < 5; i++) e.wc.grow(512, 384);
  e.wc.grow(900, 700); assert.equal(e.live.size, e.base + 1);
  e.state.bad = true; assert.throws(() => e.wc.grow(900, 700)); assert.equal(e.live.size, e.base); assert.equal(e.wc.fits(900, 700), false);
  e.state.bad = false; for (let i = 0; i < 3; i++) e.wc.grow(512, 384);
  e.wc.begin(e.layer, 900, 700, 'round'); const cold = engine(); cold.wc.begin(cold.layer, 900, 700, 'round'); assert.equal(e.live.size, cold.live.size);
  const late = engine(); for (let i = 0; i < 16; i++) late.wc.grow(512, 384);
  late.state.bad = true; assert.throws(() => late.wc.grow(512, 384)); late.state.bad = false; late.wc.begin(late.layer, 512, 384, 'round');
  const same = engine(); same.wc.begin(same.layer, 512, 384, 'round'); assert.equal(late.live.size, same.live.size);
  const gone = engine(); gone.state.lost = true; assert.equal(gone.wc.grow(512, 384), false); assert.equal(gone.made.length, 0);
});

test('The app grows buffers only on an idle screen and gives up on a size that failed', () => {
  const app = source('app.js'), a = app.indexOf('let growing = false'), code = app.slice(a, app.indexOf('function saveOnLeave', a));
  const make = (over = {}) => { const frames = [], calls = []; const ctx = {console: {error() {}}, frames, calls, doc: {w: 2048, h: 1024}, stroke: null, loadingDoc: false, tool: 'live', warmed: new Set(['wc1']), GPUView: {ready: true}, hidden: true, left: 3, fail: false,
      T: () => ({brushId: 'x'}), brushById: () => ({wc: 'round'}), requestAnimationFrame: f => frames.push(f), ...over};
    ctx.$ = () => ({classList: {contains: () => ctx.hidden}}); ctx.LiveWC = {ok: true, layer: null, fits: () => ctx.left === 0, grow: (w, h) => { calls.push([w, h]); if (ctx.fail) throw new Error('x'); return --ctx.left > 0; }};
    vm.createContext(ctx); vm.runInContext(code + ';this.growLive=growLive;', ctx); ctx.run = () => { for (let i = 0; i < 20 && frames.length; i++) frames.shift()(); }; return ctx; };
  const ok = make(); ok.growLive(); ok.growLive(); assert.equal(ok.frames.length, 1); ok.run(); assert.deepEqual(ok.calls, [[2048, 1024], [2048, 1024], [2048, 1024]]);
  for (const over of [{stroke: {}}, {loadingDoc: true}, {tool: 'brush'}, {hidden: false}, {warmed: new Set()}, {doc: null}]) { const c = make(over); c.growLive(); assert.equal(c.frames.length, 0, JSON.stringify(Object.keys(over))); }
  const mid = make(); mid.growLive(); mid.stroke = {}; mid.run(); assert.equal(mid.calls.length, 0);
  const bad = make({fail: true}); bad.growLive(); bad.run(); bad.growLive(); bad.run(); assert.equal(bad.calls.length, 1);
  assert.match(app, /onRestore = \(\) => \{[^}]*growFail = ''/, 'a restored GPU may try again');
  bad.fail = false; bad.doc = {w: 800, h: 600}; bad.growLive(); bad.run(); assert.ok(bad.calls.length > 1);
});
