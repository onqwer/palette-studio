'use strict';


(() => {
  const $ = id => document.getElementById(id);


  const _select = selectTool;
  selectTool = function (t) {
    const same = tool === t;
    _select(t);
    if (same && t === 'shape') extTools.shape.again();
    syncRail();
  };
  function syncRail() {
    document.querySelectorAll('#toolrail [data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === tool || (b.dataset.tool === 'fill' && tool === 'gradient')));
    $('btnEyedrop').classList.toggle('on', !!(typeof eyedropMode !== 'undefined' && eyedropMode));
    $('sidebar').classList.toggle('hidden', !BRUSH_TOOLS.has(tool));
    const vec = typeof VecTool !== 'undefined' && VecTool.on(); $('sidebar').classList.toggle('vec', vec);
    if ($('penPanel')) $('penPanel').classList.toggle('hidden', !BRUSH_TOOLS.has(tool) || vec);
    if (!BRUSH_TOOLS.has(tool)) for (const id of ['panelBrush', 'panelBrushSet']) $(id).classList.add('hidden');
  }


  const fly = $('fillFly');
  $('btnFill').onclick = ev => {
    ev.stopPropagation();
    if (tool !== 'fill' && tool !== 'gradient') { selectTool('fill'); return; }
    const r = Look.beside(fly, $('btnFill'), 8);
    fly.style.top = r.top + 'px';
    fly.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.pick === tool));
    fly.classList.toggle('hidden');
  };
  fly.querySelectorAll('button').forEach(b => b.onclick = () => { fly.classList.add('hidden'); selectTool(b.dataset.pick); });
  document.addEventListener('pointerdown', e => { if (!fly.contains(e.target) && e.target.closest('#btnFill') == null) fly.classList.add('hidden'); }, true);


  document.querySelectorAll('#toolrail .soon').forEach(b => b.onclick = () => toast(`${b.dataset.soon} 도구는 다음 단계에서 들어갑니다`));


  const eyeBtn = $('btnEyedrop'), _eye = eyeBtn.onclick;
  eyeBtn.onclick = e => { _eye && _eye(e); syncRail(); };
  new MutationObserver(() => syncRail()).observe(eyeBtn, { attributes: true, attributeFilter: ['class'] });

  $('btnImage').onclick = () => $('fileImport').click();


  $('optBrushSet').onclick = () => togglePanel('panelBrushSet');

  const oi = $('optInner'), CK = 'repeating-conic-gradient(#bbb 0 25%, #fff 0 50%) 0 0/10px 10px', wash = (hex, a) => a >= 1 ? hex : a <= 0 ? CK : `linear-gradient(${hexA(hex, a)}, ${hexA(hex, a)}), ${CK}`;
  window.colorWash = wash;
  const openColor = to => { const shut = $('panelColor').classList.contains('hidden') || colorTo !== to; closePanels(); colorTo = to; if (shut) togglePanel('panelColor'); syncInner(); };
  window.syncInner = () => {
    const vec = !!doc && tool === 'vector', al = !!doc && (vec || !Swatch.on), on = vec && !!VecTool.opts().ratio, k = VecTool.ink(), to = toInner(); oi.classList.toggle('hidden', !on); $('innerChip').style.background = wash(k.inner, k.ia); oi.classList.toggle('front', to);
    $('alphaRow').classList.toggle('hidden', !al); $('chipNone').classList.toggle('hidden', !al); if (al) $('chipMain').style.background = $('colorChip').style.background = $('colorPreview').style.background = wash(settings.color, k.a); if (to) $('colorPreview').style.background = wash(k.inner, k.ia);
    else if (!al && settings.vecA != null && settings.vecA < 1 && !Swatch.on) $('chipMain').style.background = $('colorChip').style.background = $('colorPreview').style.background = settings.color;
    if (al) { const a = Math.round((to ? k.ia : k.a) * 100), h = to ? k.inner : settings.color; if (document.activeElement !== $('colorA')) $('colorA').value = a; if (document.activeElement !== $('colorAn')) $('colorAn').value = a; $('colorA').style.background = `linear-gradient(90deg, ${hexA(h, 0)}, ${h}), ${CK}`; }
  };
  const setAlpha = v => { v = clamp(Math.round(+v || 0), 0, 100) / 100; if (toInner()) { settings.vecInner = settings.vecInnerLast = VecTool.ink().inner; settings.vecInnerA = v; } else settings.vecA = v; saveSettings(); syncInner(); };
  $('colorA').oninput = e => setAlpha(e.target.value); $('colorAn').onchange = e => setAlpha(e.target.value); $('chipNone').onclick = () => { setAlpha(0); $('colorA').value = $('colorAn').value = 0; };
  $('optColor').onclick = () => openColor(null); oi.onclick = () => openColor('inner'); oi.oncontextmenu = e => e.preventDefault();

  const ib = $('optInside'), ip = $('insidePop'); let ibT = 0, ibLong = false;
  window.syncInsideUI = () => {
    const L = doc && doc.layers.length ? activeLayer() : null; ib.classList.toggle('hidden', !['brush', 'live', 'eraser', 'vector'].includes(tool));
    ib.disabled = !!L && (!!L.adjustment || !!L.text || !!(L.mask && doc.maskEdit)); ib.classList.toggle('on', PaintInside.on); ib.setAttribute('aria-pressed', PaintInside.on);
  };
  ib.onpointerdown = () => { ibLong = false; clearTimeout(ibT); ibT = setTimeout(() => {
    ibLong = true; if (!PaintInside.on) PaintInside.set(true); $('insideClear').checked = PaintInside.clearOnly; $('insideMargin').value = PaintInside.margin; const r = Look.beside(ip, ib, 10); ip.classList.remove('hidden'); ip.style.top = Math.max(8, Math.min(innerHeight - ip.offsetHeight - 8, r.top - 60)) + 'px';
  }, 500); };
  ib.onpointerup = ib.onpointercancel = ib.onpointerleave = () => clearTimeout(ibT); ib.oncontextmenu = e => e.preventDefault();
  ib.onclick = () => { if (ibLong) { ibLong = false; return; } ip.classList.add('hidden'); PaintInside.set(!PaintInside.on); };
  document.addEventListener('pointerdown', e => { if (!ip.contains(e.target) && !ib.contains(e.target)) ip.classList.add('hidden'); }, true);
  $('insideClear').onchange = e => { settings.insideClear = e.target.checked; PaintInside.reset(); saveSettings(); };
  rangeValue($('insideMargin')); $('insideMargin').addEventListener('input', e => { settings.insideMargin = +e.target.value; PaintInside.reset(); saveSettings(); });

  $('maskShowB').onclick = () => { Masks.hide = false; syncMaskUI(); }; $('maskHideB').onclick = () => { Masks.hide = true; syncMaskUI(); };
  const chip = $('colorChip'), chip2 = $('colorChip2');
  const syncChip = () => { chip2.style.background = chip.style.background; };
  new MutationObserver(syncChip).observe(chip, { attributes: true, attributeFilter: ['style'] }); syncChip();


  $('btnShare').onclick = () => $({ png: 'acExport', psd: 'acExportPsd', pdf: 'acExportPdf' }[settings.quickFmt] || 'acExportJpg').click();
  $('btnHelp').onclick = () => toast('두 손가락: 확대·회전·이동 · 두 손가락 탭: 실행 취소 · 세 손가락 탭: 다시 실행 · 길게 누르기: 스포이트');
  const fsOk = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  if (!fsOk) $('btnFull').classList.add('hidden');
  $('btnFull').onclick = () => {
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  };

  let lastZ = -1, lastT = null;
  function tickHeader() {
    if (doc) {
      const z = Math.round(Math.hypot(viewM.a, viewM.b) * DPR * 100);
      if (z !== lastZ) { lastZ = z; $('zoomLabel').textContent = z + '%'; }
      const t = doc.name || '제목 없음';
      if (t !== lastT) { lastT = t; $('docTitle').textContent = t; }
    }
    requestAnimationFrame(tickHeader);
  }
  requestAnimationFrame(tickHeader);

  $('zoomLabel').onclick = () => {
    if (!doc) return; const lo = Math.round(ZOOM.min * DPR * 100), hi = Math.round(ZOOM.max * DPR * 100), v = prompt(`배율 % (${lo} ~ ${hi}, 비우면 화면에 맞춤)`, parseInt($('zoomLabel').textContent, 10));
    if (v === null) return; if (!v.trim()) return $('acFit').click(); const n = parseFloat(v); if (n > 0) zoomTo(n);
  };


  const thumbs = $('layerThumbs');
  $('btnLayers').onclick = () => { const on = thumbs.classList.toggle('hidden'); $('btnLayers').classList.toggle('on', !on); };
  function showMenuPage(button) {
    const panel = button.closest('.panel');
    for (const tab of panel.querySelectorAll('.menu-tabs button')) {
      tab.setAttribute('aria-pressed', String(tab === button));
      $(tab.getAttribute('aria-controls')).hidden = tab !== button;
    }
    panel.scrollTop = 0;
  }
  for (const tab of document.querySelectorAll('.menu-tabs button')) {
    tab.onclick = () => showMenuPage(tab);
  }
  function layerMenu(page) {
    const tab = document.querySelector('[aria-controls="layerPage' + page + '"]');
    if ($('panelLayers').classList.contains('hidden') || tab.getAttribute('aria-pressed') === 'true') {
      togglePanel('panelLayers');
    }
    showMenuPage(tab);
  }
  $('btnLayerProps').onclick = () => layerMenu(1);
  $('rlMore').onclick = () => layerMenu(2);
  $('btnPaper').onclick = () => layerMenu(5);
  for (const panel of document.querySelectorAll('#panelActions, #panelBrushSet')) {
    panel.addEventListener('toggle', e => {
      const fold = e.target;
      if (!fold.matches('details.menu-fold[open]')) return;
      for (const other of panel.querySelectorAll('details.menu-fold[open]')) {
        if (other !== fold && other.parentNode === fold.parentNode) other.open = false;
      }
      requestAnimationFrame(() => {
        if (!fold.open || !fold.offsetHeight) return;
        const top = fold.getBoundingClientRect().top - panel.getBoundingClientRect().top;
        const head = panel.querySelector('.menu-tabs')?.offsetHeight || 0;
        panel.scrollTop += Math.min(top - head - 6, Math.max(0, top + fold.offsetHeight - panel.clientHeight + 10));
      });
    }, true);
  }

  {
    const b = $('rlAdd'), pop = $('addPop'); let T = 0, long = false; const hide = () => pop.classList.add('hidden');
    b.addEventListener('pointerdown', () => { long = false; clearTimeout(T); T = setTimeout(() => { if (!doc) return; long = true; pop.classList.remove('hidden'); const r = Look.beside(pop, b, 6); pop.style.top = Math.max(8, r.top - 20) + 'px'; }, 500); });
    for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, () => clearTimeout(T)); b.addEventListener('contextmenu', e => e.preventDefault());
    b.onclick = () => { if (long) { long = false; return; } hide(); if (doc) $('lyAdd').click(); };
    for (const k of pop.querySelectorAll('button')) k.onclick = () => { hide(); addLayer(k.dataset.kind); };
    addEventListener('pointerdown', e => { if (!pop.contains(e.target) && !b.contains(e.target)) hide(); }, true);
  }
  $('rlClip').onclick = () => doc && $('lyClip').click();
  $('rlVis').onclick = () => {
    if (!doc) return; if (Groups.on()) return $('grVis').onclick();
    const L = activeLayer(), f = L.visible; L.visible = !f;
    propEntry(L, 'visible', f, L.visible, '레이어 표시'); refreshAll();
  };


  function drawThumbs(onlyActive) {
    if (!doc) return;

    const gs = Multi.set ? null : Groups.on(), inside = !Multi.set && !gs && groupOf(activeLayer()) ? activeLayer().gid : null, V = [];
    for (let i = doc.layers.length - 1; i >= 0; i--) { const L = doc.layers[i]; if (inside ? L.gid !== inside : false) continue; if (!inside && !Multi.set && groupOf(L)) { if (V.at(-1)?.g !== L.gid) V.push({ g: L.gid, i }); } else V.push({ i }); }
    const n = V.length, key = (inside || '') + V.map(v => v.g ? 'g' : 'l').join(''), k0 = inside ? 1 : 0;
    if (thumbs.dataset.key !== key) {
      onlyActive = false; thumbs.dataset.key = key;
      thumbs.innerHTML = '';
      if (inside) { const b = document.createElement('button'); b.className = 'grp-back'; b.title = '그룹 밖으로'; b.textContent = '‹ 뒤로'; b.onclick = () => Groups.pick(groupOf(activeLayer()) && activeLayer().gid); thumbs.appendChild(b); }
      for (let k = 0; k < n; k++) { const d = document.createElement('div'); d.className = V[k].g ? 'th folder' : 'th'; d.appendChild(Object.assign(document.createElement('canvas'), { width: 64, height: 64 })); thumbs.appendChild(d); }
    }
    [...thumbs.children].slice(k0).forEach((d, k) => {
      if (V[k].g) return folderThumb(d, V[k].g, gs === V[k].g);
      const i = V[k].i, L = doc.layers[i];
      d.classList.toggle('sel', Multi.set ? Multi.set.has(L) : i === doc.active && !gs); d.classList.toggle('off', !L.visible);
      if (onlyActive && i !== doc.active) return;
      let mc = d.querySelector('.mk');
      if (L.mask && !mc) { mc = Object.assign(document.createElement('canvas'), { width: 64, height: 64, className: 'mk', title: '마스크 — 누르면 마스크 편집' }); d.appendChild(mc); }
      if (!L.mask && mc) { mc.remove(); mc = null; }
      if (mc) {
        mc.classList.toggle('editing', i === doc.active && !!doc.maskEdit); mc.classList.toggle('off', L.maskOn === false);
        const s2 = Math.min(64 / doc.w, 64 / doc.h), y = mc.getContext('2d');
        y.fillStyle = '#000'; y.fillRect(0, 0, 64, 64); y.drawImage(L.mask, (64 - doc.w * s2) / 2, (64 - doc.h * s2) / 2, doc.w * s2, doc.h * s2);
        mc.onclick = ev => { ev.stopPropagation(); const was = doc.active === i && !!doc.maskEdit; Groups.sel = null; doc.active = i; Masks.edit(!was); };
      }
      d.classList.toggle('editing-layer', i === doc.active && !doc.maskEdit);
      const G = groupOf(L); d.classList.toggle('grp', !!G); d.classList.toggle('grp-off', !!G && G.visible === false); d.title = G ? `${L.name} · ${G.name}` : L.name;
      let kb = d.querySelector('.kind'); if (L.vec && !kb) { kb = document.createElement('span'); kb.className = 'kind'; kb.title = '벡터 레이어'; d.appendChild(kb); } else if (!L.vec && kb) kb.remove();
      let rb = d.querySelector('.ref'); if (L.ref && !rb) { rb = document.createElement('span'); rb.className = 'ref'; rb.textContent = '참조'; d.appendChild(rb); } else if (!L.ref && rb) rb.remove();
      const s = Math.min(64 / doc.w, 64 / doc.h), x = d.firstChild.getContext('2d');
      x.clearRect(0, 0, 64, 64); x.drawImage(L.canvas, (64 - doc.w * s) / 2, (64 - doc.h * s) / 2, doc.w * s, doc.h * s);
      d.onclick = () => { if (Multi.set) return Multi.toggle(L); if (doc.active === i && !doc.maskEdit && !Groups.on()) togglePanel('panelLayers'); else { Groups.sel = null; doc.active = i; if (doc.maskEdit) Masks.edit(false); refreshAll(); if (!$('panelLayers').classList.contains('hidden')) buildLayerList(); } };
    });
    $('rlVis').classList.toggle('on', gs ? groupOf(activeLayer()).visible === false : !activeLayer().visible);
    $('rlClip').classList.toggle('on', !gs && !!activeLayer().clip); $('rlClip').disabled = !!gs;
  }

  let gTap = { id: null, t: 0, opened: false };
  function folderThumb(d, id, on) {
    const G = doc.groups[id], x = d.firstChild.getContext('2d'), s = Math.min(64 / doc.w, 64 / doc.h); d.classList.toggle('sel', on); d.classList.toggle('off', G.visible === false); d.title = G.name;
    x.clearRect(0, 0, 64, 64); for (const L of doc.layers) if (L.gid === id && L.visible && !L.adjustment) { x.globalAlpha = L.opacity; x.drawImage(L.canvas, (64 - doc.w * s) / 2, (64 - doc.h * s) / 2, doc.w * s, doc.h * s); } x.globalAlpha = 1;
    d.onclick = () => {
      const now = performance.now(), twice = gTap.id === id && now - gTap.t < 350, shown = () => !$('panelLayers').classList.contains('hidden');
      if (twice) { if (gTap.opened && shown()) togglePanel('panelLayers'); gTap = { id: null, t: 0 }; Groups.pick(id); return Groups.enter(); }
      const was = Groups.on() === id; if (was) togglePanel('panelLayers'); else Groups.pick(id); gTap = { id, t: now, opened: was && shown() };
    };
  }
  let thT = null;
  let thAll = false;
  const soonThumbs = (onlyActive) => { thAll = thAll || onlyActive !== true; clearTimeout(thT); thT = setTimeout(() => { drawThumbs(!thAll); thAll = false; }, 120); };
  let vecOn = null;
  const syncVec = () => { if (!doc || tool !== 'eraser') { vecOn = null; return; } const v = VecTool.on(); if (v === vecOn) return; vecOn = v; syncSliders(); syncRail(); if (!$('panelBrush').classList.contains('hidden') || !$('panelBrushSet').classList.contains('hidden')) buildBrushList(); };
  const _refreshAll = refreshAll; refreshAll = function () { _refreshAll(); syncMaskUI(); syncVec(); soonThumbs(); };
  const _rlt = refreshLayerThumbs; refreshLayerThumbs = function () { _rlt(); soonThumbs(); };
  const _bll = buildLayerList; buildLayerList = function () { _bll(); syncMaskUI(); soonThumbs(); };

  function syncMaskUI() {
    if (!doc) return; const L = activeLayer(), sel = !Multi.set && !!Groups.on(), has = !sel && !!L.mask;
    $('lyMask').classList.toggle('hidden', has || sel); $('lyMaskFrom').classList.toggle('hidden', has || sel || !!L.adjustment);
    $('lyMaskView').classList.toggle('hidden', !has || !doc.maskEdit); $('lyMaskView').classList.toggle('on', settings.maskView !== 'layers');
    $('lyMaskApply').disabled = !!L.adjustment;
    const med = has && !!doc.maskEdit; document.body.classList.toggle('mask-edit', med); $('maskBar').classList.toggle('hidden', !med || L.maskOn === false); $('maskShowB').classList.toggle('on', !Masks.hide); $('maskHideB').classList.toggle('on', Masks.hide);
    $('lyMaskLink').textContent = L.maskLinked === false ? '마스크 연결' : '마스크 연결 해제'; syncInsideUI();
    for (const id of ['lyMaskLink', 'lyMaskEdit', 'lyMaskOn', 'lyMaskApply', 'lyMaskInv', 'lyMaskDel', 'lyMaskCopy', 'lyMaskCut']) $(id).classList.toggle('hidden', !has);
    $('lyMaskPaste').classList.toggle('hidden', Clip.data?.kind !== 'mask');
    if (L.locked) for (const id of ['lyMask', 'lyMaskFrom', 'lyMaskLink', 'lyMaskEdit', 'lyMaskOn', 'lyMaskApply', 'lyMaskInv', 'lyMaskDel', 'lyMaskCut', 'lyMaskPaste']) $(id).classList.add('hidden');
    $('lyMaskEdit').classList.toggle('on', has && !!doc.maskEdit);
    $('lyMaskEdit').textContent = has && doc.maskEdit ? '마스크 편집 중 (끄기)' : '마스크 편집';
    $('lyMaskOn').textContent = L.maskOn === false ? '마스크 켜기' : '마스크 끄기';
    $('lyRef').classList.toggle('on', !!L.ref && !sel);
    const G = groupOf(L);
    $('grpName').textContent = G ? `— ${G.name}` : '(없음)';
    $('grMake').classList.toggle('hidden', !!G);
    for (const id of ['grJoin', 'grLock', 'grVis', 'grRename', 'grLeave', 'grUngroup', 'grMerge', 'grDup', 'grDel', 'grOpRow', 'grBlendRow']) $(id).classList.toggle('hidden', !G);
    if (Multi.set && !Multi.list().length) Multi.set = null;
    $('lyMultiBar').classList.toggle('hidden', !Multi.set); $('lyMultiN').textContent = Multi.set ? `${Multi.list().length}개 고름` : ''; $('lyMulti').classList.toggle('on', !!Multi.set);
    $('grLock').textContent = G?.locked ? '그룹 잠금 해제' : '그룹 잠그기'; $('grLock').classList.toggle('on', !!G?.locked);
    if (G) $('grBlend').value = G.blend || 'source-over';
    if (G) { $('grVis').textContent = G.visible === false ? '그룹 보이기' : '그룹 숨기기'; $('grOpacity').value = G.opacity ?? 1; }
  }

  $('lyRef').onclick = () => {
    if (!doc) return; const L = activeLayer(), prev = doc.layers.find(l => l.ref) || null, next = L.ref ? null : L;
    const set = t => { for (const l of doc.layers) l.ref = l === t; };
    set(next); history.push({ label: next ? '참조 레이어' : '참조 레이어 해제', undo: () => set(prev), redo: () => set(next) });
    toast(next ? `「${L.name}」을 참조 레이어로 — 채우기·자동 선택이 이 선을 경계로 써요` : '참조 레이어 해제'); refreshAll();
  };
  $('grMake').onclick = () => Groups.make();
  $('grLock').onclick = () => { const G = groupOf(activeLayer()); if (!G) return; const v = !G.locked; Groups.set('locked', v, v ? '그룹 잠금' : '그룹 잠금 해제'); toast(v ? '레이어 그룹 잠김' : '레이어 그룹 잠금 해제됨'); };
  $('lyMulti').onclick = () => {
    if (Multi.set) return Multi.end();
    Multi.start();
    if (Multi.set) showMenuPage(document.querySelector('[aria-controls="layerPage0"]'));
  };
  $('lyAdjust').addEventListener('change', () => {
    if (activeLayer()?.adjustment) showMenuPage(document.querySelector('[aria-controls="layerPage1"]'));
  });
  $('muEnd').onclick = () => Multi.end(); $('muVis').onclick = () => Multi.flag('visible', '레이어 표시'); $('muLock').onclick = () => Multi.flag('locked', '레이어 잠금');
  $('muGroup').onclick = () => Multi.group(); $('muDup').onclick = () => Multi.duplicate(); $('muMerge').onclick = () => Multi.merge(); $('muDel').onclick = () => Multi.remove();
  for (const option of $('lyBlend').options) $('grBlend').add(option.cloneNode(true));
  $('grBlend').onchange = e => {
    const group = groupOf(activeLayer());
    const mode = e.target.value;
    if (group && mode && mode !== (group.blend || 'source-over')) Groups.set('blend', mode, '그룹 혼합 모드');
  };
  $('grJoin').onclick = () => Groups.joinBelow();
  $('grLeave').onclick = () => Groups.leave();
  $('grUngroup').onclick = () => Groups.ungroup(); $('grDup').onclick = () => Groups.duplicate(); $('grMerge').onclick = () => Groups.merge(); $('grDel').onclick = () => Groups.remove();
  $('grRename').onclick = () => Groups.rename();
  $('grVis').onclick = () => { const G = groupOf(activeLayer()); if (G) Groups.set('visible', G.visible === false, G.visible === false ? '그룹 보이기' : '그룹 숨기기'); };
  bindOpacitySlider($('grOpacity'), () => groupOf(activeLayer()), (group, from, value) => {
    Groups.set('opacity', value, '그룹 불투명도');
  });

  for (const [id, k, l] of [['dcCw', 'cw', '캔버스 오른쪽 회전'], ['dcCcw', 'ccw', '캔버스 왼쪽 회전'], ['dcFlipH', 'flipH', '캔버스 좌우 뒤집기'], ['dcFlipV', 'flipV', '캔버스 상하 뒤집기']]) $(id).onclick = () => { docTransform(k, l); syncDocSize(); };

  const csGet = () => docPixels(+$('csW').value, +$('csH').value, $('csUnit').value, +$('csPpi').value);
  let csRatio = 1;
  const csInfo = () => { const r = csGet(); $('csInfo').textContent = r.error || `${r.w} × ${r.h} 픽셀`; };
  const csPut = (w, h, ppi) => { const u = UNIT_IN[$('csUnit').value], k = u ? u * ppi : 1, f = v => u ? Math.round(v / k * 1000) / 1000 : v; $('csPpi').value = ppi; $('csW').value = f(w); $('csH').value = f(h); csRatio = w / h; csInfo(); };
  const csOpen = () => { closePanels(); $('csPreset').value = ''; $('csUnit').value = 'px'; $('csOld').textContent = `원본: ${doc.w} × ${doc.h} 픽셀`; csPut(doc.w, doc.h, doc.ppi || 300); $('csBox').classList.remove('hidden'); };
  for (const g of $('newSize').children) if (g.tagName === 'OPTGROUP') $('csPreset').append(g.cloneNode(true));
  $('csPreset').onchange = e => { if (!e.target.value) return; const [s, p] = e.target.value.split('@'), [w, h] = s.split('x').map(Number); csPut(w, h, p ? +p : +$('csPpi').value || 300); };
  let csUnitWas = 'px'; $('csUnit').onfocus = () => { csUnitWas = $('csUnit').value; };
  $('csUnit').onchange = () => { const now = $('csUnit').value; $('csUnit').value = csUnitWas; const r = csGet(); $('csUnit').value = csUnitWas = now; if (!r.error) csPut(r.w, r.h, r.ppi); else csInfo(); };
  const csSide = (a, b, f) => { $(a).oninput = () => { if ($('csLock').checked && +$(a).value > 0) $(b).value = Math.round(f(+$(a).value) * ($('csUnit').value === 'px' ? 1 : 1000)) / ($('csUnit').value === 'px' ? 1 : 1000); csInfo(); }; };
  csSide('csW', 'csH', v => v / csRatio); csSide('csH', 'csW', v => v * csRatio); $('csPpi').oninput = csInfo;
  $('csLock').onchange = () => { const w = +$('csW').value, h = +$('csH').value; if (w > 0 && h > 0) csRatio = w / h; };
  $('csTurn').onclick = () => { const w = $('csW').value; $('csW').value = $('csH').value; $('csH').value = w; csRatio = 1 / csRatio; csInfo(); };
  $('csCancel').onclick = () => $('csBox').classList.add('hidden');
  $('csOk').onclick = () => {
    const r = csGet(); if (r.error) return toast(r.error);
    const n = doc.layers.length, max = maxLayers(r.w, r.h); if (n > max) return toast(`이 크기에서는 레이어 ${max}개까지 쓸 수 있어요 (지금 ${n}개)`);
    const big = sizeProblem(r.w, r.h); if (big) return toast(big);
    if (!canvasFits(r.w, r.h)) return toast(`이 기기에서는 ${r.w} × ${r.h} 크기를 만들 수 없어요`);
    $('csBox').classList.add('hidden'); if (canvasResize(r.w, r.h) && tool !== 'move') toast('캔버스 크기를 바꿨어요');
  };
  window.syncDocSize = () => { if (doc) $('dcApply').textContent = `캔버스 크기 바꾸기 (${doc.w} × ${doc.h})`; };
  $('dcApply').onclick = csOpen;
  $('lyCopy').onclick = () => Clip.copy(false); $('lyCut').onclick = () => Clip.copy(true); $('lyPaste').onclick = () => Clip.paste(); $('lyPasteDev').onclick = () => { liveBake(); Clip.fromDevice(); };
  const asMask = cut => { const e = doc.maskEdit; doc.maskEdit = true; Clip.copy(cut); doc.maskEdit = !cut && e; refreshAll(); };
  $('lyMaskCopy').onclick = () => asMask(false); $('lyMaskCut').onclick = () => asMask(true); $('lyMaskPaste').onclick = () => Clip.paste();
  $('lyMask').onclick = () => Masks.add();
  $('lyMaskFrom').onclick = () => Masks.fromContents();
  $('lyMaskView').onclick = () => { Masks.view(settings.maskView === 'layers' ? 'red' : 'layers'); syncMaskUI(); };
  $('lyMaskEdit').onclick = () => Masks.edit();
  $('lyMaskOn').onclick = () => Masks.toggle(); $('lyMaskLink').onclick = () => Masks.link();
  $('lyMaskApply').onclick = () => Masks.apply();
  $('lyMaskDel').onclick = () => Masks.remove(); $('lyMaskInv').onclick = () => Masks.invert();

  addEventListener('pointerup', () => soonThumbs(true), true);
  window.PaletteUI = { drawThumbs, syncRail };


  const sh = $('symHandle'), st = $('symTurn');
  let shDrag = null, lastTap = 0;
  const viewScale = () => Math.hypot(viewM.a, viewM.b) || 1;
  function placeSym() {
    const on = !!doc && !!settings.symmetry && settings.symmetry !== 'off' && $('gallery').classList.contains('hidden');
    sh.classList.toggle('hidden', !on); st.classList.toggle('hidden', !on); if (!on) return;
    const c = symCenter(), p = viewM.transformPoint(new DOMPoint(c.x, c.y));
    sh.style.left = (p.x + VL) + 'px'; sh.style.top = (p.y + VT) + 'px';

    const a = symAngle(settings.symmetry), k = Math.max(400, 60 / viewScale()), q = viewM.transformPoint(new DOMPoint(c.x + Math.cos(a) * k, c.y + Math.sin(a) * k));
    st.style.left = (q.x + VL) + 'px'; st.style.top = (q.y + VT) + 'px';
  }
  overlayFns.push(() => placeSym());
  sh.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault(); try { sh.setPointerCapture(e.pointerId); } catch {                }
    const now = performance.now();
    if (now - lastTap < 320) { const f = doc.symC || null; doc.symC = null; history.push({ label: '대칭 중심', undo: () => { doc.symC = f; }, redo: () => { doc.symC = null; } }); requestRender(); lastTap = 0; return; }
    lastTap = now; shDrag = { from: doc.symC || null };
  });
  sh.addEventListener('pointermove', e => {
    if (!shDrag) return;
    const p = toDoc(e.clientX - VL, e.clientY - VT);

    const near = 10 / viewScale(), snap = (v, m) => Math.abs(v - m) < near ? m : v;
    doc.symC = { x: snap(clamp(p.x, 0, doc.w), doc.w / 2), y: snap(clamp(p.y, 0, doc.h), doc.h / 2) }; requestRender();
  });
  const shEnd = () => { if (!shDrag) return; const f = shDrag.from, t = doc.symC; shDrag = null; history.push({ label: '대칭 중심', undo: () => { doc.symC = f; }, redo: () => { doc.symC = t; } }); scheduleAutosave(); };
  sh.addEventListener('pointerup', shEnd); sh.addEventListener('pointercancel', shEnd);

  let stDrag = null, stTap = 0;
  const setSymA = (f, t) => { doc.symA = t; history.push({ label: '대칭 방향', undo: () => { doc.symA = f; }, redo: () => { doc.symA = t; } }); requestRender(); };
  st.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault(); try { st.setPointerCapture(e.pointerId); } catch {                }
    const now = performance.now();
    if (now - stTap < 320) { setSymA(doc.symA ?? null, null); stTap = 0; return; }
    stTap = now; stDrag = { from: doc.symA ?? null, moved: false };
  });
  st.addEventListener('pointermove', e => {
    if (!stDrag) return;
    const p = toDoc(e.clientX - VL, e.clientY - VT), c = symCenter(), deg = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI, m = Math.abs(deg % 45);
    doc.symA = (m < 2 || 45 - m < 2 ? Math.round(deg / 45) * 45 : deg) * Math.PI / 180; stDrag.moved = true; requestRender();
  });
  const stEnd = () => { if (!stDrag) return; const { from, moved } = stDrag; stDrag = null; if (moved) { setSymA(from, doc.symA); scheduleAutosave(); } };
  st.addEventListener('pointerup', stEnd); st.addEventListener('pointercancel', stEnd);


  const vh = [...document.querySelectorAll('.vpHandle')], kindN = () => doc && $('gallery').classList.contains('hidden') ? PERSP[gridOf().kind] || 0 : 0;
  overlayFns.push(() => {
    const n = kindN(), P = n ? vanishPoints(n, doc) : [];
    vh.forEach((el, i) => { const p = P[i] && viewM.transformPoint(new DOMPoint(P[i].x, P[i].y)), on = !!p && p.x > 0 && p.y > 0 && p.x + VL < innerWidth && p.y + VT < innerHeight; el.classList.toggle('hidden', !on); if (on) { el.style.left = (p.x + VL) + 'px'; el.style.top = (p.y + VT) + 'px'; } });
  });
  vh.forEach((el, i) => {
    let from = null, on = false, tap = 0; const cp = v => v ? JSON.parse(JSON.stringify(v)) : null;
    const done = () => { if (!on) return; on = false; const f = from, t = cp(doc.persp); if (JSON.stringify(f) === JSON.stringify(t)) return; history.push({ label: '소실점', undo: () => { doc.persp = f; }, redo: () => { doc.persp = t; } }); scheduleAutosave(); };
    el.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {                }
      from = cp(doc.persp); on = true; const now = performance.now();
      if (now - tap < 320) { const n = kindN(); if (doc.persp) { doc.persp = { ...doc.persp }; delete doc.persp[n]; } tap = 0; done(); requestRender(); } else tap = now;
    });
    el.addEventListener('pointermove', e => { if (!on) return; const n = kindN(), P = vanishPoints(n, doc), p = toDoc(e.clientX - VL, e.clientY - VT); P[i] = { x: p.x, y: p.y }; doc.persp = { ...(doc.persp || {}), [n]: P }; requestRender(); });
    el.addEventListener('pointerup', done); el.addEventListener('pointercancel', done);
  });





  const TAP_MOVE = 24, TAP_MS = 800;
  const downs = new Map();
  let synthAt = 0, synthEl = null;
  const tapTarget = t => {
    for (let el = t; el && el !== document.body; el = el.parentElement) {
      if (el.id === 'view' || el.id === 'symHandle' || el.id === 'symTurn' || el.classList.contains('vpHandle')) return null;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'OPTION') return null;
      if (tag === 'BUTTON' || tag === 'LABEL' || typeof el.onclick === 'function') return el.disabled ? null : el;
    }
    return null;
  };
  document.addEventListener('pointerdown', e => {
    // Brush navigation replaces the tapped node. A synthetic click would let the native tap reopen the next row.
    if (e.pointerType === 'mouse' || e.target.closest('.bi-sel-wrap, #toolrail, #optBrushSet, #brushNav, #atelierList, #liveShape')) return;
    const el = tapTarget(e.target);
    if (el) downs.set(e.pointerId, { el, x: e.clientX, y: e.clientY, t: performance.now() });
  }, true);
  document.addEventListener('pointercancel', e => downs.delete(e.pointerId), true);
  document.addEventListener('pointerup', e => {
    const d = downs.get(e.pointerId); downs.delete(e.pointerId);
    if (!d || e.pointerType === 'mouse') return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_MOVE || performance.now() - d.t > TAP_MS) return;
    const el = tapTarget(document.elementFromPoint(e.clientX, e.clientY));
    if (el !== d.el) return;
    synthAt = performance.now(); synthEl = el;
    el.click();
  }, true);
  document.addEventListener('click', e => {

    if (e.isTrusted && synthEl && performance.now() - synthAt < 700 && (e.target === synthEl || synthEl.contains(e.target))) { e.stopPropagation(); e.preventDefault(); }
  }, true);


  syncRail();
  const wait = () => { if (doc) { drawThumbs(); } else setTimeout(wait, 100); };
  wait();
})();


function syncPenLog() {
  $('optPenLog').checked = PenLog.on; $('penLogBox').classList.toggle('hidden', !PenLog.on && !PenLog.strokes.length);
  $('penLogText').textContent = PenLog.strokes.length ? PenLog.strokes.map((c, i) => PenLog.text(c, i + 1)).reverse().join('\n') : '아직 없음. 이 창을 닫고 그으면 기록됩니다.';
}
$('optPenLog').onchange = e => { PenLog.on = e.target.checked; if (!PenLog.on) PenLog.cur = null; syncPenLog(); };
$('btnActions').addEventListener('click', syncPenLog);
$('penLogClear').onclick = () => { PenLog.strokes = []; syncPenLog(); };
$('penLogCopy').onclick = async () => { try { await navigator.clipboard.writeText($('penLogText').textContent); toast('요약을 복사했습니다'); } catch { toast('복사하지 못했습니다'); } };
$('penLogShare').onclick = () => {
  if (!PenLog.strokes.length) return toast('기록이 없습니다');
  const meta = { app: APP_VERSION, ua: navigator.userAgent, dpr: DPR, view: [VW, VH], doc: doc && [doc.w, doc.h], atelierSens: settings.atelierSens, curve: settings.curve };
  return shareOrDownload(new Blob([PenLog.json(meta)], { type: 'text/plain' }), 'penlog.txt', '펜슬 신호 기록');
};


{
  const pct = v => Math.round(v * 100) + '%', sign = v => (v > 0 ? '+' : '') + v;
  const F = { bsSpacing: pct, bsGrainScale: pct, optCurve: v => v.toFixed(2), adHue: v => sign(v) + '°', adBlur: v => v + 'px', lyBrightness: sign, lyContrast: sign, lyAdj0: sign, lyAdj1: sign, lyAdj2: sign, adSat: sign, adLight: sign, adContrast: sign };
  for (const el of document.querySelectorAll('input[type=range]')) if (el.id !== 'wcDegrees' && !el.closest('label')?.querySelector('[id$="Val"], .rv')) rangeValue(el, F[el.id]);
}
