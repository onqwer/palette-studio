const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../app.js'), 'utf8').replace(/\r/g, '');
const from = source.includes('const DocGuard = {') ? source.indexOf('const DocGuard = {') : source.indexOf('async function saveDoc()');
const code = source.slice(from, source.indexOf('async function settleSave()'));

// One device: IndexedDB, localStorage and Web Locks are shared by every window of the app.
function device() {
  const db = new Map(), ls = new Map(), held = new Set(), queue = new Map();
  const locks = {
    async request(name, opt, cb) {
      if (typeof opt === 'function') { cb = opt; opt = {}; }
      if (held.has(name) && opt.signal) opt.signal.addEventListener('abort', () => { for (const f of queue.get(name) || []) f(); queue.delete(name); });
      if (opt.ifAvailable && held.has(name)) return cb(null);
      while (held.has(name)) { if (opt.signal?.aborted) throw new Error('AbortError'); await new Promise(r => (queue.get(name) || queue.set(name, []).get(name)).push(r)); }
      held.add(name);
      try { return await cb({ name }); } finally { held.delete(name); const q = queue.get(name); if (q && q.length) q.shift()(); }
    },
  };
  const localStorage = { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
  return { db, ls, locks, localStorage, held };
}
const tick = () => new Promise(r => setImmediate(r));

// One window: its own copy of the open artwork and of saveDoc's state.
function openWindow(dev, rec, clock) {
  const toasts = [], g = {
    doc: { id: rec.id, name: rec.name, ink: rec.ink, base: rec.updated },
    navigator: { locks: dev.locks }, localStorage: dev.localStorage,
    idb: async (mode, fn) => { await tick(); fn({ put: v => dev.db.set(v.id, structuredClone(v)) }); await tick(); },
    docRecordOf: async d => { await tick(); return { id: d.id, name: d.name, ink: d.ink, updated: clock.now() }; },
    store: { save() {} }, toast: m => toasts.push(m), liveBake() {}, retrySave() {}, console: { error() {}, warn() {} },
  };
  const names = Object.keys(g);
  const w = new Function(...names, `let saving = null, dirty = true, editSeq = 1, retryN = 0, retryT = null, stroke = null, floatState = null, loadingDoc = false, autosaveT = null;
    ${code}
    return { save: () => { dirty = true; editSeq++; return saveDoc(); }, guard: typeof DocGuard === 'undefined' ? null : DocGuard, get doc() { return doc; } };`)(...names.map(n => g[n]));
  w.toasts = toasts; w.draw = ink => { w.doc.ink = ink; };
  return w;
}

test('Two windows on one artwork keep both drawings: the later writer saves a copy', async () => {
  const dev = device(), clock = { t: 1000, now() { return ++this.t; } };
  const rec = { id: 'd1', name: '그림', ink: 'base', updated: 1000 };
  dev.db.set('d1', rec);
  const A = openWindow(dev, rec, clock), B = openWindow(dev, rec, clock);
  A.draw('A의 획'); assert.equal((await A.save()).ok, true);
  B.draw('B의 획'); assert.equal((await B.save()).ok, true);
  const inks = [...dev.db.values()].map(r => r.ink).sort();
  assert.deepEqual(inks, ['A의 획', 'B의 획'], 'neither window\'s strokes are lost');
  assert.equal(dev.db.get('d1').ink, 'A의 획', 'the original keeps the first save');
  assert.notEqual(B.doc.id, 'd1'); assert.match(B.doc.name, /다른 창/);
  B.draw('B의 두 번째 획'); await B.save();
  A.draw('A의 두 번째 획'); await A.save();
  assert.equal(dev.db.get('d1').ink, 'A의 두 번째 획');
  assert.equal(dev.db.get(B.doc.id).ink, 'B의 두 번째 획');
  assert.equal(dev.db.size, 2);
});

test('Saves that start together cannot both pass the check', async () => {
  const dev = device(), clock = { t: 1000, now() { return ++this.t; } };
  const rec = { id: 'd1', name: '그림', ink: 'base', updated: 1000 };
  dev.db.set('d1', rec);
  const A = openWindow(dev, rec, clock), B = openWindow(dev, rec, clock);
  A.draw('A'); B.draw('B');
  await Promise.all([A.save(), B.save()]);
  assert.deepEqual([...dev.db.values()].map(r => r.ink).sort(), ['A', 'B']);
});

test('A window that opened the artwork second is told; whichever saves second gets the copy', async () => {
  const dev = device(), clock = { t: 1000, now() { return ++this.t; } };
  const rec = { id: 'd1', name: '그림', ink: 'base', updated: 1000 };
  dev.db.set('d1', rec);
  const A = openWindow(dev, rec, clock), B = openWindow(dev, rec, clock);
  assert.ok(A.guard && B.guard, 'DocGuard exists');
  A.guard.claim(A.doc); await tick();
  B.guard.claim(B.doc); await tick();
  assert.equal(B.toasts.length, 1); assert.equal(A.toasts.length, 0);
  // The first window may sit unused in the background: the second keeps saving in place.
  B.draw('B'); await B.save(); B.draw('B2'); await B.save();
  assert.equal(dev.db.get('d1').ink, 'B2'); assert.equal(B.doc.id, 'd1');
  A.draw('A'); await A.save();
  assert.equal(dev.db.get('d1').ink, 'B2', 'the stale first window does not overwrite');
  assert.equal(dev.db.get(A.doc.id).ink, 'A');
  assert.equal(A.toasts.length, 1);
});

test('One window alone saves in place, and its mark does not travel in backups', async () => {
  const dev = device(), clock = { t: 1000, now() { return ++this.t; } };
  const rec = { id: 'd1', name: '그림', ink: 'base', updated: 1000 };
  dev.db.set('d1', rec);
  const A = openWindow(dev, rec, clock);
  for (const ink of ['1', '2', '3']) { A.draw(ink); await A.save(); }
  assert.deepEqual([...dev.db.keys()], ['d1']); assert.equal(dev.db.get('d1').ink, '3'); assert.equal(A.toasts.length, 0);
  for (const k of dev.ls.keys()) assert.ok(!k.startsWith('palette.'), k);
});

test('Opening and new canvases claim the artwork, a gallery export does not', () => {
  assert.match(source, /store\.save\('lastDoc', doc\.id\);\n  if \(!loadingDoc\) DocGuard\.claim\(doc\);/);
  assert.match(source, /refreshAll\(\);\n  DocGuard\.claim\(doc\);\n\}\nfunction allocBuffers/);
  assert.match(source, /layers: \[\], active: 0, base: asNew \? 0 : rec\.updated \|\| 0 \};/);
  const lf = fs.readFileSync(require.resolve('../localfile.js'), 'utf8').replace(/\r/g, '');
  assert.match(lf, /id = doc \? doc\.id : id; \}/, 'an artwork file is made from the copy this window saved');
});

test('A window put to sleep during its save does not stop the other window from saving', async () => {
  const dev = device(), clock = { t: 1000, now() { return ++this.t; } };
  const rec = { id: 'd1', name: '그림', ink: 'base', updated: 1000 };
  dev.db.set('d1', rec); dev.held.add('palette-save:d1');
  const A = openWindow(dev, rec, clock); A.guard.WAIT = 20; A.draw('A');
  assert.equal((await A.save()).ok, true); assert.equal(dev.db.get('d1').ink, 'A');
});

test('Erasing an artwork drops its save mark, so an old backup of it saves in place', () => {
  const dev = device(), w = openWindow(dev, { id: 'd1', updated: 5 }, { now: () => 9 });
  w.guard.mark('d1', 100); assert.equal(w.guard.stale(w.doc), true);
  w.guard.drop(['d1']); assert.equal(w.guard.stale(w.doc), false);
});
