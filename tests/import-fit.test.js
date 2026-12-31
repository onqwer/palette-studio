const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, '');
const m = app.match(/function importFit\(W0, H0, fits\) \{[\s\S]*?\n\}/);
const importFit = m && new Function(m[0] + '\nreturn importFit;')();
const never = () => false, area = max => (w, h) => w * h <= max, always = () => true;

test('Image import has a fit check', () => assert.ok(importFit, 'importFit in app.js'));

test('Used-up memory refuses the import instead of making a tiny document', () => {
  for (const [w, h] of [[4032, 3024], [6000, 4000], [20000, 15000], [300000, 16], [800, 600]]) {
    const r = importFit(w, h, never);
    assert.ok(r.error, `${w}x${h}`); assert.match(r.error, /메모리가 부족/); assert.equal(r.w, undefined);
  }
});

test('A shrink to the device limit is reported so the user can choose', () => {
  assert.deepEqual(importFit(6000, 4000, area(16777216)), { w: 4800, h: 3200, shrunk: true });
  assert.equal(importFit(4032, 3024, (w, h) => w <= 600).shrunk, true);
  assert.deepEqual(importFit(20000, 15000, area(16777216)), { w: 4194, h: 3146, shrunk: true });
});

test('An image that fits opens at full size', () => {
  assert.deepEqual(importFit(4032, 3024, always), { w: 4032, h: 3024, shrunk: false });
  assert.deepEqual(importFit(300000, 16, always), { w: 300000, h: 16, shrunk: false });
  assert.deepEqual(importFit(64, 48, always), { w: 64, h: 48, shrunk: false });
});

test('The import path asks before shrinking and a cancel is not shown as a failure', () => {
  const read = app.slice(app.indexOf('async function readImportFile('), app.indexOf('async function importAsDoc('));
  assert.match(read, /importFit\(/);
  assert.match(read, /fit\.shrunk && !confirm\(/);
  for (const name of ['async function importAsDoc(', 'async function importAsTemplate(']) {
    const body = app.slice(app.indexOf(name), app.indexOf('\n}', app.indexOf(name)));
    assert.match(body, /importFailed\(err\)/, name);
  }
});
