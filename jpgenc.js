

const Jpg = (() => {
  const row = (s, n) => { const a = s.split(' ').map(Number); while (a.length < 64) a.push(n); return a; };
  const Q = {
    high: { half: false, t: [
      row('1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 2 1 1 1 1 1 1 2 2 1 1 1 1 1 2 2 3 1 1 1 1 2 2 3 3 1 1 1 2 2 3 3 3 1 1 2 2 3 3 3 3'),
      row('1 1 1 1 2 3 3 3 1 1 1 2 3 3 3 3 1 1 1 3 3 3 3 3 1 2 3 3 3 3 3 3 2', 3)] },
    medium: { half: false, t: [
      row('6 4 4 6 9 11 12 16 4 5 5 6 8 10 12 12 4 5 5 6 10 12 12 12 6 6 6 11 12 12 12 12 9 8 10 12 12 12 12 12 11 10 12 12 12 12 12 12 12 12 12 12 12 12 12 12 16', 12),
      row('7 7 13 24 20 20 17 17 7 12 16 14 14 12 12 12 13 16 14 14 12 12 12 12 24 14 14 12 12 12 12 12 20 14 12 12 12 12 12 12 20 12 12 12 12 12 12 12 17 12 12 12 12 12 12 12 17', 12)] },
    low: { half: true, t: [
      row('16 11 11 16 23 27 31 17 11 12 12 15 20 23 12 12 11 12 13 16 23 12 12 12 16 15 16 23 12 12 12 12 23 20 23 12 12 12 12 12 27 23 12 12 12 12 12 12 31 12 12 12 12 12 12 12 17', 12),
      row('17 15 17 21 20 20 17 17 15 19 18 14 14 12 12 12 17 18 14 14 12 12 12 12 21 14 14 12 12 12 12 12 20 14 12 12 12 12 12 12 20 12 12 12 12 12 12 12 17 12 12 12 12 12 12 12 17', 12)] },
  };
  const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];

  const hex = s => s.match(/../g).map(h => parseInt(h, 16)), seq = [...Array(12).keys()];
  const HUFF = [
    [0x00, [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], seq],
    [0x10, [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], hex('01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa')],
    [0x01, [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], seq],
    [0x11, [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], hex('000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa')],
  ];
  const codes = HUFF.map(([, n, v]) => { const C = new Uint16Array(256), L = new Uint8Array(256); let c = 0, k = 0; for (let l = 1; l <= 16; l++) { for (let i = 0; i < n[l - 1]; i++) { C[v[k]] = c++; L[v[k++]] = l; } c <<= 1; } return { C, L }; });
  const COS = new Float64Array(64); for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) COS[u * 8 + x] = Math.cos((2 * x + 1) * u * Math.PI / 16) * (u ? 0.5 : Math.SQRT1_2 / 2);
  const tmp = new Float64Array(64), out = new Float64Array(64);
  function pass(a, b) {
    for (let r = 0; r < 8; r++) {
      const o = r * 8, s0 = a[o] + a[o + 7], s1 = a[o + 1] + a[o + 6], s2 = a[o + 2] + a[o + 5], s3 = a[o + 3] + a[o + 4], d0 = a[o] - a[o + 7], d1 = a[o + 1] - a[o + 6], d2 = a[o + 2] - a[o + 5], d3 = a[o + 3] - a[o + 4];
      for (let u = 0; u < 8; u += 2) { const k = u * 8; b[k + r] = s0 * COS[k] + s1 * COS[k + 1] + s2 * COS[k + 2] + s3 * COS[k + 3]; }
      for (let u = 1; u < 8; u += 2) { const k = u * 8; b[k + r] = d0 * COS[k] + d1 * COS[k + 1] + d2 * COS[k + 2] + d3 * COS[k + 3]; }
    }
  }
  function writer(quality, W, H) {
    const q = Q[quality] || Q.medium, S = q.half ? 16 : 8, iq = q.t.map(t => Float64Array.from(ZZ, z => 1 / t[z]));
    let buf = new Uint8Array(1 << 16), n = 0, acc = 0, cnt = 0; const parts = [], dc = [0, 0, 0], blk = new Float64Array(64);
    const byte = b => { if (n === buf.length) { parts.push(buf); buf = new Uint8Array(1 << 16); n = 0; } buf[n++] = b; };
    const word = v => { byte(v >> 8); byte(v & 255); }, all = a => { for (const b of a) byte(b); };
    const bits = (v, l) => { acc = (acc << l) | v; cnt += l; while (cnt >= 8) { const b = (acc >> (cnt - 8)) & 255; byte(b); if (b === 255) byte(0); cnt -= 8; } acc &= (1 << cnt) - 1; };
    all([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 1, 0, 72, 0, 72, 0, 0]);
    all([0xff, 0xdb, 0, 132]); q.t.forEach((t, i) => { byte(i); all(ZZ.map(z => t[z])); });
    all([0xff, 0xc0, 0, 17, 8]); word(H); word(W); all([3, 1, q.half ? 0x22 : 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]);
    all([0xff, 0xc4, 1, 0xa2]); for (const [id, c, v] of HUFF) { byte(id); all(c); all(v); }
    all([0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]);
    function block(ch) {
      pass(blk, tmp); pass(tmp, out);
      const T = ch ? 1 : 0, D = codes[T * 2], A = codes[T * 2 + 1], k = iq[T], size = v => 32 - Math.clz32(v < 0 ? -v : v), put = (v, s) => { if (s) bits(v < 0 ? v + (1 << s) - 1 : v, s); };
      const d = Math.round(out[0] * k[0]), diff = d - dc[ch], ds = size(diff); dc[ch] = d; bits(D.C[ds], D.L[ds]); put(diff, ds);
      let run = 0;
      for (let i = 1; i < 64; i++) {
        const v = Math.round(out[ZZ[i]] * k[i]); if (!v) { run++; continue; }
        while (run > 15) { bits(A.C[0xf0], A.L[0xf0]); run -= 16; }
        const s = size(v), c = run << 4 | s; bits(A.C[c], A.L[c]); put(v, s); run = 0;
      }
      if (run) bits(A.C[0], A.L[0]);
    }
    const Y = new Float32Array(256), B = new Float32Array(256), R = new Float32Array(256);
    return {
      S,
      band(d, h) {
        for (let x0 = 0; x0 < W; x0 += S) {
          for (let y = 0, i = 0; y < S; y++) { const o = Math.min(y, h - 1) * W; for (let x = 0; x < S; x++, i++) {
            const p = (o + Math.min(x0 + x, W - 1)) * 4, r = d[p], g = d[p + 1], b = d[p + 2];
            Y[i] = 0.299 * r + 0.587 * g + 0.114 * b - 128; B[i] = -0.168736 * r - 0.331264 * g + 0.5 * b; R[i] = 0.5 * r - 0.418688 * g - 0.081312 * b;
          } }
          if (!q.half) { blk.set(Y.subarray(0, 64)); block(0); blk.set(B.subarray(0, 64)); block(1); blk.set(R.subarray(0, 64)); block(2); continue; }
          for (const o of [0, 8, 128, 136]) { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) blk[y * 8 + x] = Y[o + y * 16 + x]; block(0); }
          for (const [C, ch] of [[B, 1], [R, 2]]) { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = y * 32 + x * 2; blk[y * 8 + x] = (C[o] + C[o + 1] + C[o + 16] + C[o + 17]) / 4; } block(ch); }
        }
      },
      end() { if (cnt) bits((1 << (8 - cnt)) - 1, 8 - cnt); all([0xff, 0xd9]); return [...parts, buf.subarray(0, n)]; },
    };
  }

  async function blob(canvas, quality) {
    const W = canvas.width, H = canvas.height, w = writer(quality, W, H), x = canvas.getContext('2d', { willReadFrequently: true }); let t = performance.now();
    for (let y = 0; y < H; y += w.S * 8) {
      const h = Math.min(w.S * 8, H - y), d = x.getImageData(0, y, W, h).data;
      for (let k = 0; k < h; k += w.S) w.band(d.subarray(k * W * 4), Math.min(w.S, h - k));
      if (performance.now() - t > 30) { await new Promise(r => setTimeout(r)); t = performance.now(); }
    }
    return new Blob(w.end(), { type: 'image/jpeg' });
  }
  return { writer, blob, Q };
})();
if (typeof module !== 'undefined') module.exports = Jpg;
