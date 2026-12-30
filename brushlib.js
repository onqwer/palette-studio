

'use strict';
const BrushLib = (() => {
  const MY = { id: 'my', name: '내 라이브러리' };
  const libs = () => { const L = settings.brushLibs || []; return L.some(l => l.id === 'my') ? L : [MY, ...L]; };

  function copyName(name, used) { const base = name.replace(/ \(\d+\)$/, ''); let n = 1; while (used.includes(`${base} (${n})`)) n++; return `${base} (${n})`; }
  const all = () => BRUSHES.filter(b => b.saved);
  const kindOf = b => b.vec ? (b.eraser ? 'vecEraser' : 'vector') : b.wc || b.oil ? 'live' : 'pixel';

  const shows = (b, key = toolKey()) => { const k = kindOf(b); return k !== 'pixel' ? k === key : !['live', 'vector', 'vecEraser'].includes(key) && (!b.srcCat || AtelierLib.inTool(key, b.srcCat)); };
  const inLib = (id, key) => all().filter(b => b.lib === id && shows(b, key) && !brushHidden(b));
  const cats = key => libs().map(l => ['lib:' + l.id, l.name, inLib(l.id, key).length]).filter(c => c[0] === 'lib:my' || c[2]);

  function now(b) {
    const t = T(), cur = t.brushId === b.id, m = settings.brushMem?.[memKey(b)] || {}, v = { size: cur ? t.size : m.size ?? b.size };
    if (b.oil) Object.assign(v, { flow: cur ? t.opacity : m.opacity ?? b.flow, mix0: cur ? settings.oilMix ?? .5 : m.mix ?? b.mix0 ?? .5, oil0: oilSet(b) });
    else if (b.wc) Object.assign(v, { op0: cur ? t.opacity : m.opacity ?? b.op0 ?? 1, water0: cur ? settings.water ?? .6 : m.water ?? b.water0 ?? .6 });
    else if (b.vec) Object.assign(v, { vecOpt: VecTool.opts(b), stream: VecTool.opts(b).smoothing, op0: cur ? t.opacity : m.opacity ?? 1 });
    else if (usesBrushFlow(tool, b)) v.flow = cur && t.flowId === b.id && t.flow != null ? t.flow : m.flow ?? b.flow;
    else v.op0 = cur ? t.opacity : m.opacity ?? b.op0;
    return v;
  }

  function changed(b) {
    if (!b.saved) return false; const o = brushOverrides[overrideKey(b)]; if (o && Object.keys(o).some(k => JSON.stringify(o[k] ?? null) !== JSON.stringify(b._orig?.[k] ?? null))) return true;
    const v = now(b), base = { mix0: .5, water0: .6, oil0: { quality: 0, fiber: true }, op0: b.wc || b.vec ? 1 : undefined, vecOpt: b.vecOpt };
    return Object.keys(v).some(k => { const a = v[k], c = b[k] ?? base[k]; return c === undefined ? false : typeof a === 'number' ? Math.abs(a - c) > 1e-6 : JSON.stringify(a) !== JSON.stringify(c); });
  }
  const forget = b => { delete brushOverrides[overrideKey(b)]; if (settings.brushMem) delete settings.brushMem[memKey(b)]; if (settings.oilSet) delete settings.oilSet[b.id]; if (settings.vecSet && b.vec) { settings.vecSet = { ...settings.vecSet }; delete settings.vecSet[VecTool.setKey(b)]; } store.save('brushes', brushOverrides); };
  async function put(b) { const r = await BrushIO.toRecord(b); await idbS('brushes', 'readwrite', st => st.put(r)); return r; }
  async function saveAs(b, { name, lib = 'my', color = false }) {
    if (b.atelier) await AtelierLib.ensure(b);
    const c = { ...b, ...now(b), id: 'sv:' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name, lib, saved: true, custom: true, added: Date.now(), srcId: b.srcId || b.id, srcCat: b.srcCat || b.category };
    for (const k of ['category', 'order', 'src', '_loading', 'ink']) delete c[k];
    if (color && !b.rib) c.ink = settings.color; if (b.vec) c.eraser = toolKey() === 'vecEraser';
    const r = await put(c), n = keepOrig(await BrushIO.fromRecord(r)); if (n.atelier) { n._loaded = true; BrushIO.keepFile(n); applyAtelierLook(n); } else if (!n.vec) BrushShelf.restore(n);
    if (settings.hair?.[b.id]) { settings.hair[n.id] = JSON.parse(JSON.stringify(settings.hair[b.id])); saveSettings(); }
    BRUSHES.push(applyBrushValues(n)); return n;
  }
  async function update(b) { Object.assign(b, now(b)); await put(b); forget(b); applyBrushValues(keepOrig(b)); applyBrushDefaults(b); refresh(); toast('브러시를 업데이트했어요'); }
  async function rename(b, name) { b.name = name; delete brushMeta.name[b.id]; store.save('brushMeta', brushMeta); await put({ ...b, ...b._orig }); refresh(); }
  async function move(b, lib) { b.lib = lib; b.saved = true; await put({ ...b, ...b._orig }); refresh(); }
  async function remove(b) {
    if (!confirm(`'${brushName(b)}' 브러시를 라이브러리에서 삭제할까요?`)) return;
    BRUSHES.splice(BRUSHES.indexOf(b), 1); await idbS('brushes', 'readwrite', st => st.delete(b.id));
    for (const m of [settings.brushMem || {}, brushOverrides, settings.oilSet || {}, settings.vecSet || {}, settings.hair || {}]) for (const k of Object.keys(m)) if (k === b.id || k.endsWith('|' + b.id)) delete m[k];
    for (const k of ['fav', 'hide']) brushMeta[k] = brushMeta[k].filter(i => i !== b.id); delete brushMeta.name[b.id]; store.save('brushMeta', brushMeta); store.save('brushes', brushOverrides);
    for (const [id, t] of Object.entries(settings.tools)) if (t.brushId === b.id) { t.brushId = id === 'live' ? 'wc-soft' : id === 'vector' || id === 'vecEraser' ? 'vec:basicRound' : starterBrush(id); applyBrushDefaults(brushById(t.brushId), id); }
    refresh();
  }
  function refresh() { syncSliders(); saveSettings(); buildBrushList(); requestRender(); }
  const addLib = name => { const l = { id: 'l' + Date.now().toString(36), name }; settings.brushLibs = [...libs(), l]; saveSettings(); return l; };

  function dialog(b, moving, target) {
    document.getElementById('brushSaveBox')?.remove(); const box = document.createElement('div'), el = (t, p) => Object.assign(document.createElement(t), p); box.id = 'brushSaveBox';
    const nm = el('input', { type: 'text', value: moving ? brushName(b) : copyName(brushName(b), BRUSHES.map(brushName)), maxLength: 80 }), col = el('input', { type: 'checkbox' }), sel = document.createElement('select'), ok = el('button', { textContent: moving ? '이동' : '저장', className: 'on' }), no = el('button', { textContent: '취소' });
    nm.setAttribute('aria-label', '브러시 이름'); sel.setAttribute('aria-label', '대상 라이브러리');
    const fill = v => { sel.innerHTML = ''; sel.add(new Option('새 라이브러리…', '+')); for (const l of libs()) sel.add(new Option(l.name, l.id)); sel.value = v; };
    let last = target || (settings.brushLibLast && libs().some(l => l.id === settings.brushLibLast) ? settings.brushLibLast : 'my'); if (moving && b.lib) last = b.lib; fill(last);
    sel.onchange = () => { if (sel.value !== '+') { last = sel.value; return; } const n = (prompt('새 라이브러리 이름') || '').trim(); if (n) last = addLib(n).id; fill(last); };
    const row = (...k) => { const r = document.createElement('div'); r.className = 'row'; r.append(...k); box.append(r); return r; }, L = t => el('label', { textContent: t });
    box.append(el('h3', { textContent: moving ? '라이브러리로 이동' : '새 브러시로 저장' })); if (!moving) { row(nm); if (!b.rib) { const l = L(''); l.className = 'chk'; l.append(col, ' 색상 포함'); row(l); } }
    row(L('대상'), sel); row(no, ok); no.onclick = () => box.remove();
    ok.onclick = async () => {
      ok.disabled = true;
      try {
        settings.brushLibLast = last; if (moving) { await move(b, last); box.remove(); return toast('브러시를 이동했어요'); }
        const n = await saveAs(b, { name: nm.value.trim() || nm.defaultValue || brushName(b), lib: last, color: col.checked }); rememberBrush(); T().brushId = n.id; applyBrushDefaults(n); if (n.vec) VecTool.cat = 'lib:' + n.lib; else settings.atelierCat = 'lib:' + n.lib; refresh(); box.remove(); toast(`'${n.name}' 브러시를 저장했어요`);
      } catch (e) { console.error(e); ok.disabled = false; toast('브러시를 저장하지 못했어요. ' + e.message); }
    };
    document.body.append(box); return box;
  }

  function actions(b) {
    const A = [['새 브러시로 저장', () => dialog(b)]];
    if (changed(b)) A.push(['브러시 업데이트', () => update(b)]);
    if (b.custom) A.push(['이름 바꾸기', () => { const n = (prompt('브러시 이름', brushName(b)) || '').trim(); if (n) rename(b, n); }], ['라이브러리로 이동', () => dialog(b, true)]);
    return A;
  }
  return { libs, copyName, all, kindOf, shows, inLib, cats, now, changed, saveAs, update, rename, move, remove, addLib, dialog, actions };
})();
if (typeof module !== 'undefined') module.exports = { BrushLib };
