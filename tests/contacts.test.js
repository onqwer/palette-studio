const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../app.js'),'utf8');
const code = source.slice(source.indexOf('function markContact('), source.indexOf('function demoteToPalm('));

function load() {
  const contacts = new Map(), ended = [];
  const api = new Function('contacts','settings','requestRender','pointerEnd', code + ';return {markContact,dropContact,dropStale};')(contacts, {showInput: false}, () => {}, e => { contacts.delete(e.pointerId); ended.push([e.pointerId, e.pointerType, e.type]); });
  return {...api, contacts, ended};
}

test('A contact whose up never came is ended by id or all at once, and only once', () => {
  const s = load();
  s.markContact(1, {x: 5, y: 5}, 'finger', 20); s.markContact(2, {x: 9, y: 9}, 'palm', 80); s.markContact(3, {x: 1, y: 1}, 'pencil', 0);
  s.dropContact(1); s.dropContact(1);
  assert.deepEqual(s.ended, [[1, 'touch', 'lostpointercapture']]);
  s.dropContact(); s.dropContact();
  assert.deepEqual(s.ended.slice(1), [[2, 'touch', 'lostpointercapture'], [3, 'pen', 'lostpointercapture']]);
});

test('A new pencil or a first finger ends older ones of its kind only', () => {
  const s = load(), at = {x: 0, y: 0};
  s.markContact(1, at, 'pencil', 0); s.markContact(2, at, 'palm', 80);
  s.dropStale({pointerId: 4, pointerType: 'pen', isPrimary: true});
  assert.deepEqual([...s.contacts.keys()], [2]);
  s.markContact(4, at, 'pencil', 0); s.dropStale({pointerId: 5, pointerType: 'touch', isPrimary: false});
  assert.deepEqual([...s.contacts.keys()], [2, 4], 'a second finger leaves the first one alone');
  s.dropStale({pointerId: 6, pointerType: 'touch', isPrimary: true});
  assert.deepEqual([...s.contacts.keys()], [4]);
});

test('Lost capture and a hidden page clear contacts; up and cancel still end the pointer', () => {
  assert.match(source, /view\.addEventListener\('pointerup', pointerEnd\);/);
  assert.match(source, /view\.addEventListener\('pointercancel', pointerEnd\);/);
  assert.match(source, /view\.addEventListener\('lostpointercapture', e => dropContact\(e\.pointerId\)\);/);
  assert.match(source, /document\.addEventListener\('visibilitychange', \(\) => \{ if \(document\.hidden\) dropContact\(\); \}\);/);
});
