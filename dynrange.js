

const DynRange = (() => {
  const wc = ps => ({ W: [0, 1, ps, 1], F: [0, 1, 1, 1] }), oil = ps => ({ W: [0, 1, ps, 1], F: [0, .5, 1, .5] });
  const DEF = {
    pen: { W: [-.6, 1, .25, .5], F: [-.3, 1, .2, 0] }, pencil: { W: [.25, .5, .2, .5], F: [-.7, 1, .9, .8] },
    markerBrush: { W: [.25, .5, .25, .5], F: [-.75, 1, .4, .65] }, markerChisel: { W: [.1, .5, .1, .5], F: [-.75, 1, .4, .65] },
    'wc:round': wc(1), 'wc:soft': wc(.7), 'wc:flat': wc(.7), 'wc:splatter': wc(.966), 'wc:basic': wc(.5),
    'oil:flat': oil(.5), 'oil:round': oil(.3), 'oil:filbert': oil(.5), 'oil:detail': oil(.975), 'oil:glaze': oil(.5), 'oil:chunky': oil(.2), 'oil:short': oil(.2),
  };
  const keyOf = b => b.rib || (b.wc ? 'wc:' + b.wc : b.oil ? 'oil:' + b.oil : ''), has = b => !!(b && DEF[keyOf(b)]);
  function range(I, c) { if (!I) return [1, 1]; const s = I / Math.max(c, 1 - c), k = I < 0 ? 1 - c : c; return [1 - s * k, 1 + s * (1 - k)]; }

  function values(b) { const d = DEF[keyOf(b)]; return d && { ps: d.W[2], pf: d.F[2], vs: d.W[0], vf: d.F[0], ...(b.infl || {}) }; }

  function of(b) {
    if (!b || !b.infl || !Object.keys(b.infl).length || !has(b)) return null;
    const d = DEF[keyOf(b)], v = values(b); return { W: [...range(v.vs, d.W[1]), ...range(v.ps, d.W[3])], F: [...range(v.vf, d.F[1]), ...range(v.pf, d.F[3])], ps: v.ps, vel: !!(v.vs || v.vf) };
  }
  const mul = (P, v, p) => (P[0] + (P[1] - P[0]) * v) * (P[2] + (P[3] - P[2]) * p);
  return { DEF, has, range, values, of, mul };
})();
if (typeof module !== 'undefined') module.exports = DynRange;
