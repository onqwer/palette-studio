const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../localfile.js'), 'utf8').replace(/\r/g, '');

// localfile.js with a fake store and page; save results come from the list given.
function app(saves) {
  const db = { docs: new Map(), brushes: new Map(), palettes: new Map(), templates: new Map() }, log = [];
  const g = {
    console: { error() {}, warn() {} }, APP_VERSION: '0.1.35', doc: { id: 'open' }, Fonts: { list: [], tx: async () => [], use: async () => {} },
    idbS: async (store, mode, fn) => { let out; fn({ get: k => { out = db[store].get(k); }, put: v => { log.push(`put ${store} ${v.id}`); db[store].set(v.id, v); }, getAllKeys: () => { out = []; } }); return out; },
    settleSave: async () => { const r = saves.length ? saves.shift() : { ok: true }; log.push('settleSave ' + (r.ok ? 'ok' : r.reason)); return r; },
    leaveMsg: (r, what) => `저장되지 않아 ${what} 않았어요`, galDir: () => null, stageRecord: async () => {},
    BrushShelf: { importItems: async () => {}, exportItems: () => [] }, localStorage: { length: 0, key: () => null, getItem: () => null, setItem: k => log.push('set ' + k) },
    location: { reload: () => log.push('RELOAD') }, alert: m => log.push('alert ' + m.split('\n')[1]), confirm: () => true, progress() {}, toast: m => log.push('toast ' + m),
    $: () => ({ classList: { contains: () => true, add() {} } }), showGallery() {}, openDoc: async () => true, closePanels() {}, module: { exports: {} },
  };
  g.idb = (mode, fn) => g.idbS('docs', mode, fn);
  const names = Object.keys(g);
  const m = new Function(...names, 'let exporting = false;' + source.replace("'use strict';", '') + ';return { PackFile, LocalFile };')(...names.map(n => g[n]));
  const P = m.PackFile, backup = [m.LocalFile.info('all'), P.record({ k: 'settings' }, { 'palette.settings': '{}' }), P.record({ k: 'brushes', id: 'b1', name: 'B' }, { id: 'b1', name: 'B' }),
    P.record({ k: 'palettes', id: 'p1', name: 'P' }, { id: 'p1', name: 'P' }), P.record({ k: 'docs', id: 'd1', name: 'A', folder: false, updated: 5 }, { id: 'd1', name: 'A', w: 4, h: 4, updated: 5, layers: [{ png: new Uint8Array([1]).buffer }] }),
    P.record({ k: 'docs', id: 'd2', name: 'B', folder: false, updated: 5 }, { id: 'd2', name: 'B', w: 4, h: 4, updated: 5, layers: [{ png: new Uint8Array([1]).buffer }] })];
  const open = async pick => { m.LocalFile.ask = async () => new Set(pick); return m.LocalFile.open(new File([await P.file(backup).arrayBuffer()], 'b.palette')); };
  return { log, open };
}

for (const pick of [['brushes'], ['palettes'], ['brushes', 'palettes']]) {
  test(`Restoring only ${pick.join(' and ')} saves the open artwork before the app opens again`, async () => {
    const s = app([]); await s.open(pick);
    const saved = s.log.indexOf('settleSave ok'), reload = s.log.indexOf('RELOAD');
    assert.ok(saved >= 0, s.log.join(' | '));
    assert.ok(saved < s.log.findIndex(x => x.startsWith('put ')), 'before anything is written');
    assert.ok(reload > saved);
  });
}

test('If the open artwork cannot be saved, nothing is restored and the app is not reloaded', async () => {
  const s = app([{ ok: false, reason: 'error' }]); await s.open(['brushes']);
  assert.ok(!s.log.includes('RELOAD')); assert.ok(!s.log.some(x => x.startsWith('put ')));
  assert.ok(s.log.some(x => x.startsWith('toast ') && x.includes('저장되지 않아')), s.log.join(' | '));
});

test('Edits that could not be saved by the end keep the app from reloading', async () => {
  const s = app([{ ok: true }, { ok: false, reason: 'editing' }]); await s.open(['brushes']);
  assert.ok(!s.log.includes('RELOAD')); assert.ok(s.log.includes('put brushes b1'));
  assert.ok(s.log.some(x => x.startsWith('alert ') && x.includes('다시 열지 않았어요')));
});

test('Artworks alone are restored without a reload, settings as before', async () => {
  const a = app([]); await a.open(['docs']);
  assert.ok(!a.log.includes('RELOAD')); assert.ok(!a.log.some(x => x.startsWith('settleSave')));
  const b = app([]); await b.open(['settings']);
  assert.ok(b.log[0] === 'settleSave ok' && b.log.includes('RELOAD'));
});
