const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../watercolor.js'),'utf8').replace(/\r/g,'');
const {WCGen, WC_SPECS} = new Function(src.slice(0, src.indexOf('const wcSetOf')) + 'return {WCGen, WC_SPECS};')();
const at = src.indexOf('  const moved = ('), moved = new Function(src.slice(at, src.indexOf('\n  };\n', at) + 5) + 'return moved;')();
const turnOf = d => Math.atan2(Math.sin(d), Math.cos(d));
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
// The stamp vertex shader places the tip with [[c, s], [s, -c]] and, for a flagged stamp, flips the tip's y first.
const place = (A, flip) => { const c = Math.cos(A), s = Math.sin(A), f = flip ? -1 : 1; return [c, f * s, s, -f * c]; };
const lin = m => m.flip ? [m.c, m.s, m.s, -m.c] : [m.c, -m.s, m.s, m.c];
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];
const q = { c: [110, 100, 130, 104, 150, 112, 170, 125], a: [30, 0.7, 0, 0.4], b: [34, 0.9, 1, 0.6] };
const run = (spec, m) => { const gen = { d: 0, t: 0, seed: 12345, n: 3 }, mir = m && m.flip ? Math.atan2(m.s, m.c) : null; return WCGen.dabs(m ? moved(m, q) : q, spec, gen, true, mir); };

test('A mirrored watercolour copy stamps the mirror image of every dab', () => {
  for (const head of [undefined, 'dir', 'pressure', 'fade']) for (const t of [-Math.PI, 0, Math.PI / 3, 2 * (-Math.PI / 2 + Math.PI / 6)]) {
    const spec = { ...WC_SPECS.splatter, angle: 0.3, head }, m = { c: Math.cos(t), s: Math.sin(t), t, flip: true, cx: 100, cy: 100 };
    const A = run(spec, null), B = run(spec, m), L = lin(m);
    assert.equal(B.length, A.length);
    A.forEach((a, i) => {
      const b = B[i], dx = a[0] - m.cx, dy = a[1] - m.cy;
      near(b[0], m.cx + L[0] * dx + L[1] * dy, `x ${head} ${t} #${i}`); near(b[1], m.cy + L[2] * dx + L[3] * dy, `y ${head} ${t} #${i}`);
      for (const k of [2, 3, 5]) near(b[k], a[k], `field ${k}`);
      // Mirrored tip = mirror map applied to the source tip, drawn with the flip flag.
      const want = mul(L, place(a[4], false)), got = place(b[4], true);
      want.forEach((v, j) => near(got[j], v, `tip ${head} ${t} #${i}`));
      near(turnOf(b[4] - (t - a[4])), 0, 'angle');
    });
  }
});

test('Rotated copies keep their stamps as before: turned, never flipped', () => {
  for (const t of [Math.PI, 2 * Math.PI / 3]) {
    const spec = { ...WC_SPECS.splatter, angle: 0.3 }, m = { c: Math.cos(t), s: Math.sin(t), t, flip: false, cx: 100, cy: 100 };
    const A = run(spec, null), B = run(spec, m);
    A.forEach((a, i) => near(turnOf(B[i][4] - (t + a[4])), 0, 'rotated angle'));
    // No mirror argument means the same numbers as before the change.
    assert.deepEqual(WCGen.dabs(moved(m, q), spec, { d: 0, t: 0, seed: 12345, n: 3 }, true), B);
  }
});

test('Stamps and swatch UVs carry the mirror flag, and a brush type can turn it off', () => {
  assert.match(src, /g = aB\.z > 0\.5 \? vec2\(q\.x, -q\.y\) : q; vQ = vec2\(c \* g\.x \+ s \* g\.y, s \* g\.x - c \* g\.y\);/);
  assert.match(src, /vT = q \* 0\.5 \+ 0\.5;/);
  assert.match(src, /vC\.y < 0\.0 \? 0\.5 \+ w : 0\.5 - w/);
  assert.match(src, /const mir = spec\.mirror && o\.m && o\.m\.flip \? Math\.atan2\(o\.m\.s, o\.m\.c\) : null;/);
  assert.match(src, /tick \/ 60, mir != null \? 1 : 0, 0, 0, 0\]/);
  assert.match(src, /if \(v\.mir\) c\[8\] = c\[9\] = -1;/);
  for (const k of Object.keys(WC_SPECS)) assert.equal(WC_SPECS[k].mirror, 1, k);
});
