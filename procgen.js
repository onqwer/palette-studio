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
function tipSpec(value) {
  const key = typeof value === 'string' ? value : value?.key;
  if (!Object.hasOwn(outlines,key)) return null;
  const num = (v, fallback, low, high) => Number.isFinite(v) ? clamp(v,low,high) : fallback;
  return {key, w:num(value.w,100,5,100), h:num(value.h,100,5,100), angle:num(value.angle,0,-180,180), soft:num(value.soft,0,0,100), strength:num(value.strength,100,0,100)};
}
// Use the same centered transform for the handles and the actual stamp.
// Fit the rotated bounds uniformly if a corner would leave the stamp.
function tipFrame(spec) {
  const angle=spec.angle*Math.PI/180, c=Math.abs(Math.cos(angle)), s=Math.abs(Math.sin(angle));
  const w=spec.w/100, h=spec.h/100*(spec.key==='oval'?6/11:1);
  const ellipse=spec.key==='circle'||spec.key==='oval';
  const span=ellipse ? Math.hypot : (a,b)=>a+b;
  const fit=1/Math.max(1,span(c*w,s*h),span(s*w,c*h));
  return {angle,fit,w:w*fit,h:h*fit};
}
function geometry(value) {
  const spec=tipSpec(value);
  if (!spec) return null;
  const render=()=>{
    const canvas=mk(256,256), ctx=canvas.getContext('2d');
    const {angle,fit}=tipFrame(spec);
    ctx.translate(128,128); ctx.rotate(angle);
    ctx.scale(256/22*fit*spec.w/100,256/22*fit*spec.h/100);
    ctx.translate(-12,-12); ctx.fillStyle='#fff';
    ctx.fill(new Path2D(outlines[spec.key][1]));
    return softenTip(canvas,spec.soft,spec.strength);
  };
  return typeof value==='string' ? cached('geometry|'+value,render) : render();
}
// Work from the unmodified tip every time. Alpha inside its bounds includes
// intentional holes. Transparent padding from square PNG import is not grain.
function fitTip(key, source, mode = 'mirror') {
  if (key?.key === 'original') return softenTip(source || geometry('circle'),key.soft,key.strength);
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
// Approximate inward distance with two chamfer passes. Normalize to the
// thickest part so even a narrow, rotated stamp retains an opaque core.
function softenTip(source, amount, strength=100) {
  const mix=Number.isFinite(strength) ? Math.min(100,Math.max(0,strength))/100 : 1;
  if (!mix) return source;
  if (!Number.isFinite(amount) || amount <= 0) return source;
  const {width:w,height:h}=source, stride=w+2;
  const image=source.getContext('2d').getImageData(0,0,w,h), rgba=image.data;
  const dist=new Float32Array(stride*(h+2)), diag=Math.SQRT2;
  for (let y=1,i=3;y<=h;y++) for (let x=1;x<=w;x++,i+=4) {
    if (!rgba[i]) continue;
    const k=y*stride+x;
    dist[k]=Math.min(dist[k-1]+1,dist[k-stride]+1,dist[k-stride-1]+diag,dist[k-stride+1]+diag);
  }
  let peak=0;
  for (let y=h;y>0;y--) for (let x=w;x>0;x--) {
    const k=y*stride+x;
    dist[k]=Math.min(dist[k],dist[k+1]+1,dist[k+stride]+1,dist[k+stride-1]+diag,dist[k+stride+1]+diag);
    peak=Math.max(peak,dist[k]);
  }
  // Match the Soft preset at 100%: a 15% core and a smooth 85% transition.
  const radius=Math.max(.5,peak-.5)*.85*Math.min(amount,100)/100;
  for (let y=1,i=3;y<=h;y++) for (let x=1;x<=w;x++,i+=4) {
    if (!rgba[i]) continue;
    const t=Math.min(1,(dist[y*stride+x]-.5)/radius);
    rgba[i]*=(1-mix)+mix*t*t*(3-2*t);
  }
  const out=mk(w,h);
  out.getContext('2d').putImageData(image,0,0);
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
function switchTip(current,key='') {
  const soft=current?.soft || 0;
  if (Number.isFinite(current?.strength) && current.strength!==100)
    return {key:key || 'original',soft,strength:current.strength};
  return soft ? {key:key || 'original',soft} : key;
}
// Use a fixed ink colour and path to make changes of edge shape easy to see.
// No stroke engine state or document pixels are touched by this preview.
function edgePreview(getTip) {
  const box=document.createElement('div');
  box.className='tip-edge-preview';
  const views=[['붓끝',192],['예시 획',400]].map(([label,w])=>{
    const fig=document.createElement('figure'), caption=document.createElement('figcaption');
    const canvas=mk(w,192);
    canvas.getContext('2d',{willReadFrequently:true});
    canvas.setAttribute('aria-label',label+' 미리보기');
    caption.textContent=label;
    fig.append(canvas,caption);box.append(fig);
    canvas.caption=caption;
    return canvas;
  });
  let frame=0, pending, source;
  const originals=new Map();
  function schedule(g) {
    pending=g;
    if (!frame) frame=requestAnimationFrame(render);
  }
  function render() {
    frame=0;
    if (!box.offsetParent) return;
    if (!source) {
      source=Promise.resolve().then(getTip);
      source.then(info=>{
        if (box.isConnected) { source=info; schedule(pending); }
      }).catch(()=>{ if(box.isConnected) box.textContent='붓끝 미리보기를 불러올 수 없습니다.'; });
      return;
    }
    if (source.then) return;
    const {tip,live,fit,dropScale=1,radial,hair,native}=source;
    const bristles=hair?.active();
    const g=activeGeometry(pending);
    const raw=live && g?.soft ? {...g,soft:0} : g;
    const stamp=radial && g?.key==='original' ? radial(g) : fitTip(raw,tip,fit)||tip;
    const size=bristles ? 70 : 112, radius=live ? liveRadius(size*dropScale,g?.soft||0) : 0;
    views[0].caption.textContent=bristles ? hair.caption() : '붓끝';
    for (const c of views) {
      const ctx=c.getContext('2d',{willReadFrequently:true}), w=c.width,h=c.height;
      // Reuse the exact first raster when a slider returns to zero.
      if (!g && !bristles && originals.has(c)) {
        ctx.putImageData(originals.get(c),0,0);
        continue;
      }
      ctx.clearRect(0,0,w,h);
      if (bristles) hair.paint(ctx,w,h,w===192?'section':'stroke',native && (!g || g.key==='original') ? null : stamp);
      else if (w===192) ctx.drawImage(stamp,40,40,size,size);
      else {
        ctx.globalAlpha=.75;
        for (let i=0;i<=24;i++) {
          const t=i/24;
          ctx.drawImage(stamp,36+t*216,40+14*Math.sin(t*Math.PI*2),size,size);
        }
        ctx.globalAlpha=1;
      }
      if (radius) previewFalloff(ctx,w,h,radius,(g.strength??100)/100);
      ctx.globalCompositeOperation='source-in';
      ctx.fillStyle='#1853aa';ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation='source-over';
      if (!g && !bristles) originals.set(c,ctx.getImageData(0,0,w,h));
    }
  }
  return {box,schedule};
}

// Single-colour approximation of liveFeather on a transparent background.
function previewFalloff(ctx,w,h,r,strength) {
  const image=ctx.getImageData(0,0,w,h), rgba=image.data;
  const tmp=new Float32Array(w*h), weights=new Float32Array(2*r+1);
  let total=0;
  for(let i=-r;i<=r;i++) total+=weights[i+r]=1-(i/(r+1))**2;
  for(let i=0;i<weights.length;i++) weights[i]/=total;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x;
    let a=0;
    for(let i=Math.max(-r,-x);i<=Math.min(r,w-1-x);i++)a+=rgba[(p+i)*4+3]*weights[i+r];
    tmp[p]=a;
  }
  const norm=Math.hypot(24,83,170,255)/65025;
  const smooth=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x,k=p*4+3,base=rgba[k];
    let a=0;
    for(let i=Math.max(-r,-y);i<=Math.min(r,h-1-y);i++)a+=tmp[p+i*w]*weights[i+r];
    const ratio=a/Math.max(base,.2);
    const detail=smooth(.72,1,ratio)*(1-smooth(1,1.3,ratio))*smooth(.12,.65,a*norm)*smooth(.03,.3,base*norm);
    rgba[k]=base+(a-base)*strength*(1-detail);
  }
  ctx.putImageData(image,0,0);
}

function geometryPicker(host, current, onChange, edgeHost, getTip, previewHost) {
  const spec=tipSpec(current);
  host.replaceChildren();
  host.className='tip-geometry';
  host.setAttribute('role','group'); host.setAttribute('aria-label','브러시 끝 도형');
  const row=document.createElement('div');
  row.className='tip-shapes';
  host.append(row);
  for (const key of ['','circle','oval','square','triangle']) {
    const [name,path]=key ? outlines[key] : ['기존 모양',''];
    const button=document.createElement('button');
    button.type='button'; button.title=name; button.dataset.geometry=key;
    button.setAttribute('aria-label',name);
    button.setAttribute('aria-pressed',String((spec?.key || '')===key));
    if (path) button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="'+path+'"/></svg>';
    else button.textContent='기존';
    button.onclick=()=>onChange(switchTip(current,key));
    row.append(button);
  }
  const storageKey='palette.tipPresets';
  function presets() {
    try {
      const data=JSON.parse(localStorage.getItem(storageKey)||'[]');
      return data.filter(p=>typeof p?.name==='string' && tipSpec(p.shape));
    } catch { return []; }
  }
  const library=document.createElement('div');
  library.className='tip-presets';
  const select=document.createElement('select'), remove=document.createElement('button');
  select.setAttribute('aria-label','저장한 도형');
  remove.type='button'; remove.textContent='삭제';
  library.append(select,remove); host.append(library);
  function refresh() {
    const items=presets();
    library.hidden=!items.length;
    select.replaceChildren(new Option('커스텀 도형 불러오기',''));
    for (const p of items) select.add(new Option(p.name,p.name));
    select.value=items.find(p=>JSON.stringify(tipSpec(p.shape))===JSON.stringify(spec))?.name || '';
    remove.disabled=!select.value;
  }
  function write(items) {
    try { localStorage.setItem(storageKey,JSON.stringify(items)); refresh(); return true; }
    catch { toast('도형을 저장하지 못했어요. 기기 저장 공간을 확인하세요'); return false; }
  }
  select.onchange=()=>{
    const item=presets().find(p=>p.name===select.value);
    remove.disabled=!item;
    if (item) onChange(tipSpec(item.shape));
  };
  remove.onclick=()=>{
    const name=select.value;
    if (name && confirm('“'+name+'” 도형을 목록에서 삭제할까요?')) write(presets().filter(p=>p.name!==name));
  };
  refresh();
  const values={soft:spec?.soft ?? current?.soft ?? 0,strength:spec?.strength ?? current?.strength ?? 100};
  const preview=edgePreview(getTip || (()=>({tip:geometry('circle')})));
  const updatePreview=()=>preview.schedule(spec ? {...spec} : switchTip(values));
  const edgeRows=Object.entries({soft:'테두리 범위',strength:'테두리 강도'}).map(([key,label])=>{
    const row=document.createElement('label');
    row.className='tip-softness';
    row.innerHTML='<span></span><output></output><input type="range" min="0" max="100" step="1">';
    row.firstChild.textContent=label;
    const slider=row.querySelector('input'), percent=row.querySelector('output');
    slider.setAttribute('aria-label',label);
    slider.value=values[key];
    percent.textContent=slider.value+'%';
    slider.oninput=()=>{
      values[key]=+slider.value;
      percent.textContent=slider.value+'%';
      if (spec) { spec[key]=values[key]; draw(); } else updatePreview();
    };
    slider.onchange=()=>{
      values[key]=+slider.value;
      return onChange(spec ? {...spec,...values} : switchTip(values));
    };
    return row;
  });
  if (previewHost) previewHost.replaceChildren(preview.box);
  if (edgeHost) edgeHost.replaceChildren(...(previewHost ? [] : [preview.box]),...edgeRows);
  else host.append(preview.box,...edgeRows);
  updatePreview();
  if (!spec) return updatePreview;
  const editor=document.createElement('div');
  editor.className='tip-editor';
  editor.innerHTML='<canvas width="440" height="440" aria-label="가로·세로 조절점과 회전 손잡이"></canvas>';
  host.append(editor);
  const canvas=editor.firstChild, ctx=canvas.getContext('2d'), controls={};
  const commit=()=>onChange({...spec});
  for (const [key,name,min,max,unit] of [['w','가로',5,100,'%'],['h','세로',5,100,'%'],['angle','회전',-180,180,'°']]) {
    const label=document.createElement('label'), input=document.createElement('input'), output=document.createElement('output');
    Object.assign(input,{type:'range',min,max,step:1});
    input.setAttribute('aria-label','도형 '+name);
    controls[key]={input,output,unit};
    input.oninput=()=>{spec[key]=+input.value; draw();};
    input.onchange=commit;
    label.append(name,input,output); editor.append(label);
  }
  const save=document.createElement('button');
  save.type='button'; save.textContent='커스텀 도형 저장';
  save.onclick=()=>{
    const items=presets();
    const name=prompt('커스텀 도형 이름',outlines[spec.key][0]+' '+(items.length+1))?.trim();
    if (!name) return;
    if (items.some(p=>p.name===name) && !confirm('“'+name+'” 도형을 덮어쓸까요?')) return;
    if (write([{name,shape:{...spec}},...items.filter(p=>p.name!==name)])) toast('커스텀 도형을 저장했어요');
  };
  editor.append(save);
  const radius=68;
  let handles=[],drag=null;
  function draw() {
    updatePreview();
    for (const [key,{input,output,unit}] of Object.entries(controls)) {
      input.value=spec[key]; output.textContent=spec[key]+unit;
    }
    const frame=tipFrame(spec), w=radius*frame.w, h=radius*frame.h;
    const accent=getComputedStyle(host).getPropertyValue('--accent').trim() || '#286cdc';
    ctx.setTransform(2,0,0,2,220,220);ctx.clearRect(-110,-110,220,220);
    ctx.drawImage(geometry(spec),-radius,-radius,2*radius,2*radius);
    ctx.globalCompositeOperation='source-in';ctx.fillStyle=accent;ctx.globalAlpha=.42;
    ctx.fillRect(-110,-110,220,220);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    ctx.rotate(frame.angle);ctx.strokeStyle=accent;ctx.lineWidth=1.4;
    ctx.strokeRect(-w,-h,2*w,2*h);
    ctx.beginPath();ctx.moveTo(0,-h);ctx.lineTo(0,-h-26);ctx.stroke();
    handles=[[0,-h-26,'rotate'],[w,0,'x'],[-w,0,'x'],[0,h,'y'],[0,-h,'y'],
      [-w,-h,'xy'],[w,-h,'xy'],[-w,h,'xy'],[w,h,'xy']];
    for (const [x,y,k] of handles) {
      ctx.beginPath();ctx.arc(x,y,k==='rotate'?7:4,0,2*Math.PI);
      ctx.fillStyle=k==='rotate'?accent:'#fff';ctx.fill();ctx.stroke();
    }
  }
  function point(e,angle) {
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*220/rect.width-110, y=(e.clientY-rect.top)*220/rect.height-110;
    const c=Math.cos(angle),s=Math.sin(angle);
    return [x*c+y*s,y*c-x*s];
  }
  canvas.onpointerdown=e=>{
    if (drag) return;
    const frame=tipFrame(spec),[x,y]=point(e,frame.angle);
    let dist=15;
    for (const [u,v,k] of handles) {
      const d=Math.hypot(x-u,y-v);
      if (d<dist) {dist=d;drag={id:e.pointerId,k,x,y,frame,start:{...spec}};}
    }
    if (drag) canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if (drag?.id!==e.pointerId) return;
    const {k,frame,start}=drag,[x,y]=point(e,frame.angle);
    if (k==='rotate') {
      const delta=Math.atan2(y,x)-Math.atan2(drag.y,drag.x);
      spec.angle=(Math.round(start.angle+delta*180/Math.PI)+900)%360-180;
    } else {
      const resize=(v,v0,n,len)=>clamp(Math.round(n+(v-v0)*Math.sign(v0)*n/(radius*len)),5,100);
      if (k.includes('x')) spec.w=resize(x,drag.x,start.w,frame.w);
      if (k.includes('y')) spec.h=resize(y,drag.y,start.h,frame.h);
    }
    draw();
  };
  canvas.onpointerup=e=>{if(drag?.id===e.pointerId){drag=null;commit();}};
  canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId){Object.assign(spec,drag.start);drag=null;draw();}};
  draw();
  return updatePreview;
}
const TIP_KINDS = ['round', 'chalk', 'charcoal', 'bristle', 'spatter', 'stipple', 'sponge', 'rake', 'leaf', 'grass', 'star'];
const TEX_STYLES = ['paper', 'noise', 'canvas', 'dots'];
// Feather only the premultiplied change from the start of this stroke.
// Tile with a halo so memory use is independent of document dimensions.
function liveFeather(gl, compile, create, target, oil) {
  const tile=512, pad=32, side=tile+2*pad;
  const src=oil ? create(side,gl.RGBA8) : null, tmp=create(side,gl.RGBA16F);
  const raw=oil ? target(src) : null, mid=target(tmp);
  const shaders=compile(`
uniform sampler2D uSrc, uBase, uClip, uTmp;
uniform ivec2 uStart, uEnd, uOffset, uInput;
uniform int uAxis, uRadius, uLock, uPreview, uClipOn;
uniform float uAmount, uStrength;
out vec4 o;
vec4 pm(vec4 a){return vec4(a.rgb*a.a,a.a);}
vec4 diffAt(ivec2 p){
  vec4 a=texelFetch(uSrc,p-uInput,0), b=texelFetch(uBase,p,0);
  if(uLock!=0)a.a=b.a;
  return pm(a)-pm(b);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)+uOffset;
  vec4 sum=vec4(0.0);
  float total=0.0;
  for(int i=-uRadius;i<=uRadius;i++){
    float t=float(i)/float(uRadius+1);
    float w=1.0-t*t;
    ivec2 q=clamp(p+(uAxis==0?ivec2(i,0):ivec2(0,i)),ivec2(0),uEnd);
    vec4 d=uAxis==0?diffAt(q):texelFetch(uTmp,q-uStart,0);
    sum+=d*w;
    total+=w;
  }
  vec4 delta=sum/total;
  if(uAxis==0){o=delta;return;}
  // Preserve pigment variation where the entire footprint is painted.
  // Near a boundary use the continuous two-dimensional falloff instead.
  vec4 center=diffAt(p);
  float strength=max(length(center),.001);
  float ratio=length(delta)/strength;
  float detail=smoothstep(.72,1.,ratio)*(1.-smoothstep(1.,1.3,ratio));
  detail*=smoothstep(.12,.65,length(delta));
  delta=mix(delta,center,detail*smoothstep(.03,.3,strength));
  vec4 b=pm(texelFetch(uBase,p,0));
  vec4 a=b+mix(center,delta,uStrength);
  a.a=uLock!=0?b.a:clamp(a.a,0.0,1.0);
  a.rgb=clamp(a.rgb,vec3(0.0),vec3(a.a));
  if(uPreview!=0){
    o=mix(b,a,uAmount*(uClipOn!=0?texelFetch(uClip,p,0).a:1.0));
  }else{
    o=vec4(a.a>0.0?a.rgb/a.a:vec3(0.0),a.a);
  }
}`);
  const u=shaders.u;
  function bind(i,t,loc){
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(loc,i);
  }
  return function render({rect,base,clip,lock,amount,strength=100,radius,output,preview,input,origin=[0,0]}) {
    const [x,y,w,h]=rect;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    for(let j=y;j<y+h;j+=tile)for(let i=x;i<x+w;i+=tile){
      const l=Math.max(0,i-radius), t=Math.max(0,j-radius);
      const r=Math.min(input.width,x+w+radius,i+tile+radius), b=Math.min(input.height,y+h+radius,j+tile+radius);
      if(oil)input.paint(raw,l,t,r-l,b-t);
      gl.useProgram(shaders.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER,mid);
      gl.viewport(0,0,r-l,b-t);
      bind(0,oil?src:input.texture,u.uSrc);bind(1,base,u.uBase);
      bind(2,clip||base,u.uClip);bind(3,base,u.uTmp);
      gl.uniform2i(u.uStart,l,t);
      gl.uniform2i(u.uEnd,input.width-1,input.height-1);
      gl.uniform2i(u.uInput,oil?l:0,oil?t:0);
      gl.uniform2i(u.uOffset,l,t);
      gl.uniform1i(u.uAxis,0);gl.uniform1i(u.uRadius,radius);
      gl.uniform1i(u.uLock,+!!lock);gl.uniform1i(u.uClipOn,+!!clip);
      gl.uniform1i(u.uPreview,+!!preview);gl.uniform1f(u.uAmount,amount);
      gl.uniform1f(u.uStrength,strength/100);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,output);
      gl.viewport(i-origin[0],j-origin[1],Math.min(tile,x+w-i),Math.min(tile,y+h-j));
      bind(3,tmp,u.uTmp);gl.uniform2i(u.uOffset,...origin);gl.uniform1i(u.uAxis,1);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.viewport(0,0,input.width,input.height);
  };
}
function activeGeometry(g) {
  return g?.key==='original' && (!g.soft || g.strength===0) ? null : g;
}
function liveRadius(size,soft) {
  // Artistic radius, capped before scaling so large tips keep the full slider range.
  return Math.round(Math.min(32,size*.28)*Math.max(0,Math.min(100,soft))/100);
}

return { activeGeometry, liveFeather, liveRadius, geometry, geometryPicker, switchTip, fitTip, fitPicker, tip: getTip, pattern: getPattern, substituteShape, substituteGrain, buildPresets, TIP_KINDS, TEX_STYLES, _test: { hash2, valueNoise, fbm } };
})();
