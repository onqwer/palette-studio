'use strict';

const GalTree = {
  KEEP: 30 * 864e5,
  map: all => new Map(all.map(r => [r.id, r])),

  parent(r, m) { const p = r.dir && m.get(r.dir); return p && p.folder ? p : null; },
  hidden(r, m) { for (let n = 0; r && n < 100; n++) { if (r.trashed) return true; r = this.parent(r, m); } return false; },
  list(all, dir) { const m = this.map(all); return all.filter(r => !this.hidden(r, m) && (this.parent(r, m)?.id || null) === (dir || null)); },
  trash: all => all.filter(r => r.trashed),

  under(all, ids) {
    const out = new Set(ids);
    for (let grew = true; grew;) { grew = false; for (const r of all) if (r.dir && out.has(r.dir) && !out.has(r.id)) { out.add(r.id); grew = true; } }
    return out;
  },
  expired(all, now) { return all.filter(r => r.trashed && now - r.trashed > this.KEEP).map(r => r.id); },
  // What goes when trashed items run out: each one and what sits in it, but not an item deleted
  // later on its own (it keeps its own days left, and what is in it stays with it).
  doomed(all, now) {
    const out = new Set(this.expired(all, now));
    for (let grew = true; grew;) { grew = false; for (const r of all) if (r.dir && out.has(r.dir) && !out.has(r.id) && !r.trashed) { out.add(r.id); grew = true; } }
    return out;
  },
  // Folders that sit inside each other in a ring (two windows, an old backup) show nowhere.
  // One folder per ring is named here so it can go back to the top level.
  loops(all) {
    const m = this.map(all), out = new Set(), done = new Set();
    for (const r of all) {
      const path = []; let x = r;
      while (x && !done.has(x.id)) {
        const at = path.indexOf(x);
        if (at >= 0) { out.add(path.slice(at).map(p => String(p.id)).sort()[0]); break; }
        path.push(x); x = this.parent(x, m);
      }
      for (const p of path) done.add(p.id);
    }
    return [...out];
  },
  daysLeft: (r, now) => Math.max(0, Math.ceil((r.trashed + 30 * 864e5 - now) / 864e5)),

  canPut(all, ids, dir) { return !dir || !this.under(all, ids).has(dir); },
  folders(all, not) {
    const out = [], walk = (dir, depth) => { for (const f of this.list(all, dir).filter(r => r.folder && !not.has(r.id)).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'))) { out.push({ id: f.id, name: f.name, depth }); walk(f.id, depth + 1); } };
    walk(null, 1); return out;
  },
};
const Gallery = {
  dir: null, inTrash: false, picking: false, sel: new Set(), all: [], shown: [], seq: 0,
  newId(k) { return k + (Date.now() + this.seq++).toString(36); },
  get newDir() { return this.inTrash ? null : this.dir; },

  view(all) {
    const ring = GalTree.loops(all);
    if (ring.length) { all = all.map(r => ring.includes(r.id) ? (({ dir, ...x }) => x)(r) : r); this.edit(ring, r => { delete r.dir; }).catch(err => console.error('겹친 폴더 풀기', err)); }
    const gone = GalTree.doomed(all, Date.now());
    if (gone.size) { all = all.filter(r => !gone.has(r.id)); this.erase([...gone]).catch(err => console.error('기한 지난 항목 지우기', err)); }
    this.all = all; const m = GalTree.map(all), d = this.dir && m.get(this.dir);
    if (this.dir && (!d || GalTree.hidden(d, m))) this.dir = null;
    this.shown = this.inTrash ? GalTree.trash(all) : GalTree.list(all, this.dir);
    for (const id of [...this.sel]) if (!this.shown.some(r => r.id === id)) this.sel.delete(id);
    this.bars(); return this.shown;
  },
  bars() {
    const f = this.all.find(r => r.id === this.dir), nav = $('galNav'), q = id => nav.querySelector(id);
    q('#galBack').classList.toggle('hidden', !this.dir && !this.inTrash);
    q('#galWhere').textContent = this.inTrash ? '삭제된 항목' : f ? f.name : '내 작품';
    q('#galNewDir').classList.toggle('hidden', this.inTrash || this.picking);
    q('#galTrash').classList.toggle('hidden', this.inTrash || this.picking);
    q('#galPick').textContent = this.picking ? '완료' : '선택'; q('#galPick').classList.toggle('hidden', !this.shown.length && !this.picking);
    q('#galAll').classList.toggle('hidden', !this.picking); q('#galNone').classList.toggle('hidden', !this.picking);
    q('#galCount').textContent = this.picking ? `${this.sel.size}개 선택` : '';
    $('galNote').textContent = this.inTrash ? (this.shown.length ? '삭제한 파일은 30일 후에 영구적으로 제거됩니다.' : '삭제된 문서 없음') : this.dir && !this.shown.length ? '이 폴더는 비어 있습니다.' : '';
    $('gallery').classList.toggle('gal-sub-view', !!(this.dir || this.inTrash)); $('gallery').classList.toggle('gal-picking', this.picking);
    const b = $('galBatch'); b.classList.toggle('hidden', !this.picking);
    for (const x of b.children) { x.classList.toggle('hidden', (x.dataset.in === 'trash') !== this.inTrash); x.disabled = !this.sel.size; }
  },
  go(dir, trash) { this.dir = dir || null; this.inTrash = !!trash; this.picking = false; this.sel.clear(); return showGallery(); },
  back() { if (this.inTrash) return this.go(null); const f = this.all.find(r => r.id === this.dir); return this.go(f && f.dir); },
  toggle(id, card) { if (!this.sel.delete(id)) this.sel.add(id); card.classList.toggle('on', this.sel.has(id)); this.bars(); },

  dress(card, t, r, b) {
    for (const x of [b.ren, b.dup, b.pin, b.del]) x.remove();
    const run = x => ({ label: x.textContent, danger: x === b.del, run: () => x.onclick({ stopPropagation() {} }) });
    const items = this.inTrash
      ? [{ label: '복원', run: () => this.restore([r.id]) }, { label: '영구 삭제', danger: true, run: () => this.purge([r.id]) }]
      : [{ ...run(b.ren), label: '이름 바꾸기' }, ...(r.folder ? [] : [run(b.dup)]), run(b.pin), { label: '다른 폴더로 이동', run: () => this.pickDir([r.id], 'move') }, { label: '다른 폴더로 복사', run: () => this.pickDir([r.id], 'copy') },
        ...(r.folder ? [] : [{ label: '작품 파일로 저장 (.palette)', run: () => LocalFile.saveDoc(r.id) }]), ...(r.folder ? [] : [['png', 'PNG'], ['jpg', 'JPG'], ['psd', 'PSD'], ['pdf', 'PDF']].map(([k, n]) => ({ label: n + ' 내보내기', run: () => this.exportDoc(r.id, k) }))), run(b.del)];
    const more = document.createElement('button'); more.textContent = '⋯'; more.className = 'gal-more'; more.setAttribute('aria-label', '더 보기');
    more.onclick = ev => { ev.stopPropagation(); this.menu(more, items); };
    t.appendChild(more);
    const label = t.firstChild;
    if (r.folder) {
      label.textContent = (r.pinned ? '📌 ' : '') + r.name; card.classList.add('gal-dir');
      const box = document.createElement('div'); box.className = 'gal-stack';
      const kids = this.all.filter(k => k.dir === r.id && !k.trashed), pics = kids.filter(k => k.thumb instanceof Blob && k.thumb.size).slice(0, 4);
      for (const k of pics) { const i = document.createElement('img'), u = URL.createObjectURL(k.thumb); i.onload = i.onerror = () => URL.revokeObjectURL(u); i.src = u; box.appendChild(i); }
      if (!pics.length) { const s = document.createElement('span'); s.textContent = '폴더'; box.appendChild(s); }
      card.replaceChild(box, card.firstChild); label.textContent += ` · ${kids.length}개`;
    }
    if (this.inTrash) label.textContent += ` · ${GalTree.daysLeft(r, Date.now())}일 남음`;
    if (this.sel.has(r.id)) card.classList.add('on');
    const open = card.onclick;
    card.onclick = () => this.picking ? this.toggle(r.id, card) : this.inTrash ? toast('복원한 뒤에 열 수 있어요') : r.folder ? this.go(r.id) : open();
  },
  menu(at, items) {
    this.closeMenu();
    const m = document.createElement('div'); m.id = 'galMenu';
    for (const it of items) { const b = document.createElement('button'); b.textContent = it.label; if (it.danger) b.className = 'danger'; b.onclick = ev => { ev.stopPropagation(); this.closeMenu(); it.run(); }; m.appendChild(b); }
    $('gallery').appendChild(m);
    const a = at.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = clamp(a.right - w, 8, innerWidth - w - 8) + 'px'; m.style.top = (a.bottom + h + 8 > innerHeight ? Math.max(8, a.top - h - 4) : a.bottom + 4) + 'px';
    setTimeout(() => document.addEventListener('pointerdown', this.menuOut = e => { if (!m.contains(e.target)) this.closeMenu(); }, true));
  },
  closeMenu() { $('galMenu')?.remove(); if (this.menuOut) document.removeEventListener('pointerdown', this.menuOut, true); this.menuOut = null; },

  async edit(ids, fn) {
    for (const id of ids) await withStore(async () => { const full = await idb('readonly', st => st.get(id)); if (!full) return; fn(full); await idb('readwrite', st => st.put(full)); if (doc && doc.id === id) doc.dir = full.dir || null; });
  },
  async run(what, job) { try { await job(); } catch (err) { console.error(err); toast(`${what} 실패: ` + (err && err.message || err)); } this.picking = false; this.sel.clear(); return showGallery(); },
  leaveDoc(ids) {
    if (doc && GalTree.under(this.all, ids).has(doc.id)) { doc = null; dirty = false; clearTimeout(autosaveT); clearTimeout(retryT); store.save('lastDoc', null); }
  },
  trash(ids) { return this.run('삭제', async () => { const now = Date.now(); await this.edit(ids, r => { r.trashed = now; }); this.leaveDoc(ids); toast(`${ids.length}개를 삭제된 항목으로 옮겼어요`); }); },

  restore(ids) { return this.run('복원', async () => { const m = GalTree.map(this.all.map(r => ids.includes(r.id) ? { ...r, trashed: 0 } : r)); await this.edit(ids, r => { delete r.trashed; const p = r.dir && m.get(r.dir); if (r.dir && (!p || GalTree.hidden(p, m))) delete r.dir; }); toast(`${ids.length}개를 복원했어요`); }); },
  // The save mark goes too, or a work put back later from an old backup would count as out of date.
  async erase(ids) { await idb('readwrite', st => { for (const id of ids) st.delete(id); }); if (typeof DocGuard !== 'undefined') DocGuard.drop(ids); },
  purge(ids) {
    const gone = GalTree.under(this.all, ids), n = [...gone].filter(id => !this.all.find(r => r.id === id)?.folder).length;
    if (!confirm(`${n ? `작품 ${n}개를` : '빈 폴더를'} 영구히 삭제할까요? 되돌릴 수 없습니다.`)) return;
    return this.run('영구 삭제', () => this.erase([...gone]));
  },
  async newFolder(dir) {
    const name = (prompt('새 폴더 이름', '새 폴더') || '').trim(); if (!name) return null;
    const rec = { id: this.newId('f'), folder: true, name, w: 0, h: 0, updated: Date.now(), ...(dir ? { dir } : {}) };
    try { await idb('readwrite', st => st.put(rec)); } catch (err) { console.error(err); toast('폴더 만들기 실패: ' + (err && err.message || err)); return null; }
    return rec;
  },
  put(ids, dir, how) {
    if (!GalTree.canPut(this.all, ids, dir)) return toast('폴더를 자기 안으로 넣을 수 없어요');
    if (how === 'move') return this.run('이동', async () => { await this.edit(ids, r => { if (dir) r.dir = dir; else delete r.dir; }); toast(`${ids.length}개를 옮겼어요`); });
    return this.run('복사', async () => {
      while (saving) await saving;
      const all = this.all, m = GalTree.map(all), gone = new Set(), made = new Map();
      for (const id of GalTree.under(all, ids)) if (GalTree.hidden(m.get(id), m)) gone.add(id);
      for (const id of GalTree.under(all, ids)) if (!gone.has(id)) made.set(id, this.newId(m.get(id).folder ? 'f' : 'd'));
      for (const [id, to] of made) {
        const full = await idb('readonly', st => st.get(id)); if (!full) continue;
        const top = ids.includes(id), at = top ? dir : made.get(full.dir), rec = { ...full, id: to }; delete rec.dir; delete rec.pinned; if (at) rec.dir = at;
        if (top && (full.dir || null) === (dir || null)) rec.name = (full.name || '') + ' 사본';
        await idb('readwrite', st => st.put(rec));
      }
      toast(`${ids.length}개를 복사했어요`);
    });
  },
  pickDir(ids, how) {
    const list = [{ id: null, name: '내 작품', depth: 0 }, ...GalTree.folders(this.all, how === 'move' ? GalTree.under(this.all, ids) : GalTree.under(this.all, ids.filter(id => this.all.find(r => r.id === id)?.folder)))];
    const box = document.createElement('div'); box.id = 'galDirs'; const pane = document.createElement('div'), h = document.createElement('h3'); h.textContent = how === 'move' ? '다음으로 이동' : '다음으로 복사'; pane.appendChild(h);
    const add = (text, fn, pad = 0, cls) => { const b = document.createElement('button'); b.textContent = text; b.style.paddingLeft = 12 + pad * 18 + 'px'; if (cls) b.className = cls; b.onclick = fn; pane.appendChild(b); };
    const here = this.dir || null;
    for (const f of list) if (!(how === 'move' && f.id === here)) add(f.name, () => { box.remove(); this.put(ids, f.id, how); }, f.depth);
    add('＋ 새 폴더 만들기', async () => { const f = await this.newFolder(here); if (f) { box.remove(); this.all.push(f); this.put(ids, f.id, how); } }, 0, 'new'); add('취소', () => box.remove(), 0, 'cancel');
    box.onclick = e => { if (e.target === box) box.remove(); };
    box.appendChild(pane); $('gallery').appendChild(box);
  },

  async withDoc(id, job) {
    if (doc && doc.id === id) return job();
    if (opening) throw new Error('다른 작품을 여는 중이에요');
    opening = true;
    const keep = { doc, undo: history.undo, redo: history.redo, bytes: history.bytes, selection, layerSeq, viewM, last: store.load('lastDoc', null) };
    try {
      const s = await settleSave(); if (!s.ok) throw new Error(leaveMsg(s, '내보내지'));
      const rec = await idb('readonly', st => st.get(id)); if (!rec) throw new Error('작품을 찾지 못했어요');
      loadingDoc = true;
      const staged = await stageRecord(rec); swapRecord(rec, false, staged);
      try { return await job(); }
      finally {
        doc = keep.doc; store.save('lastDoc', keep.last);
        if (doc) { allocBuffers(); selection = keep.selection; layerSeq = keep.layerSeq; viewM = keep.viewM; }
        history.undo = keep.undo; history.redo = keep.redo; history.bytes = keep.bytes; dirty = false;
        if (doc) refreshAll(); updateUndoButtons();
      }
    } finally { loadingDoc = false; opening = false; }
  },
  async exportDoc(id, kind) {
    if (exporting) return toast('내보내는 중이에요');
    exporting = true; progress('내보낼 파일 만드는 중…');
    try {
      const out = await this.withDoc(id, async () => {
        const srcOf = exportSrcOf(), name = exportName(doc.name);
        if (kind === 'psd') { const { spec, skipped } = psdSpec(srcOf); return { name, blob: PSD.write(spec), note: skipped.length && `조정 레이어 ${skipped.length}개는 PSD 레이어로 넣지 않았어요 (합성 이미지에는 반영)` }; }
        if (kind === 'pdf') return { name, blob: await pdfBlob(doc.bgVisible ? flatCanvas(srcOf) : composite(1, srcOf), !doc.bgVisible) };
        if (kind === 'jpg') return { name, blob: await Jpg.blob(flatCanvas(srcOf), $('jpgQuality').value) };
        return { name, blob: await toBlob(composite(1, srcOf)) };
      });
      if (!out.blob) throw new Error('이미지를 만들지 못했어요 (그림이 너무 크거나 메모리 부족)');
      if (out.note) toast(out.note);
      progress(null); await shareOrDownload(out.blob, `${out.name}.${kind}`, out.name);
    } catch (err) { console.error(err); toast('내보내기 실패: ' + (err && err.message || err)); }
    finally { progress(null); exporting = false; }
  },
};
{
  const nav = $('galNav'), on = (id, fn) => { nav.querySelector(id).onclick = fn; }, marks = () => { for (const c of $('galGrid').children) c.classList.toggle('on', Gallery.sel.has(c.dataset.id)); Gallery.bars(); };
  on('#galBack', () => Gallery.back());
  on('#galNewDir', async () => { if (await Gallery.newFolder(Gallery.dir)) showGallery(); });
  on('#galTrash', () => Gallery.go(null, true));
  on('#galPick', () => { Gallery.picking = !Gallery.picking; Gallery.sel.clear(); marks(); });
  on('#galAll', () => { for (const r of Gallery.shown) Gallery.sel.add(r.id); marks(); });
  on('#galNone', () => { Gallery.sel.clear(); marks(); });
  const act = { move: ids => Gallery.pickDir(ids, 'move'), copy: ids => Gallery.pickDir(ids, 'copy'), trash: ids => Gallery.trash(ids), restore: ids => Gallery.restore(ids), purge: ids => Gallery.purge(ids) };
  for (const b of $('galBatch').children) b.onclick = () => act[b.dataset.do]([...Gallery.sel]);
}
