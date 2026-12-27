


const Blend = (() => {
  const c1 = v => v < 0 ? 0 : v > 1 ? 1 : v, q = (a, b) => b > 0 ? Math.min(a / b, 1) : 1;
  const CH = {
    lighter: (b, s) => c1(b + s), 'color-dodge': (b, s) => q(b, 1 - s), 'color-burn': (b, s) => 1 - q(1 - b, s),
    'linear-burn': (b, s) => c1(b + s - 1), 'linear-light': (b, s) => c1(b + 2 * s - 1), 'pin-light': (b, s) => c1(Math.min(2 * s, Math.max(b, 2 * s - 1))),
    'vivid-light': (b, s) => c1(s < 0.5 ? (s === 0 ? 0 : 1 - (1 - b) / (2 * s)) : s > 0.9999 ? 1 : b / (2 * (1 - s))),
    'hard-mix': (b, s) => b < 0.001 ? 0 : b > 0.999 ? 1 : s >= 1 - b ? 1 : 0, subtract: (b, s) => c1(b - s), divide: (b, s) => q(b, s)
  };
  const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
  const has = m => m in CH || m === 'ink-subtract' || m === 'darker-color' || m === 'lighter-color';


  function pixels(mode, d, s, op) {
    const ink = mode === 'ink-subtract', f = CH[mode], dark = mode === 'darker-color';
    for (let i = 0; i < d.length; i += 4) {
      const sa = s[i + 3] / 255 * op; if (!sa) continue;
      const da = d[i + 3] / 255, a = sa + da - sa * da, pick = !f && !ink && (dark ? lum(s[i], s[i + 1], s[i + 2]) < lum(d[i], d[i + 1], d[i + 2]) : lum(d[i], d[i + 1], d[i + 2]) < lum(s[i], s[i + 1], s[i + 2]));
      for (let k = i; k < i + 3; k++) { const x = s[k] / 255, y = d[k] / 255; if (ink) { d[k] = Math.round((sa * (1 - da) * x + Math.max((1 - sa) * da * y, da * y - sa * x)) / a * 255); continue; } const B = f ? f(y, x) : pick ? x : y; d[k] = Math.round((sa * (1 - da) * x + sa * da * B + (1 - sa) * da * y) / a * 255); }
      d[i + 3] = Math.round(a * 255);
    }
  }
  let buf = null;

  function draw(ctx, src, mode, op, ...args) {
    if (!args.length) args = [0, 0];
    if (!has(mode)) { ctx.globalAlpha = op; ctx.globalCompositeOperation = mode; ctx.drawImage(src, ...args); return; }
    const W = ctx.canvas.width, H = ctx.canvas.height;
    if (!buf || buf.width !== W || buf.height !== H) { buf = document.createElement('canvas'); buf.width = W; buf.height = H; }
    const x = buf.getContext('2d', { willReadFrequently: true }); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.setTransform(ctx.getTransform()); x.drawImage(src, ...args);
    for (let y = 0; y < H; y += 256) { const h = Math.min(256, H - y), s = x.getImageData(0, y, W, h), d = ctx.getImageData(0, y, W, h); pixels(mode, d.data, s.data, op); ctx.putImageData(d, 0, y); }
  }
  return { has, pixels, draw };
})();
if (typeof module !== 'undefined') module.exports = Blend;
