const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = f => fs.readFileSync(require.resolve('../'+f),'utf8');
test('Every file names the same release',()=>{
  const version=src('app.js').match(/APP_VERSION = '([\d.]+)'/)[1];
  assert.ok(src('sw.js').includes("'palette-studio-v"+version+"'"));
  assert.ok(src('localfile.js').includes("'palette-studio-v' + APP_VERSION"));
  for (const file of ['index.html','update.html']) {
    const found=[...src(file).matchAll(/\?v=([\d.]+)/g)].map(m=>m[1]);
    assert.ok(found.length);
    assert.deepEqual([...new Set(found)],[version],file);
  }
});
