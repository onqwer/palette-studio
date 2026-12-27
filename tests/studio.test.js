const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const { files } = require('../assets/studio/library.json');

test('Studio preset counts and tool controls', () => {
  assert.equal(files.length, 186);
  assert.equal(new Set(files.map(f => f.settings.id)).size, 186);
  assert.equal(files.filter(f => f.settings.mix).length, 12);
  assert.equal(files.filter(f => f.settings.multi).length, 16);
  for (const { settings: b, flags } of files) {
    assert.ok(b.size > 0 && b.spacing >= 0 && b.opacity >= 0 && b.opacity <= 1, b.id);
    if (b.multi) assert.ok(flags.includes('reservoirMask'));
    if (b.mix) assert.ok(flags.includes('tipRawMask'));
  }
});

test('Offline pack includes all tools, shapes and paper textures', () => {
  const shell = vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8') + '\nSHELL', {
    self: {addEventListener() {}}
  });
  assert.equal(shell.length, new Set(shell).size);
  for (const name of shell) assert.ok(fs.existsSync(path.join(root,name)),name);
  for (const [folder,count] of [['icons',14],['shapes',12],['paper',20]]) {
    assert.equal(shell.filter(name => name.startsWith('assets/studio/'+folder+'/')).length,count);
  }
});
