'use strict';

const ArtFile = (() => {

async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('ZIP 파일이 아닙니다');
  let n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);

  if ((n === 0xffff || p === 0xffffffff) && eocd >= 20 && dv.getUint32(eocd - 20, true) === 0x07064b50) {
    const z = Number(dv.getBigUint64(eocd - 12, true));
    n = Number(dv.getBigUint64(z + 32, true)); p = Number(dv.getBigUint64(z + 48, true));
  }
  const files = new Map(), td = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    let csize = dv.getUint32(p + 20, true), loff = dv.getUint32(p + 42, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nlen));
    if (csize === 0xffffffff || loff === 0xffffffff) {
      let e = p + 46 + nlen; const end = e + xlen;
      while (e < end) {
        const id = dv.getUint16(e, true), sz = dv.getUint16(e + 2, true);
        if (id === 1) { let q = e + 4; if (dv.getUint32(p + 24, true) === 0xffffffff) q += 8; if (csize === 0xffffffff) { csize = Number(dv.getBigUint64(q, true)); q += 8; } if (loff === 0xffffffff) loff = Number(dv.getBigUint64(q, true)); }
        e += 4 + sz;
      }
    }
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || name.includes('__MACOSX')) continue;
    const start = loff + 30 + dv.getUint16(loff + 26, true) + dv.getUint16(loff + 28, true);
    files.set(name, { method, data: u8.subarray(start, start + csize) });
  }
  return {
    names: [...files.keys()],
    async get(name) {
      const f = files.get(name); if (!f) return null;
      if (f.method === 0) return f.data;
      if (f.method === 8) return new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      throw new Error('지원하지 않는 압축 방식: ' + f.method);
    },
  };
}

function bplist(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (String.fromCharCode(...u8.subarray(0, 6)) !== 'bplist') throw new Error('Document.archive 형식이 다릅니다');
  const T = u8.length - 32, osz = u8[T + 6], rsz = u8[T + 7];
  const num = Number(dv.getBigUint64(T + 8)), top = Number(dv.getBigUint64(T + 16)), otab = Number(dv.getBigUint64(T + 24));

  let left = 4e6; const chk = (n, s, per, ref) => { if (ref) left -= n; if (!(n >= 0 && s >= 0 && s + n * per <= u8.length && left >= 0)) throw new Error('설정 데이터가 손상됐어요'); };
  chk(num, otab, osz);
  const rd = (off, sz) => { let v = 0; for (let i = 0; i < sz; i++) v = v * 256 + u8[off + i]; return v; };
  const offs = []; for (let i = 0; i < num; i++) offs.push(rd(otab + i * osz, osz));
  const cache = new Map();
  function parse(i) {
    if (cache.has(i)) return cache.get(i);
    const o = offs[i], m = u8[o], t = m >> 4, info = m & 15;
    const count = () => { if (info !== 15) return [info, o + 1]; const isz = 1 << (u8[o + 1] & 15); return [rd(o + 2, isz), o + 2 + isz]; };
    let v = null;
    switch (t) {
      case 0x0: v = info === 8 ? false : info === 9 ? true : null; break;
      case 0x1: { const sz = 1 << info; v = sz === 8 ? Number(dv.getBigInt64(o + 1)) : rd(o + 1, sz); break; }
      case 0x2: v = info === 2 ? dv.getFloat32(o + 1) : dv.getFloat64(o + 1); break;
      case 0x3: v = dv.getFloat64(o + 1); break;
      case 0x4: { const [n, s] = count(); chk(n, s, 1); v = u8.slice(s, s + n); break; }
      case 0x5: { const [n, s] = count(); chk(n, s, 1); v = new TextDecoder('latin1').decode(u8.subarray(s, s + n)); break; }
      case 0x6: { const [n, s] = count(); chk(n, s, 2); let str = ''; for (let k = 0; k < n; k++) str += String.fromCharCode(dv.getUint16(s + k * 2)); v = str; break; }
      case 0x8: v = { $uid: rd(o + 1, info + 1) }; break;
      case 0xA: { const [n, s] = count(); chk(n, s, rsz, true); v = []; cache.set(i, v); for (let k = 0; k < n; k++) v.push(parse(rd(s + k * rsz, rsz))); return v; }
      case 0xD: { const [n, s] = count(); chk(n, s, 2 * rsz, true); v = {}; cache.set(i, v); for (let k = 0; k < n; k++) v[parse(rd(s + k * rsz, rsz))] = parse(rd(s + (n + k) * rsz, rsz)); return v; }
    }
    cache.set(i, v); return v;
  }
  return parse(top);
}

function unarchive(pl) {
  const objs = pl.$objects, seen = new Map();
  const isUid = v => v && typeof v === 'object' && '$uid' in v;
  const res = v => isUid(v) ? deref(v.$uid) : v;
  function deref(i) {
    if (seen.has(i)) return seen.get(i);
    const o = objs[i];
    if (o === '$null') return null;
    if (!o || typeof o !== 'object' || o instanceof Uint8Array || Array.isArray(o)) return o;
    const cls = isUid(o.$class) ? objs[o.$class.$uid]?.$classname : undefined;
    if ('NS.keys' in o) { const r = {}; seen.set(i, r); o['NS.keys'].forEach((k, j) => { r[res(k)] = res(o['NS.objects'][j]); }); return r; }
    if ('NS.objects' in o) { const r = []; seen.set(i, r); o['NS.objects'].forEach(x => r.push(res(x))); return r; }
    if ('NS.string' in o) return o['NS.string'];
    if ('NS.bytes' in o) return o['NS.bytes'];
    if ('NS.data' in o) return res(o['NS.data']);
    const r = { $classname: cls }; seen.set(i, r);
    for (const k in o) if (k !== '$class') r[k] = res(o[k]);
    return r;
  }
  const top = pl.$top || {};
  return res(top.root || Object.values(top)[0]);
}

function lzo1x(src, outLen) {
  const out = new Uint8Array(outLen);
  let ip = 0, op = 0, t = 0, m = 0, state;
  const bad = () => { throw new Error('LZO 데이터 손상'); };
  const lit = n => { if (!(n >= 0 && ip + n <= src.length && op + n <= outLen)) bad(); out.set(src.subarray(ip, ip + n), op); ip += n; op += n; };
  const cpy = n => { if (!(m >= 0 && m < op && op + n <= outLen)) bad(); for (let k = 0; k < n; k++) out[op + k] = out[m + k]; op += n; };
  const ext = base => { let v = 0; while (src[ip] === 0) { v += 255; ip++; } return v + base + src[ip++]; };
  if (src[0] > 17) {
    t = src[ip++] - 17;
    if (t < 4) state = 'match_next'; else { lit(t); state = 'first_lit'; }
  } else state = 'loop';
  for (let guard = 0; ; guard++) {
    if (ip > src.length || op > outLen) throw new Error('LZO 데이터 손상');
    if (state === 'loop') {
      t = src[ip++];
      if (t >= 16) { state = 'match'; continue; }
      if (t === 0) t = ext(15);
      lit(t + 3); state = 'first_lit'; continue;
    }
    if (state === 'first_lit') {
      t = src[ip++];
      if (t >= 16) { state = 'match'; continue; }
      m = op - (1 + 0x0800) - (t >> 2) - (src[ip++] << 2);
      cpy(3); state = 'done'; continue;
    }
    if (state === 'match') {
      if (t >= 64) { m = op - 1 - ((t >> 2) & 7) - (src[ip++] << 3); t = (t >> 5) - 1; cpy(t + 2); }
      else if (t >= 32) { t &= 31; if (t === 0) t = ext(31); m = op - 1 - ((src[ip] >> 2) + (src[ip + 1] << 6)); ip += 2; cpy(t + 2); }
      else if (t >= 16) {
        m = op - ((t & 8) << 11); t &= 7; if (t === 0) t = ext(7);
        m -= (src[ip] >> 2) + (src[ip + 1] << 6); ip += 2;
        if (m === op) break;
        m -= 0x4000; cpy(t + 2);
      } else { m = op - 1 - (t >> 2) - (src[ip++] << 2); cpy(2); }
      state = 'done'; continue;
    }
    if (state === 'done') {
      t = src[ip - 2] & 3;
      if (t === 0) { state = 'loop'; continue; }
      state = 'match_next'; continue;
    }
    if (state === 'match_next') { lit(t); t = src[ip++]; state = 'match'; continue; }
  }
  return out;
}

function lz4Block(src, out, op) {
  let ip = 0;
  while (ip < src.length) {
    const tok = src[ip++];
    let n = tok >> 4;
    if (n === 15) { let b; do { b = src[ip++]; n += b; } while (b === 255); }
    out.set(src.subarray(ip, ip + n), op); ip += n; op += n;
    if (ip >= src.length) break;
    if (!(op <= out.length)) throw new Error('LZ4 데이터 손상');
    const off = src[ip] | (src[ip + 1] << 8); ip += 2;
    let ml = tok & 15;
    if (ml === 15) { let b; do { b = src[ip++]; ml += b; } while (b === 255); }
    ml += 4; if (!(op + ml <= out.length && off > 0 && off <= op)) throw new Error('LZ4 데이터 손상');
    let mp = op - off;
    for (let k = 0; k < ml; k++) out[op++] = out[mp++];
  }
  return op;
}
function lz4Apple(src, outLen) {
  const out = new Uint8Array(outLen), dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  let ip = 0, op = 0;
  if (!(src[0] === 0x62 && src[1] === 0x76 && src[2] === 0x34)) { lz4Block(src, out, 0); return out; }
  while (ip + 4 <= src.length) {
    const tag = src[ip + 3]; ip += 4;
    if (tag === 0x24) break;
    if (tag === 0x31) {
      const raw = dv.getUint32(ip, true), comp = dv.getUint32(ip + 4, true); ip += 8;
      const end = lz4Block(src.subarray(ip, ip + comp), out, op); ip += comp; op = end; if (op - end !== 0 || raw < 0) break;
    } else if (tag === 0x2d) {
      const raw = dv.getUint32(ip, true); ip += 4;
      out.set(src.subarray(ip, ip + raw), op); ip += raw; op += raw;
    } else throw new Error('알 수 없는 LZ4 블록');
  }
  return out;
}

const BLEND = {
  0: 'source-over', 1: 'multiply', 2: 'screen', 3: 'lighter', 4: 'lighten', 5: 'exclusion', 6: 'difference',
  7: 'subtract', 8: 'linear-burn', 9: 'color-dodge', 10: 'color-burn', 11: 'overlay', 12: 'hard-light',
  13: 'color', 14: 'luminosity', 15: 'hue', 16: 'saturation', 17: 'soft-light', 19: 'darken',
  20: 'hard-mix', 21: 'vivid-light', 22: 'linear-light', 23: 'pin-light', 24: 'lighter-color', 25: 'darker-color', 26: 'divide',
};
const EXACT = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 24, 25, 26]);
function blendOf(L) {
  for (const k of ['extendedBlend2', 'extendedBlend', 'blend']) if (typeof L[k] === 'number' && L[k] in BLEND) return L[k];
  return 0;
}

const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;
const str = v => typeof v === 'string' ? v : (v instanceof Uint8Array ? new TextDecoder().decode(v) : '');

async function read(file, onProgress = () => {}, fits = () => {}) {
  const z = await unzip(await file.arrayBuffer());
  const arch = await z.get('Document.archive');
  if (!arch) throw new Error('Document.archive가 없습니다. .procreate 파일이 맞나요?');
  const D = unarchive(bplist(arch));
  const m = /\{\s*([\d.]+)\s*,\s*([\d.]+)\s*\}/.exec(str(D.size));
  if (!m) throw new Error('캔버스 크기를 읽지 못했습니다');
  const W = Math.round(+m[1]), H = Math.round(+m[2]), TS = num(D.tileSize, 256);
  const cols = Math.ceil(W / TS), rows = Math.ceil(H / TS);
  if (!(W > 0 && H > 0 && W <= 32768 && H <= 32768 && TS >= 16)) throw new Error('캔버스 크기가 잘못됐어요');
  fits(W, H);
  const notes = [];

  const flat = [];
  (function walk(list, hidden, opacity, path) {
    for (const L of list || []) {
      if (!L) continue;
      if (L.$classname === 'SilicaGroup' || Array.isArray(L.children)) {
        walk(L.children, hidden || !!L.isHidden, opacity * num(L.opacity, 1), (path ? path + ' / ' : '') + str(L.name));
      } else flat.push({ L, hidden: hidden || !!L.hidden, opacity: opacity * num(L.opacity, 1), group: path });
    }
  })(D.unwrappedLayers || D.layers, false, 1, '');

  const chunks = new Map();
  for (const n of z.names) {
    const mm = /^([^/]+)\/(\d+)~(\d+)\.(chunk|lz4)$/.exec(n);
    if (!mm) continue;
    if (!chunks.has(mm[1])) chunks.set(mm[1], []);
    chunks.get(mm[1]).push({ col: +mm[2], row: +mm[3], name: n, lz4: mm[4] === 'lz4' });
  }

  const layers = [];
  let done = 0, hurt = null;
  for (const { L, hidden, opacity, group } of flat) {
    const uuid = str(L.UUID);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    for (const ch of chunks.get(uuid) || []) {
      const tw = ch.col === cols - 1 ? W - ch.col * TS : TS, th = ch.row === rows - 1 ? H - ch.row * TS : TS;
      if (tw <= 0 || th <= 0) continue;
      let px; try { const raw = await z.get(ch.name); px = ch.lz4 ? lz4Apple(raw, tw * th * 4) : lzo1x(raw, tw * th * 4); }
      catch (e) { if (hurt !== uuid) { hurt = uuid; notes.push(`'${str(L.name)}' 의 손상된 조각은 비워 뒀습니다`); } continue; }

      for (let i = 0; i < px.length; i += 4) {
        const a = px[i + 3];
        if (a && a < 255) { const k = 255 / a; px[i] = Math.min(255, px[i] * k + 0.5); px[i + 1] = Math.min(255, px[i + 1] * k + 0.5); px[i + 2] = Math.min(255, px[i + 2] * k + 0.5); }
      }
      ctx.putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, tw * th * 4), tw, th), ch.col * TS, ch.row * TS);
    }
    const b = blendOf(L);
    if (!EXACT.has(b)) notes.push(`'${str(L.name)}' 혼합 모드(${b})는 비슷한 모드로 바꿨습니다`);
    if (L.mask) notes.push(`'${str(L.name)}' 레이어 마스크는 가져오지 않았습니다`);
    layers.push({ name: (group ? group + ' / ' : '') + (str(L.name) || '레이어'), canvas: c, visible: !hidden,
      opacity: opacity, blend: BLEND[b], clip: !!L.clipped, alphaLock: !!L.preserve });
    onProgress(++done / flat.length);
  }

  let bg = '#ffffff';
  if (D.backgroundColor instanceof Uint8Array && D.backgroundColor.length >= 12) {
    const f = new DataView(D.backgroundColor.buffer, D.backgroundColor.byteOffset);
    bg = '#' + [0, 4, 8].map(o => Math.round(Math.max(0, Math.min(1, f.getFloat32(o, true))) * 255).toString(16).padStart(2, '0')).join('');
  }

  const thumbBytes = await z.get('QuickLook/Thumbnail.png');
  const flipH = !!D.flippedHorizontally, flipV = !!D.flippedVertically;
  let transform = { vflip: true, rot: 0, source: 'default' };
  if (thumbBytes) {
    try { transform = await pickOrientation(layers, bg, !D.backgroundHidden, W, H, thumbBytes, flipH); }
    catch (e) { notes.push('썸네일 비교 실패: ' + e.message); }
  }
  const out = applyTransform(layers, W, H, transform, flipH);
  return {
    name: str(D.name) || file.name.replace(/\.procreate$/i, ''), w: out.w, h: out.h, bg, bgVisible: !D.backgroundHidden,
    layers: out.layers.reverse(),
    notes, transform, tileSize: TS, flipV,
  };
}

function orientCanvas(src, W, H, t, flipH) {
  const rot = t.rot, w2 = rot % 180 ? H : W, h2 = rot % 180 ? W : H;
  const c = document.createElement('canvas'); c.width = w2; c.height = h2;
  const x = c.getContext('2d');
  x.translate(w2 / 2, h2 / 2); x.rotate(rot * Math.PI / 180);
  x.scale(flipH ? -1 : 1, t.vflip ? -1 : 1);
  x.drawImage(src, -W / 2, -H / 2);
  return c;
}
function applyTransform(layers, W, H, t, flipH) {
  if (!t.vflip && !t.rot && !flipH) return { w: W, h: H, layers };
  const out = layers.map(l => ({ ...l, canvas: orientCanvas(l.canvas, W, H, t, flipH) }));
  return { w: out[0] ? out[0].canvas.width : W, h: out[0] ? out[0].canvas.height : H, layers: out };
}
async function pickOrientation(layers, bg, bgVisible, W, H, thumbBytes, flipH) {
  const th = await createImageBitmap(new Blob([thumbBytes], { type: 'image/png' }));
  const S = 48;
  const toPx = (img, w, h) => { const c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h, 0, 0, S, S); return x.getImageData(0, 0, S, S).data; };
  const ref = toPx(th, th.width, th.height);

  const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
  const cx = comp.getContext('2d');
  if (bgVisible) { cx.fillStyle = bg; cx.fillRect(0, 0, W, H); }
  for (let i = layers.length - 1; i >= 0; i--) { const l = layers[i]; if (!l.visible) continue; Blend.draw(cx, l.canvas, l.blend, l.opacity); }
  const thumbLandscape = th.width >= th.height;
  let best = null;
  for (const vflip of [true, false]) for (const rot of [0, 90, 180, 270]) {
    const t = { vflip, rot };
    const o = orientCanvas(comp, W, H, t, flipH);
    if (Math.abs(o.width / o.height - th.width / th.height) > 0.08 && (o.width >= o.height) !== thumbLandscape) continue;
    const p = toPx(o, o.width, o.height);
    let err = 0; for (let i = 0; i < p.length; i += 4) err += Math.abs(p[i] - ref[i]) + Math.abs(p[i + 1] - ref[i + 1]) + Math.abs(p[i + 2] - ref[i + 2]);
    if (!best || err < best.err) best = { ...t, err };
  }
  if (!best) return { vflip: true, rot: 0, source: 'default' };
  return { vflip: best.vflip, rot: best.rot, source: 'thumbnail' };
}

return { read, _test: { lzo1x, lz4Apple, bplist, unarchive, unzip } };
})();

const PSD = (() => {
const BLEND = { 'source-over': 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over', darken: 'dark', lighten: 'lite',
  'color-dodge': 'div ', 'color-burn': 'idiv', 'hard-light': 'hLit', 'soft-light': 'sLit', difference: 'diff', exclusion: 'smud',
  hue: 'hue ', saturation: 'sat ', color: 'colr', luminosity: 'lum ', lighter: 'lddg',
  'linear-burn': 'lbrn', 'darker-color': 'dkCl', 'lighter-color': 'lgCl', 'vivid-light': 'vLit', 'linear-light': 'lLit', 'pin-light': 'pLit', 'hard-mix': 'hMix', subtract: 'fsub', divide: 'fdiv' };
class Buf {
  constructor() { this.a = new Uint8Array(1 << 16); this.n = 0; }
  need(k) { if (this.n + k <= this.a.length) return; let m = this.a.length * 2; while (m < this.n + k) m *= 2; const b = new Uint8Array(m); b.set(this.a.subarray(0, this.n)); this.a = b; }
  u8(v) { this.need(1); this.a[this.n++] = v & 255; }
  u16(v) { this.need(2); this.a[this.n++] = v >> 8 & 255; this.a[this.n++] = v & 255; }
  i16(v) { this.u16(v < 0 ? v + 65536 : v); }
  u32(v) { this.need(4); this.a[this.n++] = v >>> 24 & 255; this.a[this.n++] = v >>> 16 & 255; this.a[this.n++] = v >>> 8 & 255; this.a[this.n++] = v & 255; }
  i32(v) { this.u32(v >>> 0); }
  str(s) { for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); }
  bytes(b) { this.need(b.length); this.a.set(b, this.n); this.n += b.length; }

  sized(fn, pad = 1) { const at = this.n; this.u32(0); fn(); while ((this.n - at - 4) % pad) this.u8(0); const len = this.n - at - 4;
    this.a[at] = len >>> 24 & 255; this.a[at + 1] = len >>> 16 & 255; this.a[at + 2] = len >>> 8 & 255; this.a[at + 3] = len & 255; }
  out() { return this.a.subarray(0, this.n); }
}

function packRow(src, o, n, out) {
  let i = 0; const start = out.n;
  while (i < n) {
    let j = i + 1; while (j < n && j - i < 128 && src[o + j] === src[o + i]) j++;
    if (j - i >= 2) { out.u8(257 - (j - i)); out.u8(src[o + i]); i = j; continue; }
    j = i + 1; while (j < n && j - i < 128 && !(j + 1 < n && src[o + j] === src[o + j + 1])) j++;
    out.u8(j - i - 1); for (let k = i; k < j; k++) out.u8(src[o + k]); i = j;
  }
  return out.n - start;
}

function rleChannel(plane, w, h) {
  const data = new Buf(), counts = [];
  for (let y = 0; y < h; y++) counts.push(packRow(plane, y * w, w, data));
  const b = new Buf(); b.u16(1); for (const c of counts) b.u16(c); b.bytes(data.out()); return b.out().slice();
}

function bbox(d, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function plane(d, W, r, c) { const p = new Uint8Array(r.w * r.h); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) p[y * r.w + x] = d[((r.y + y) * W + r.x + x) * 4 + c]; return p; }
function pascal(b, s) { const t = String(s).replace(/[^\x20-\x7e]/g, '?').slice(0, 255); b.u8(t.length); b.str(t); let n = t.length + 1; while (n % 4) { b.u8(0); n++; } }
function block(b, key, fn) { b.str('8BIM'); b.str(key); b.sized(fn, 2); }
function unicodeName(b, s) { block(b, 'luni', () => { const t = String(s); b.u32(t.length); for (let i = 0; i < t.length; i++) b.u16(t.charCodeAt(i)); }); }

function record(W, H, spec) {
  const { name, data, opacity = 1, blend = 'source-over', visible = true, clip = false, alphaLock = false, mask = null, maskOn = true, divider = 0, dividerBlend = null } = spec;
  const r = data ? bbox(data.data, W, H) : null;
  const ch = [];
  if (r) { for (const [id, c] of [[-1, 3], [0, 0], [1, 1], [2, 2]]) ch.push([id, rleChannel(plane(data.data, W, r, c), r.w, r.h)]); }
  else for (const id of [-1, 0, 1, 2]) ch.push([id, new Uint8Array([0, 0])]);
  let mrect = null;
  if (mask) { mrect = { x: 0, y: 0, w: W, h: H }; ch.push([-2, rleChannel(plane(mask.data, W, mrect, 3), W, H)]); }
  const rec = new Buf();
  const R = r || { x: 0, y: 0, w: 0, h: 0 };
  rec.i32(R.y); rec.i32(R.x); rec.i32(R.y + R.h); rec.i32(R.x + R.w);
  rec.u16(ch.length); for (const [id, bytes] of ch) { rec.i16(id); rec.u32(bytes.length); }
  rec.str('8BIM'); rec.str(divider && blend === 'passthrough' ? 'pass' : BLEND[blend] || 'norm');
  rec.u8(Math.round(Math.max(0, Math.min(1, opacity)) * 255)); rec.u8(clip ? 1 : 0);
  rec.u8((alphaLock ? 1 : 0) | (visible ? 0 : 2) | 8 | (divider ? 16 : 0)); rec.u8(0);
  rec.sized(() => {
    rec.sized(() => { if (mrect) { rec.i32(0); rec.i32(0); rec.i32(H); rec.i32(W); rec.u8(0); rec.u8(maskOn ? 0 : 2); rec.u16(0); } });
    rec.u32(0);
    pascal(rec, name);
    unicodeName(rec, name);
    if (divider) block(rec, 'lsct', () => { rec.u32(divider); if (dividerBlend) { rec.str('8BIM'); rec.str(dividerBlend === 'passthrough' ? 'pass' : BLEND[dividerBlend] || 'norm'); } });
  });
  return { rec: rec.out().slice(), ch };
}

function freeBottom(layers) {
  const done = new Set();
  return layers.map(L => { const g = L.gid || null; if (g) done.add(null); if (done.has(g)) return L; if (L.clip) return { ...L, clip: false }; done.add(g); return L; });
}
function write(doc) {
  doc = { ...doc, layers: freeBottom(doc.layers) };
  const W = doc.w, H = doc.h, recs = [];
  if (doc.bg) {
    const bg = new ImageData(W, H), [r, g, b] = [1, 3, 5].map(i => parseInt(doc.bg.slice(i, i + 2), 16));
    for (let i = 0; i < bg.data.length; i += 4) { bg.data[i] = r; bg.data[i + 1] = g; bg.data[i + 2] = b; bg.data[i + 3] = 255; }
    recs.push(record(W, H, { name: '배경', data: bg, visible: doc.bgVisible !== false }));
  }
  const Ls = doc.layers, G = doc.groups || {};
  for (let i = 0; i < Ls.length; i++) {
    const L = Ls[i], g = L.gid && G[L.gid];
    if (g) {
      let k = i; while (k < Ls.length && Ls[k].gid === L.gid) k++;
      recs.push(record(W, H, { name: '</Layer group>', data: null, divider: 3 }));
      for (let j = i; j < k; j++) recs.push(record(W, H, Ls[j]));
      recs.push(record(W, H, { name: g.name || '그룹', data: null, opacity: g.opacity ?? 1, blend: g.blend || 'source-over', visible: g.visible !== false, divider: 1, dividerBlend: g.blend || 'source-over' }));
      i = k - 1; continue;
    }
    recs.push(record(W, H, L));
  }
  const b = new Buf();
  b.str('8BPS'); b.u16(1); for (let i = 0; i < 6; i++) b.u8(0); b.u16(4); b.u32(H); b.u32(W); b.u16(8); b.u16(3);
  b.u32(0);
  b.u32(0);
  b.sized(() => {
    b.sized(() => {
      b.i16(-recs.length);
      for (const r of recs) b.bytes(r.rec);
      for (const r of recs) for (const [, bytes] of r.ch) b.bytes(bytes);
    }, 2);
    b.u32(0);
  });

  const cd = doc.composite.data, R = { x: 0, y: 0, w: W, h: H }, counts = [], data = new Buf();
  for (const c of [0, 1, 2, 3]) { const p = plane(cd, W, R, c); for (let y = 0; y < H; y++) counts.push(packRow(p, y * W, W, data)); }
  b.u16(1); for (const c of counts) b.u16(c); b.bytes(data.out());
  return new Blob([b.out()], { type: 'image/vnd.adobe.photoshop' });
}

const RBLEND = Object.fromEntries(Object.entries(BLEND).map(([k, v]) => [v, k]));
class Rd {
  constructor(b) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.p = 0; }
  need(n) { if (this.p + n > this.b.length) throw new Error('PSD 파일이 잘렸어요'); }
  u8() { this.need(1); return this.b[this.p++]; }
  u16() { this.need(2); const v = this.v.getUint16(this.p); this.p += 2; return v; }
  i16() { this.need(2); const v = this.v.getInt16(this.p); this.p += 2; return v; }
  u32() { this.need(4); const v = this.v.getUint32(this.p); this.p += 4; return v; }
  i32() { this.need(4); const v = this.v.getInt32(this.p); this.p += 4; return v; }
  take(n) { this.need(n); const v = this.b.subarray(this.p, this.p + n); this.p += n; return v; }
  str(n) { return String.fromCharCode(...this.take(n)); }
}
function unpackRow(src, o, n, out, at) {
  let i = o, k = 0;
  while (k < n) {
    if (i >= src.length) throw new Error('PSD 압축 데이터가 잘렸어요');
    const h = src[i++];
    if (h < 128) { for (let j = 0; j <= h && k < n; j++) out[at + k++] = src[i++]; }
    else if (h > 128) { const v = src[i++]; for (let j = 0; j < 257 - h && k < n; j++) out[at + k++] = v; }
  }
}
async function inflate(bytes, out) {
  if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 ZIP 압축 PSD 를 풀 수 없어요');
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader = s.getReader();
  let pos = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > out.length - pos) {
        await reader.cancel();
        throw new Error('ZIP 길이 초과');
      }
      out.set(value, pos);
      pos += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (pos !== out.length) throw new Error('ZIP 길이 부족');
}

const to8 = (d, n) => { const out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = (((d[i * 2] << 8 | d[i * 2 + 1]) + 1 >> 1) * 255 + 16384) >> 15; return out; };
async function decodeChannel(raw, w, h, depth = 8) {
  const B = depth / 8, row = w * B, out = new Uint8Array(row * h);
  if (!w || !h || raw.length < 2) return new Uint8Array(w * h);
  const r = new Rd(raw), comp = r.u16();
  if (comp === 0) out.set(r.take(Math.min(row * h, raw.length - 2)));
  else if (comp === 1) {
    const counts = []; for (let y = 0; y < h; y++) counts.push(r.u16());
    let o = r.p; for (let y = 0; y < h; y++) { unpackRow(raw, o, row, out, y * row); o += counts[y]; }
  } else if (comp === 2 || comp === 3) {
    await inflate(raw.subarray(2), out);
    if (comp === 3 && B === 1) for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) out[y * w + x] = (out[y * w + x] + out[y * w + x - 1]) & 255;
    if (comp === 3 && B === 2) for (let y = 0; y < h; y++) for (let x = 1, i = y * row + 2; x < w; x++, i += 2) { const v = (out[i] << 8 | out[i + 1]) + (out[i - 2] << 8 | out[i - 1]); out[i] = v >> 8 & 255; out[i + 1] = v & 255; }
  } else throw new Error('알 수 없는 PSD 압축 ' + comp);
  return B === 2 ? to8(out, w * h) : out;
}

function realMerged(res) {
  const r = new Rd(res);
  while (r.p + 12 <= res.length && r.str(4) === '8BIM') { const id = r.u16(), nl = r.u8(); r.take(nl + (nl + 1) % 2); const n = r.u32(), d = r.take(n); if (n % 2 && r.p < res.length) r.take(1); if (id === 1057 && n > 4) return !!d[4]; }
  return null;
}

function unmatte(d) {
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a && a < 255) for (let c = i; c < i + 3; c++) d[c] = Math.max(0, Math.min(255, Math.round((d[c] - 255 + a) * 255 / a))); }
}

function showMerged(layers, groups, canvas) {
  for (const g of Object.values(groups)) g.visible = false;
  let run = null, n = 0; const out = layers.map(L => { if (L.gid) { run = null; return L; } if (!run) { run = 'gp' + (++n) + '_' + Date.now().toString(36); groups[run] = { name: '효과 전 레이어' + (n > 1 ? ' ' + n : ''), visible: false, opacity: 1, blend: 'passthrough' }; } return { ...L, gid: run }; });
  return [...out, { name: 'Ps', canvas, visible: true, opacity: 1, blend: 'source-over', clip: false, alphaLock: false, mask: null, maskOn: true, gid: null }];
}
async function read(file, fits = () => {}) {
  const b = new Uint8Array(await file.arrayBuffer()), r = new Rd(b), notes = [];
  if (r.str(4) !== '8BPS') throw new Error('PSD 파일이 아니에요');
  const ver = r.u16(); if (ver !== 1) throw new Error('PSB(대형 문서)는 아직 읽지 못해요');
  r.take(6); const nCh = r.u16(), H = r.u32(), W = r.u32(), depth = r.u16(), mode = r.u16();
  if (!(W > 0 && H > 0 && W <= 30000 && H <= 30000)) throw new Error('캔버스 크기가 잘못됐어요');
  fits(W, H);
  if ((depth !== 8 && depth !== 16) || mode !== 3) throw new Error(`RGB 8·16비트 PSD 만 읽을 수 있어요 (지금: ${depth}비트, 색상 모드 ${mode})`);
  r.take(r.u32()); const real = realMerged(r.take(r.u32())); let clear = false, drawn = false;
  const lmLen = r.u32(), lmEnd = r.p + lmLen, recs = [];
  if (depth === 16) notes.push('16비트 PSD 를 8비트로 바꿔 읽었어요');
  if (lmLen) {
    let liLen = r.u32(), liEnd = r.p + liLen;
    if (!liLen && depth === 16) {
      r.p = liEnd; if (r.p + 4 <= lmEnd) r.take(r.u32());
      while (r.p + 12 <= lmEnd) { const sig = r.str(4); if (sig !== '8BIM' && sig !== '8B64') break; const k = r.str(4), len = r.u32(); if (k === 'Lr16') { liLen = len; liEnd = r.p + len; break; } r.p += Math.ceil(len / 4) * 4; }
    }
    const cn = liLen ? r.i16() : 0, count = Math.abs(cn); clear = cn < 0;
    for (let n = 0; n < count; n++) {
      const t = r.i32(), l = r.i32(), bt = r.i32(), rt = r.i32(), nc = r.u16(), chs = [];
      for (let k = 0; k < nc; k++) chs.push([r.i16(), r.u32()]);
      if (r.str(4) !== '8BIM') throw new Error('PSD 레이어 기록이 깨졌어요');
      const key = r.str(4), opacity = r.u8(), clip = r.u8(), flags = r.u8(); r.u8();
      const exLen = r.u32(), exEnd = r.p + exLen;
      let mask = null; const ml = r.u32();
      if (ml) { const m = new Rd(r.take(ml)); mask = { t: m.i32(), l: m.i32(), b: m.i32(), r: m.i32(), def: m.u8(), flags: m.u8() }; }
      r.take(r.u32());
      const nl = r.u8(); let name = r.str(nl); r.take((4 - (nl + 1) % 4) % 4);
      const info = {};
      while (r.p + 12 <= exEnd) { const sig = r.str(4); if (sig !== '8BIM' && sig !== '8B64') break; const k = r.str(4), len = r.u32(); info[k] = r.take(Math.min(len, exEnd - r.p)); }
      r.p = exEnd;
      if (info.luni) { const q = new Rd(info.luni), len = q.u32(); let u = ''; for (let i = 0; i < len; i++) u += String.fromCharCode(q.u16()); name = u.replace(/\0+$/, ''); }
      const section = info.lsct || info.lsdk;
      const divider = section && section.length >= 4 ? new Rd(section) : null;
      const lsct = divider ? divider.u32() : 0;
      const groupKey = divider && section.length >= 12 && divider.str(4) === '8BIM' ? divider.str(4) : key;
      const adj = ['brit', 'levl', 'curv', 'hue ', 'hue2', 'blnc', 'CgEd', 'expA', 'vibA', 'mixr', 'clrL', 'selc', 'thrs', 'post', 'nvrt', 'grdm', 'phfl', 'SoCo', 'GdFl', 'PtFl'].find(k => info[k]);
      recs.push({ t, l, b: bt, r: rt, chs, key, opacity, clip, flags, mask, name, lsct, groupKey, adj, fx: !!(info.lfx2 || info.lrFX), text: !!info.TySh, smart: !!(info.SoLd || info.PlLd) });
    }
    for (const L of recs) { L.data = []; for (const [id, len] of L.chs) L.data.push([id, r.take(len)]); }
    r.p = liEnd;
  }
  r.p = lmEnd;

  const layers = [], groups = {}, stack = [];
  let gseq = 0;
  for (const L of recs) {
    if (L.lsct === 3) { stack.push(null); continue; }
    if (L.lsct === 1 || L.lsct === 2) {
      const gid = stack.pop();
      if (gid) groups[gid] = { name: L.name, visible: !(L.flags & 2), opacity: L.opacity / 255, blend: L.groupKey === 'pass' ? 'passthrough' : (RBLEND[L.groupKey] || 'source-over') };
      continue;
    }
    if (L.adj) { if (!(L.flags & 2)) drawn = true; notes.push(`조정 레이어 '${L.name}' (${L.adj.trim()})는 읽지 않았어요`); continue; }
    if (L.fx && !(L.flags & 2)) drawn = true;
    if (L.fx) notes.push(`레이어 '${L.name}'의 레이어 효과는 읽지 않았어요`);
    if (L.text || L.smart) notes.push(`레이어 '${L.name}'은 ${L.text ? '텍스트' : '고급 개체'}라 픽셀로 읽었어요`);
    const w = L.r - L.l, h = L.b - L.t, c = document.createElement('canvas'); c.width = W; c.height = H;
    if (w * h > 3e8) throw new Error(`레이어 '${L.name}'의 크기가 잘못됐어요`);
    if (w > 0 && h > 0) {
      const ch = {}; for (const [id, raw] of L.data) if (id >= -1 && id <= 2) ch[id] = await decodeChannel(raw, w, h, depth);
      const img = new ImageData(w, h), d = img.data;
      for (let i = 0; i < w * h; i++) { d[i * 4] = ch[0] ? ch[0][i] : 0; d[i * 4 + 1] = ch[1] ? ch[1][i] : 0; d[i * 4 + 2] = ch[2] ? ch[2][i] : 0; d[i * 4 + 3] = ch[-1] ? ch[-1][i] : 255; }
      c.getContext('2d').putImageData(img, L.l, L.t);
    }
    let mask = null, maskOn = true;
    const mraw = L.data.find(([id]) => id === -2);
    if (L.mask && mraw) {
      const M = L.mask, mw = M.r - M.l, mh = M.b - M.t, mv = await decodeChannel(mraw[1], mw, mh, depth);
      mask = document.createElement('canvas'); mask.width = W; mask.height = H;
      const img = new ImageData(W, H), d = img.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const inside = x >= M.l && x < M.r && y >= M.t && y < M.b, i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = inside ? mv[(y - M.t) * mw + (x - M.l)] : M.def;
      }
      mask.getContext('2d').putImageData(img, 0, 0); maskOn = !(M.flags & 2);
    }
    let gid = null;
    if (stack.length) {
      if (stack.length > 1) notes.push(`'${L.name}': 겹친 그룹은 바깥 그룹 하나로 읽었어요`);
      if (!stack[0]) stack[0] = 'g' + (++gseq) + '_' + Date.now().toString(36);
      gid = stack[0]; for (let k = 1; k < stack.length; k++) stack[k] = gid;
    }
    if (!(L.key in RBLEND) && L.key !== 'pass') notes.push(`레이어 '${L.name}': 혼합 '${L.key}'는 일반으로 읽었어요`);
    layers.push({ name: L.name, canvas: c, visible: !(L.flags & 2), opacity: L.opacity / 255, blend: RBLEND[L.key] || 'source-over',
      clip: L.clip === 1, alphaLock: !!(L.flags & 1), mask, maskOn, gid });
  }

  let composite = null;
  try {
    const comp = r.u16(), planes = [];
    const nc = Math.min(nCh, 4);
    if (comp === 1) {
      const counts = []; for (let k = 0; k < nCh * H; k++) counts.push(r.u16());
      let o = r.p;
      const Q = depth / 8, fit = p => Q === 2 ? to8(p, W * H) : p;
      for (let c = 0; c < nCh; c++) { const p = new Uint8Array(W * H * Q); for (let y = 0; y < H; y++) { unpackRow(b, o, W * Q, p, y * W * Q); o += counts[c * H + y]; } if (c < nc) planes.push(fit(p)); }
    } else if (comp === 0) { for (let c = 0; c < nc; c++) { const p = r.take(W * H * depth / 8); planes.push(depth === 16 ? to8(p, W * H) : p); } }
    else if (comp===2 || comp===3) {
      if(nCh<3 || nCh>56 || W*H*nCh*(depth/8)>268435456) throw Error('합성 데이터 크기');
      const data=await decodeChannel(b.subarray(r.p-2),W,H*nCh,depth);
      for(let i=0;i<nc;i++)planes.push(data.subarray(i*W*H,(i+1)*W*H));
    }
    else throw new Error('합성 이미지 압축 ' + comp);
    composite = document.createElement('canvas'); composite.width = W; composite.height = H;
    const img = new ImageData(W, H), d = img.data;
    for (let i = 0; i < W * H; i++) { d[i * 4] = planes[0][i]; d[i * 4 + 1] = planes[1][i]; d[i * 4 + 2] = planes[2][i]; d[i * 4 + 3] = clear && planes[3] ? planes[3][i] : 255; }
    if (clear && planes[3]) unmatte(d);
    composite.getContext('2d').putImageData(img, 0, 0);
  } catch (e) { notes.push('합성 이미지를 읽지 못했어요: ' + e.message); }
  if (!layers.length && composite) layers.push({ name: '이미지', canvas: composite, visible: true, opacity: 1, blend: 'source-over', clip: false, alphaLock: false, mask: null, maskOn: true, gid: null });
  if (!layers.length) throw new Error('PSD 에서 읽을 레이어가 없어요');
  let list = freeBottom(layers);
  if (drawn && composite && real) { list = showMerged(list, groups, composite); notes.unshift("효과·보정이 그려진 합친 그림을 'Ps' 레이어로 보여 드려요. 원래 레이어는 '효과 전 레이어' 그룹에 숨겨 두었어요"); }
  else if (drawn) notes.unshift('이 파일에는 합친 그림이 들어 있지 않아 레이어 효과·보정이 보이지 않아요. 만든 프로그램에서 \'호환성 최대화\'로 다시 저장하면 보입니다');
  return { name: file.name.replace(/\.psd$/i, ''), w: W, h: H, bg: '#ffffff', bgVisible: false, layers: list, groups, composite, notes };
}
return { write, read, _test: { realMerged, unmatte, showMerged, freeBottom, packRow, bbox, BLEND, decodeChannel } };
})();
