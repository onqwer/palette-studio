'use strict';





const ProcGen = (() => {
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };


function hash2(x, y, salt) {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, period, salt) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
  const w = i => ((i % period) + period) % period;
  const a = hash2(w(xi), w(yi), salt), b = hash2(w(xi + 1), w(yi), salt);
  const c = hash2(w(xi), w(yi + 1), salt), d = hash2(w(xi + 1), w(yi + 1), salt);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function fbm(x, y, size, cells, octaves, salt) {
  let sum = 0, amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    sum += amp * valueNoise(x / size * n, y / size * n, n, salt + o * 7919);
    tot += amp; amp *= 0.5;
  }
  return sum / tot;
}
function toCanvas(vals, w, h) {
  const c = mk(w, h), x = c.getContext('2d'), img = x.createImageData(w, h);
  for (let i = 0, j = 0; i < vals.length; i++, j += 4) { img.data[j] = img.data[j + 1] = img.data[j + 2] = 255; img.data[j + 3] = clamp(vals[i]) * 255; }
  x.putImageData(img, 0, 0); return c;
}


function pattern(style, size = 128, seed = 1) {
  size = clamp(Math.round(size), 8, 1024);
  const salt = (seed * 2654435761 + 17) | 0, v = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let t;
    if (style === 'noise') t = fbm(x, y, size, 8, 4, salt);
    else if (style === 'paper') {
      const base = fbm(x, y, size, 32, 3, salt), grain = hash2(x, y, salt ^ 0x55);
      t = 0.68 + (base - 0.5) * 0.9 + (grain - 0.5) * 0.55;
    } else if (style === 'canvas') {
      const P = 8, u = (x % P) / P, w = (y % P) / P, cell = (Math.floor(x / P) + Math.floor(y / P)) & 1;
      const warp = Math.sin(Math.PI * u), weft = Math.sin(Math.PI * w);
      t = (cell ? warp * 0.75 + weft * 0.25 : weft * 0.75 + warp * 0.25) + (hash2(x, y, salt) - 0.5) * 0.15;
    } else if (style === 'dots') {
      const P = 8, d = Math.hypot((x % P) / P - 0.5, (y % P) / P - 0.5);
      t = 1 - smooth(clamp((d - 0.35) / 0.1 + 0.5));
    } else t = 1;
    v[y * size + x] = clamp(t);
  }
  return toCanvas(v, size, size);
}


function tip(kind, n = 128, seed = 1) {
  const v = new Float32Array(n * n), c = n / 2, r = n / 2 - 1, salt = seed * 977 + 3;
  const set = (x, y, a) => { if (x >= 0 && y >= 0 && x < n && y < n) { const i = y * n + x; v[i] = Math.max(v[i], a); } };
  const disc = (cx, cy, rad, soft = 1) => {
    for (let y = Math.max(0, Math.floor(cy - rad - 1)); y <= Math.min(n - 1, cy + rad + 1); y++)
      for (let x = Math.max(0, Math.floor(cx - rad - 1)); x <= Math.min(n - 1, cx + rad + 1); x++)
        set(x, y, clamp((rad - Math.hypot(x + 0.5 - cx, y + 0.5 - cy)) / soft));
  };
  if (kind === 'chalk') {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy) / r, ang = Math.atan2(dy, dx);
      const edge = 0.82 + 0.18 * valueNoise((ang / (2 * Math.PI) + 0.5) * 24, 0.5, 24, salt);
      const g = hash2(x, y, salt + 1), grain = g < 0.2 ? 0.2 : 0.7 + 0.3 * g;
      v[y * n + x] = clamp((edge - d) * 8) * grain;
    }
  } else if (kind === 'charcoal') {
    for (let y = 0; y < n; y++) {
      const row = hash2(0, y, salt), streak = row < 0.25 ? 0.25 : 0.6 + 0.4 * row;
      for (let x = 0; x < n; x++) {
        const dx = (x + 0.5 - c) / r, dy = (y + 0.5 - c) / (r * 0.55), d = Math.hypot(dx, dy);
        const brk = hash2(Math.floor(x / 6), y, salt + 2) < 0.15 ? 0.3 : 1;
        v[y * n + x] = clamp((1 - d) * 5) * streak * brk * (0.75 + 0.25 * hash2(x, y, salt + 3));
      }
    }
  } else if (kind === 'bristle') {
    for (let y = 0; y < n; y++) {
      const hair = hash2(1, y, salt), on = hair > 0.18 ? 0.55 + 0.45 * hair : 0.08;
      const len = 0.75 + 0.25 * hash2(2, y, salt);
      for (let x = 0; x < n; x++) {
        const dx = (x + 0.5 - c) / (r * len), dy = (y + 0.5 - c) / (r * 0.6), d = Math.hypot(dx, dy);
        v[y * n + x] = clamp((1 - d) * 6) * on;
      }
    }
  } else if (kind === 'spatter' || kind === 'stipple') {
    const drops = kind === 'stipple' ? 40 : 14;
    for (let i = 0; i < drops; i++) {
      const a = hash2(i, 1, salt) * Math.PI * 2, rr = Math.sqrt(hash2(i, 2, salt)) * r * 0.8;
      const rad = (kind === 'stipple' ? 0.03 : 0.05 + 0.12 * hash2(i, 3, salt) ** 2) * n;
      disc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, rad, 1.2);
    }
  } else if (kind === 'sponge') {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / r, pores = fbm(x, y, n, 6, 3, salt);
      v[y * n + x] = clamp((1 - d) * 6) * clamp((pores - 0.42) * 5);
    }
  } else if (kind === 'rake') {
    const k = 7;
    for (let i = 0; i < k; i++) disc(n * (0.1 + 0.8 * i / (k - 1)), c + (hash2(i, 4, salt) - 0.5) * n * 0.08, n * 0.055, 1.5);
  } else if (kind === 'leaf') {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n, w = (y + 0.5 - c) / (n * 0.5);
      const half = 0.42 * Math.sin(Math.PI * clamp((u - 0.08) / 0.9));
      let a = clamp((half - Math.abs(w) * 1.0) * n * 0.2);
      if (Math.abs(w) < 0.015 && u > 0.05) a *= 0.55;
      if (u < 0.1 && Math.abs(w) < 0.02) a = 1;
      v[y * n + x] = a;
    }
  } else if (kind === 'grass') {
    const blades = 9;
    for (let i = 0; i < blades; i++) {
      const bx = n * (0.15 + 0.7 * hash2(i, 5, salt)), lean = (hash2(i, 6, salt) - 0.5) * 0.6, h = n * (0.55 + 0.4 * hash2(i, 7, salt));
      for (let t = 0; t < h; t++) { const k = t / h, wdt = n * 0.03 * (1 - k); disc(bx + lean * t, n - 1 - t, Math.max(0.5, wdt), 1); }
    }
  } else if (kind === 'star') {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = Math.abs(x + 0.5 - c) / r, dy = Math.abs(y + 0.5 - c) / r;
      const ray = Math.max(clamp(1 - dx) * clamp(1 - dy * 14), clamp(1 - dy) * clamp(1 - dx * 14));
      const glow = clamp(1 - Math.hypot(dx, dy) * 2.2) ** 2;
      v[y * n + x] = clamp(ray * ray + glow);
    }
  } else {
    disc(c, c, r, 2);
  }
  return toCanvas(v, n, n);
}

const cache = new Map();
const cached = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };
const getTip = (kind, seed = 1) => cached(`t|${kind}|${seed}`, () => tip(kind, 128, seed));
const getPattern = (style, seed = 1, size = 128) => cached(`p|${style}|${seed}|${size}`, () => pattern(style, size, seed));


function substituteShape(name) {
  const s = (name || '').toLowerCase();
  if (/charcoal|vine|graphite/.test(s)) return { kind: 'charcoal', tip: getTip('charcoal', 4) };
  if (/chalk|pastel|crayon|conte/.test(s)) return { kind: 'chalk', tip: getTip('chalk', 7) };
  if (/bristle|oil|gouache|acrylic|brush-?flat|paint/.test(s)) return { kind: 'bristle', tip: getTip('bristle', 5) };
  if (/spatter|splatter|spray|speckle/.test(s)) return { kind: 'spatter', tip: getTip('spatter', 11) };
  if (/sponge|dab|stipple/.test(s)) return { kind: 'sponge', tip: getTip('sponge', 8) };
  if (/noise|grain|grit|rough|texture/.test(s)) return { kind: 'chalk', tip: getTip('chalk', 31) };
  return null;
}
function substituteGrain(name) {
  const s = (name || '').toLowerCase();
  if (!s || /blank/.test(s)) return null;
  if (/canvas|linen|fabric|weave/.test(s)) return { style: 'canvas', tex: getPattern('canvas', 2, 64) };
  if (/dot|halftone/.test(s)) return { style: 'dots', tex: getPattern('dots', 1, 64) };
  if (/noise|grit|static/.test(s)) return { style: 'noise', tex: getPattern('noise', 3, 128) };
  return { style: 'paper', tex: getPattern('paper', 5, 128) };
}


const PRESETS = [
  { id: 'pc-chalk', name: '분필 (생성)', tip: ['chalk', 7], tex: ['paper', 3, 128, 0.6], size: 40, spacing: 0.2 },
  { id: 'pc-softpencil', name: '부드러운 연필', tip: null, hard: 0.5, tex: ['paper', 21, 128, 0.8], size: 6, spacing: 0.08, pOpac: 0.7, pSize: 0.3 },
  { id: 'pc-charcoal', name: '목탄', tip: ['charcoal', 4], tex: ['paper', 5, 128, 0.7], size: 45, spacing: 0.12, angleMode: 'dir' },
  { id: 'pc-pastel', name: '파스텔', tip: ['chalk', 31], tex: ['canvas', 2, 64, 0.55], size: 50, spacing: 0.15, jitter: 0.12 },
  { id: 'pc-crayon', name: '크레용', tip: null, hard: 0.8, tex: ['paper', 17, 128, 0.9], size: 22, spacing: 0.08 },
  { id: 'pc-drybristle', name: '마른 붓', tip: ['bristle', 5], size: 50, spacing: 0.04, angleMode: 'dir', flow: 0.8 },
  { id: 'pc-rake', name: '갈퀴 붓', tip: ['rake', 3], size: 60, spacing: 0.03, angleMode: 'dir', angle: Math.PI / 2 },
  { id: 'pc-watercolor', name: '수채 번짐', tip: null, hard: 0.2, tex: ['paper', 13, 256, 0.25], size: 140, spacing: 0.12, flow: 0.15, pOpac: 0.6 },
  { id: 'pc-oil', name: '유화 강모', tip: ['bristle', 41], tex: ['canvas', 4, 64, 0.3], size: 70, spacing: 0.03, angleMode: 'dir' },
  { id: 'pc-sponge', name: '스펀지', tip: ['sponge', 8], size: 70, spacing: 0.3, rotJ: Math.PI },
  { id: 'pc-canvas', name: '캔버스 질감', tip: null, hard: 0.6, tex: ['canvas', 1, 64, 0.7], size: 50, spacing: 0.25 },
  { id: 'pc-halftone', name: '하프톤 점', tip: null, hard: 0.9, tex: ['dots', 1, 64, 1.0], size: 80, spacing: 0.25 },
  { id: 'pc-spatter', name: '스패터', tip: ['spatter', 11], size: 60, spacing: 0.6, jitter: 0.75, rotJ: Math.PI, pSize: 0.3 },
  { id: 'pc-stipple', name: '점묘', tip: ['stipple', 77], size: 40, spacing: 0.5, jitter: 0.3, rotJ: Math.PI },
  { id: 'pc-foliage', name: '나뭇잎', tip: ['leaf', 1], size: 50, spacing: 0.35, jitter: 0.6, rotJ: Math.PI, pSize: 0.3 },
  { id: 'pc-grass', name: '풀', tip: ['grass', 6], size: 70, spacing: 0.25, jitter: 0.15, rotJ: 0.25 },
  { id: 'pc-sparkle', name: '반짝이', tip: ['star', 1], size: 40, spacing: 1.5, jitter: 1, rotJ: 0.4, pSize: 0.5 },
];
function buildPresets(base) {
  return PRESETS.map(p => {
    const b = { ...base, id: p.id, name: p.name, builtin: 'procgen', size: p.size, spacing: p.spacing,
      stream: 0.15, flow: p.flow ?? 1, jitter: p.jitter ?? 0, pSize: p.pSize ?? 0.5, pOpac: p.pOpac ?? 0.3,
      rotJ: p.rotJ ?? 0, angleMode: p.angleMode || 'fixed', angle: p.angle ?? 0, hard: p.hard ?? 0.9, grain: 0, tilt: 0.3 };
    if (p.tip) b.shape = getTip(p.tip[0], p.tip[1]);
    if (p.tex) { b.grainTex = getPattern(p.tex[0], p.tex[1], p.tex[2]); b.grainDepth = p.tex[3]; b.grainScale = 1; b.texName = p.tex[0]; }
    b.tipName = p.tip ? p.tip[0] : 'round';
    return b;
  });
}

const outlines = {
  circle: ['원','M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22Z'],
  oval: ['타원','M12 6a11 6 0 1 0 0 12a11 6 0 1 0 0-12Z'],
  square: ['사각형','M1 1H23V23H1Z'],
  triangle: ['삼각형','M12 1L23 22H1Z'],
  diamond: ['마름모','M12 1L23 12L12 23L1 12Z'],
  hexagon: ['육각형','M1 12L6.5 2.47H17.5L23 12L17.5 21.53H6.5Z']
};
function geometry(key) {
  if (!Object.hasOwn(outlines,key)) return null;
  return cached('geometry|' + key, () => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.scale(256/22,256/22); x.translate(-1,-1); x.fillStyle = '#fff';
    x.fill(new Path2D(outlines[key][1]));
    return c;
  });
}
// Work from the unmodified tip every time. Alpha inside its bounds includes
// intentional holes. Transparent padding from square PNG import is not grain.
function fitTip(key, source, mode = 'mirror') {
  const outline = geometry(key);
  if (!outline || !source || mode === 'solid') return outline;
  const w = source.width, h = source.height;
  const rgba = source.getContext('2d').getImageData(0,0,w,h).data;
  let left=w, right=-1, top=h, bottom=-1;
  const xMin=new Int32Array(h).fill(w), xMax=new Int32Array(h).fill(-1);
  let sum=0, count=0;
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    const a=rgba[4*(y*w+x)+3];
    if (!a) continue;
    sum+=a; count++;
    xMin[y]=Math.min(xMin[y],x); xMax[y]=x;
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  if (!count) return outline;
  // A tapered stamp's bounding box includes its faded contour. Find the
  // largest rectangle within the row spans of the ink, retaining holes.
  // Rectangular tiles already have usable edges and need no trimming.
  let rectangular=true;
  for (let y=top;y<=bottom;y++) {
    if (xMin[y]!==left || xMax[y]!==right) { rectangular=false; break; }
  }
  if (!rectangular) {
    const threshold=sum/count, heights=new Int32Array(w+1), stack=new Int32Array(w+1);
    let best=0, bounds;
    for (let y=top;y<=bottom;y++) {
      let lo=xMin[y], hi=xMax[y];
      while (lo<=hi && rgba[4*(y*w+lo)+3]<threshold) lo++;
      while (hi>=lo && rgba[4*(y*w+hi)+3]<threshold) hi--;
      let depth=0;
      for (let x=left;x<=right+1;x++) {
        heights[x]=x>=lo && x<=hi ? heights[x]+1 : 0;
        while (depth && heights[stack[depth-1]]>heights[x]) {
          const rows=heights[stack[--depth]], start=depth ? stack[depth-1]+1 : left;
          const area=(x-start)*rows;
          if (area>best) { best=area; bounds=[start,x-1,y-rows+1,y]; }
        }
        stack[depth++]=x;
      }
    }
    if (bounds) [left,right,top,bottom]=bounds;
  }
  const sw=right-left+1, sh=bottom-top+1, side=Math.max(w,h), n=Math.min(1024,side);
  const out=mk(n,n), ctx=out.getContext('2d');
  if (mode === 'stretch') {
    // Isolate the tile so bilinear interpolation cannot sample the old edge.
    const tile=mk(sw,sh);
    tile.getContext('2d').drawImage(source,left,top,sw,sh,0,0,sw,sh);
    ctx.drawImage(tile,0,0,n,n);
  } else {
    const img=ctx.createImageData(n,n);
    const mirror=(v,len)=>{
      const period=2*len, t=((v%period)+period)%period;
      return t<len ? t : period-1-t;
    };
    // Keep the source aligned with the middle of the stamp. Copy pixels
    // without filtering when the native resolution fits.
    for (let j=0;j<n;j++) {
      const y=top+mirror(Math.floor((j+.5)*side/n-(side-h)/2)-top,sh);
      for (let i=0;i<n;i++) {
        const x=left+mirror(Math.floor((i+.5)*side/n-(side-w)/2)-left,sw);
        const k=4*(j*n+i);
        img.data[k]=img.data[k+1]=img.data[k+2]=255;
        img.data[k+3]=rgba[4*(y*w+x)+3];
      }
    }
    ctx.putImageData(img,0,0);
  }
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(outline,0,0,n,n);
  ctx.globalCompositeOperation='source-over';
  return out;
}
function fitPicker(host,value,change) {
  host.replaceChildren('내부 무늬');
  const sel=document.createElement('select');
  for (const [key,name] of [['mirror','크기 유지 · 반복'],['stretch','늘려 맞추기'],['solid','단색']]) sel.add(new Option(name,key));
  sel.value=value || 'mirror';
  sel.onchange=()=>change(sel.value);
  host.append(sel);
}
function geometryPicker(host, current, onChange) {
  host.replaceChildren();
  host.className = 'tip-geometry';
  host.setAttribute('role','group'); host.setAttribute('aria-label','브러시 끝 도형');
  for (const [key,[name,path]] of [['',['기존 모양','']],...Object.entries(outlines)]) {
    const button = document.createElement('button');
    button.type = 'button'; button.title = name; button.dataset.geometry = key;
    button.setAttribute('aria-label',name);
    button.setAttribute('aria-pressed',String((current || '') === key));
    if (path) button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="' + path + '"/></svg>';
    else button.textContent = '기존';
    button.onclick = () => onChange(key);
    host.append(button);
  }
}
const TIP_KINDS = ['round', 'chalk', 'charcoal', 'bristle', 'spatter', 'stipple', 'sponge', 'rake', 'leaf', 'grass', 'star'];
const TEX_STYLES = ['paper', 'noise', 'canvas', 'dots'];
return { geometry, geometryPicker, fitTip, fitPicker, tip: getTip, pattern: getPattern, substituteShape, substituteGrain, buildPresets, TIP_KINDS, TEX_STYLES, _test: { hash2, valueNoise, fbm } };
})();
