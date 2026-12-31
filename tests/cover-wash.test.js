const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, '');
const body = app.slice(app.indexOf('function coverWash('), app.indexOf('const brushBlend'));

test('Covering the dried wash cannot evict the wet one that was just made', () => {
  const wet = { tex: 1, used: true }, dried = { tex: 2 }, made = [], got = {};
  const LiveWC = { waterOf: () => wet, driedOf: () => dried, setWater: (l, w) => { got.wet = w; }, setDried: (l, d) => { got.dried = d; },
    // Like the real one on a large canvas: anything not in use goes as soon as another is made.
    coverWater: k => { for (const v of made) if (!v.used) v.tex = null; const n = { ...k, tex: 9, used: false }; made.push(n); return n; } };
  const px = { data: new Uint8ClampedArray(4) }, after = { data: new Uint8ClampedArray([1, 1, 1, 255]) }, e = { undo() {}, redo() {} };
  new Function('LiveWC', body + 'return coverWash;')(LiveWC)({}, { x: 0, y: 0, w: 1, h: 1 }, px, { image: after, oil: { after: { z: [1] } } }, e);
  assert.equal(got.wet.tex, 9); assert.equal(got.dried.tex, 9);
  e.undo(); assert.equal(got.wet, wet); assert.equal(got.dried, dried);
});
