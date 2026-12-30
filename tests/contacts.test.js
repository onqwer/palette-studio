const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../app.js'),'utf8');
const code = source.slice(source.indexOf('function markContact('), source.indexOf('function demoteToPalm('));

function load(showInput) {
  const contacts = new Map(), settings = {showInput}; let renders = 0;
  const api = new Function('contacts','settings','requestRender', code + ';return {markContact,dropContact};')(contacts, settings, () => renders++);
  return {...api, contacts, renders: () => renders};
}

test('A contact whose up never came is dropped by id or all at once', () => {
  const s = load(true);
  s.markContact(1, {x: 5, y: 5}, 'finger', 20); s.markContact(2, {x: 9, y: 9}, 'palm', 80);
  const before = s.renders();
  s.dropContact(1);
  assert.deepEqual([...s.contacts.keys()], [2]);
  assert.equal(s.renders(), before + 1);
  s.dropContact(1);
  assert.equal(s.renders(), before + 1, 'nothing left to redraw');
  s.dropContact();
  assert.equal(s.contacts.size, 0);
  assert.equal(s.renders(), before + 2);
  s.dropContact();
  assert.equal(s.renders(), before + 2);
});

test('Without the input overlay nothing is redrawn', () => {
  const s = load(false);
  s.markContact(3, {x: 1, y: 1}, 'pencil', 0); s.dropContact();
  assert.equal(s.contacts.size, 0); assert.equal(s.renders(), 0);
});

test('Lost capture and a hidden page clear contacts; up and cancel still end the pointer', () => {
  assert.match(source, /view\.addEventListener\('pointerup', pointerEnd\);/);
  assert.match(source, /view\.addEventListener\('pointercancel', pointerEnd\);/);
  assert.match(source, /view\.addEventListener\('lostpointercapture', e => dropContact\(e\.pointerId\)\);/);
  assert.match(source, /document\.addEventListener\('visibilitychange', \(\) => \{ if \(document\.hidden\) dropContact\(\); \}\);/);
});
