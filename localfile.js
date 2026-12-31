'use strict';

const PackFile = {
  MAGIC: 'PALETTE1',
  TYPED: ['Uint8Array', 'Uint8ClampedArray', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array'],

  pack(v, bins) {
    if (v === undefined) return { $: 'undef' };
    if (typeof v === 'number') return Number.isFinite(v) ? v : { $: 'num', v: String(v) };
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v !== 'object') throw new Error('파일에 담을 수 없는 값: ' + typeof v);
    const put = (b, o) => { bins.push(b); return { ...o, i: bins.length - 1 }; };
    if (typeof Blob !== 'undefined' && v instanceof Blob) return put(v, { $: 'blob', t: v.type });
    if (v instanceof ArrayBuffer) return put(new Uint8Array(v), { $: 'buf' });
    if (ArrayBuffer.isView(v)) { const t = v.constructor.name; if (!this.TYPED.includes(t)) throw new Error('파일에 담을 수 없는 값: ' + t); return put(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), { $: 'arr', t }); }
    if (typeof ImageData !== 'undefined' && v instanceof ImageData) return put(new Uint8Array(v.data.buffer, v.data.byteOffset, v.data.byteLength), { $: 'img', w: v.width, h: v.height });
    if (v instanceof Date) return { $: 'date', v: +v };
    if (v instanceof Map) return { $: 'map', v: [...v].map(e => this.pack(e, bins)) };
    if (v instanceof Set) return { $: 'set', v: [...v].map(e => this.pack(e, bins)) };
    if (Array.isArray(v)) return Array.from(v, e => this.pack(e, bins));
    const p = Object.getPrototypeOf(v); if (p !== null && p !== Object.prototype) throw new Error('파일에 담을 수 없는 값: ' + (v.constructor && v.constructor.name));
    const o = Object.entries(v).map(([k, e]) => [k, this.pack(e, bins)]); return '$' in v ? { $: 'obj', v: o } : Object.fromEntries(o);
  },
  unpack(v, bin) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(e => this.unpack(e, bin));
    switch (v.$) {
      case undefined: return Object.fromEntries(Object.entries(v).map(([k, e]) => [k, this.unpack(e, bin)]));
      case 'undef': return undefined;
      case 'num': return Number(v.v);
      case 'blob': return new Blob([bin(v.i)], { type: v.t });
      case 'buf': return bin(v.i);
      case 'arr': if (!this.TYPED.includes(v.t)) throw new Error('알 수 없는 값: ' + v.t); return new globalThis[v.t](bin(v.i));
      case 'img': return new ImageData(new Uint8ClampedArray(bin(v.i)), v.w, v.h);
      case 'date': return new Date(v.v);
      case 'map': return new Map(v.v.map(e => this.unpack(e, bin)));
      case 'set': return new Set(v.v.map(e => this.unpack(e, bin)));
      case 'obj': return Object.fromEntries(v.v.map(([k, e]) => [k, this.unpack(e, bin)]));
      default: throw new Error('더 새로운 앱에서 만든 파일이에요');
    }
  },

  record(meta, value) {
    const bins = [], enc = new TextEncoder(), body = enc.encode(JSON.stringify(this.pack(value, bins))), head = enc.encode(JSON.stringify({ ...meta, bins: bins.map(b => b instanceof Blob ? b.size : b.byteLength) }));
    return new Blob([new Uint32Array([head.length, body.length]), head, body, ...bins]);
  },
  file(records) { return new Blob([this.MAGIC, ...records, this.record({ k: 'end', n: records.length }, null)], { type: 'application/octet-stream' }); },
  async is(f) { return f.size > 8 && await f.slice(0, 8).text() === this.MAGIC; },
  async index(f) {
    if (!await this.is(f)) throw new Error('이 앱의 작품·백업 파일이 아니에요');
    const list = []; let at = 8, whole = false;
    while (at + 8 <= f.size) {
      const [h, b] = new Uint32Array(await f.slice(at, at + 8).arrayBuffer()); if (at + 8 + h > f.size) break;
      let m; try { m = JSON.parse(await f.slice(at + 8, at + 8 + h).text()); } catch { break; } if (!m || !Array.isArray(m.bins)) break;
      const body = at + 8 + h, next = body + b + m.bins.reduce((x, y) => x + y, 0); if (!(next >= body && next <= f.size) || m.bins.some(x => !(x >= 0))) break;
      if (m.k === 'end') { whole = m.n === list.length; break; }
      list.push({ meta: m, body, b }); at = next;
    }
    return { list, whole };
  },
  async load(f, e) {
    const tree = JSON.parse(await f.slice(e.body, e.body + e.b).text()), bins = []; let at = e.body + e.b;
    for (const n of e.meta.bins) { bins.push(await f.slice(at, at + n).arrayBuffer()); at += n; }
    return this.unpack(tree, i => bins[i]);
  },
};

const LocalFile = {
  EXT: '.palette', BACK: 'back', SKIP: ['lastDoc', 'brushBackup'],
  day: () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}${z(d.getMinutes())}`; },
  info: kind => PackFile.record({ k: 'info', kind }, { app: APP_VERSION, made: Date.now() }),

  docRecords(rec) {
    return [PackFile.record({ k: 'docs', id: rec.id, name: rec.name, folder: !!rec.folder, updated: rec.updated || 0 }, rec)];
  },
  async fontRecords(filter) { const out = []; for (const r of await Fonts.tx('readonly', s => s.getAll()).catch(() => [])) if (filter(r)) out.push(PackFile.record({ k: 'fonts', id: r.id, name: r.name }, r)); return out; },
  settingsRecord() {
    const v = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('palette.') && !this.SKIP.includes(k.slice(8))) v[k] = localStorage.getItem(k); }
    v.materials = BrushShelf.exportItems();
    return PackFile.record({ k: 'settings' }, v);
  },
  async storeRecords(name) { const out = [], ids = await idbS(name, 'readonly', st => st.getAllKeys()); for (const id of ids) { const r = await idbS(name, 'readonly', st => st.get(id)); if (r) out.push(PackFile.record({ k: name, id: r.id, name: r.name || '' }, r)); } return out; },
  // The open drawing straight from the screen when the browser storage refuses it, so a file can still be made.
  async unsaved(what) {
    const s = await settleSave(); if (s.ok) return null;
    if (s.reason !== 'error' || !doc) throw new Error(leaveMsg(s, what));
    return docRecordOf(doc);
  },
  async docBlob(id) {
    let rec = null;
    if (doc && doc.id === id) {
      let has = false; try { has = !!await idb('readonly', st => st.getKey(id)); } catch (err) { console.error(err); }
      if (!has) scheduleAutosave();
      rec = await this.unsaved('파일로 만들지');
      id = doc ? doc.id : id; }   // a save from a second window may have moved the edits to a copy
    rec ||= await idb('readonly', st => st.get(id)); if (!rec) throw new Error('작품을 찾지 못했어요');
    const text = JSON.stringify(rec.layers.map(l => l.text || 0));
    return { name: exportName(rec.name), blob: PackFile.file([this.info('doc'), ...this.docRecords(rec), ...await this.fontRecords(r => text.includes(r.id))]) };
  },
  async backupBlob(all, say) {
    const out = [this.info(all ? 'all' : 'settings'), this.settingsRecord()];
    for (const n of ['brushes', 'palettes', ...(all ? ['templates'] : [])]) out.push(...await this.storeRecords(n));
    out.push(...await this.fontRecords(() => true));
    if (all) {
      const live = await this.unsaved('백업하지');
      const ids = (await idbList('docs')).filter(r => !r.trashed).map(r => r.id); let n = 0; if (live && !ids.includes(live.id)) ids.push(live.id);
      for (const id of ids) { say(`작품 담는 중… ${++n}/${ids.length}`); const r = live && live.id === id ? live : await idb('readonly', st => st.get(id)); if (r) out.push(...this.docRecords(r)); }
    }
    return PackFile.file(out);
  },
  async busy(text, job) {
    if (exporting) return toast('다른 파일을 만드는 중이에요');
    exporting = true; progress(text);
    try { return await job(); } catch (err) { console.error(err); toast(text.replace('…', '') + ' 실패: ' + (err && err.message || err)); } finally { exporting = false; progress(null); }
  },
  saveDoc(id) { return this.busy('작품 파일 만드는 중…', async () => { const r = await this.docBlob(id); progress(null); await shareOrDownload(r.blob, r.name + this.EXT, r.name); }); },
  backup(all) { return this.busy(all ? '백업 만드는 중…' : '설정 파일 만드는 중…', async () => { const b = await this.backupBlob(all, progress), n = `Palette ${all ? '백업' : '설정'} ${this.day()}`; progress(null); await shareOrDownload(b, n + this.EXT, n); }); },

  async open(f) {
    const { list, whole } = await PackFile.index(f), kinds = new Set(list.map(e => e.meta.k)), docs = list.filter(e => e.meta.k === 'docs' && !e.meta.folder);
    if (!list.some(e => e.meta.k !== 'info')) throw new Error(whole ? '들어 있는 것이 없어요' : '파일이 끝까지 저장되지 않아 읽을 수 없어요');
    if (!whole && !confirm('파일이 끝까지 저장되지 않았어요. 읽을 수 있는 것만 불러올까요?')) return;
    if (!kinds.has('settings') && docs.length === 1) return this.openOne(f, list);
    const pick = await this.ask(list); if (pick) return this.restore(f, list.filter(e => pick.has(e.meta.k)));
  },
  LABEL: { docs: '작품', templates: '템플릿', brushes: '내 브러시', palettes: '팔레트', fonts: '글꼴', settings: '설정 (지금 설정을 바꿈)' },
  ask(list) {
    return new Promise(res => {
      const el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, box = el('div', { id: 'restoreBox' }), pane = el('div'), S = new Map(), end = v => { box.remove(); res(v); };
      pane.append(el('h3', { textContent: '무엇을 불러올까요?' }));
      for (const [k, name] of Object.entries(this.LABEL)) {
        const n = list.filter(e => e.meta.k === k && !e.meta.folder).length; if (!n) continue;
        const c = el('input', { type: 'checkbox', checked: true }); S.set(k, c); pane.append(el('label', { className: 'chk' }, c, ` ${name}${k === 'settings' ? '' : ` ${n}개`}`));
      }
      const no = el('button', { textContent: '취소', onclick: () => end(null) }), ok = el('button', { textContent: '불러오기', className: 'primary', onclick: () => { const v = new Set([...S].filter(([, c]) => c.checked).map(([k]) => k)); end(v.size ? v : null); } });
      pane.append(el('p', { className: 'hint', textContent: '지금 있는 작품과 브러시는 지우거나 덮어쓰지 않아요.' }), el('div', { className: 'row-btns' }, no, ok)); box.append(pane); document.body.append(box);
    });
  },

  async putDoc(f, e, seq, one) {
    const old = await idb('readonly', st => st.get(e.meta.id));
    // The same work is already here. If it is in the trash, bring it back instead of reporting it as present.
    if (old && !one && (e.meta.folder || (old.updated || 0) === e.meta.updated)) {
      const above = !e.meta.folder && await inTrash(old.dir); if (!old.trashed && !above) return null;
      await Gallery.edit([old.id], r => { delete r.trashed; if (above) delete r.dir; }); return this.BACK;
    }
    const rec = await PackFile.load(f, e);
    if (!rec || typeof rec !== 'object' || !!rec.folder !== !!e.meta.folder) throw new Error('작품 기록이 손상됐어요');
    rec.id = e.meta.id;   // the id checked above; another id inside the file would overwrite that artwork
    if (!rec.folder) await stageRecord(rec);
    if (old) { rec.id = 'd' + (Date.now() + seq).toString(36); rec.name = (rec.name || '') + ' (불러옴)'; }
    if (one) { delete rec.dir; delete rec.pinned; if (galDir()) rec.dir = galDir(); }
    if (!rec.folder && await inTrash(rec.dir)) delete rec.dir;
    delete rec.trashed; await idb('readwrite', st => st.put(rec));
    return rec.id;
  },
  async putFonts(f, list) { let n = 0; for (const e of list) if (e.meta.k === 'fonts' && !Fonts.list.some(x => x.id === e.meta.id)) { const r = await PackFile.load(f, e); try { await Fonts.use(r); await Fonts.tx('readwrite', s => s.put(r)); n++; } catch (err) { console.warn('글꼴', err); } } return n; },
  openOne(f, list) {
    return this.busy('작품 파일 읽는 중…', async () => {
      await this.putFonts(f, list); const e = list.find(x => x.meta.k === 'docs' && !x.meta.folder), id = await this.putDoc(f, e, 0, true);
      $('gallery').classList.add('hidden'); if (!await openDoc(id, true)) return showGallery(); closePanels(); toast('불러왔어요: ' + doc.name);
    });
  },
  restore(f, list) {
    return this.busy('불러오는 중…', async () => {
      // Settings, brushes and palettes take effect by opening the app again: save the open artwork first.
      const set = list.find(e => e.meta.k === 'settings'), again = !!set || list.some(e => e.meta.k === 'brushes' || e.meta.k === 'palettes');
      if (again) { const s = await settleSave(); if (!s.ok) throw new Error(leaveMsg(s, '불러오지')); }
      let put = 0, had = 0, back = 0, bad = 0, i = 0; put += await this.putFonts(f, list);
      const work = list.filter(e => ['docs', 'templates', 'brushes', 'palettes'].includes(e.meta.k)).sort((a, b) => !!b.meta.folder - !!a.meta.folder);
      // Folders come first. Once all are in, one whose parent is still in the trash moves to the top level, so what it holds shows.
      const dirs = [], lift = async () => { for (const id of dirs.splice(0)) { const r = await idb('readonly', st => st.get(id)); if (r && await inTrash(r.dir)) await Gallery.edit([id], x => { delete x.dir; }); } };
      for (const e of work) {
        progress(`불러오는 중… ${++i}/${work.length}`);
        try {
          if (!e.meta.folder) await lift();
          if (e.meta.k === 'docs') { const r = await this.putDoc(f, e, i); if (e.meta.folder) dirs.push(r && r !== this.BACK ? r : e.meta.id); if (r === this.BACK) back++; else if (r) put++; else had++; continue; }
          if (await idbS(e.meta.k, 'readonly', st => st.get(e.meta.id))) { had++; continue; }
          const r = await PackFile.load(f, e); await idbS(e.meta.k, 'readwrite', st => st.put(r)); put++;
        } catch (err) { console.error('불러오기', e.meta, err); bad++; }
      }
      await lift();
      const msg = [(put || !back) && `${put}개를 불러왔어요`, back && `삭제된 항목에서 ${back}개를 되돌렸어요`, had && `이미 있던 ${had}개는 그대로`, bad && `${bad}개는 읽지 못했어요`].filter(Boolean).join(', ');
      const restored = set && await PackFile.load(f, set);
      if (restored) await BrushShelf.importItems(restored.materials);
      if (restored) for (const [k, v] of Object.entries(restored)) if (k.startsWith('palette.') && !this.SKIP.includes(k.slice(8)) && typeof v === 'string') localStorage.setItem(k, v);
      if (again) {
        const s = await settleSave();   // nothing new should be open, but never reload over unsaved edits
        if (!s.ok) { alert(msg + '\n작품을 저장하지 못해 앱을 다시 열지 않았어요. 저장한 뒤 앱을 닫았다 열면 적용돼요.'); return; }
        alert(msg + '\n앱을 다시 엽니다.'); location.reload(); return;
      }
      toast(msg); if (!$('gallery').classList.contains('hidden')) showGallery();
    });
  },

  kind(name, type) {
    const x = (/\.([^.]+)$/.exec(name.toLowerCase()) || [])[1] || '';
    if (['ttf', 'otf', 'woff', 'woff2'].includes(x)) return 'font';
    if (['abr', 'brush', 'brushset', 'zip', 'tpl', 'sut'].includes(x)) return 'brush';
    if (['swatches', 'aco', 'ase'].includes(x)) return 'palette';
    if (/\.procreate$|\.psd$/i.test(name)) return 'doc';
    if (/^image\//.test(type || '') || ['png', 'jpg', 'jpeg', 'webp', 'heic', 'heif', 'gif', 'bmp', 'svg', 'avif', 'tif', 'tiff'].includes(x)) return 'image';
    return null;
  },
  async take(files) {
    const by = { brush: [], palette: [] }, gal = !$('gallery').classList.contains('hidden');
    for (const f of files) {
      try {
        if (await PackFile.is(f)) { await this.open(f); continue; }
        const k = this.kind(f.name, f.type);
        if (k === 'font') { await Fonts.add(f); toast('글꼴을 추가했어요: ' + Fonts.list.at(-1).name); if (activeLayer()?.text && tool === 'text') refreshBar?.(); }
        else if (by[k]) by[k].push(f);
        else if (k === 'image' && doc && !gal) await placeImage(f);
        else if (k === 'doc' || k === 'image') await importAsDoc(f);
        else throw new Error('지원하지 않는 형식이에요');
      } catch (err) { console.error(err); progress(null); toast(`${f.name}: ${err && err.message || err}`); }
    }
    if (by.brush.length) await importBrushFiles(by.brush); if (by.palette.length) await importPaletteFiles(by.palette);
  },

  async state() {
    const o = { brush: null, shell: null, keep: null, use: null };
    try { const x = await idbS('atelier', 'readonly', st => st.get('__index')); o.brush = x ? x.items.length : 0; } catch {          }
    try { const n = (await caches.keys()).filter(k => k === 'palette-studio-v' + APP_VERSION); o.shell = !!navigator.serviceWorker?.controller && n.length > 0; } catch {          }
    try { o.keep = await navigator.storage.persisted(); const e = await navigator.storage.estimate(); o.use = e.usage; o.quota = e.quota; } catch {          }
    return o;
  },
  async showState() {
    const s = await this.state(), mb = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.round(n / 1e6) + ' MB', ok = s.shell && s.brush > 0;
    $('localState').textContent = (ok ? '✅ PC 없이 쓸 준비가 됐어요' : '⏳ 아직 PC 연결이 필요해요: ' + [!s.shell && '앱 파일을 받는 중 (앱을 한 번 닫았다 여세요)', !s.brush && '기본 브러시를 받는 중'].filter(Boolean).join(', '))
      + (s.use ? ` · 사용 ${mb(s.use)}${s.quota ? ' / ' + mb(s.quota) : ''}` : '') + (s.keep === false ? ' · 기기가 공간이 모자라면 지울 수 있으니 백업 파일을 만들어 두세요' : '');
  },
  init() {
    $('acSaveFile').onclick = () => doc ? this.saveDoc(doc.id) : toast('작품을 먼저 열어 주세요');
    $('acBackup').onclick = () => this.backup(true); $('acBackupSet').onclick = () => this.backup(false);
    $('acOpenFile').onclick = () => $('fileAny').click();
    $('fileAny').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) this.take(l); };
    $('galOpenFile').onclick = () => $('fileAny').click();
    $('btnActions').addEventListener('click', () => this.showState());

    addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    addEventListener('drop', e => { const l = [...(e.dataTransfer?.files || [])]; if (l.length) { e.preventDefault(); this.take(l); } });
  },
};
if (typeof module !== 'undefined') module.exports = { PackFile, LocalFile }; else LocalFile.init();
