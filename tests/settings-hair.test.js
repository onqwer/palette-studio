const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../app.js'),'utf8');
const code = source.slice(source.indexOf('function soundSettings('), source.indexOf('const settings = soundSettings('));
const sound = new Function(code + ';return soundSettings;')();
const base = {recent: [], color: '#000000', color2: '#ffffff', tools: {brush: {brushId: 'ink', size: 14, opacity: 1}}};
// The same write that HairLab.show() does for every bristle control.
const save = (settings, id, k, v) => { 'use strict'; (settings.hair ??= {})[id] = {...settings.hair[id], [k]: v}; };

test('Damaged bristle settings are dropped so the next slider move can save', () => {
  for (const hair of ['abc', 5, true, [], [{count: 9}]]) {
    const s = sound(base, {hair});
    assert.equal('hair' in s, false, JSON.stringify(hair));
    save(s, 'phys-wc-round', 'count', 20);
    assert.deepEqual(s.hair, {'phys-wc-round': {count: 20}});
    assert.deepEqual(JSON.parse(JSON.stringify(s)).hair, {'phys-wc-round': {count: 20}});
  }
  const s = sound(base, {hair: {'phys-wc-round': 'x', 'phys-oil-flat': [1], 'phys-oil-round': null, 'phys-wc-flat': {count: 12, layout: 'line'}}});
  assert.deepEqual(s.hair, {'phys-wc-flat': {count: 12, layout: 'line'}});
});

test('Sound bristle settings pass through unchanged', () => {
  const hair = {'phys-wc-round': {count: 30, enabled: true}, 'wc-soft': {layout: 'oval'}};
  assert.deepEqual(sound(base, {hair: structuredClone(hair)}).hair, hair);
  assert.equal('hair' in sound(base, {}), false);
  assert.equal('hair' in sound(base, {hair: null}), false);
});

test('Without the check a string in settings.hair throws on save', () => {
  assert.throws(() => save({hair: 'abc'}, 'phys-wc-round', 'count', 20), TypeError);
});
