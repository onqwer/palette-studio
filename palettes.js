'use strict';

const Palettes = (() => {
const hex2 = v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
const rgbHex = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
function hsvHex(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return rgbHex(f(5) * 255, f(3) * 255, f(1) * 255);
}
const cmykHex = (c, m, y, k) => rgbHex(255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k));
function labHex(L, a, b) {
  let y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200;
  const f = t => t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787;
  x = 0.95047 * f(x); y = f(y); z = 1.08883 * f(z);
  let r = x * 3.2406 + y * -1.5372 + z * -0.4986, g = x * -0.9689 + y * 1.8758 + z * 0.0415, bl = x * 0.0557 + y * -0.2040 + z * 1.0570;
  const gm = c => c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c;
  return rgbHex(gm(r) * 255, gm(g) * 255, gm(bl) * 255);
}

function readAco(buf) {
  const dv = new DataView(buf); let p = 0;
  const u16 = () => { const v = dv.getUint16(p); p += 2; return v; };
  const sections = [];
  while (p + 4 <= buf.byteLength) {
    const ver = u16(), n = u16(), colors = [];
    if (ver !== 1 && ver !== 2) break;
    for (let i = 0; i < n; i++) {
      const space = u16(), w = u16(), x = u16(), y = u16(), z = u16();
      let hex = null;
      if (space === 0) hex = rgbHex(w / 257, x / 257, y / 257);
      else if (space === 1) hex = hsvHex(w / 182.04, x / 65535, y / 65535);
      else if (space === 2) hex = cmykHex(1 - w / 65535, 1 - x / 65535, 1 - y / 65535, 1 - z / 65535);
      else if (space === 7) hex = labHex(w / 100, dv.getInt16(p - 6) / 100, dv.getInt16(p - 4) / 100);
      else if (space === 8) { const g = 255 * (1 - w / 10000); hex = rgbHex(g, g, g); }
      let name = '';
      if (ver === 2) { const len = dv.getUint32(p); p += 4; for (let k = 0; k < len; k++) name += String.fromCharCode(u16()); name = name.replace(/\0/g, ''); }
      if (hex) colors.push({ hex, name });
    }
    sections.push(colors);
  }
  const best = sections[sections.length - 1] || [];
  if (!best.length) throw new Error('ACO에서 색을 찾지 못했습니다');
  return [{ colors: best }];
}

function readAse(buf) {
  const dv = new DataView(buf); let p = 0;
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'ASEF') throw new Error('ASE 파일이 아닙니다');
  p = 8; const blocks = dv.getUint32(p); p += 4;
  const out = []; let cur = { name: '', colors: [] };
  const name16 = () => { const n = dv.getUint16(p); p += 2; let s = ''; for (let k = 0; k < n; k++) { s += String.fromCharCode(dv.getUint16(p)); p += 2; } return s.replace(/\0/g, ''); };
  for (let b = 0; b < blocks && p < buf.byteLength; b++) {
    const type = dv.getUint16(p), len = dv.getUint32(p + 2); p += 6; const end = p + len;
    if (type === 0xC001) { if (cur.colors.length) out.push(cur); cur = { name: len ? name16() : '', colors: [] }; }
    else if (type === 0xC002) { if (cur.colors.length) out.push(cur); cur = { name: '', colors: [] }; }
    else if (type === 0x0001) {
      const name = name16(), model = String.fromCharCode(...new Uint8Array(buf, p, 4)); p += 4;
      const f = () => { const v = dv.getFloat32(p); p += 4; return v; };
      let hex = null;
      if (model === 'RGB ') hex = rgbHex(f() * 255, f() * 255, f() * 255);
      else if (model === 'CMYK') hex = cmykHex(f(), f(), f(), f());
      else if (model === 'LAB ') hex = labHex(f() * 100, f(), f());
      else if (model === 'Gray') { const g = f() * 255; hex = rgbHex(g, g, g); }
      if (hex) cur.colors.push({ hex, name });
    }
    p = end;
  }
  if (cur.colors.length) out.push(cur);
  if (!out.length) throw new Error('ASE에서 색을 찾지 못했습니다');
  return out;
}

async function readSwatches(buf) {
  const z = await ArtFile._test.unzip(buf);
  const n = z.names.find(x => /Swatches\.json$/i.test(x));
  if (!n) throw new Error('Swatches.json이 없습니다');
  let j = JSON.parse(new TextDecoder().decode(await z.get(n)));
  if (!Array.isArray(j)) j = [j];
  return j.map(p => ({ name: p.name || '', colors: (p.swatches || []).filter(Boolean).map(s => ({
    hex: hsvHex((s.hue || 0) * 360, s.saturation || 0, s.brightness || 0), name: '' })) })).filter(p => p.colors.length);
}

async function importFile(file) {
  const n = file.name.toLowerCase(), buf = await file.arrayBuffer(), base = file.name.replace(/\.[^.]+$/, '');
  let list;
  if (n.endsWith('.swatches')) list = await readSwatches(buf);
  else if (n.endsWith('.aco')) list = readAco(buf);
  else if (n.endsWith('.ase')) list = readAse(buf);
  else throw new Error('지원하는 팔레트: .swatches, .aco, .ase');
  return list.map((p, i) => ({ id: 'p' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5),
    name: (p.name || base + (list.length > 1 ? ` ${i + 1}` : '')).slice(0, 40), colors: p.colors.slice(0, 400), src: file.name, added: Date.now() + i }));
}

return { importFile, _test: { readAco, readAse, readSwatches } };
})();
