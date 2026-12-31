const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(require.resolve('../' + f), 'utf8').replace(/\r/g, '');
const DAY = 864e5;

function el() { const e = { classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, children: [], textContent: '', querySelector: () => el(), appendChild() {} }; return e; }
// The gallery with a fake store: records by id, as IndexedDB holds them.
function gallery(records) {
  const db = new Map(records.map(r => [r.id, structuredClone(r)])), erased = [];
  const g = {
    $: () => el(), document: { createElement: el, addEventListener() {}, removeEventListener() {} }, toast() {}, console: { error() {} },
    showGallery: async () => {}, withStore: job => job(), doc: null,
    idb: async (mode, fn) => { let out; fn({ get: k => { out = structuredClone(db.get(k)); }, put: v => db.set(v.id, structuredClone(v)), delete: k => { erased.push(k); db.delete(k); } }); return out; },
  };
  const names = Object.keys(g);
  const api = new Function(...names, read('gallery.js').replace("'use strict';", '') + ';return { GalTree, Gallery };')(...names.map(n => g[n]));
  return { ...api, db, erased, all: () => [...db.values()] };
}
const settle = () => new Promise(r => setTimeout(r, 10));

test('A folder that runs out does not take an artwork deleted later on its own', async () => {
  const now = Date.now();
  const s = gallery([
    { id: 'fF', folder: true, name: 'F', trashed: now - 31 * DAY },
    { id: 'dIn', name: '폴더와 함께', dir: 'fF', updated: 1 },
    { id: 'dLater', name: '나중에 삭제', dir: 'fF', trashed: now - 5 * DAY, updated: 1 },
  ]);
  s.Gallery.inTrash = true;
  const shown = s.Gallery.view(s.all()); await settle();
  assert.deepEqual(s.erased.sort(), ['dIn', 'fF']);
  assert.ok(s.db.has('dLater'), 'still in the trash');
  assert.deepEqual(shown.map(r => r.id), ['dLater']);
  assert.equal(s.GalTree.daysLeft(shown[0], now), 25, 'and the days shown are the days it keeps');
  // Restoring it later puts it at the top level, since its folder is gone.
  await s.Gallery.restore(['dLater']);
  assert.equal(s.db.get('dLater').dir, undefined); assert.equal(s.db.get('dLater').trashed, undefined);
});

test('What sits in a folder deleted later stays with that folder', async () => {
  const now = Date.now();
  const s = gallery([
    { id: 'fA', folder: true, name: 'A', trashed: now - 40 * DAY },
    { id: 'fB', folder: true, name: 'B', dir: 'fA', trashed: now - 2 * DAY },
    { id: 'dB', name: 'B 안', dir: 'fB', updated: 1 },
  ]);
  s.Gallery.inTrash = true; s.Gallery.view(s.all()); await settle();
  assert.deepEqual(s.erased, ['fA']); assert.ok(s.db.has('fB') && s.db.has('dB'));
});

test('Folders inside each other in a ring come back to the top level', async () => {
  const s = gallery([
    { id: 'fA', folder: true, name: 'A', dir: 'fB' },
    { id: 'fB', folder: true, name: 'B', dir: 'fA' },
    { id: 'fS', folder: true, name: '자기 안', dir: 'fS' },
    { id: 'd1', name: 'A 안 그림', dir: 'fA', updated: 1 },
  ]);
  const root = s.Gallery.view(s.all()).map(r => r.id).sort(); await settle();
  assert.deepEqual(root, ['fA', 'fS']);
  assert.equal(s.db.get('fA').dir, undefined, 'saved, not only shown'); assert.equal(s.db.get('fB').dir, 'fA'); assert.equal(s.db.get('fS').dir, undefined);
  assert.deepEqual(s.GalTree.list(s.all(), 'fA').map(r => r.id).sort(), ['d1', 'fB']);
  assert.equal(s.erased.length, 0);
});

// Backup restore with a fake store, as in the app.
function restorer(records) {
  const db = new Map(records.map(r => [r.id, structuredClone(r)]));
  const g = {
    console: { error() {}, warn() {} }, APP_VERSION: '0.1.35', doc: null, Fonts: { list: [], tx: async () => [], use: async () => {} },
    idbS: async (store, mode, fn) => { let out; fn({ get: k => { out = store === 'docs' ? structuredClone(db.get(k)) : undefined; }, put: v => { if (store === 'docs') db.set(v.id, structuredClone(v)); }, getAllKeys: () => { out = []; } }); return out; },
    settleSave: async () => ({ ok: true }), leaveMsg: () => '', galDir: () => null, stageRecord: async () => {},
    BrushShelf: { importItems: async () => {}, exportItems: () => [] }, localStorage: { length: 0, key: () => null, getItem: () => null, setItem() {} },
    location: { reload() {} }, alert() {}, confirm: () => true, progress() {}, toast() {}, $: () => ({ classList: { contains: () => true, add() {} } }),
    showGallery() {}, openDoc: async () => true, closePanels() {}, module: { exports: {} },
  };
  g.idb = (mode, fn) => g.idbS('docs', mode, fn);
  const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, ''), at = app.indexOf('async function inTrash(id)');
  g.inTrash = new Function('idb', app.slice(at, app.indexOf('\n}', at) + 2) + ';return inTrash;')(g.idb);
  g.Gallery = { edit: async (ids, fn) => { for (const id of ids) { const r = db.get(id); if (r) fn(r); } } };
  const names = Object.keys(g);
  const m = new Function(...names, 'let exporting = false;' + read('localfile.js').replace("'use strict';", '') + ';return { PackFile, LocalFile };')(...names.map(n => g[n]));
  m.LocalFile.ask = async list => new Set(list.map(e => e.meta.k));
  return { ...m, db };
}
const docRec = (id, dir) => ({ id, name: id, w: 4, h: 4, updated: 7, ...(dir ? { dir } : {}), layers: [{ name: 'a', png: new Uint8Array([1]).buffer }] });

test('An artwork restored into a folder deleted here shows, in or out of the folder', async () => {
  const now = Date.now(), here = [{ id: 'fF', folder: true, name: 'F', trashed: now - 29 * DAY }, { id: 'fOk', folder: true, name: 'ok' }];
  const made = withFolder => { const s = restorer(here), P = s.PackFile; return { s, file: P.file([s.LocalFile.info('all'),
    ...(withFolder ? [P.record({ k: 'docs', id: 'fF', name: 'F', folder: true, updated: 3 }, { id: 'fF', folder: true, name: 'F', updated: 3 })] : []),
    P.record({ k: 'docs', id: 'dC', name: 'C', folder: false, updated: 7 }, docRec('dC', 'fF')),
    P.record({ k: 'docs', id: 'dK', name: 'K', folder: false, updated: 7 }, docRec('dK', 'fOk'))]) }; };
  const { GalTree } = gallery([]);
  for (const withFolder of [true, false]) {
    const { s, file } = made(withFolder); await s.LocalFile.open(new File([await file.arrayBuffer()], 'b.palette'));
    const all = [...s.db.values()], m = GalTree.map(all);
    // A backup that holds the folder brings it back with its work; without it the work goes to the top level.
    assert.equal(s.db.get('dC').dir, withFolder ? 'fF' : undefined);
    assert.ok(!GalTree.hidden(s.db.get('dC'), m)); assert.ok(!GalTree.doomed(all, now + 2 * DAY).has('dC'));
    assert.equal(s.db.get('dK').dir, 'fOk', 'a folder in use keeps what is restored into it');
  }
});

test('Folders restored child first keep their nesting; one under a deleted folder moves to the top', async () => {
  const s = restorer([{ id: 'fT', folder: true, name: 'T', trashed: 1 }, { id: 'fP', folder: true, name: 'P', trashed: 1 }]), P = s.PackFile;
  const F = (id, dir) => P.record({ k: 'docs', id, name: id, folder: true, updated: 3 }, { id, folder: true, name: id, updated: 3, dir });
  const file = P.file([s.LocalFile.info('all'), F('fA', 'fP'), F('fP'), F('fB', 'fT'), P.record({ k: 'docs', id: 'd1', name: '1', folder: false, updated: 7 }, docRec('d1', 'fB')), P.record({ k: 'docs', id: 'd2', name: '2', folder: false, updated: 7 }, docRec('d2', 'fA'))]);
  await s.LocalFile.open(new File([await file.arrayBuffer()], 'b.palette'));
  assert.equal(s.db.get('fA').dir, 'fP'); assert.equal(s.db.get('d2').dir, 'fA');
  assert.equal(s.db.get('fB').dir, undefined); assert.equal(s.db.get('d1').dir, 'fB');
});
