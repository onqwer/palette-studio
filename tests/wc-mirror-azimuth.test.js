const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../watercolor.js'),'utf8').replace(/\r/g,'');
const at = src.indexOf('  const moved = ('), body = src.slice(at, src.indexOf('\n  };\n', at) + 5);
const moved = new Function(body + 'return moved;')();
const near = (a, b) => assert.ok(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-9, `${a} vs ${b}`);

test('Mirrored watercolour copies turn the pen azimuth like the other brushes',()=>{
  const q = { c: [110, 100, 112, 100, 114, 100, 116, 100], a: [20, 1, 0, 0.3], b: [20, 1, 1, 0.5] };
  for (const t of [Math.PI / 3, Math.PI, -2]) {
    const c = Math.cos(t), s = Math.sin(t);
    const r = moved({ c, s, flip: false, cx: 100, cy: 100 }, q), m = moved({ c, s, flip: true, cx: 100, cy: 100 }, q);
    near(r.a[3], t + 0.3); near(r.b[3], t + 0.5); near(m.a[3], t - 0.3); near(m.b[3], t - 0.5);
    // The azimuth turns the same way as the copied path direction.
    near(Math.atan2(r.c[7] - r.c[1], r.c[6] - r.c[0]), t); near(Math.atan2(m.c[7] - m.c[1], m.c[6] - m.c[0]), t);
    assert.deepEqual(r.a.slice(0, 3), q.a.slice(0, 3)); assert.deepEqual(m.b.slice(0, 3), q.b.slice(0, 3));
  }
  assert.equal(q.a[3], 0.3);
});
