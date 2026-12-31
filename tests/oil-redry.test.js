const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(require.resolve('../' + f), 'utf8').replace(/\r/g, '');
const oil = new Function(read('oil.js') + ';return Oil;')();

// The lines of app.js that set the layer's drying clock when an oil stroke is committed.
const block = read('app.js').match(/const priorClock = L\.oilClock,[\s\S]*?L\.oilClock = clock;/);
const commit = (L, drying, now) => {
  const real = Date.now; Date.now = () => now;
  try { new Function('L', 'st', 'Oil', block[0])(L, { oilMedium: oil.medium({ drying }) }, oil); } finally { Date.now = real; }
};

test('A brush with automatic drying off does not wet a layer that dried by itself', () => {
  assert.ok(block, 'oil commit block not found in app.js');
  const L = {};
  commit(L, 100, 0);                              // a drying brush: 5 seconds
  assert.equal(oil.wetness(L, 2500), .5);
  assert.equal(oil.wetness(L, 9000), 0);          // dried by the clock
  commit(L, 0, 9000);                             // same layer, brush with drying off
  assert.equal(oil.wetness(L, 9000), 0);
  assert.equal(oil.wetness(L, 60000), 0);
  // Still drying: the clock keeps running instead of jumping back to wet for good.
  const M = {};
  commit(M, 100, 0); commit(M, 0, 1000);
  assert.equal(oil.wetness(M, 2500), .5);
  assert.equal(oil.wetness(M, 9000), 0);
  // A layer that never had a clock stays wet, a dried one stays dried.
  const N = {}; commit(N, 0, 0); assert.equal(oil.wetness(N, 1e9), 1);
  const D = { oilDry: true }; commit(D, 0, 0); commit(D, 100, 0); assert.equal(oil.wetness(D, 0), 0);
});

test('Brushes that dry restart the clock exactly as before', () => {
  const before = (L, drying, now) => { const duration = oil.drySeconds(drying) * 1000; return duration && !L.oilDry ? { start: now, duration } : null; };
  for (let drying = 1; drying <= 100; drying++) for (const oilDry of [false, true]) for (const prior of [undefined, null, { start: 0, duration: 5000 }]) {
    const L = { oilDry, oilClock: prior };
    commit(L, drying, 4321);
    assert.deepEqual(L.oilClock, before({ oilDry }, drying, 4321), `drying ${drying} dry ${oilDry}`);
  }
});
