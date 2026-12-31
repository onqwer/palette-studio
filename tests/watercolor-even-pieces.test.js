const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Runs LiveWC on a fake WebGL2 that keeps the call log and the texture bound to each uniform,
// so a test can see which buffer each collide pass reads and writes.
function run({copies, bundles, size = 40, moves = 30, evenFix = null, specOff = false}) {
  const root = path.join(__dirname, '..'), W = 512, H = 512;
  let seed = 1, id = 0, unit = 0, fb = null, prog = null;
  const units = {}, att = new Map(), uni = new Map(), fsOf = new Map(), shaderSrc = new Map(), log = [], collides = [];
  const name = x => x && x.__id ? '#' + x.__id : ArrayBuffer.isView(x) ? 'arr' + x.length + ':' + Array.from(x.slice(0, 16)).join('/') : x;
  const gl = new Proxy({}, {get(t, k) {
    if (typeof k === 'symbol') return undefined;
    if (k === 'TEXTURE0') return 0x84C0;
    if (k === 'COLOR_ATTACHMENT0') return 0x8CE0;
    if (/^[A-Z_0-9]+$/.test(k)) return k;
    if (k === 'getExtension') return () => ({});
    if (k === 'isContextLost') return () => false;
    if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => true;
    if (k === 'getParameter') return p => p === 'MAX_TEXTURE_SIZE' ? 16384 : 0;
    if (k === 'getError') return () => 'NO_ERROR';
    if (k === 'checkFramebufferStatus') return () => 'FRAMEBUFFER_COMPLETE';
    if (k === 'getUniformLocation') return (p, n) => ({__id: ++id, n});
    if (k.startsWith('create')) return () => ({__id: ++id});
    return (...a) => {
      log.push(k + '(' + a.map(name).join(',') + ')');
      if (k === 'shaderSource') shaderSrc.set(a[0], a[1]);
      else if (k === 'attachShader') { const s = shaderSrc.get(a[1]) || ''; if (!/gl_Position/.test(s)) fsOf.set(a[0], s); }
      else if (k === 'useProgram') prog = a[0];
      else if (k === 'activeTexture') unit = a[0];
      else if (k === 'bindTexture') units[unit] = a[1];
      else if (k === 'uniform1i') uni.set(a[0].n, 0x84C0 + a[1]);
      else if (k === 'bindFramebuffer' && a[0] !== 'READ_FRAMEBUFFER') fb = a[1];
      else if (k === 'framebufferTexture2D' && a[1] === 0x8CE0) att.set(fb, a[3]);
      else if (k === 'drawArrays' && /uBackflow/.test(fsOf.get(prog) || '')) collides.push({to: att.get(fb), from: units[uni.get('uV')]});
    };
  }});
  const ctx = {console, Math: Object.create(Math), performance: {now: () => clock}, Float32Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array, Int32Array, Map, Set, WeakMap, WeakRef, Promise, Object, Array, JSON, Number, String, Error, Symbol, setTimeout,
    window: {__evenFix: evenFix}, settings: {}};
  let clock = 0; ctx.Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  vm.createContext(ctx);
  const code = ['hair.js', 'dynrange.js', 'watercolor.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n;\n');
  vm.runInContext('var ProcGen={liveRadius:()=>0};var packOilRgbPairs=()=>new Float32Array(192);var ATELIER_RGB_PAIRS=[];' + code + ';this.LiveWC=LiveWC;this.HairLab=HairLab;' + (specOff ? 'WC_SPECS.round.evenFix=false;' : ''), ctx);
  const {LiveWC, HairLab} = ctx; LiveWC.init(gl);
  const canvas = {width: W, height: H, getContext: () => ({getImageData: () => ({data: new Uint8Array(4)})})};
  const maps = Array.from({length: copies - 1}, (_, i) => { const t = 2 * Math.PI * (i + 1) / copies; return {c: Math.cos(t), s: Math.sin(t), t, flip: false, cx: 256, cy: 256}; });
  const hair = bundles ? {...HairLab.config({id: 'wc-round', wc: 'round', physics: {enabled: true, shape: 'round', count: 64, spring: 62, spread: 56, bend: 46, clump: 52}}), count: bundles, layout: 'own'} : null;
  assert.ok(LiveWC.begin({canvas}, W, H, 'round', maps, null, {hair, medium: {}, material: {}}));
  const start = log.length; let x = 300, y = 200;
  for (let i = 0; i < moves; i++) { clock += 1000 / 60; LiveWC.curve([x, y, x + 2, y + .5, x + 4, y + 1, x + 6, y + 1.5], size, .8, .8, 0, 0, [.2, .3, .6, 1], 1, 1, i, false, 1, 1, null, 0, 0, clock); x += 6; y += 1.5; LiveWC.step(); }
  return {calls: log.slice(start), collides};
}
// The buffer a collide writes is the one the next collide must read, or the visible buffer stops being simulated.
const chained = c => c.slice(1).every((s, i) => s.from === c[i].to);

test('Watercolor: with an even number of pieces each collide reads what the last collide wrote', () => {
  for (const copies of [2, 4]) {
    const on = run({copies, bundles: 9, evenFix: 1}), off = run({copies, bundles: 9, evenFix: 0});
    assert.ok(on.collides.length > 20 && chained(on.collides), copies + ' copies with the fix');
    assert.ok(!chained(off.collides), copies + ' copies without the fix shows the old ordering');
  }
  assert.ok(chained(run({copies: 2, bundles: 9}).collides), 'on by default');
  assert.ok(!chained(run({copies: 2, bundles: 9, specOff: true}).collides), 'evenFix: false turns it off for that brush');
});

test('Watercolor: odd piece counts give the same GL calls with the even fix on or off', () => {
  for (const [copies, bundles] of [[1, 9], [3, 9], [1, 0]]) {
    const on = run({copies, bundles, evenFix: 1}), off = run({copies, bundles, evenFix: 0});
    assert.ok(chained(on.collides), copies + ' copies');
    assert.equal(on.calls.length, off.calls.length);
    assert.deepEqual(on.calls, off.calls);
  }
});
