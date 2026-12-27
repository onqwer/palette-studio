'use strict';

const BrushIO = (() => {
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function maskToCanvas(data, w, h, max = 256, sq = true) {
  const c = mk(w, h), x = c.getContext('2d'), img = x.createImageData(w, h);
  for (let i = 0, j = 0; j < w * h; i += 4, j++) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = data[j]; }
  x.putImageData(img, 0, 0);
  let out = c;
  const k = Math.min(1, max / Math.max(w, h));
  if (k < 1) { out = mk(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); out.getContext('2d').drawImage(c, 0, 0, out.width, out.height); }
  out._scale = k;
  return sq ? square(out) : out;
}

const sampAspK = s => (s.w > 0 && s.h > 0) ? Math.min(s.w, s.h) / Math.max(s.w, s.h) : 1;

function tipMinor(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return 1;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  return clamp(Math.min(w, h) / Math.max(w, h), 0.05, 1);
}
function square(c) {
  if (c.width === c.height) return c;
  const S = Math.max(c.width, c.height), s = mk(S, S);
  s.getContext('2d').drawImage(c, (S - c.width) / 2, (S - c.height) / 2); return s;
}

async function pngToMask(bytes, kind, invert, adj) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));

  const M = kind === 'shape' ? 512 : 1024, k = Math.min(1, M / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = mk(w, h), ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
  let transparent = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { transparent = true; break; }
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const lum = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    let v = transparent ? px[i + 3] : lum;
    if (invert) v = 255 - v;
    if (adj) v = 255 * Math.min(1, Math.max(0, (v / 255 - 0.5) * (1 + adj.contrast) + 0.5 + adj.brightness));
    out[j] = v;
  }
  const res = maskToCanvas(out, w, h, M, kind === 'shape');
  res._native = Math.max(bmp.width, bmp.height);
  return res;
}

function roundTip(hard) {
  const S = 128, data = new Uint8Array(S * S), h = Math.min(hard, 0.97);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2);
    let a = 0; if (d < 1) { if (d <= h) a = 1; else { const t = (d - h) / (1 - h); a = 1 - t * t * (3 - 2 * t); } }
    data[y * S + x] = a * 255;
  }
  return maskToCanvas(data, S, S);
}

const SOFT_EXT = 1.4;
function softTip(hard) {
  const h = clamp(hard, 0, 0.98), ext = h + SOFT_EXT * (1 - h), S = 128, data = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2) * ext;
    let a = 0;
    if (d <= h) a = 1; else if (d < ext) a = Math.exp(-Math.pow((d - h) / (1 - h) / 0.66, 2.1));
    data[y * S + x] = a * 255;
  }
  const c = maskToCanvas(data, S, S); c._tipScale = ext; return c;
}

const calcBase = D => D < 1.5 ? 1 : D < 3 ? 2.75 : D;
function calcTip(D, H, s = 1, base = D) {
  const small = base < 4; if (small) H = 1;
  const R = D * (0.5 + 0.325 * (1 - H * Math.max(0, 1 - 5 / D)));
  const k = 1 / (H * Math.max(1.1920929e-7, 2.5 / (s > 3 ? R * s : R)) + (1 - H));
  return { size: 2 * R, k: small ? -k : k };
}

function calcTipAlpha(d, k) {
  if (d >= 1) return 0;
  const v = (1 - d) * Math.abs(k);
  return v > 1 ? 1 : Math.pow(2, -8.994358 * (1 - v) * (1 - v));
}

const BASE ={ spacing: 0.1, stream: 0.2, hard: 0.9, flow: 1, jitter: 0, pSize: 0.5, pOpac: 0.4, grain: 0, tilt: 0,
  rotJ: 0, angle: 0, angleMode: 'fixed', aspect: 1, grainScale: 1, grainDepth: 0.7, size: 30, opacity: 1 };

const strOf = v => typeof v === 'string' ? v : '';
function mapBrushset(R) {
  const paint = num(R.paintSize, 0.1) * num(R.maxSize, 1);
  const p = {
    name: strOf(R.name).trim(),
    size: clamp(Math.round(3 + 400 * paint), 1, 500),
    opacity: clamp(num(R.paintOpacity, num(R.maxOpacity, 1)), 0.02, 1),
    flow: clamp(num(R.dynamicsGlazedFlow, 1), 0.02, 1),

    spacing: clamp(num(R.plotSpacing, 0.1), 0.006, 1),
    stream: clamp(Math.max(num(R.plotSmoothing, 0), num(R.plotMovingAverageStabilization, 0)), 0, 0.95),
    jitter: clamp(num(R.plotJitter, 0)),
    pSize: clamp(num(R.dynamicsPressureSize, 0)),
    pOpac: clamp(num(R.dynamicsPressureOpacity, 0)),
    tilt: clamp(Math.max(num(R.dynamicsTiltSize, 0), num(R.dynamicsTiltOpacity, 0))),
    aspect: clamp(num(R.shapeRoundness, 1), 0.05, 1),
    angle: num(R.shapeAngle, 0),
    angleMode: R.shapeAzimuth ? 'azimuth' : (num(R.shapeRotation, 0) >= 0.5 ? 'dir' : 'fixed'),
    rotJ: (R.shapeRandomise ? Math.PI : 0) + clamp(num(R.shapeScatter, 0)) * Math.PI,

    grainDepth: 1 - Math.pow(1 - clamp(num(R.grainDepth, 0.7)), 4),
    grainScale: num(R.textureScale, 0) > 0 ? clamp(num(R.textureScale, 1) / 2, 0.2, 4) : 1,

    minSize: clamp(num(R.minSize, 0)),
    sizeJ: clamp(num(R.dynamicsJitterSize, 0)),
    opacJ: clamp(num(R.dynamicsJitterOpacity, 0)),
    count: clamp(num(R.shapeCount, 0)),
    flipX: !!R.shapeFlipXJitter, flipY: !!R.shapeFlipYJitter,
    taperStart: clamp(num(R.pencilTaperStartLength, 0)), taperEnd: clamp(num(R.pencilTaperEndLength, 0)),
    taperSize: clamp(num(R.pencilTaperSize, 0)), taperOpac: clamp(num(R.pencilTaperOpacity, 0)),
    grainRoll: num(R.textureMovement, 1) < 0.5,
  };
  return p;
}
async function readPlistOrder(z) {
  const n = z.names.find(x => /(^|\/)brushset\.plist$/i.test(x)); if (!n) return [];
  const b = await z.get(n);
  let text;
  if (String.fromCharCode(...b.subarray(0, 6)) === 'bplist') text = JSON.stringify(ArtFile._test.bplist(b));
  else text = new TextDecoder().decode(b);
  return (text.match(/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/gi) || []).map(s => s.toUpperCase());
}
async function importBrushset(file, notes) {
  const z = await ArtFile._test.unzip(await file.arrayBuffer());
  let archives = z.names.filter(n => /(^|\/)Brush\.archive$/i.test(n) && !/(^|\/)Reset\//i.test(n));
  if (!archives.length) throw new Error('Brush.archive가 없습니다');
  const order = await readPlistOrder(z);
  const idx = a => { const i = order.indexOf(a.split('/')[0].toUpperCase()); return i < 0 ? 1e9 : i; };
  archives.sort((a, b) => idx(a) - idx(b));
  const setName = file.name.replace(/\.(brush|brushset|zip)$/i, '');
  const out = [];
  for (const a of archives) {
    const dir = a.slice(0, a.length - 'Brush.archive'.length);
    const get = async name => z.names.includes(dir + name) ? z.get(dir + name) : null;
    let R = {};
    try { R = ArtFile._test.unarchive(ArtFile._test.bplist(await z.get(a))) || {}; } catch (e) { console.warn(e); notes.push(`${a}: 설정을 읽지 못해 기본값 사용`); }
    const p = mapBrushset(R);
    if (p.name && !/\p{L}/u.test(p.name)) continue;
    const b = { ...BASE, ...p, id: uid(), custom: true, src: file.name };
    b.name = (b.name || `${setName} ${out.length + 1}`).slice(0, 40);
    const shapeB = await get('Shape.png'), grainB = await get('Grain.png');
    if (shapeB) b.shape = await pngToMask(shapeB, 'shape', !!R.shapeInverted);
    else {
      const bundled = strOf(R.bundledShapePath), sub = ProcGen.substituteShape(bundled);
      if (sub) { b.shape = sub.tip; b.tipName = sub.kind; notes.push(`'${b.name}': 원본 앱 내장 모양(${bundled}) → 생성한 '${sub.kind}' 모양으로 대체`); }
      else {
        b.hard = /medium-hard/i.test(bundled) ? 0.3 : /hard/i.test(bundled) ? 0.88 : /soft|blur|air/i.test(bundled) ? 0.1 : 0.75;
        b.shape = roundTip(b.hard);
        if (bundled) notes.push(`'${b.name}': 원본 앱 내장 모양(${bundled}) → 둥근 끝으로 대체`);
      }
    }
    if (grainB) {
      b.grainTex = await pngToMask(grainB, 'grain', !!R.textureInverted, { brightness: num(R.textureBrightness, 0), contrast: num(R.textureContrast, 0) });
      b.grainNative = b.grainTex._native;
    }
    else {
      const bundledG = strOf(R.bundledGrainPath), subG = ProcGen.substituteGrain(bundledG);
      if (subG) { b.grainTex = subG.tex; b.texName = subG.style; notes.push(`'${b.name}': 원본 앱 내장 질감(${bundledG}) → 생성한 '${subG.style}' 질감으로 대체`); }
    }
    out.push(b);
  }
  return out;
}

function packbitsRows(u8, p, w, h, bpp, out) {
  const lens = []; for (let y = 0; y < h; y++) { lens.push((u8[p] << 8) | u8[p + 1]); p += 2; }
  let o = 0;
  for (let y = 0; y < h; y++) {
    const end = p + lens[y]; let x = 0;
    while (p < end && x < w * bpp) {
      const c = (u8[p] << 24) >> 24; p++;
      if (c >= 0) { for (let k = 0; k <= c; k++) { if (x % bpp === 0) out[o + x / bpp] = u8[p]; p++; x++; } }
      else if (c !== -128) { const v = u8[p++]; for (let k = 0; k < 1 - c; k++) { if (x % bpp === 0) out[o + x / bpp] = v; x++; } }
    }
    p = end; o += w;
  }
  return p;
}

function readRaw(u8, p, w, h, depth, compressed) {
  const bpp = (depth >> 3) || 1, n = w * h; let b;
  if (compressed) { b = new Uint8Array(n * bpp); packbitsRows(u8, p, w * bpp, h, 1, b); } else b = u8.slice(p, p + n * bpp);
  if (bpp === 1) return b;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = bpp === 2 ? new Uint16Array(n) : new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = bpp === 2 ? dv.getUint16(i * 2) : dv.getFloat32(i * 4);
  return out;
}

function channelsToGray(chans, alpha, depth) {
  const f = Math.fround, R = f(0.3), G = f(0.589), B = f(0.111);
  const rgb = chans.length >= 3 && chans[0] && chans[1] && chans[2], src = rgb ? chans.slice(0, 3) : [chans.find(c => c)];
  if (!src[0]) return null;
  const n = src[0].length, out = new Uint8Array(n), M = depth === 32 ? 1 : depth === 16 ? 0x7fff : 255, half = depth === 16 ? 0x3fff : 0x7f;
  const over = (v, a) => depth === 32 ? f(f(a * v) + f(1 - a)) : Math.min(M, Math.floor((v * a + half) / M) - a + M);
  const fin = depth === 32 ? v => Math.max(0, Math.min(255, f(v * 255))) : depth === 16 ? v => Math.floor(v) >> 7 : v => v;
  for (let i = 0; i < n; i++) {
    const a = alpha ? alpha[i] : 0, at = c => alpha ? over(c[i], a) : c[i];
    out[i] = fin(rgb ? f(f(f(at(src[0]) * R) + f(at(src[1]) * G)) + f(at(src[2]) * B)) : at(src[0]));
  }
  return out;
}
function readImage(u8, p, w, h, depth, compressed) { return channelsToGray([readRaw(u8, p, w, h, depth, compressed)], null, depth); }
function sections(dv, u8, start) {
  const map = new Map(); let p = start;
  while (p + 12 <= u8.length) {
    const tag = String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]);
    if (tag !== '8BIM') break;
    const key = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]), size = dv.getUint32(p + 8);
    map.set(key, { start: p + 12, end: p + 12 + size });
    p += 12 + size; while ((p - start) % 4) p++;
  }
  return map;
}
function readSamples(dv, u8, sec, sub) {
  const list = []; let p = sec.start;
  while (p + 4 < sec.end) {
    let blen = dv.getUint32(p); p += 4; const start = p; while (blen % 4) blen++;
    const next = start + blen;
    try {
      const nl = u8[p], id = String.fromCharCode(...u8.subarray(p + 1, p + 1 + nl));
      let q = p + (sub === 1 ? 47 : 301);
      const top = dv.getInt32(q), left = dv.getInt32(q + 4), bottom = dv.getInt32(q + 8), right = dv.getInt32(q + 12);
      const depth = dv.getUint16(q + 16), comp = u8[q + 18]; q += 19;
      const w = right - left, h = bottom - top;
      if (w > 0 && h > 0 && w < 10000 && h < 10000) list.push({ id: id.replace(/^\$/, ''), w, h, data: readImage(u8, q, w, h, depth, comp) });
    } catch (e) { console.warn('ABR 샘플 하나 건너뜀', e); }
    p = next;
  }
  return list;
}

function readPatterns(dv, u8, sec, wanted) {
  const map = new Map(); let p = sec.start;
  while (p + 4 < sec.end) {
    const len = dv.getUint32(p), next = p + 4 + len + ((4 - (len % 4)) % 4);
    try {
      let q = p + 4;
      const mode = dv.getUint32(q + 4), w = dv.getUint16(q + 8), h = dv.getUint16(q + 10); q += 12;
      const nl = dv.getUint32(q); q += 4 + nl * 2;
      const il = u8[q], id = String.fromCharCode(...u8.subarray(q + 1, q + 1 + il)); q += 1 + il;
      if (wanted.has(id) && mode !== 2) {
        q += 8;
        if (w * h > 1e8) throw new Error('패턴 크기');
        q += 16; const nch = dv.getUint32(q); q += 4;
        const chans = []; let alpha = null, dep = 8;
        for (let c = 0; c < nch + 2; c++) {
          const written = dv.getUint32(q); q += 4; if (!written) continue;
          const clen = dv.getUint32(q); q += 4; const cend = q + clen;
          if (clen) {
            const depth = dv.getUint32(q), t = dv.getInt32(q + 4), l = dv.getInt32(q + 8), b = dv.getInt32(q + 12), r = dv.getInt32(q + 16);
            if (r - l === w && b - t === h && (c < 3 || c === nch + 1 || !chans.some(Boolean))) {
              const v = readRaw(u8, q + 23, w, h, depth, u8[q + 22]); dep = depth;
              if (c === nch + 1) alpha = v; else chans[c] = v;
            }
          }
          q = cend;
        }
        const lum = channelsToGray(chans, alpha, dep);
        if (lum) map.set(id, { w, h, lum });
      }
    } catch (e) { console.warn('ABR 패턴 하나 건너뜀', e); }
    p = next;
  }
  return map;
}

function descriptorReader(dv, u8, p) {
  const u32 = () => { const v = dv.getUint32(p); p += 4; return v; };
  const key = () => { let n = u32(); n = n || 4; const s = String.fromCharCode(...u8.subarray(p, p + n)); p += n; return s; };
  const ustr = () => { const n = u32(); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(dv.getUint16(p + i * 2)); p += n * 2; return s.replace(/\0+$/, ''); };
  function desc() { ustr(); const cls = key(), n = u32(), d = { _class: cls }; for (let i = 0; i < n; i++) { const k = key(); d[k] = val(); } return d; }
  function val() {
    const t = String.fromCharCode(...u8.subarray(p, p + 4)); p += 4;
    switch (t) {
      case 'Objc': case 'GlbO': return desc();
      case 'VlLs': { const n = u32(), a = []; for (let i = 0; i < n; i++) a.push(val()); return a; }
      case 'doub': { const v = dv.getFloat64(p); p += 8; return v; }
      case 'UntF': { const u = String.fromCharCode(...u8.subarray(p, p + 4)); const v = dv.getFloat64(p + 4); p += 12; return { u, v }; }
      case 'TEXT': return ustr();
      case 'enum': return [key(), key()];
      case 'long': { const v = dv.getInt32(p); p += 4; return v; }
      case 'comp': { const v = Number(dv.getBigInt64(p)); p += 8; return v; }
      case 'bool': return !!u8[p++];
      case 'type': case 'GlbC': ustr(); return ['class', key()];
      case 'alis': case 'tdta': case 'Pth ': { const n = u32(); p += n; return null; }
      default: throw new Error('디스크립터 형식 ' + JSON.stringify(t));
    }
  }
  return { desc, u32, get p() { return p; } };
}
const unit = v => (v && typeof v === 'object' && 'v' in v) ? v.v : (typeof v === 'number' ? v : undefined);
function findPresets(v, out = []) {
  if (Array.isArray(v)) { for (const x of v) findPresets(x, out); }
  else if (v && typeof v === 'object') {
    if (v.Brsh && typeof v.Brsh === 'object' && !Array.isArray(v.Brsh) && /Brush$/.test(v.Brsh._class || '')) out.push(v);
    for (const k in v) if (k !== 'Brsh' || Array.isArray(v[k])) findPresets(v[k], out);
  }
  return out;
}

const SIZE_STEPS = [[1000, 100], [500, 20], [200, 10], [100, 5], [40, 2]];
function maxSize(dmtr, spacing, cnt = 1, dual = null, mixer = false) {
  const D = clamp(dmtr, 1, 5000), top = clamp(D * 20, 500, 5000) / 2, low = Math.min(Math.max(10, Math.round(D * 0.6)), top), LIMIT = 2.5e8;
  const part = (n, s, r) => n * 1000 / Math.max(s * r, 0.5) * r * r, cost = r => part(cnt, spacing, r) + (dual ? part(dual.cnt || 1, dual.spacing, dual.size * r / dmtr) : 0);
  let r = top;
  if (cost(top) > LIMIT) {
    if (cost(low) >= LIMIT) r = low;
    else {
      const s = SIZE_STEPS.find(q => top > q[0]); if (s) r = Math.floor(top / s[1]) * s[1];
      while (cost(r) > LIMIT) { r -= (SIZE_STEPS.find(q => r > q[0]) || [0, 1])[1]; if (r <= low) { r = low; break; } }
    }
  }
  return mixer ? Math.min(1024, 2 * r) : 2 * r;
}
function presetToBrush(P, samples, patterns, notes, file) {
  const br = P.Brsh, sampled = /sampled/i.test(br._class);
  const name = (P['Nm  '] || br['Nm  '] || '').trim();
  const b = { ...BASE, id: uid(), custom: true, src: file.name, name: name.slice(0, 40) };
  b.dmtr = Math.max(1, num(unit(br.Dmtr), 30));
  b.spacing = !file.atelier && br.Intr === false ? 0.25 : clamp(num(unit(br.Spcn), 25) / 100, 0.01, file.atelier ? 10 : 1);
  b.aspect = clamp(num(unit(br.Rndn), 100) / 100, 0.05, 1);
  b.angle = num(unit(br.Angl), 0) * Math.PI / 180;
  if (sampled) {
    const s = samples.get(br.sampledData);
    if (!s) { notes.push(`'${name}': 브러시 끝 이미지(${br.sampledData})가 파일에 없어 둥근 끝으로 대신함`); b.shape = roundTip(0.8); }
    else { b.shape = maskToCanvas(s.data, s.w, s.h); b.spacingK = sampAspK(s); b.tipW = s.w; b.tipH = s.h; b.tipNative = Math.max(s.w, s.h); b.tipRawMask = { w: s.w, h: s.h, a: s.data }; }
  } else {
    b.hard = clamp(num(unit(br.Hrdn), 100) / 100); b.tipCalc = true;
    if (b.hard < 0.99) { b.shape = softTip(b.hard); b.tipScale = b.shape._tipScale; } else b.shape = roundTip(b.hard);
  }
  const tipDyn = P.useTipDynamics !== false, paintDyn = P.usePaintDynamics !== false;
  if (P.Wtdg === true) b.wetEdges = true;
  if (P.Nose === true) b.noise = true;
  const ctl = o => (o && typeof o.bVTy === 'number') ? o.bVTy : 0;
  const minOf = o => clamp(num(unit(o && o['Mnm ']), 0) / 100);

  const szc = ctl(P.szVr);
  b.pSize = tipDyn && (szc === 2 || szc === 3 || szc === 7) ? clamp(1 - num(unit(P.minimumDiameter), 0) / 100) : 0;

  { const kd = (o, on) => { const c = on && o ? ctl(o) : 0; return c === 7 ? 3 : c; }, sp = o => Math.max(1, Math.round(num(o && o.fStp, 24)));
    b.ctl0 = { sz: kd(P.szVr, tipDyn), op: kd(P.opVr, paintDyn), fl: kd(P.prVr, paintDyn), sc: kd(P.scatterDynamics, !!P.useScatter), tx: 0, n: { sz: sp(P.szVr), op: sp(P.opVr), fl: sp(P.prVr), sc: sp(P.scatterDynamics), an: sp(P.angleDynamics), cn: sp(P.countDynamics) }, min: { op: minOf(P.opVr), fl: minOf(P.prVr) } };
    b.tiltScale0 = Math.max(0, num(unit(P.tiltScale), 200) / 100); }

  b.pOpac = paintDyn && ctl(P.opVr) === 2 ? 1 - minOf(P.opVr) : 0;
  b.pFlow = paintDyn && ctl(P.prVr) === 2 ? 1 - minOf(P.prVr) : 0;
  if (paintDyn && ctl(P.prVr) === 3) b.tFlow = 1 - minOf(P.prVr);

  b.tilt = 0;
  if (tipDyn && (szc === 3 || szc === 7)) b.tiltStretch = Math.max(0, num(unit(P.tiltScale), 0) / 100);

  if (tipDyn && szc === 3) b.szTilt3 = true;

  if (tipDyn && ctl(P.roundnessDynamics) === 2) b.pRound = 1 - clamp(num(unit(P.minimumRoundness), 25) / 100);
  if (tipDyn && P.angleDynamics) {

    b.rotJ = clamp(num(unit(P.angleDynamics.jitter), 0) / 100) * Math.PI * 2;

    const c = ctl(P.angleDynamics); if (c === 6) b.angleMode = 'dir'; else if (c === 5) b.angleMode = 'dir0';
    else if (c === 3 || c === 7) b.angleMode = 'azTilt';

    else if (c === 2) { b.angleMode = 'pressure'; b.angleMin = clamp(num(unit(P.angleDynamics['Mnm ']), 0) / 100); }
  }

  const jit = o => clamp(num(unit(o && o.jitter), 0) / 100);
  const en = v => Array.isArray(v) ? v[v.length - 1] : v;
  b.tipDyn = tipDyn;
  if (tipDyn) {
    b.sizeJ = jit(P.szVr); b.roundJ = jit(P.roundnessDynamics);
    b.sizeMin = clamp(num(unit(P.minimumDiameter), 0) / 100);
    b.minRound = clamp(num(unit(P.minimumRoundness), 25) / 100);

    b.flipX = !!P.flipX; b.flipY = !!P.flipY;
  }
  if (paintDyn) { b.opacJ = jit(P.opVr); b.flowJ = jit(P.prVr); }

  b.jitter = 0;
  if (P.useScatter) {
    b.scatter = clamp(num(unit(P.scatterDynamics && P.scatterDynamics.jitter), 0) / 100, 0, 10);
    b.scatterBoth = P.bothAxes !== false; b.scatterP = ctl(P.scatterDynamics) === 2;
    const cnt = Math.round(num(P['Cnt '], 1));
    if (cnt > 1) b.cnt = clamp(cnt, 1, 16);

    if (P.countDynamics) { b.cntJ = jit(P.countDynamics); b.cntP = ctl(P.countDynamics) === 2; if (ctl(P.countDynamics) === 3) b.cntT = true; }
  }

  if (P.toolOptions && en(P.toolOptions['Md  ']) === 'Dslv') b.dissolve = true;

  const DB = P.dualBrush;
  if (DB && DB.useDualBrush && DB.Brsh) {
    const d2 = DB.Brsh;
    let shape = null;
    let dk = 1;
    if (/sampled/i.test(d2._class || '')) { const s = samples.get(d2.sampledData); if (s) { shape = maskToCanvas(s.data, s.w, s.h); dk = sampAspK(s); b.dualRawMask = { w: s.w, h: s.h, a: s.data }; } }
    else shape = roundTip(clamp(num(unit(d2.Hrdn), 100) / 100));
    if (shape) {
      b.dualShape = shape;
      b.dual = {
        mode: en(DB.BlnM) || 'Mltp', size: clamp(num(unit(d2.Dmtr), b.dmtr), 1, 2500),

        spacing: clamp(num(unit(d2.Spcn), 25) / 100, file.atelier ? 0.01 : 0.02, 10),
        cnt: clamp(Math.round(num(DB['Cnt '], 1)), 1, 16),
        scatter: DB.useScatter !== false ? clamp(num(unit(DB.scatterDynamics && DB.scatterDynamics.jitter), 0) / 100, 0, 10) : 0,
        both: DB.bothAxes !== false, angle: num(unit(d2.Angl), 0) * Math.PI / 180,
        aspect: clamp(num(unit(d2.Rndn), 100) / 100, 0.05, 1), flip: !!DB.Flip, flipY: !!(file.atelier && DB.Flip), spacingK: dk,
        ...(file.atelier && !b.dualRawMask ? { calcHard: clamp(num(unit(d2.Hrdn), 100) / 100, 0, 1) } : {}),
      };
    } else notes.push(`'${name}': 듀얼 브러시 팁 이미지가 없어 생략`);
  }
  const T = P.toolOptions || {};
  b.sizeMax = maxSize(b.dmtr, b.spacing, b.cnt || 1, b.dual, T._class === 'MixB'); b.size = clamp(Math.round(b.dmtr), 1, b.sizeMax);
  if (file.atelier) {
    b.fixedFlipX = !!br.flipX;
    b.fixedFlipY = !!br.flipY;
    b.smoothing = Number(T.Smoo ?? 100);
    if (paintDyn) { b.opacityMin = minOf(P.opVr); b.flowMin = minOf(P.prVr); }
    if (P.useColorDynamics) {
      b[(P.colorDynamicsPerTip ?? true) ? 'colorJitter' : 'colorJitterStroke'] = { hue: num(unit(P['H   ']), 0) / 100, saturation: num(unit(P.Strt), 0) / 100,
        brightness: num(unit(P.Brgh), 0) / 100, purity: num(unit(P.purity), 0) / 100 };
    }
    b.paintMode = en(T['Md  ']) || 'Nrml';
    if (T._class === 'MixB') {
      const dyn = o => paintDyn ? [ctl(o), minOf(o), jit(o)] : [0, 0, 0];
      b.mix = { wet: num(T.wetness, 50) / 100, mix: num(T.mix, 50) / 100, load: num(T.dryness, 100) / 100, clean: T.autoClean !== false, wetD: dyn(P.wtVr), mixD: dyn(P.mxVr) };
    }
    b.abrOptions = P;
  }
  if (typeof T.Opct === 'number') b.opacity = clamp(T.Opct / 100, 0.02, 1);
  if (typeof T.flow === 'number') b.flow = clamp(T.flow / 100, 0.02, 1);
  if (file.atelier) b.stream = clamp(b.smoothing / 100);
  else if (T.smoothing && typeof T.smoothingValue === 'number') b.stream = clamp(T.smoothingValue / 100, 0, 0.9);
  if (P.useTexture && P.Txtr && P.Txtr.Idnt) {
    const pat = patterns.get(P.Txtr.Idnt);
    if (pat) {

      const g = maskToCanvas(P.InvT ? pat.lum.map(v => 255 - v) : pat.lum, pat.w, pat.h, 4096, false);
      b.grainTex = g;
      b.grainScale = clamp(num(unit(P.textureScale), 100) / 100 / (g._scale || 1), file.atelier ? 0.01 : 0.1, 20);
      b.grainDepth = clamp(Math.max(file.atelier ? 0 : 0.2, num(unit(P.textureDepth), 100) / 100));

      b.texMode = en(P.textureBlendMode) || 'Mltp';

      b.texInvT = !!P.InvT;
      b.texDepth = clamp(num(unit(P.textureDepth), 100) / 100);
      b.texBright = clamp(num(P.textureBrightness, 0), -150, 150); b.texContrast = clamp(num(P.textureContrast, 0), -50, 100);
      if (P.TxtC === false) b.texStroke = true;
      if (P.TxtC !== false) {
        b.texEach = true;
        const TD = P.textureDepthDynamics, c = ctl(TD);
        b.texDepthCtl = c === 2 ? 'pressure' : c === 3 ? 'tilt' : ''; b.ctl0.tx = c === 7 ? 3 : c; b.ctl0.n.tx = Math.max(1, Math.round(num(TD && TD.fStp, 24)));
        b.texMinDepth = clamp(num(unit(P.minimumDepth), 0) / 100);

        if (P.interpretation === undefined) { const hi = Math.max(b.texDepth, b.texMinDepth), lo = Math.min(b.texDepth, b.texMinDepth); b.texDepth = hi; b.texMinDepth = hi ? lo / hi : 0; }
        b.texDepthJ = jit(TD);
        b.texBright = clamp(num(P.textureBrightness, 0), -150, 150); b.texContrast = clamp(num(P.textureContrast, 0), -50, 100);
      }
    } else notes.push(`'${name}': 질감 패턴 '${P.Txtr['Nm  '] || P.Txtr.Idnt}'이 파일에 없어 생략`);
  }
  return b;
}
function abrRead(buf, file, notes) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  const version = dv.getUint16(0);
  const out = [];
  if (version === 1 || version === 2) {
    let p = 4; const count = dv.getUint16(2);
    for (let i = 0; i < count; i++) {
      const type = dv.getUint16(p), size = dv.getUint32(p + 2); p += 6; const next = p + size;
      if (type === 2) {
        let q = p + 4; const spacing = dv.getUint16(q); q += 2; let name = '';
        if (version === 2) { const len = dv.getUint32(q); q += 4; for (let k = 0; k < len; k++) name += String.fromCharCode(dv.getUint16(q + k * 2)); q += len * 2; name = name.replace(/\0/g, ''); }
        q += 9;
        const top = dv.getInt32(q), left = dv.getInt32(q + 4), bottom = dv.getInt32(q + 8), right = dv.getInt32(q + 12), depth = dv.getUint16(q + 16), comp = u8[q + 18]; q += 19;
        const w = right - left, h = bottom - top;
        if (w > 0 && h > 0 && w < 8000 && h < 8000)
          out.push({ ...BASE, id: uid(), custom: true, src: file.name, name: (name || `${file.name.replace(/\.abr$/i, '')} ${out.length + 1}`).slice(0, 40),
            spacing: clamp(spacing / 100 || 0.25, 0.02, 1), pSize: 0.6, pOpac: 0.2, size: clamp(Math.max(w, h), 4, 300), shape: maskToCanvas(readImage(u8, q, w, h, depth, comp), w, h) });
      }
      p = next;
    }
    return out;
  }
  if (version !== 6 && version !== 10) throw new Error('지원하지 않는 ABR 버전: ' + version);
  const sub = dv.getUint16(2), secs = sections(dv, u8, 4);
  const samp = secs.get('samp');
  const samples = new Map();
  if (samp) for (const s of readSamples(dv, u8, samp, sub)) samples.set(s.id, s);
  let presets = [];
  const desc = secs.get('desc');
  if (desc) {
    try { const r = descriptorReader(dv, u8, desc.start); r.u32(); presets = findPresets(r.desc()); }
    catch (e) { console.warn(e); notes.push('브러시 프리셋 목록(desc)을 읽지 못해 이미지만 가져왔습니다: ' + e.message); }
  }
  if (presets.length) {
    const wanted = new Set(presets.filter(P => P.useTexture && P.Txtr && P.Txtr.Idnt).map(P => P.Txtr.Idnt));
    const patt = secs.get('patt');
    const patterns = patt && wanted.size ? readPatterns(dv, u8, patt, wanted) : new Map();
    for (const P of presets) out.push(presetToBrush(P, samples, patterns, notes, file));
    return out;
  }
  let i = 0;
  for (const s of samples.values()) out.push({ ...BASE, id: uid(), custom: true, src: file.name, name: `${file.name.replace(/\.abr$/i, '')} ${++i}`.slice(0, 40),
    spacing: 0.25, pSize: 0.6, pOpac: 0.2, size: clamp(Math.max(s.w, s.h), 4, 300), shape: maskToCanvas(s.data, s.w, s.h) });
  return out;
}

const MC_BLEND = { darken: 'Drkn', multiply: 'Mltp', overlay: 'Ovrl', subtract: 'Sbtr', blendSubtraction: 'Sbtr', colorDodge: 'CDdg', colorBurn: 'CBrn', linearBurn: 'linearBurn', hardMix: 'hardMix', linearHeight: 'linearHeight', height: 'Hght' };
function mcPreset(j) {
  const dyn = o => o && { bVTy: o.brushVariantType || 0, fStp: o.fadeSteps ?? 25, jitter: o.jitter || 0, 'Mnm ': o.minimum || 0 };
  const tip = o => ({ _class: o._obj, 'Nm  ': o.name || '', Dmtr: o.diameter, Hrdn: o.hardness, Angl: o.angle, Rndn: o.roundness, Spcn: o.spacing, Intr: o.interpolation, flipX: !!o.flipX, flipY: !!o.flipY, sampledData: o.sampledData });
  const mode = m => { const v = MC_BLEND[m]; if (!v) throw new Error('혼합 방식 ' + m); return ['BlnM', v]; };
  const T = j.toolOptions || {}, D = j.dualBrush;
  const P = { _class: 'brushPreset', Brsh: tip(j.brush), useTipDynamics: j.useTipDynamics, usePaintDynamics: j.usePaintDynamics,
    szVr: dyn(j.sizeVariant), angleDynamics: dyn(j.angleDynamics), roundnessDynamics: dyn(j.roundnessDynamics), scatterDynamics: dyn(j.scatterDynamics), countDynamics: dyn(j.countDynamics),
    textureDepthDynamics: dyn(j.textureDepthDynamics), opVr: dyn(j.opacityVariant), prVr: dyn(j.flowVariant), clVr: dyn(j.colorVariant), wtVr: dyn(j.wetnessVariant), mxVr: dyn(j.mixVariant),
    minimumDiameter: j.minimumDiameter, minimumRoundness: j.minimumRoundness, tiltScale: j.tiltScale, flipX: !!j.flipX, flipY: !!j.flipY,
    useScatter: !!j.useScatter, bothAxes: !!j.bothAxes, 'Cnt ': j.count ?? 1, Wtdg: !!j.wetEdges, Nose: !!j.noise,
    useColorDynamics: !!j.useColorDynamics, colorDynamicsPerTip: !!j.colorDynamicsPerTip, 'H   ': j.hue || 0, Strt: j.saturation || 0, Brgh: j.brightness || 0, purity: j.purity || 0,
    toolOptions: { _class: 'PbTl', flow: T.flow, Opct: T.opacity, Smoo: T.smooth ?? (T.smoothing === undefined ? undefined : T.smoothing ? 1 : 0), 'Md  ': ['BlnM', 'Nrml'] } };
  if (j.useTexture) Object.assign(P, { useTexture: true, Txtr: { Idnt: j.texture.ID, 'Nm  ': j.texture.name }, textureScale: j.textureScale, textureDepth: j.textureDepth, minimumDepth: j.minimumDepth, interpretation: j.interpretation,
    textureBlendMode: mode(j.textureBlendMode), textureBrightness: j.textureBrightness, textureContrast: j.textureContrast, InvT: !!j.invertTexture, TxtC: j.textureCoverage, protectTexture: j.protectTexture });
  if (D && D.useDualBrush) P.dualBrush = { useDualBrush: true, Brsh: tip(D.brush), Flip: !!D.flip, BlnM: mode(D.blendMode), useScatter: !!D.useScatter, 'Cnt ': D.count ?? 1, bothAxes: !!D.bothAxes, scatterDynamics: dyn(D.scatterDynamics), countDynamics: dyn(D.countDynamics) };
  return P;
}

async function pngRGBA(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), w = dv.getUint32(16), h = dv.getUint32(20);
  if (u8[24] !== 8 || u8[25] !== 6 || u8[28]) throw new Error('PNG 형식');
  const parts = []; for (let p = 8; p < u8.length;) { const n = dv.getUint32(p), t = String.fromCharCode(...u8.subarray(p + 4, p + 8)); if (t === 'IDAT') parts.push(u8.slice(p + 8, p + 8 + n)); p += 12 + n; }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const R = w * 4, px = new Uint8Array(R * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (R + 1)], s = y * (R + 1) + 1, o = y * R;
    for (let i = 0; i < R; i++) {
      const a = i > 3 ? px[o + i - 4] : 0, b = y ? px[o + i - R] : 0, c = i > 3 && y ? px[o + i - R - 4] : 0;
      let v = 0;
      if (f === 1) v = a; else if (f === 2) v = b; else if (f === 3) v = (a + b) >> 1;
      else if (f === 4) { const e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c); v = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[o + i] = raw[s + i] + v;
    }
  }
  return { w, h, px };
}

const d255 = v => (v + 128 + ((v + 128) >> 8)) >> 8;
function hsvInt(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, q = v => v ? ((v * 255 + (d >> 1)) / d) | 0 : 0;
  let H = 0, S = d ? (((mx >> 1) + d * 255) / mx) | 0 : 0, V = mx;
  if (g < b) H = r < g ? 0x3fc - q(g - r) : r < b ? q(r - g) + 0x3fc : (x => x ? 0x5fa - x : 0)(q(b - g));
  else H = r < b ? q(b - r) + 0x1fe : r < g ? 0x1fe - q(r - b) : q(g - b);
  return [H, S, V];
}
function hsvAdjust(r, g, b, A) {
  let [H, S, V] = hsvInt(r, g, b);
  H += A[0]; if (H < 0) H += 0x5fa; else if (H > 0x5f9) H -= 0x5fa;
  const mv = (x, k) => d255(k < 0 ? (k + 255) * x : (255 - k) * x + k * 255);
  S = mv(S, A[1]); V = mv(V, A[2]);
  const c = d255(V * S), m = V - c, t = k => d255(k * c) + m;
  return H < 0xff ? [V, t(H), m] : H < 0x1fe ? [t(0x1fe - H), V, m] : H < 0x2fd ? [m, V, t(H - 0x1fe)] : H < 0x3fc ? [m, t(0x3fc - H), V] : H < 0x4fb ? [t(H - 0x3fc), m, V] : [V, m, t(0x5fa - H)];
}

function reservoirOf(img, adjust) {
  const v = /^hsv\(([^)]*)\)/.exec(adjust || ''), n = v ? v[1].split(',').map(Number) : [0, 0, 0], rf = x => Math.sign(x) * Math.round(Math.abs(x));
  const A = [rf(n[0] * 1530), rf(n[1] * 255), rf(n[2] * 255)], on = A.some(Boolean), out = new Uint8Array(img.px.length);
  for (let i = 0; i < out.length; i += 4) {
    let c = [img.px[i], img.px[i + 1], img.px[i + 2]]; const a = img.px[i + 3];
    if (on) c = hsvAdjust(c[0], c[1], c[2], A);
    out[i] = d255(c[0] * a); out[i + 1] = d255(c[1] * a); out[i + 2] = d255(c[2] * a); out[i + 3] = a;
  }
  return { w: img.w, h: img.h, px: out, ...(on ? { raw: img.px, adj: n } : {}) };
}
async function multiColorRead(buf, file, notes) {
  const z = await ArtFile._test.unzip(buf), j = JSON.parse(new TextDecoder().decode(await z.get(z.names.find(n => /\.json$/i.test(n)))));
  const samples = new Map(), patterns = new Map(), body = b => { const o = new Uint8Array(b.length - 6), v = new DataView(o.buffer); v.setUint32(0, b.length - 10); o.set(b.subarray(10), 4); return [v, o, { start: 0, end: o.length }]; };
  for (const n of z.names) {
    if (/\.sbt$/i.test(n)) for (const s of readSamples(...body(await z.get(n)), 2)) samples.set(s.id, s);
    if (/\.pat$/i.test(n)) for (const [k, v] of readPatterns(...body(await z.get(n)), new Set([j.texture && j.texture.ID]))) patterns.set(k, v);
  }
  const b = presetToBrush(mcPreset(j), samples, patterns, notes, file), fg = j.toolOptions.foregroundColor;
  b.reservoirMask = reservoirOf(await pngRGBA(await z.get(z.names.find(n => n.toLowerCase().endsWith(fg.guid.toLowerCase() + '.png')))), fg.adjust);
  b.multi = true; b.spacing = (j.brush.spacing || 0) / 100;
  b.sizeMax = maxSize(b.dmtr, b.spacing, b.cnt || 1, b.dual);
  const pv = z.names.find(n => /MULTICOLOR\.[A-Z_]+\.png$/i.test(n)); if (pv) b.preview = new Blob([await z.get(pv)], { type: 'image/png' });
  return b;
}
async function importAbr(file, notes) {

  const list = abrRead(await file.arrayBuffer(), { name: file.name, atelier: true }, notes);
  if (!list.length) throw new Error('가져올 브러시가 없습니다');
  for (const b of list) if (b.abrOptions) { delete b.abrOptions; Object.assign(b, { atelier: true, _loaded: true }); keepFile(b); }
  return list;
}

async function importFile(file, notes = []) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.abr')) return importAbr(file, notes);
  if (n.endsWith('.brush') || n.endsWith('.brushset') || n.endsWith('.zip')) return importBrushset(file, notes);
  if (n.endsWith('.tpl')) throw new Error('도구 프리셋(.tpl)은 아직 지원하지 않아요. 같은 팩의 .abr 파일을 가져오세요');
  if (n.endsWith('.sut')) throw new Error('이 브러시 형식(.sut)는 아직 지원하지 않아요. 같은 팩에 .abr / .brushset 이 있으면 그것을 가져오세요');
  throw new Error('지원하는 형식: .brush, .brushset, .abr');
}

function canvasToMask(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const a = new Uint8Array(c.width * c.height); for (let i = 0, j = 3; i < a.length; i++, j += 4) a[i] = d[j];
  return { w: c.width, h: c.height, a };
}
function maskRecordToCanvas(m) {
  const c = mk(m.w, m.h), x = c.getContext('2d'), img = x.createImageData(m.w, m.h);
  for (let i = 0, j = 0; i < m.a.length; i++, j += 4) { img.data[j] = img.data[j + 1] = img.data[j + 2] = 255; img.data[j + 3] = m.a[i]; }
  x.putImageData(img, 0, 0); return c;
}

function keepFile(b) { b._file = { shape: b.shape || null, grainTex: b.grainTex || null, tipRawMask: b.tipRawMask || null, tipW: b.tipW, tipH: b.tipH }; return b; }
const CANVAS_FIELDS = ['shape', 'grainTex', 'origShape', 'origGrain', 'dualShape'];
async function toRecord(b) {
  const rec = { fmt: 3 };
  if (b._file) b = { ...b, ...b._file };
  for (const [k, v] of Object.entries(b)) {
    if (k[0] === '_') continue;
    if (v && v.a && v.w && v.h) { rec[k] = { w: v.w, h: v.h, a: v.a }; continue; }
    if (CANVAS_FIELDS.includes(k)) rec[k + 'Mask'] = v ? canvasToMask(v) : null;
    else if (!(v instanceof HTMLCanvasElement)) rec[k] = v;
  }
  return rec;
}
async function blobToCanvas(blob) {
  const bmp = await createImageBitmap(blob), c = mk(bmp.width, bmp.height);
  c.getContext('2d').drawImage(bmp, 0, 0); return c;
}
async function fromRecord(r) {
  if (typeof OldName !== 'undefined') r = OldName.fix(r);
  const out = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'fmt') continue;
    if (k.endsWith('Mask') && CANVAS_FIELDS.includes(k.slice(0, -4))) { if (v) out[k.slice(0, -4)] = maskRecordToCanvas(v); }
    else if (k === 'shapePng' || k === 'grainPng') { if (v) out[k === 'shapePng' ? 'shape' : 'grainTex'] = await blobToCanvas(v); }
    else out[k] = v;
  }
  return out;
}

async function imageToMask(file, kind) {
  return pngToMask(new Uint8Array(await file.arrayBuffer()), kind, false);
}

return { importFile, toRecord, fromRecord, keepFile, canvasToMask, maskRecordToCanvas, imageToMask, calcBase, calcTip, calcTipAlpha, _test: { abrRead, multiColorRead, hsvAdjust, hsvInt, d255, mapBrushset, readDescriptor(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  const desc = sections(dv, u8, 4).get('desc');
  const r = descriptorReader(dv, u8, desc.start);
  r.u32(); return findPresets(r.desc())[0];
} } };
})();
