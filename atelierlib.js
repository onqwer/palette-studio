'use strict';

const AtelierLib = (() => {

  const CATS = [['FX', 'FX'], ['RAKES', '갈퀴'], ['BASIC', '기본'], ['MIXER_BRUSHES', '혼합 브러시'], ['MULTICOLOR', '다색'], ['DRY_MEDIA', '드라이 미디어'], ['LETTERING', '레터링'],
    ['MARKER', '마커'], ['COMICS', '코믹'], ['ATELIER_CHARCOALS', '목탄'], ['JAPAN', '붓펜 (일본)'], ['SKETCHING', '스케칭'], ['INK', '잉크'], ['ERASERS', '지우개'], ['PAINTING', '페인팅']];

  const MULTI = new Map([['GOLDEN_CORD', '골든 코드'], ['SQUIGGLE', '구불구불한 선'], ['TREE_BARK', '나무 껍질'], ['MAPLE_LEAF', '단풍잎'], ['ROUND_CHAIN', '라운드 체인'], ['RAINBOW_ROW', '레인보우 로우'], ['RAINBOW_SEURAT', '레인보우 쇠라'], ['RAINBOW_STRING', '레인보우 스트링'],
    ['RAINBOW_TWIST', '레인보우 트위스트'], ['STAR_SCATTER', '별무리'], ['SHIMMER_CORD', '쉬머 코드'], ['SPIKED', '스파이크'], ['IVY', '아이비'], ['LEAFY_VINE', '잎이 무성한 덩굴'], ['CHEESY', '치즈'], ['TUBULAR', '튜브']]);

  const inTool = (tool, cat) => tool === 'eraser' ? cat === 'ERASERS' : cat !== 'ERASERS' && !(tool === 'smudge' && ['MULTICOLOR', 'MARKER', 'SKETCHING'].includes(cat));
  const isBrush = f => !!f.settings;
  const CAT_NAME = Object.fromEntries(CATS);

  const PC_NAME = {
    'COMICS.CROSS_HATCH': '그물눈', 'COMICS.HALFTONE_4_BIG': '하프톤 4 빅', 'COMICS.HALFTONE_LINE_LEFT': '하프톤 라인 왼쪽', 'COMICS.HALFTONE_LINE_RIGHT': '하프톤 라인 오른쪽', 'COMICS.NEWSPRINT_INKER': '신문 잉커', 'COMICS.SHARP_INKER': '샤프 잉커',
    'DRY_MEDIA.CONTE_CRAYON': 'Conte 크레용', 'DRY_MEDIA.GRAPHITE': '그라파이트', 'DRY_MEDIA.GRAPHITE_STICK': '그라파이트 스틱', 'DRY_MEDIA.HARD_PASTEL': '하드 파스텔', 'DRY_MEDIA.PASTEL_SQUARE': '파스텔 정사각형', 'DRY_MEDIA.ROUGH_PENCIL': '러프 펜슬', 'DRY_MEDIA.SCRATCHY_PENCIL': '스크래치 펜슬', 'DRY_MEDIA.SOFT_CHALK': '부드러운 분필', 'DRY_MEDIA.SOFT_PASTEL': '소프트 파스텔',
    'ERASERS.GRITTY_SQUARE': '거친 정사각형', 'ERASERS.RECTANGLE_OPACITY': '사각형 불투명도', 'ERASERS.SPONGE_ERASER': '스폰지',
    'FX.CLOUDS_SCATTERED': '흩뿌려진 구름', 'FX.CLOUDS_SOFT': '부드러운 구름', 'FX.DUSTY': '더스티', 'FX.FOLIAGE_1': '나뭇잎 1', 'FX.FOLIAGE_2': '나뭇잎 2', 'FX.INK_SPAT': '잉크 뿌리기', 'FX.INK_SPREAD': '잉크 스프레드', 'FX.LEAFY_LINE_1': '잎이 무성한 선 1', 'FX.LEAFY_LINE_2': '잎이 무성한 선 2', 'FX.NOISE_CONTROL': '노이즈 제어', 'FX.SMOKE_BILLOW': '피어오르는 연기', 'FX.SMOKE_WISPY': '희미한 연기', 'FX.SPATTER_1': '뿌리기 1', 'FX.SPATTER_2': '뿌리기 2', 'FX.SPATTER_MIXED': '혼합된 뿌리기', 'FX.SPATTER_SPARSE': '성긴 뿌리기', 'FX.SPONGE': '스폰지', 'FX.STARSCAPE': '스타스케이프',
    'INK.BELGIAN_COMICS': '벨기에 코믹', 'INK.BRUSH_PEN_GRITTY': '거친 브러시 펜', 'INK.CLASSIC_COMICS_NIB': '클래식 코믹 펜촉', 'INK.FOUNTAIN_PEN': '만년필', 'INK.GRUNGY_INKER': '지저분한 잉커', 'INK.NATURAL_INKER': '자연스러운 잉커', 'INK.SUMI': '수묵화', 'INK.THICK_TO_THIN': '두꺼움과 얇음',
    'LETTERING.COMICS_LETTERER': '코믹 레터러', 'LETTERING.FIXED_VARIABLE': '고정된 변수', 'LETTERING.LETTER_RAKE': '레터 레이크', 'LETTERING.POINT_PEN_2': '포인트 펜 2', 'LETTERING.SMALL_CHISEL': '작은 끌',
    'MIXER_BRUSHES.BIG_CHUNKY_MIXER': '빅 청키 믹서', 'MIXER_BRUSHES.BLOCKY_MIXER': '블로키 믹서', 'MIXER_BRUSHES.BRUSHY_MIXER': '브러시 믹서', 'MIXER_BRUSHES.FLAT_BRUSH_MIXER': '플랫 브러시 믹서', 'MIXER_BRUSHES.MONET_MIXER': 'Monet 믹서', 'MIXER_BRUSHES.PASTEL_SQUARE_MIXER': '파스텔 스퀘어 믹서', 'MIXER_BRUSHES.RAKE_MIXER': '레이크 믹서', 'MIXER_BRUSHES.SANDY_MIXER': '샌디 믹서', 'MIXER_BRUSHES.SQUARE_MIXER': '스퀘어 믹서',
    'PAINTING.BRISTLE_SCRAPE': '단단한 긁힌 자국', 'PAINTING.CANVAS_BRUSH_FLAT': '캔버스 브러시 플랫', 'PAINTING.CANVAS_DETAIL': '캔버스 세부 정보', 'PAINTING.CEZANNE_1': 'Cezanne 1', 'PAINTING.CEZANNE_2': 'Cezanne 2', 'PAINTING.COLOR_FILL': '색상 채우기', 'PAINTING.DABBY': '다비', 'PAINTING.FLAT_DRY': '플랫 드라이', 'PAINTING.IMPRESSIONIST': '인상주의', 'PAINTING.MESSY_SQUARE': '지저분한 광장', 'PAINTING.OLD_BRISTLES': '오래된 강모', 'PAINTING.SCRATCHY_BRISTLES': '스크래치 강모', 'PAINTING.WET_BRISTLE': '젖은 강모',
    'RAKES.BIG_RAKE': '빅 레이크', 'RAKES.RAKE_GAPS': '레이크 갭', 'RAKES.RAKE_GRIT': '레이크 그릿', 'RAKES.RAKE_PRESSURE': '레이크 압력', 'RAKES.RAKE_SHORT': '레이크 쇼트', 'RAKES.RAKE_TEXTURED': '레이크 텍스처', 'RAKES.RAKE_TILT': '레이크 틸트',
    'SKETCHING.COAL_PENCIL': '목탄 연필', 'SKETCHING.FINE_GRAIN': '미세 입자', 'SKETCHING.GRAPHITE_FLOW': '그라파이트 플로우', 'SKETCHING.GRAPHITE_SOFT': '그라파이트 소프트', 'SKETCHING.GRAPHITE_SOFT_2': '그라파이트 소프트 2', 'SKETCHING.NEW_VINE': '새로운 덩굴', 'SKETCHING.PENCIL_SOFT_CANVAS': '연필 소프트 캔버스', 'SKETCHING.TOOTHY_PENCIL': '미세이빨 연필',
  };

  const W = { HARD: '선명한', SOFT: '부드러운', ROUND: '원', OPACITY: '불투명도', SIZE: '크기', FLOW: '플로우', VARIABLE: '변수', PENCIL: '연필',
    INK: '잉크', INKS: '잉크', INKER: '잉커', CHARCOAL: '목탄', COAL: '숯', PASTEL: '파스텔', CHALK: '초크', CRAYON: '크레용', GRAPHITE: '흑연',
    CONTE: '콩테', STICK: '스틱', BRUSH: '브러시', BRUSHY: '붓질', PEN: '펜', NIB: '펜촉', FOUNTAIN: '만년필', MARKER: '마커', ROLLER: '롤러',
    OIL: '유화', ACRYLIC: '아크릴', WET: '젖은', DRY: '마른', FLAT: '평붓', FILL: '채우기', DETAIL: '디테일', DETAILER: '디테일러',
    MIXER: '믹서', MIXED: '혼합', BLOCK: '블록', BLOCKY: '블록', CHUNK: '덩어리', CHUNKY: '청키', BIG: '큰', SMALL: '작은', THICK: '굵은',
    THIN: '가는', FINE: '고운', LINE: '선', LINES: '선', SHARP: '날카로운', SQUARE: '사각', RECTANGLE: '직사각형', CIRCLE: '원', POINT: '점',
    TOOTHY: '거친 결', SMOOTHY: '스무디', CANVAS: '캔버스', NEW: '새', VINE: '바인', VINTAGE: '빈티지', CLASSIC: '클래식', NATURAL: '내추럴',
    NOISE: '노이즈', NOISY: '노이즈', GRAIN: '그레인', GRIT: '그릿', GRITTY: '거친', GRUNGY: '그런지', ROUGH: '러프', MESSY: '지저분한',
    SCRATCHY: '긁힌', DUSTY: '먼지', SANDY: '모래', SMOKE: '연기', CLOUD: '구름', CLOUDS: '구름', BILLOW: '뭉게', WISPY: '가닥',
    FOLIAGE: '잎사귀', LEAFY: '잎', SPATTER: '튀기기', SPAT: '튀김', SCATTER: '흩뿌리기', SCATTERED: '흩어진', SPARSE: '성긴', SPONGE: '스펀지',
    SPREAD: '번짐', STAIN: '얼룩', STAINS: '얼룩', BLOTTY: '얼룩진', DABBY: '톡톡', HATCH: '해칭', CROSS: '교차', HALFTONE: '하프톤',
    NEWSPRINT: '신문 인쇄', COMICS: '만화', LETTER: '레터', LETTERER: '레터러', MECHANICAL: '샤프', ERASER: '지우개', RUBBER: '고무',
    RAKE: '갈퀴', BRISTLE: '붓털', BRISTLES: '붓털', SCRAPE: '긁기', KRACKLE: '크래클', STARSCAPE: '별밤', TEXTURED: '질감',
    IMPRESSIONIST: '인상파', MONET: '모네', SEURAT: '쇠라', CEZANNE: '세잔', BELGIAN: '벨기에', BLAIR: '블레어', BLAKE: '블레이크',
    RUFFIN: '러핀', GOGO: '고고', SUMI: '스미', MENSO: '멘소', SAKUYO: '사쿠요', SAYUKO: '사유코', SUYUKO: '스유코', JAPAN: '일본',
    TILT: '틸트', PRESSURE: '압력', CONTROL: '조절', ACTION: '액션', FIXED: '고정', BROKEN: '끊긴', GAPS: '틈', SHORT: '짧은', LEFT: '왼쪽',
    RIGHT: '오른쪽', DARK: '어두운', OLD: '오래된', COLOR: '색', TO: '→', VARIANT: '변형', CHISEL: '치즐', SOFTY: '소프티', S: 'S' };
  const koName = key => {
    const parts = key.split('_');
    if (parts[0] === 'J' && parts.length > 1) return 'J ' + parts.slice(1).map(w => W[w] || cap(w)).join(' ');
    return parts.map(w => W[w] || cap(w)).join(' ').replace(/\s+/g, ' ').trim();
  };
  const cap = w => /^\d+$/.test(w) ? w : (w.length <= 2 ? w : w[0] + w.slice(1).toLowerCase());

  const LOADED_MAX = 12;
  let ready = false, installing = false, version = '';
  const loaded = [];
  const thumbs = new Map();

  const yieldNow = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
  async function fdb(mode, fn) { return idbS('atelier', mode, fn); }

  async function fetchRetry(url, read, opt) {
    let err;
    for (let i = 0; i < 4; i++) {
      if (i) await new Promise(r => setTimeout(r, 400 * 2 ** (i - 1)));
      try { const r = await fetch(url, opt); if (r.status === 404) return null; if (!r.ok) throw new Error('응답 ' + r.status); return await read(r); }
      catch (e) { err = e; }
    }
    throw err;
  }
  const manifest = async () => (await BrushPack.ready) || fetchRetry('assets/studio/library.json', r => r.json(), { cache: 'no-cache' });

  let status = null;
  function setStatus(text, fail = false) {
    const kind = s => s ? (s.fail ? 2 : 1) : 0, was = kind(status);
    status = text ? { text, fail } : null;
    const el = document.getElementById('atelierStatus');
    if (kind(status) === was && el) el.textContent = text; else if (typeof buildBrushList === 'function') buildBrushList();
  }

  function register(meta) {

    const b = { ...meta, name: meta.name.replace(/^스튜디오 /, ''), atelier: true, _loaded: false };
    applyBrushValues(keepOrig(b));
    const o = brushOverrides[b.id] || {}; if ('tipFit' in o) b.tipFit = o.tipFit; if ('tipGeometry' in o) b.tipGeometry = o.tipGeometry; if ('tipName' in o) b.tipName = o.tipName; if ('texName' in o) b.texName = o.texName;
    if (meta.thumb) thumbs.set(b.id, URL.createObjectURL(meta.thumb));
    delete b.thumb;
    BRUSHES.push(b);
    return b;
  }

  function registerRibbons() {
    if (typeof Ribbon === 'undefined') return;
    for (const [rib, s] of Object.entries(Ribbon.SPECS)) register({ id: 'fr:RIBBON.' + rib, rib, name: s.name, category: Ribbon.isMarker(rib) ? 'MARKER' : 'SKETCHING', size: s.size, flow: s.flow, stream: .5, smoothing: 50, spacing: .05, hard: 1, jitter: 0, pSize: 0, pOpac: 0, grain: 0, tilt: 0, src: 'Atelier' });
  }

  async function init() {
    if (ready || installing) return;
    setStatus('기본 브러시 불러오는 중…');
    let man;
    try { man = await manifest(); }
    catch (e) { console.error('기본 브러시 목록', e); setStatus('기본 브러시를 불러오지 못했어요. 눌러서 다시 시도', true); toast('기본 브러시를 불러오지 못했어요'); return; }
    if (!man) return setStatus(null);
    version = `${man.version}|${(man.files || []).filter(isBrush).length}|n38`;
    const idx = await fdb('readonly', st => st.get('__index')).catch(() => null);
    if (idx && idx.version === version && idx.items.length === man.files.filter(isBrush).length) {
      for (const m of idx.items) register(m); registerRibbons(); replaceRetired();
      ready = true; if (typeof finishBrushReset === 'function') finishBrushReset(); if (typeof syncSliders === 'function') syncSliders();
      setStatus(null);
      await ensureTools();
      if (typeof buildBrushList === 'function') buildBrushList();
      return;
    }

    if (idx && idx.items && idx.items.length && !await reachable(man)) {
      for (const m of idx.items) register(m); registerRibbons(); replaceRetired(); ready = true;
      if (typeof finishBrushReset === 'function') finishBrushReset(); if (typeof syncSliders === 'function') syncSliders();
      setStatus(null); await ensureTools(); if (typeof buildBrushList === 'function') buildBrushList(); return;
    }
    install(man);
  }
  async function reachable(man) {
    try { return !!(await manifest()); } catch { return false; }
  }

  function studioBrush(entry, seed) {
    const b = {...entry.settings, src:'Studio'};
    const has = k => entry.flags.includes(k);
    const label = b.id.split('.')[1];
    b.name = MULTI.get(label) || PC_NAME[b.id.slice(3)] || koName(label);
    let state = 9233 + seed * 4729;
    const rand = () => ((state = Math.imul(1664525,state) + 1013904223 >>> 0) / 4294967296);
    function pattern(kind) {
      const n = 160, a = new Uint8Array(n*n), phase = rand()*6.28;
      const dry = /CHARCOAL|SKETCH|DRY_MEDIA/.test(b.category);
      const rake = /RAKES|BRISTLE|COMB/.test(b.id);
      const flat = /FLAT|SQUARE|BLOCK|CHISEL/.test(label);
      for (let i=0; i<a.length; ++i) {
        const x=(i%n+.5)/n*2-1, y=((i/n|0)+.5)/n*2-1;
        const r=flat ? Math.hypot(x*x,y*y) : Math.hypot(x,y);
        const theta=Math.atan2(y,x);
        const fiber=Math.sin(x*(20+seed%37)+phase+Math.sin(y*5)*.3);
        const edge=.92+.045*Math.sin(theta*(seed%9+3)+phase)+.03*rand();
        let value=Math.min(1,Math.max(0,(edge-r)/Math.max(.025,1-(b.hard??.8))));
        if(kind==='grain') value=.23+.48*rand()+.12*fiber+.12*Math.sin(y*67+phase);
        else if(kind==='dual') value*=.25+.75*rand();
        else if(rake) value*=Math.pow(Math.abs(fiber),5);
        else if(dry) value*=Math.pow(rand(),.9);
        else if(b.category==='FX') value*=Math.pow(.5+.5*Math.cos((4+seed%8)*theta+phase+r*5),2);
        else value*=.83+.11*fiber+.06*rand();
        a[i]=Math.round(value*255);
      }
      return {w:n,h:n,a};
    }
    if(has('shapeMask')) {
      const tip=pattern('tip');
      b.shape=BrushIO.maskRecordToCanvas(tip);
      if(has('tipRawMask')) b.tipRawMask=tip;
    }
    if(has('grainTexMask')) b.grainTex=BrushIO.maskRecordToCanvas(pattern('grain'));
    if(has('dualShapeMask')) {
      const dual=pattern('dual');
      b.dualShape=BrushIO.maskRecordToCanvas(dual);
      if(has('dualRawMask')) b.dualRawMask=dual;
    }
    if(b.multi) {
      const c=mk(128,128), ctx=c.getContext('2d');
      for(let j=0;j<128;j++){
        ctx.fillStyle='hsl('+((seed*47+j*(1+seed%4))%360)+' 76% 57%)';
        ctx.fillRect(j,0,1,128);
      }
      b.reservoirMask={w:128,h:128,px:ctx.getImageData(0,0,128,128).data};
    }
    return b;
  }

  async function install(man) {
    if (installing) return; installing = true;
    const files = man.files.filter(isBrush);
    const aux = {};
    const items = [];
    const t0 = performance.now();
    try {
      if (man.classic) {
        const data = JSON.parse(new TextDecoder().decode(await BrushPack.bytes('brushes/meta/auxiliaryData.json')));
        for (const x of data.parameters || []) aux[x.guid] = x;
      }
      for (let i = 0; i < files.length; i++) {
        const p = files[i].path || files[i].settings.id;
        if (i % 5 === 0) { const s = `기본 브러시 준비 중… ${i}/${files.length}`; setStatus(s); if (typeof progress === 'function') progress(s, true); }
        try {
          let b;
          if (man.classic) {
            const key = files[i].settings.id.slice(3), multi = p.endsWith('.zip');
            const [cat, name] = key.split('.');
            const buf = await BrushPack.bytes(p); if (!buf) throw new Error('파일 없음');
            const notes = [], list = multi ? [await BrushIO._test.multiColorRead(buf, { name: key + '.zip', atelier: true }, notes)] : BrushIO._test.abrRead(buf, { name: key + '.abr', atelier: true }, notes);
            if (!list.length) throw new Error('브러시 파일 오류');
            b = list[0];
            Object.assign(b, { id: 'fr:' + key, name: multi ? MULTI.get(name) || koName(name) : PC_NAME[key] || koName(name), category: cat, atelier: true, custom: false, src: 'Atelier', order: multi ? files.length + [...MULTI.keys()].indexOf(name) : i });
            const ax = aux[key];
            if (ax?.angleResponseType != null) b.angleResponseType = ax.angleResponseType;
            if (ax && ax.smudgeSpacing != null) b.smudgeSpacing = ax.smudgeSpacing;
            if (ax && ax.sizeResponseType && b.szTilt3) { b.sizePT = true; b.sizeResp = ax.sizeResponseType; }
          } else b = studioBrush(files[i], i);
          let thumb = b.preview; delete b.preview;
          if (!thumb) { const c = mk(260, 80); drawBrushPreview(c, b); thumb = await new Promise(r => c.toBlob(r, 'image/png')); }
          const rec = await BrushIO.toRecord(b); rec.id = b.id;
          await fdb('readwrite', st => st.put(rec));
          const meta = {}; for (const [k, v] of Object.entries(rec)) if (k !== 'abrOptions' && !k.endsWith('Mask')) meta[k] = v;
          meta.thumb = thumb; items.push(meta);
        } catch (e) { if (man.classic) throw e; console.warn('기본 브러시 건너뜀', p, e); }
        await yieldNow();
      }
      if (!items.length) throw new Error('받은 브러시가 없어요');
      items.sort((a, b) => a.order - b.order);
      await fdb('readwrite', st => st.put({ id: '__index', version, items }));
      for (const m of items) register(m); registerRibbons(); replaceRetired();
      ready = true; if (typeof finishBrushReset === 'function') finishBrushReset(); if (typeof syncSliders === 'function') syncSliders();
      if (typeof progress === 'function') progress(null);
      toast(`기본 브러시 ${items.length}개를 준비했어요 (${Math.round((performance.now() - t0) / 1000)}초)`);
      setStatus(null);
      await ensureTools();
      if (typeof buildBrushList === 'function') buildBrushList();
    } catch (e) {
      console.error(e); if (typeof progress === 'function') progress(null);
      if (!ready) setStatus('기본 브러시를 준비하지 못했어요. 눌러서 다시 시도', true);
      const msg = '기본 브러시 준비 실패: ' + (e && e.message || e); toast(msg);
      if (typeof window.__showErr === 'function') window.__showErr(msg);
    } finally { installing = false; }
  }

  async function ensure(b) {
    if (!b || !b.atelier || b._loaded) return b;
    if (b._loading) return b._loading;
    b._loading = (async () => {
      const rec = await fdb('readonly', st => st.get(b.id));
      if (rec) {
        const full = await BrushIO.fromRecord(rec);
        for (const k of ['shape', 'grainTex', 'origShape', 'origGrain', 'dualShape', 'tipRawMask', 'dualRawMask', 'reservoirMask']) if (full[k]) b[k] = full[k];
        b._tipWH = b._tipWH || [b.tipW, b.tipH];
        b._file = { shape: full.shape || null, grainTex: full.grainTex || null, tipRawMask: full.tipRawMask || null, tipW: b._tipWH[0], tipH: b._tipWH[1] };
        applyAtelierLook(b);
      }
      if (!rec && b.rib) { BrushShelf.restore(b); if (b.tipGeometry) await BrushShelf.nativeTip(b); }
      b._loaded = true; b._loading = null;
      loaded.push(b);

      const inUse = new Set(Object.values(settings.tools).map(t => t.brushId));
      while (loaded.length > LOADED_MAX) {
        const i = loaded.findIndex(x => !inUse.has(x.id)); if (i < 0) break;
        const x = loaded.splice(i, 1)[0];
        for (const k of ['shape', 'grainTex', 'origShape', 'origGrain', 'dualShape', '_file', 'reservoirMask']) delete x[k];
        x._loaded = false;
      }
      if (typeof tipCache !== 'undefined') tipCache.clear();
      if (typeof grainCache !== 'undefined') grainCache.clear();
      return b;
    })();
    return b._loading;
  }
  async function ensureTools() { for (const t of Object.values(settings.tools)) { const b = BRUSHES.find(x => x.id === t.brushId); if (b) await ensure(b); } }

  return {
    init, ensure, ensureTools, koName, inTool, CATS, CAT_NAME,
    thumbOf: id => thumbs.get(id),
    get ready() { return ready; }, get installing() { return installing; }, get status() { return status; },
    async reinstall() { const man = await manifest().catch(() => null); if (!man) return toast('브러시 자산이 없어요'); for (const u of thumbs.values()) URL.revokeObjectURL(u); thumbs.clear(); for (let i = BRUSHES.length - 1; i >= 0; i--) if (BRUSHES[i].atelier && !BRUSHES[i].custom) BRUSHES.splice(i, 1); ready = false; await fdb('readwrite', st => st.clear()); install(man); },
  };
})();
