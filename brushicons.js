

'use strict';

var BrushIcons = (() => {

  const THUMB_PX   = 80;
  const ITEM_MIN_W = 96;

  const TIP_LABEL = {
    round: '둥근 끝', chalk: '분필', charcoal: '목탄', bristle: '붓털',
    spatter: '스패터', stipple: '점묘', sponge: '스펀지',
    rake: '갈퀴', leaf: '잎', grass: '풀', star: '반짝이',
    orig: '브러시 기본', png: 'PNG 가져오기'
  };
  const TEX_LABEL = {
    none: '없음', paper: '종이', noise: '노이즈',
    canvas: '캔버스 천', dots: '점 (하프톤)',
    orig: '브러시 기본', png: 'PNG 가져오기'
  };

  let _brush = null;
  const _cache = new Map();

  function _injectStyles() {
    if (document.getElementById('bi-styles')) return;
    const s = document.createElement('style');
    s.id = 'bi-styles';
    s.textContent = `
/* BrushIcons UI — 스타일 변수는 style.css :root에서 상속 */
.bi-orig-label { display: none !important; }
.bi-row {
  display: flex; align-items: flex-start; gap: 6px;
  margin: 2px 0 6px;
}
.bi-row-title {
  flex: none; width: 2.4em; padding-top: 12px;
  font-size: 13px; color: var(--muted, #6e6e6e); text-align: right;
}
.bi-sel-wrap { flex: 1; min-width: 0; }
.bi-sel-btn {
  display: flex; align-items: center; gap: 8px;
  padding: 6px 10px; min-height: 44px; min-width: 0; width: 100%;
  border: 1px solid var(--line, #dcdcdc); border-radius: 6px;
  background: var(--panel, #f9f8f8); text-align: left; cursor: pointer;
  font-family: inherit; font-size: 14px; color: var(--text, #2c2c2c);
}
.bi-sel-btn:hover { background: var(--panel2, #f3f1f1); }
.bi-sel-btn.bi-open { border-color: var(--accent, #2e74d4); }
.bi-sel-thumb {
  width: 40px; height: 40px;
  border-radius: 4px; flex: none; display: block;
  background: #fff; image-rendering: crisp-edges;
}
.bi-sel-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bi-arrow {
  font-size: 10px; color: var(--muted, #6e6e6e);
  transition: transform .15s; flex: none;
}
.bi-sel-btn.bi-open .bi-arrow { transform: rotate(180deg); }
.bi-dialog {
  position:fixed; inset:0; margin:auto; padding:0; border:1px solid var(--line);
  width:min(94vw,1120px); height:min(90vh,960px); height:min(90dvh,960px);
  max-width:96vw; max-height:94vh; border-radius:18px; overflow:hidden;
  background:var(--panel); color:var(--text); box-shadow:0 18px 70px #0004;
}
.bi-dialog[open] {display:flex; flex-direction:column}
.bi-dialog::backdrop {background:#10162482}
.bi-head,.bi-filter {display:flex; gap:8px; align-items:center; padding:10px 16px; flex:none}
.bi-head {justify-content:space-between; font-size:18px; padding-bottom:0}
.bi-head button,.bi-filter button {min-height:44px; min-width:44px; padding:0 14px; border-radius:9px; font-size:14px}
.bi-filter {flex-wrap:wrap; border-bottom:1px solid var(--line)}
.bi-filter button[aria-pressed=true] {background:var(--accent); color:white}
.bi-filter input {flex:1 1 180px; min-width:0; height:44px; padding:0 12px; color:inherit; background:var(--panel2); border:1px solid var(--line); border-radius:9px; font-size:16px; user-select:text; -webkit-user-select:text}
.bi-dialog .bi-item[hidden],.bi-library[hidden],.bi-grid[hidden] {display:none}
.bi-library {display:contents}
.bi-grid {
  display:grid; flex:1; min-height:0; align-content:start;
  grid-template-columns:repeat(auto-fill,minmax(${ITEM_MIN_W}px,1fr));
  gap:8px; padding:14px; overflow-y:auto; touch-action:pan-y; overscroll-behavior:contain;
  background:var(--panel2); -webkit-overflow-scrolling:touch;
}
.bi-dialog .bi-item {width:100%; min-height:128px; background:var(--panel); padding:6px 2px; font-size:13px}
.bi-dialog .bi-item-label {max-width:100%; overflow-wrap:anywhere; word-break:normal}
.bi-dialog .bi-item-thumb {image-rendering:auto}
.bi-grid small {grid-column:1/-1; color:var(--muted); padding:5px}
.bi-item {
  display: flex; flex-direction: column;
  align-items: center; justify-content: flex-start;
  gap: 4px; min-height: 80px; padding: 6px 4px 4px; min-width: 0;
  border: 2px solid transparent; border-radius: 6px;
  font-size: 11px; cursor: pointer;
  background: transparent; font-family: inherit;
  color: var(--text, #2c2c2c);
}
.bi-item:hover { background: var(--accent-soft, rgba(46,116,212,.12)); }
.bi-item.bi-active {
  border-color: var(--accent, #2e74d4);
  background: var(--accent-soft, rgba(46,116,212,.12));
}
.bi-item-thumb {
  width: ${THUMB_PX}px; height: ${THUMB_PX}px;
  border-radius: 4px; flex: none; display: block;
  background: #fff; image-rendering: crisp-edges;
}
.bi-item-label {
  text-align: center; word-break: keep-all; line-height: 1.2;
  max-width: ${ITEM_MIN_W - 4}px; overflow: hidden;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
    `.trim();
    document.head.appendChild(s);
  }

  function _tmpCanvas(px) {
    const c = document.createElement('canvas');
    c.width = c.height = px;
    return c;
  }

  function _tipDataUrl(srcCanvas) {
    const out = _tmpCanvas(THUMB_PX);
    const ctx = out.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, THUMB_PX, THUMB_PX);

    const mask = _tmpCanvas(THUMB_PX);
    const mx   = mask.getContext('2d');
    mx.fillStyle = '#000000';
    mx.fillRect(0, 0, THUMB_PX, THUMB_PX);
    mx.globalCompositeOperation = 'destination-in';
    mx.drawImage(srcCanvas, 0, 0, THUMB_PX, THUMB_PX);
    ctx.drawImage(mask, 0, 0);
    return out.toDataURL();
  }

  function _tipThumb(value, origCanvas) {

    if (value.startsWith('saved:')) return _tipThumb('orig', BrushShelf.canvas(value));
    if (value !== 'orig' && _cache.has('tip-' + value)) return _cache.get('tip-' + value);

    let url = null;
    if (value === 'orig') {

      if (origCanvas) url = _tipDataUrl(origCanvas);
    } else if (value === 'png') {

      const c = _tmpCanvas(THUMB_PX); const ctx = c.getContext('2d');
      ctx.fillStyle = '#f0f0f0'; ctx.fillRect(0, 0, THUMB_PX, THUMB_PX);
      ctx.fillStyle = '#888'; ctx.font = Math.round(THUMB_PX * 0.4) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('↑', THUMB_PX / 2, THUMB_PX / 2);
      url = c.toDataURL();
    } else if (typeof ProcGen !== 'undefined') {
      try {
        const seed = value === 'round' ? 1 : 7;
        const src  = ProcGen.tip(value, seed);
        if (src) url = _tipDataUrl(src);
      } catch (_) {                                    }
    }

    if (url && value !== 'orig') _cache.set('tip-' + value, url);
    return url;
  }

  function _drawTexture(ctx, src) {
    const k = Math.min(src.width, src.height, 128);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, THUMB_PX, THUMB_PX);
    ctx.drawImage(src, 0, 0, k, k, 0, 0, THUMB_PX, THUMB_PX);
    const im = ctx.getImageData(0, 0, THUMB_PX, THUMB_PX), d = im.data, v = [];
    for (let n = 0; n < d.length; n += 4) v.push((d[n] + d[n + 1] + d[n + 2]) / 3);
    const o = [...v].sort((a, b) => a - b), lo = o[Math.floor(o.length * 0.03)], hi = o[Math.floor(o.length * 0.97)], w = Math.max(hi - lo, 1);
    v.forEach((q, n) => { d[n * 4] = d[n * 4 + 1] = d[n * 4 + 2] = 40 + 215 * Math.min(1, Math.max(0, (q - lo) / w)); d[n * 4 + 3] = 255; });
    ctx.putImageData(im, 0, 0);
  }

  function _texThumb(value, origCanvas) {
    if (value.startsWith('saved:')) return _texThumb('orig', BrushShelf.canvas(value));
    if (value !== 'orig' && _cache.has('tex-' + value)) return _cache.get('tex-' + value);

    let url = null;
    const c = _tmpCanvas(THUMB_PX); const ctx = c.getContext('2d');

    if (value === 'none') {

      ctx.fillStyle = '#f0f0f0'; ctx.fillRect(0, 0, THUMB_PX, THUMB_PX);
      ctx.strokeStyle = '#bbb'; ctx.lineWidth = 2;
      const m = 10;
      ctx.beginPath(); ctx.moveTo(m, m); ctx.lineTo(THUMB_PX - m, THUMB_PX - m); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(THUMB_PX - m, m); ctx.lineTo(m, THUMB_PX - m); ctx.stroke();
      url = c.toDataURL();
    } else if (value === 'orig') {
      if (origCanvas) {
        _drawTexture(ctx, origCanvas);
        url = c.toDataURL();
      }
    } else if (value === 'png') {
      ctx.fillStyle = '#f0f0f0'; ctx.fillRect(0, 0, THUMB_PX, THUMB_PX);
      ctx.fillStyle = '#888'; ctx.font = Math.round(THUMB_PX * 0.4) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('↑', THUMB_PX / 2, THUMB_PX / 2);
      url = c.toDataURL();
    } else if (typeof ProcGen !== 'undefined') {
      try {
        const src = ProcGen.pattern(value, 5);
        if (src) {
          _drawTexture(ctx, src);
          url = c.toDataURL();
        }
      } catch (_) {}
    }

    if (url && value !== 'orig') _cache.set('tex-' + value, url);
    return url;
  }

  function _makeItem(value, label, getThumb) {
    const btn = document.createElement('button');
    btn.className = 'bi-item';
    btn.dataset.value = value;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', 'false');
    btn.setAttribute('aria-label', label);

    const thumb = document.createElement('canvas');
    thumb.className = 'bi-item-thumb';
    thumb.width = thumb.height = THUMB_PX;
    thumb.setAttribute('aria-hidden', 'true');
    btn.appendChild(thumb);

    const lbl = document.createElement('span');
    lbl.className = 'bi-item-label';
    lbl.textContent = label;
    btn.appendChild(lbl);

    function _applyThumb() {
      const url = getThumb();
      if (!url) return;
      const img = new Image();
      img.onload = () => {
        const ctx = thumb.getContext('2d');
        if (ctx) { ctx.clearRect(0, 0, THUMB_PX, THUMB_PX); ctx.drawImage(img, 0, 0, THUMB_PX, THUMB_PX); }
      };
      img.src = url;
    }

    if (typeof IntersectionObserver !== 'undefined') {
      const obs = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) { obs.disconnect(); _applyThumb(); }
      }, { rootMargin: '50px' });
      obs.observe(btn);
    } else {
      _applyThumb();
    }

    return btn;
  }

  const previews = new Map();
  async function showLibrary(grid, kind, sel) {
    if (!sel.chooseMaterial || !(sel.vectorBrush || _brush) || grid.querySelector('.bi-library')) return;
    const tip = kind === 'tip', choose = sel.chooseMaterial, target = sel.vectorBrush || _brush;
    const list = document.createElement('div');
    list.className = 'bi-library';
    const search = grid.closest('dialog').querySelector('input');
    const status = document.createElement('small');
    status.setAttribute('aria-live','polite');
    list.append(status);
    grid.append(list);
    grid.scrollTop = 0;
    status.textContent = '앱 브러시 불러오는 중…';

    for (const src of BRUSHES.slice()) {
      if (!list.isConnected || choose !== sel.chooseMaterial) return;
      if (src.vec || src === target) continue;
      const key = kind + src.id, fixed = src.atelier && !src.custom && !src.rib;
      let url = fixed && previews.get(key);
      if (url === undefined || !fixed) {
        try {
          const canvas = await BrushShelf.librarySource(src,kind);
          if (!list.isConnected) return;
          url = canvas ? (tip ? _tipThumb : _texThumb)('orig', canvas) : null;
          if (fixed) previews.set(key, url);
        } catch { continue; }
      }
      if (!url) continue;
      const item = _makeItem('lib:' + brushName(src), brushName(src), () => url);
      item.title = brushName(src);
      item.hidden = !brushName(src).toLowerCase().includes(search.value.trim().toLowerCase());
      item.onclick = async e => {
        e.stopPropagation();
        if (list.inert) return;
        list.inert = true;
        grid.closest('dialog').close();
        try { await choose(src); }
        catch (err) { console.warn(err); toast('브러시 모양 또는 질감을 적용하지 못했어요'); }
        finally { list.inert = false; }
      };
      list.appendChild(item);
    }
    list.dataset.ready='true';
    grid.filterItems(false);
  }
  function _updateGrid(sel, kind) {
    const wrap = document.getElementById((sel.vectorBrush ? 'bi-vector-' : 'bi-wrap-') + kind);
    if (!wrap) return;
    const grid = wrap.querySelector('.bi-grid');
    if (!grid) return;

    const origCanvas = sel.vectorBrush ? null : (kind === 'tip' ? _brush?.shape : _brush?.grainTex);
    const labelMap   = kind === 'tip' ? TIP_LABEL : TEX_LABEL;
    const thumbFn    = kind === 'tip' ? _tipThumb  : _texThumb;
    const currentVal = sel.value;

    grid.innerHTML = '';

    for (const opt of sel.options) {
      const val   = opt.value;

      const label = (labelMap[val] || opt.textContent).replace(' (생성)', '').replace('…', '').trim();

      const capturedOrig = !sel.vectorBrush && _brush?._file ? (kind === 'tip' ? _brush._file.shape : _brush._file.grainTex) : origCanvas;
      const item = _makeItem(val, label, () => thumbFn(val, capturedOrig));
      item.onclick = function (e) {
        e.stopPropagation();
        grid.closest('dialog').close();
        sel.value = val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      };
      grid.appendChild(item);
    }

    if (grid.closest('dialog').open) { showLibrary(grid, kind, sel); grid.filterItems(); }
    _updateSelection(sel, kind);
  }

  function _updateSelection(sel, kind) {
    const wrap = document.getElementById((sel.vectorBrush ? 'bi-vector-' : 'bi-wrap-') + kind);
    if (!wrap) return;
    const grid     = wrap.querySelector('.bi-grid');
    const selThumb = wrap.querySelector('.bi-sel-thumb');
    const selLabel = wrap.querySelector('.bi-sel-label');
    if (!grid || !selThumb || !selLabel) return;

    const currentVal = sel.value;
    const labelMap   = kind === 'tip' ? TIP_LABEL : TEX_LABEL;
    const thumbFn    = kind === 'tip' ? _tipThumb  : _texThumb;
    const origCanvas = sel.vectorBrush ? null : (kind === 'tip' ? _brush?.shape : _brush?.grainTex);

    for (const item of grid.querySelectorAll('.bi-item')) {
      const isActive = item.dataset.value === currentVal;
      item.classList.toggle('bi-active', isActive);
      item.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }

    const rawLabel = (sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].textContent : currentVal) || currentVal;
    const displayLabel = (labelMap[currentVal] || rawLabel).replace(' (생성)', '').replace('…', '').trim();
    selLabel.textContent = displayLabel;

    const url = thumbFn(currentVal, origCanvas);
    if (url) {
      const img = new Image();
      img.onload = () => {
        const ctx = selThumb.getContext('2d');
        if (ctx) { ctx.clearRect(0, 0, THUMB_PX, THUMB_PX); ctx.drawImage(img, 0, 0, THUMB_PX, THUMB_PX); }
      };
      img.src = url;
    } else {

      const ctx = selThumb.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, THUMB_PX, THUMB_PX);
    }
  }

  function _buildPicker(sel, kind, title) {

    if (document.getElementById((sel.vectorBrush ? 'bi-vector-' : 'bi-wrap-') + kind)) { _updateGrid(sel, kind); return; }

    const parentLabel = sel.closest('label') || sel.parentElement;
    if (parentLabel && parentLabel.tagName === 'LABEL') parentLabel.classList.add('bi-orig-label');

    const row = document.createElement('div');
    row.className = 'bi-row';

    const titleEl = document.createElement('span');
    titleEl.className = 'bi-row-title';
    titleEl.textContent = title;
    titleEl.setAttribute('aria-hidden', 'true');
    row.appendChild(titleEl);

    const wrap = document.createElement('div');
    wrap.className = 'bi-sel-wrap';
    wrap.id = (sel.vectorBrush ? 'bi-vector-' : 'bi-wrap-') + kind;

    const selBtn = document.createElement('button');
    selBtn.className = 'bi-sel-btn';
    selBtn.setAttribute('aria-expanded', 'false');

    selBtn.setAttribute('aria-label', title + ' 선택');

    const selThumb = document.createElement('canvas');
    selThumb.className = 'bi-sel-thumb';
    selThumb.width = selThumb.height = THUMB_PX;
    selThumb.setAttribute('aria-hidden', 'true');
    selBtn.appendChild(selThumb);

    const selLabel = document.createElement('span');
    selLabel.className = 'bi-sel-label';
    selBtn.appendChild(selLabel);

    const arrow = document.createElement('span');
    arrow.className = 'bi-arrow';
    arrow.textContent = '▾';
    arrow.setAttribute('aria-hidden', 'true');
    selBtn.appendChild(arrow);

    const grid = document.createElement('div');
    grid.className = 'bi-grid';
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-label', title + ' 목록');
    const dialog=document.createElement('dialog');
    dialog.className='bi-dialog';
    dialog.setAttribute('aria-label',title+' 선택');
    dialog.innerHTML='<div class="bi-head"><strong></strong><button type="button" autofocus>닫기</button></div>'+
      '<div class="bi-filter"><button type="button">앱 브러시</button><button type="button">기본 · 저장 · PNG</button><input type="search" placeholder="이름 검색" aria-label="이름 검색"></div>';
    dialog.querySelector('strong').textContent='브러시 '+title+' 선택';
    const [library,other]=dialog.querySelectorAll('.bi-filter button');
    const search=dialog.querySelector('input');
    if (sel.vectorBrush) other.textContent='기본 · 저장';
    let browse=true;
    grid.filterItems=(reset=true)=>{
      const q=search.value.trim().toLowerCase(), list=grid.querySelector('.bi-library');
      library.setAttribute('aria-pressed',String(browse));
      other.setAttribute('aria-pressed',String(!browse));
      if (list) list.hidden=!browse;
      let count=0;
      for (const item of grid.querySelectorAll('.bi-item')) {
        item.hidden=(item.parentElement===list)!==browse || !item.textContent.toLowerCase().includes(q);
        if (!item.hidden) count++;
      }
      if (list?.dataset.ready) list.querySelector('small').textContent=count ? '앱 브러시 · '+count : '검색 결과가 없습니다';
      let empty=grid.querySelector('.bi-empty');
      if (!empty) { empty=document.createElement('small'); empty.className='bi-empty'; empty.textContent='검색 결과가 없습니다'; grid.append(empty); }
      empty.hidden=browse || count>0;
      if (reset) grid.scrollTop=0;
    };
    function switchTab(next) { browse=next; search.value=''; grid.filterItems(); }
    library.onclick=()=>switchTab(true);
    other.onclick=()=>switchTab(false);
    search.oninput=()=>grid.filterItems();
    dialog.querySelector('.bi-head button').onclick=()=>dialog.close();
    dialog.onclick=e=>{if(e.target===dialog) dialog.close();};
    dialog.onkeydown=e=>e.stopPropagation();
    dialog.onclose=()=>{selBtn.setAttribute('aria-expanded','false');selBtn.classList.remove('bi-open');};
    selBtn.setAttribute('aria-haspopup','dialog');
    selBtn.onclick=()=>{
      dialog.showModal();
      showLibrary(grid,kind,sel);
      switchTab(!!grid.querySelector('.bi-library'));
      selBtn.setAttribute('aria-expanded','true');
      selBtn.classList.add('bi-open');
    };
    dialog.append(grid);
    wrap.append(selBtn,dialog);
    row.appendChild(wrap);

    const ref = parentLabel || sel;
    ref.insertAdjacentElement('afterend', row);

    _updateGrid(sel, kind);
  }

  function sync(b) {
    _brush = b;
    const tipSel = document.getElementById('bsTip');
    const texSel = document.getElementById('bsTex');
    if (tipSel) _updateGrid(tipSel, 'tip');
    if (texSel) _updateGrid(texSel, 'tex');
  }

  function init() {
    _injectStyles();

    const tipSel = document.getElementById('bsTip');
    const texSel = document.getElementById('bsTex');
    if (!tipSel || !texSel) return;

    _buildPicker(tipSel, 'tip', '모양');
    _buildPicker(texSel, 'tex', '질감');


    const mo = new MutationObserver(mutations => {
      let tipChanged = false, texChanged = false;
      for (const m of mutations) {
        if (m.target === tipSel) tipChanged = true;
        if (m.target === texSel) texChanged = true;
      }
      if (tipChanged) _updateGrid(tipSel, 'tip');
      if (texChanged) _updateGrid(texSel, 'tex');
    });
    mo.observe(tipSel, { childList: true });
    mo.observe(texSel, { childList: true });
  }

  return { sync, init, buildPicker: _buildPicker };
})();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', BrushIcons.init);
} else {
  BrushIcons.init();
}
