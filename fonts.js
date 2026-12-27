'use strict';

const Fonts = {
  p: null, list: [],
  open() {
    return this.p || (this.p = new Promise((res, rej) => {
      const r = indexedDB.open('palette-fonts', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('fonts', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => { this.p = null; rej(r.error); };
    }));
  },
  async tx(mode, fn) { const d = await this.open(); return new Promise((res, rej) => { const t = d.transaction('fonts', mode), q = fn(t.objectStore('fonts')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error('글꼴 저장 실패')); }); },
  css: id => `"${id}", sans-serif`,
  hash(u8) { let a = 0x811c9dc5, b = 0x01000193; for (let i = 0; i < u8.length; i++) { a = Math.imul(a ^ u8[i], 0x01000193); b = Math.imul(b ^ u8[i], 0x5bd1e995) + i | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + u8.length.toString(36); },

  nameOf(buf) {
    try {
      const d = new DataView(buf), sig = d.getUint32(0); if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) return null;
      for (let i = 0, n = d.getUint16(4); i < n; i++) {
        const e = 12 + i * 16; if (d.getUint32(e) !== 0x6e616d65) continue;
        const at = d.getUint32(e + 8), cnt = d.getUint16(at + 2), str = at + d.getUint16(at + 4); let best = null, rank = -1;
        for (let k = 0; k < cnt; k++) {
          const r = at + 6 + k * 12, plat = d.getUint16(r), lang = d.getUint16(r + 4), id = d.getUint16(r + 6); if (plat !== 3 || (id !== 4 && id !== 1)) continue;
          const v = (lang === 0x412 ? 4 : lang === 0x409 ? 2 : 0) + (id === 4 ? 1 : 0); if (v <= rank) continue;
          let s = ''; for (let o = 0, len = d.getUint16(r + 8), b = str + d.getUint16(r + 10); o + 1 < len; o += 2) s += String.fromCharCode(d.getUint16(b + o)); best = s; rank = v;
        }
        return best;
      }
    } catch {                         }
    return null;
  },
  async use(r) {
    if (this.list.some(f => f.id === r.id)) return;
    const f = new FontFace(r.id, r.data); await f.load(); document.fonts.add(f); this.list.push({ id: r.id, name: r.name }); TEXT_FONTS.push([this.css(r.id), r.name]);
  },
  async add(file) {
    const data = await file.arrayBuffer(), id = 'pf' + this.hash(new Uint8Array(data)); if (this.list.some(f => f.id === id)) return id;
    const r = { id, name: (this.nameOf(data) || file.name.replace(/\.[^.]+$/, '')).slice(0, 60), file: file.name, data };
    try { await this.use(r); } catch { throw new Error('읽을 수 없는 글꼴이에요 (.ttf · .otf · .woff · .woff2)'); }
    await this.tx('readwrite', s => s.put(r)); return id;
  },
  async init() { try { for (const r of await this.tx('readonly', s => s.getAll())) await this.use(r).catch(e => console.warn('글꼴', r.name, e)); } catch (e) { console.warn('글꼴 불러오기', e); } },
};
if (typeof module !== 'undefined') module.exports = Fonts; else Fonts.init();
