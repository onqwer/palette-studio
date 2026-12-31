const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, '');
const m = app.match(/function askName\(label, old\) \{[\s\S]*?\n\}/);
const ask = (answer) => { const toasts = []; const f = m && new Function('prompt', 'toast', m[0] + '\nreturn askName;')(() => answer, t => toasts.push(t)); return { name: f && f('이름', '옛 이름'), toasts }; };

test('Name prompts share one check', () => assert.ok(m, 'askName in app.js'));

test('A name of spaces alone is refused and the old name stays', () => {
  for (const blank of ['   ', '\t', ' \n ', '\u3000']) {
    const r = ask(blank); assert.equal(r.name, null, JSON.stringify(blank)); assert.equal(r.toasts.length, 1);
  }
});

test('Cancel and an emptied box change nothing without a message', () => {
  for (const a of [null, '']) { const r = ask(a); assert.equal(r.name, null); assert.equal(r.toasts.length, 0); }
});

test('Typed names are trimmed and kept', () => {
  assert.equal(ask('  하늘 연습 ').name, '하늘 연습');
  assert.equal(ask('레이어 2').name, '레이어 2');
});

test('Artwork, template, layer and group names all go through the check', () => {
  for (const label of ["'레이어 이름'", "'그룹 이름'", "'템플릿 이름'", "'이름'"]) {
    assert.ok(app.includes('askName(' + label), label);
    assert.ok(!app.includes('prompt(' + label + ','), 'no bare prompt for ' + label);
  }
});
