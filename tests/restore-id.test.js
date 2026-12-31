const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../localfile.js'), 'utf8').replace(/\r/g, '');

// localfile.js with a fake store and page, as the app calls it.
function app(records, pick) {
  const db = new Map(records.map(r => [r.id, structuredClone(r)])), log = [];
  const g = {
    console: { error() {}, warn() {} }, APP_VERSION: '0.1.35', doc: null, Fonts: { list: [], tx: async () => [], use: async () => {} },
    idbS: async (store, mode, fn) => { let out; fn({ get: k => { if (k === undefined) throw new Error('DataError'); out = store === 'docs' ? structuredClone(db.get(k)) : undefined; }, put: v => { if (store === 'docs') db.set(v.id, structuredClone(v)); }, getAllKeys: () => { out = []; } }); return out; },
    settleSave: async () => ({ ok: true }), leaveMsg: () => '', galDir: () => null,
    stageRecord: async r => { if (!r || !Array.isArray(r.layers) || !r.layers.length || !(r.w > 0)) throw new Error('작품 기록이 손상됐어요'); },
    BrushShelf: { importItems: async () => {}, exportItems: () => [] }, localStorage: { length: 0, key: () => null, getItem: () => null, setItem() {} },
    location: { reload() {} }, alert: m => log.push(m), confirm: () => true, progress() {}, toast: m => log.push(m), $: () => ({ classList: { contains: () => true, add() {} } }),
    showGallery() {}, openDoc: async id => { log.push('open ' + id); return true; }, closePanels() {}, module: { exports: {} },
  };
  g.idb = (mode, fn) => g.idbS('docs', mode, fn);
  const app = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, ''), at = app.indexOf('async function inTrash(id)');
  g.inTrash = new Function('idb', app.slice(at, app.indexOf('\n}', at) + 2) + ';return inTrash;')(g.idb);
  g.Gallery = { edit: async (ids, fn) => { for (const id of ids) { const r = db.get(id); if (r) fn(r); } } };
  const names = Object.keys(g);
  const m = new Function(...names, 'let exporting = false;' + source.replace("'use strict';", '') + ';return { PackFile, LocalFile };')(...names.map(n => g[n]));
  m.LocalFile.ask = async list => new Set(pick || list.map(e => e.meta.k));
  const open = async recs => m.LocalFile.open(new File([await m.PackFile.file([m.LocalFile.info('all'), ...recs]).arrayBuffer()], 'x.palette'));
  return { ...m, db, log, open };
}
const art = (id, name, updated, extra) => ({ id, name, w: 4, h: 4, updated, layers: [{ name: 'a', png: new Uint8Array([1]).buffer }], ...extra });

test('A backup whose inner id differs does not overwrite another artwork', async () => {
  const s = app([art('mine', '내 작품', 1)]), P = s.PackFile;
  await s.open([P.record({ k: 'docs', id: 'other', name: 'x', folder: false, updated: 9 }, art('mine', '남의 작품', 9)), P.record({ k: 'docs', id: 'd2', name: 'y', folder: false, updated: 9 }, art('d2', '둘째', 9))]);
  assert.equal(s.db.get('mine').name, '내 작품');
  assert.equal(s.db.get('other').name, '남의 작품');
  assert.equal(s.db.size, 3);
});

test('Opening one artwork file whose inner id differs adds it beside the existing one', async () => {
  const s = app([art('mine', '내 작품', 1)]);
  await s.open([s.PackFile.record({ k: 'docs', id: 'mine2', name: 'x', folder: false, updated: 9 }, art('mine', '들어온 작품', 9))]);
  assert.equal(s.db.get('mine').name, '내 작품');
  assert.ok(s.log.includes('open mine2'));
});

test('A record that says folder outside and artwork inside is not written', async () => {
  const s = app([art('mine', '내 작품', 1)]);
  await s.open([s.PackFile.record({ k: 'docs', id: 'fX', name: 'x', folder: true, updated: 9 }, art('mine', '폴더인 척', 9)), s.PackFile.record({ k: 'docs', id: 'd2', name: 'y', folder: false, updated: 9 }, art('d2', '둘째', 9)), s.PackFile.record({ k: 'docs', id: 'd3', name: 'z', folder: false, updated: 9 }, art('d3', '셋째', 9))]);
  assert.equal(s.db.get('mine').name, '내 작품'); assert.ok(!s.db.has('fX'));
});

test('Normal backups still keep their ids: folders hold their artworks, a second restore adds nothing', async () => {
  const s = app([]), P = s.PackFile;
  const recs = () => [P.record({ k: 'docs', id: 'f1', name: 'F', folder: true, updated: 2 }, { id: 'f1', folder: true, name: 'F', w: 0, h: 0, updated: 2 }),
    P.record({ k: 'docs', id: 'd1', name: 'A', folder: false, updated: 5 }, art('d1', 'A', 5, { dir: 'f1' })), P.record({ k: 'docs', id: 'd2', name: 'B', folder: false, updated: 5 }, art('d2', 'B', 5))];
  await s.open(recs()); await s.open(recs());
  assert.deepEqual([...s.db.keys()].sort(), ['d1', 'd2', 'f1']); assert.equal(s.db.get('d1').dir, 'f1');
});
