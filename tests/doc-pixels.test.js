const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, '');
const code = app.slice(app.indexOf('const UNIT_IN = '), app.indexOf('const customDocSize'));
const docPixels = new Function(code + '\nreturn docPixels;')();
// +$('newPpi').value of an empty box is 0; a box with letters gives NaN.
const EMPTY = +'';

test('Pixel sizes do not need a resolution', () => {
  for (const ppi of [EMPTY, NaN, 0, -5, 30000]) {
    const r = docPixels(99.5, 8192.4, 'px', ppi);
    assert.equal(r.error, undefined, String(ppi));
    assert.deepEqual([r.w, r.h], [100, 8192]);
    assert.equal(r.ppi, 300);
  }
});

test('A resolution typed with pixel sizes is kept', () => {
  assert.deepEqual(docPixels(2000, 1500, 'px', 144), { w: 2000, h: 1500, ppi: 144 });
});

test('Print units still need a resolution', () => {
  for (const unit of ['in', 'cm', 'mm']) assert.match(docPixels(10, 10, unit, EMPTY).error, /해상도/, unit);
  assert.deepEqual(docPixels(8.5, 11, 'in', 300), { w: 2550, h: 3300, ppi: 300 });
  assert.deepEqual(docPixels(210, 297, 'mm', 300), { w: 2480, h: 3508, ppi: 300 });
});

test('Pixel size limits are unchanged', () => {
  for (const [w, h] of [[99, 100], [100, 8193], [NaN, 100], [0, 0]]) assert.match(docPixels(w, h, 'px', EMPTY).error, /100~8192/);
});
