

const onSmudge = () => typeof tool !== 'undefined' && tool === 'smudge';
const BrushCtl = (() => {
  const KIND = [[0, '없음'], [1, '페이드'], [2, '압력'], [3, '틸트']], TRUE_TILT = [4, '트루 틸트'];

  const ROWS = [
    { key: 'sz', name: '크기', jit: 'sizeJ', min: true },
    { key: 'sc', name: '분산', amt: 'scatter', max: 10 },
    { key: 'cn', name: '찍기 개수', amt: 'cnt', from: 1, max: 16, step: 1, jit: 'cntJ' },
    { key: 'op', name: '불투명도', jit: 'opacJ', min: true },
    { key: 'fl', name: '흐름', jit: 'flowJ', min: true },
    { key: 'tx', name: '질감 깊이', jit: 'texDepthJ', min: true, on: b => !!b.texEach },
  ];

  function state(b, key) {
    const c = b.ctl && b.ctl[key]; if (c) return { ...c };
    const o = b.ctl0 || {}, k = key === 'cn' ? (b.cntP ? 2 : b.cntT ? 3 : 0) : key === 'sz' && b.sizePT ? 4 : b.ctl0 ? o[key] || 0 : key === 'sz' ? (b.pSize > 0 ? 2 : 0) : key === 'op' ? (b.pOpac > 0 ? 2 : 0) : 0;
    const min = key === 'sz' ? (b.pSize > 0 ? 1 - b.pSize : b.sizeMin ?? 0) : key === 'op' ? (b.pOpac > 0 ? 1 - b.pOpac : b.opacityMin ?? (o.min && o.min.op) ?? 0)
      : key === 'fl' ? (b.pFlow > 0 ? 1 - b.pFlow : b.tFlow > 0 ? 1 - b.tFlow : b.flowMin ?? (o.min && o.min.fl) ?? 0) : key === 'tx' ? b.texMinDepth || 0 : 0;
    return { k, min, n: (o.n && o.n[key]) || 25 };
  }

  function change(b, key, patch) {
    const next = { ...state(b, key), ...patch }, ctl = { ...(b.ctl || {}) }, base = state({ ...b, ctl: null }, key);
    if (next.k === base.k && Math.abs(next.min - base.min) < 1e-6 && (next.k !== 1 || next.n === base.n)) delete ctl[key]; else ctl[key] = key === 'sz' && next.k === 3 ? { ...next, v: 1 } : next;
    return Object.keys(ctl).length ? ctl : undefined;
  }
  let host = null, cur = null;
  const pct = v => Math.round(v * 100) + '%';
  function slider(label, min, max, step, val, show, on) {
    const l = document.createElement('label'), t = document.createElement('span'), i = document.createElement('input');
    t.textContent = label + ' ' + show(val); Object.assign(i, { type: 'range', min, max, step }); i.value = val; i.setAttribute('aria-label', label);
    i.oninput = () => { t.textContent = label + ' ' + show(+i.value); on(+i.value); }; l.append(t, i); return l;
  }
  function render(b) {
    host ||= document.getElementById('bsCtl'); cur = b; if (!host) return; host.innerHTML = '';

    for (const id of ['bsPSize', 'bsPOpac']) { const l = document.getElementById(id)?.closest('label'); if (l) l.classList.toggle('hidden', !!(b && b.ctl0)); }
    if (!b || b.wc || b.rib || b.vec || b.vector) return;
    const h = document.createElement('h4'); h.textContent = '컨트롤'; host.append(h);
    for (const r of ROWS) {
      if (r.on && !r.on(b) || r.key === 'op' && (b.mix && b.tipRawMask || onSmudge())) continue;
      const s = state(b, r.key), box = document.createElement('div'), row = document.createElement('div'), nm = document.createElement('span'), sel = document.createElement('select');
      box.className = 'ctl-item'; row.className = 'dyn-row'; nm.className = 'dyn-label'; const name = r.key === 'fl' && onSmudge() ? '강도' : r.name; nm.textContent = name; sel.setAttribute('aria-label', name + ' 컨트롤'); sel.dataset.ctl = r.key;
      const kinds = r.key === 'sz' ? [...KIND, TRUE_TILT] : KIND;
      for (const [v, t] of kinds) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); } sel.value = kinds.some(k => k[0] === s.k) ? s.k : 0;
      const save = patch => { setBrushValue(b, 'ctl', change(b, r.key, patch)); requestRender(); };
      sel.onchange = () => { save({ k: +sel.value }); render(b); }; row.append(nm, sel); box.append(row);
      const sub = document.createElement('div'); sub.className = 'dyn-sub';
      if (r.amt) sub.append(slider(r.from ? '개수' : '분산 양', r.from || 0, r.max, r.step || 0.01, b[r.amt] || r.from || 0, r.from ? String : pct, v => { setBrushValue(b, r.amt, v); requestRender(); }));
      if (r.jit) sub.append(slider('흔들림', 0, 1, 0.01, b[r.jit] || 0, pct, v => { setBrushValue(b, r.jit, v); requestRender(); }));
      if (r.min && s.k) sub.append(slider('최솟값', 0, 1, 0.01, s.min, pct, v => save({ min: v })));
      if (s.k === 1) sub.append(slider('페이드 단계', 1, 500, 1, s.n, v => String(v), v => save({ n: v })));
      box.append(sub); host.append(box);
    }
  }
  return { render, state, change, get brush() { return cur; } };
})();

function sldr(label, min, max, step, val, fmt, oninput) {
  const l = document.createElement('label');
  const t = document.createElement('span');
  const i = document.createElement('input');
  t.textContent = label + ' ' + fmt(val);
  i.setAttribute('aria-label', label);
  i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = val;
  i.oninput = () => { t.textContent = label + ' ' + fmt(+i.value); oninput(+i.value); };
  l.append(t, i);
  return l;
}

const BrushBasic = (() => {

  const EXTRA = [['source-over', '표준'], ['dissolve', '디졸브'], ['behind', '뒤로'], ['clear', '지우기']];
  let host = null;

  function wcRows(b) {
    const d = wcSetOf(b.wc), v = { ...d, ...(b.wcs || {}) }, pc = x => Math.round(x * 100) + '%';
    const put = (k, x) => { const o = { ...(b.wcs || {}), [k]: x }; if (x === d[k] || Math.abs(x - d[k]) < 1e-6) delete o[k]; setBrushValue(b, 'wcs', Object.keys(o).length ? o : undefined); };
    host.append(sldr('간격', 0, 2, 0.01, v.space, pc, x => put('space', x)), sldr('분산', 0, 2, 0.01, v.scat, pc, x => put('scat', x)));
    const h = document.createElement('h4'); h.textContent = '모양 다이내믹'; host.append(h, sldr('크기 지터', 0, 1, 0.01, v.jr, pc, x => put('jr', x)), sldr('각도 지터', 0, 1, 0.01, v.ja, pc, x => put('ja', x)));
    const row = document.createElement('div'), nm = document.createElement('span'), sel = document.createElement('select');
    row.className = 'dyn-row'; nm.className = 'dyn-label'; nm.textContent = '각도 조절'; sel.setAttribute('aria-label', '수채 각도 조절');
    for (const [k, t] of [['none', '없음'], ['fade', '페이드'], ['pressure', '압력'], ['azTilt', '방위각'], ['dir', '방향']]) { const o = document.createElement('option'); o.value = k; o.textContent = t; sel.append(o); }
    sel.value = v.head; sel.onchange = () => put('head', sel.value); row.append(nm, sel); host.append(row);
  }
  function render(b) {
    host ||= document.getElementById('bsBasic'); if (!host) return; host.innerHTML = '';
    if (!b || b.vec || b.vector) return;
    if (!b.rib) host.append(sldr('각도', -180, 180, 1, Math.round((b.angle || 0) * 180 / Math.PI), v => Math.round(v) + '°', v => { setBrushValue(b, 'angle', v * Math.PI / 180); if (typeof BrushDial !== 'undefined') BrushDial.update(b); HairLab.changed(); requestRender(); }));
    if (b.wc) return wcRows(b);
    if (b.oil) {
      const l = document.createElement('label'), c = document.createElement('input'); l.className = 'chk'; c.type = 'checkbox'; c.checked = b.oilReload !== false; c.setAttribute('aria-label', '색상 다시 불러오기');
      c.onchange = () => setBrushValue(b, 'oilReload', c.checked ? undefined : false); l.append(c, ' 색상 다시 불러오기'); host.append(l); return;
    }
    if (b.mix && b.tipRawMask || onSmudge()) return;
    const row = document.createElement('div'), nm = document.createElement('span'), sel = document.createElement('select');
    row.className = 'dyn-row'; nm.className = 'dyn-label'; nm.textContent = '혼합 모드'; sel.setAttribute('aria-label', '브러시 혼합 모드');
    const ly = [...document.querySelectorAll('#lyBlend option')].map(o => [o.value, o.textContent]).filter(o => o[0] !== 'source-over');
    for (const [v, t] of [...EXTRA, ...ly, ...(b.rib && Ribbon.isMarker(b.rib) ? [['pigment', '혼합']] : [])]) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); }
    sel.value = brushBlend(b); sel.onchange = () => { setBrushValue(b, 'blendMode', sel.value); requestRender(); };
    row.append(nm, sel); host.append(row);
  }
  return { render };
})();

const BrushInfl = (() => {
  let host = null;
  function render(b) {
    host ||= document.getElementById('bsInfl'); if (!host) return; host.innerHTML = '';
    const v = b && DynRange.has(b) && DynRange.values(b); if (!v) return;
    for (const [title, rows] of [['압력 다이내믹', [['ps', '크기'], ['pf', '플로우']]], ['속도 다이내믹', [['vs', '크기'], ['vf', '플로우']]]]) {
      const h = document.createElement('h4'); h.textContent = title; host.append(h);
      for (const [k, name] of rows) {
        const s = sldr(name, -1, 1, 0.01, v[k], x => Math.round(x * 100) + '%', x => {
          const all = { ...(b.infl || {}), [k]: x }; if (Math.abs(x - DynRange.values({ ...b, infl: null })[k]) < 1e-6) delete all[k];
          setBrushValue(b, 'infl', Object.keys(all).length ? all : undefined);
        }); s.querySelector('input').setAttribute('aria-label', title + ' ' + name); host.append(s);
      }
    }
  }
  return { render };
})();

const BrushShapeDyn = (() => {

  const ANGLE_MODES = [
    ['fixed', '없음'], ['fade', '페이드'], ['pressure', '압력'], ['azTilt', '방위각'], ['dir', '방향'],
    ['dir0', '처음 방향'], ['tilt', '펜 기울기'], ['azimuth', '펜 방위각(예전)']
  ];
  let host = null;
  function render(b) {
    host ||= document.getElementById('bsShapeDyn');
    if (!host) return;
    host.innerHTML = '';
    if (!b || b.wc || b.rib || b.vec || b.vector) return;
    const hasRot  = b.atelier || b.rotJ !== undefined;
    const hasMode = b.atelier || !!b.angleMode, mode = b.angleMode || 'fixed';
    const hasFlip = !!b.tipDyn;
    const hasTSc  = b.sizePT && b.tiltStretch !== undefined;
    const hasTilt = b.tilt   !== undefined;
    if (!hasRot && !hasMode && !hasFlip && !hasTSc && !hasTilt) return;
    const h4 = document.createElement('h4');
    h4.textContent = '모양 역학';
    host.append(h4);

    if (hasRot) {
      host.append(sldr('각도 흔들림', 0, Math.PI * 2, 0.01, b.rotJ || 0,
        v => Math.round(v / (Math.PI * 2) * 100) + '%',
        v => setBrushValue(b, 'rotJ', v)));
    }

    if (hasMode) {
      const row = document.createElement('div');
      const nm  = document.createElement('span');
      const sel = document.createElement('select');
      row.className = 'dyn-row';
      nm.className  = 'dyn-label';
      nm.textContent = '각도 조절';
      for (const [i, [k, label]] of ANGLE_MODES.entries()) {
        if (i > 4 && k !== mode) continue;
        const o = document.createElement('option');
        o.value = k; o.textContent = label; sel.append(o);
      }
      sel.value = mode;
      sel.setAttribute('aria-label', '각도 조절 방식');
      sel.onchange = () => setBrushValue(b, 'angleMode', sel.value);
      row.append(nm, sel);
      host.append(row);
    }

    if (hasFlip) {
      for (const [key, label] of [['flipX', '좌우 뒤집기'], ['flipY', '상하 뒤집기']]) {
        const lbl = document.createElement('label');
        const chk = document.createElement('input');
        const sp  = document.createElement('span');
        chk.type = 'checkbox'; chk.checked = !!b[key];
        chk.setAttribute('aria-label', label + ' 흔들림');
        chk.onchange = () => setBrushValue(b, key, chk.checked);
        sp.textContent = label + ' 흔들림';
        lbl.append(chk, sp);
        host.append(lbl);
      }
    }

    if (hasTSc) {
      host.append(sldr('실제 기울기 크기', 1.0, 3.0, 0.01, b.tiltStretch,
        v => String(Math.round(v * 100)),
        v => { setBrushValue(b, 'tiltStretch', v); setBrushValue(b, 'tiltScale0', v); }));
    }

    if (hasTilt) {
      host.append(sldr('기울기 그림자', 0, 1, 0.01, b.tilt,
        v => Math.round(v * 100) + '%',
        v => setBrushValue(b, 'tilt', v)));
    }
  }
  return { render };
})();

const BrushScatterExt = (() => {
  let host = null;
  function render(b) {
    host ||= document.getElementById('bsScatterExt');
    if (!host) return;
    host.innerHTML = '';
    if (!b || b.wc || b.rib || b.vec || b.vector) return;

    const hasBoth = b.atelier || b.scatterBoth !== undefined;
    if (!hasBoth) return;
    const h4 = document.createElement('h4');
    h4.textContent = '산포';
    host.append(h4);

    if (hasBoth) {
      const lbl = document.createElement('label');
      const chk = document.createElement('input');
      const sp  = document.createElement('span');
      chk.type = 'checkbox'; chk.checked = !!b.scatterBoth;
      chk.setAttribute('aria-label', '양축 산포');
      chk.onchange = () => setBrushValue(b, 'scatterBoth', chk.checked);
      sp.textContent = '양축';
      lbl.append(chk, sp);
      host.append(lbl);
    }
  }
  return { render };
})();

const BrushColorDyn = (() => {
  let host = null;

  function setJ(b, activeKey, sub, v) {
    setBrushValue(b, activeKey, { ...(b[activeKey] || {}), [sub]: v });
  }
  function render(b) {
    host ||= document.getElementById('bsColorDyn');
    if (!host) return;
    host.innerHTML = '';
    if (!b || b.wc || b.rib || b.vec || b.vector) return;

    if (b.multi || b.mix && b.tipRawMask || onSmudge()) return;
    const cj  = b.colorJitter       || null;
    const cjs = b.colorJitterStroke || null;
    if (!cj && !cjs && !b.atelier) return;
    const h4 = document.createElement('h4');
    h4.textContent = '색 역학';
    host.append(h4);

    if (b.atelier) {
      const o = b._orig || {}, on = document.createElement('label'), c = document.createElement('input'), t = document.createElement('span');
      c.type = 'checkbox'; c.checked = !!(cj || cjs); c.setAttribute('aria-label', '색 역학 켜기'); t.textContent = '켜기';
      c.onchange = () => {
        const zero = { hue: 0, saturation: 0, brightness: 0, purity: 0 };
        setBrushValue(b, 'colorJitter', c.checked && o.colorJitter || false);
        setBrushValue(b, 'colorJitterStroke', c.checked && !o.colorJitter && (o.colorJitterStroke || zero)); render(b);
      };
      on.append(c, t); host.append(on);
    }
    if (!cj && !cjs) return;

    const perTip    = !!cj;
    const activeKey = perTip ? 'colorJitter' : 'colorJitterStroke';
    const vals      = cj || cjs;

    const lbl = document.createElement('label');
    const chk = document.createElement('input');
    const sp  = document.createElement('span');
    chk.type = 'checkbox'; chk.checked = perTip;
    chk.setAttribute('aria-label', '팁마다 적용');
    chk.onchange = () => {
      const cur = b.colorJitter || b.colorJitterStroke || {};
      if (chk.checked) {
        setBrushValue(b, 'colorJitter',       cur);
        setBrushValue(b, 'colorJitterStroke', false);
      } else {
        setBrushValue(b, 'colorJitter',       false);
        setBrushValue(b, 'colorJitterStroke', cur);
      }
      render(b);
    };
    sp.textContent = '팁마다 적용';
    lbl.append(chk, sp);
    host.append(lbl);

    const pct = v => Math.round(v * 100) + '%';
    host.append(sldr('색조 흔들림',  0, 1, 0.01, vals.hue        || 0, pct, v => setJ(b, activeKey, 'hue',        v)));
    host.append(sldr('채도 흔들림',  0, 1, 0.01, vals.saturation || 0, pct, v => setJ(b, activeKey, 'saturation', v)));
    host.append(sldr('밝기 흔들림',  0, 1, 0.01, vals.brightness || 0, pct, v => setJ(b, activeKey, 'brightness', v)));

    host.append(sldr('순도', -1, 1, 0.01, vals.purity || 0,
      v => String(Math.round(v * 100)),
      v => setJ(b, activeKey, 'purity', v)));
  }
  return { render };
})();

const BrushMix = (() => {
  let host = null;
  function render(b) {
    host ||= document.getElementById('bsMix');
    if (!host) return;
    host.innerHTML = '';
    if (!b || b.wc || b.rib || b.vec || b.vector || onSmudge()) return;

    if (!b.mix || !b.tipRawMask) return;
    const h4 = document.createElement('h4');
    h4.textContent = '혼합 브러시';
    host.append(h4);
    const pct  = v => Math.round(v * 100) + '%';
    const setM = (sub, v) => setBrushValue(b, 'mix', { ...b.mix, [sub]: v });
    host.append(sldr('습기',     0,    1, 0.01, b.mix.wet  ?? 0.5, pct, v => setM('wet',  v)));

    host.append(sldr('로드',     0.01, 1, 0.01, b.mix.load ?? 1, pct, v => setM('load', v)));
    host.append(sldr('믹스',     0,    1, 0.01, b.mix.mix  ?? 0.5, pct, v => setM('mix',  v)));
  }
  return { render };
})();
