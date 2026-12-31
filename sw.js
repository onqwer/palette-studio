

const VERSION = 'palette-studio-v0.1.36';
const SHELL = [
  'assets/studio/prev/phys-oil-filbert.png',
  'assets/studio/prev/phys-oil-flat.png',
  'assets/studio/prev/phys-oil-knife.png',
  'assets/studio/prev/phys-oil-round.png',
  'assets/studio/prev/phys-oil-scraper.png',
  'assets/studio/prev/phys-wc-flat.png',
  'assets/studio/prev/phys-wc-round.png',
  'assets/studio/prev/phys-wc-split.png',

  'assets/classic/oil/mat-iris-canvas-1.png',
  'assets/classic/oil/oil_blocky.png',
  'assets/classic/oil/oil_detail.png',
  'assets/classic/oil/oil_filbert.png',
  'assets/classic/oil/oil_flat.png',
  'assets/classic/oil/oil_glaze.png',
  'assets/classic/oil/oil_round.png',
  'assets/classic/oil/oil_slab.png',
  'assets/classic/paper/canvas_disp_fabric.png',
  'assets/classic/paper/canvas_fiber0.png',
  'assets/classic/paper/canvas_fiber1.png',
  'assets/classic/paper/canvas_fiber2.png',
  'assets/classic/paper/canvas_paper0.png',
  'assets/classic/paper/canvas_paper0_fiber012.png',
  'assets/classic/paper/canvas_paper1.png',
  'assets/classic/paper/canvas_paper1_fiber012.png',
  'assets/classic/paper/canvas_paper2.png',
  'assets/classic/paper/canvas_paper2_fiber012.png',
  'assets/classic/paper/canvas_paper3.png',
  'assets/classic/paper/fiber.png',
  'assets/classic/paper/mat-iris-canvas-1.png',
  'assets/classic/paper/mat_gem_1.png',
  'assets/classic/paper/mat_gem_2.png',
  'assets/classic/paper/mat_gem_3.png',
  'assets/classic/paper/mat_gem_4.png',
  'assets/classic/paper/mat_gem_5.png',
  'assets/classic/paper/mat_gem_seamless.png',
  'assets/classic/paper/watercolor_texture_264dpi_512x512.png',
  'assets/classic/prev/oil-chunky.png',
  'assets/classic/prev/oil-detail.png',
  'assets/classic/prev/oil-filbert.png',
  'assets/classic/prev/oil-flat.png',
  'assets/classic/prev/oil-glaze.png',
  'assets/classic/prev/oil-round.png',
  'assets/classic/prev/oil-short.png',
  'assets/classic/prev/rib-markerBrush.png',
  'assets/classic/prev/rib-markerChisel.png',
  'assets/classic/prev/rib-pen.png',
  'assets/classic/prev/rib-pencil.png',
  'assets/classic/prev/wc-basic.png',
  'assets/classic/prev/wc-flat.png',
  'assets/classic/prev/wc-round.png',
  'assets/classic/prev/wc-soft.png',
  'assets/classic/prev/wc-splatter.png',
  'assets/classic/sketch/marker_4.png',
  'assets/classic/sketch/pencil_s2-50_30b.png',
  'assets/classic/stamp/ROUND_DETAIL.png',
  'assets/classic/stamp/WASH_FLAT.png',
  'assets/classic/stamp/WASH_SOFT.png',
  'assets/classic/stamp/WET_SPLATTER.png',
  'assets/classic/stamp/bristles_1.png',
  'assets/classic/stamp/bristles_2.png',
  'assets/classic/stamp/bristles_3.png',
  'assets/classic/stamp/bristles_4.png',
  'assets/classic/stamp/bristles_5.png',
  'assets/classic/stamp/bristles_multi_1.png',
  'assets/classic/stamp/mat_03.png',
  'assets/classic/stamp/mat_20.png',
  'assets/classic/stamp/mat_stamp_1.png',
  'assets/classic/stamp/mat_stamp_2.png',
  'assets/classic/stamp/oil_blocky.png',
  'assets/classic/stamp/oil_detail.png',
  'assets/classic/stamp/oil_filbert.png',
  'assets/classic/stamp/oil_flat.png',
  'assets/classic/stamp/oil_glaze.png',
  'assets/classic/stamp/oil_round.png',
  'assets/classic/stamp/oil_slab.png',
  'assets/classic/stamp/pencilStamp.png',
  'assets/classic/stamp/test_bristles.png',
  'assets/classic/stamp/test_bristles_2.png',
  'assets/classic/stamp/test_bristles_3.png',
'./', 'index.html', 'photo.html', 'style.css', 'penlog.js', 'look.js', 'axissnap.js', 'brushlib.js', 'vector.js', 'vectrim.js', 'swatch.js', 'veclayer.js', 'gallery.js', 'jpgenc.js', 'app.js', 'glstroke.js', 'livebrush.js', 'brushpack.js', 'hair.js', 'hairview.js', 'spectral-gl.js', 'watercolor.js', 'mixer.js', 'blend.js', 'oil.js', 'ribbon.js', 'dynrange.js', 'gpuview.js', 'atelierlib.js', 'ui.js', 'pcurve.js', 'shapes.js', 'tools.js', 'outside.js', 'liquify.js', 'fonts.js', 'localfile.js', 'perspcap.js', 'aids.js', 'touchkey.js', 'artfile.js', 'procgen.js', 'brushio.js', 'palettes.js', 'brushctl.js', 'brushdial.js', 'brushicons.js', 'pentool.js',
  'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  ...['flat','round','filbert','detail','slab','blocky','glaze'].map(kind => 'assets/studio/oil/oil_' + kind + '.png'),
  ...['oil-flat','oil-round','oil-filbert','oil-detail','oil-glaze','oil-chunky','oil-short','wc-basic','wc-round','wc-flat','wc-soft','wc-splatter'].map(n => 'assets/studio/prev/' + n + '.png'),
  'assets/studio/sketch/marker_4.png', 'assets/studio/sketch/pencil_s2-50_30b.png', ...['pen','pencil','markerBrush','markerChisel'].map(n => 'assets/studio/prev/rib-' + n + '.png'), 'assets/studio/oil/mat-iris-canvas-1.png', ...['WASH_SOFT','WASH_FLAT','ROUND_DETAIL','WET_SPLATTER'].map(n => 'assets/studio/stamp/' + n + '.png'), 'assets/studio/paper/mat_gem_3.png',

  'assets/studio/library.json',
  ...['chevron_back','S_Raster_Brush_22_N','S_BrushWaterColor_22_N','S_Vector_Brush_22_N','S_Erase_22_N','S_Smudge_22_N','S_Move_22_N','S_FreeAndPolygonSelect_22_N','S_ColorFill_22_N','S_Shapes_22_N','S_Text_22_N','eyedropper','Tool_image_import','S_More_22_N'].map(n => 'assets/studio/icons/tools/' + n + '.svg'),
  ...['flower','banner','comic','flourish','circle','square','polygon3','polygon4','polygon5','polygon6','polygon7','polygon8'].map(n => 'assets/studio/shapes/shape.' + n + '.svg'),
  ...['canvas_paper0','canvas_paper1','canvas_paper2','canvas_paper3','canvas_paper0_fiber012','canvas_paper1_fiber012','canvas_paper2_fiber012','canvas_fiber0','canvas_fiber1','canvas_fiber2','fiber','canvas_disp_fabric','watercolor_texture_264dpi_512x512','mat-iris-canvas-1','mat_gem_seamless','mat_gem_1','mat_gem_2','mat_gem_4','mat_gem_5'].map(n => 'assets/studio/paper/' + n + '.png')];
const WAIT = 4000;
const PREFIX = 'palette-studio-v', OWN = VERSION.slice(PREFIX.length);
let quiet = 0;

// 설치는 모든 파일을 이 판의 ?v= 주소로 받는다. 브라우저 HTTP 캐시와 CDN의 옛 사본을 건너뛰고, 한 캐시에는 한 판의 파일만 담긴다.
const tag = path => path + '?v=' + OWN;
const older = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0; }
  return false;
};
// 판 이름의 캐시가 이미 있을 때만 연다(caches.open은 없는 캐시를 새로 만든다). 주소가 같으면 정확히 찾고, 다른 매개변수가 붙었을 때만 ?를 무시한다.
const kept = async (v, req) => {
  if (!(await caches.has(PREFIX + v))) return undefined;
  const c = await caches.open(PREFIX + v);
  return (await c.match(req)) || c.match(req, { ignoreSearch: true });
};
const own = req => caches.open(VERSION).then(c => c.match(req, { ignoreSearch: true }));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(path => new Request(tag(path), {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin) return;
  const shell = SHELL.some(p => u.pathname.endsWith(p.replace('./', '/')) || u.pathname.endsWith('/' + p));
  const v = u.searchParams.get('v'), page = req.mode === 'navigate';

  // ?v=가 붙은 파일은 그 판의 캐시에서 바로 준다. 망을 기다리지 않고, 다른 판의 캐시로 대신하지도 않는다.
  // 그 판의 캐시가 없을 때(새 index.html을 망에서 받은 직후)만 망으로 가고, 받은 것은 어느 캐시에도 넣지 않는다.
  if (shell && !page && v && /^[\d.]+$/.test(v)) {
    e.respondWith(kept(v, req).then(r => r || fetch(req, { cache: 'no-cache' })));
    return;
  }

  // 화면(index.html)과 ?v= 없는 파일: 망을 먼저 보고 4초 뒤에는 이 판의 캐시로 넘어간다. 망에서 받은 것은 캐시에 넣지 않는다.
  // 망의 index.html이 이 판보다 옛 판이면(CDN에 남은 사본) 이 판의 index.html을 준다. 옛 판의 파일은 더는 어디에도 없기 때문이다.
  // 서버가 404나 503을 주면 오류 화면 대신 이 판의 캐시를 준다. 캐시에도 없으면 받은 응답을 그대로 준다.
  const net = fetch(req, { cache: 'no-cache' }).then(async r => {
    if (shell && r.status >= 400) return (await own(req)) || r;
    quiet = 0;
    if (page && shell && r.ok) {
      const m = (await r.clone().text()).match(/\?v=([\d.]+)/);
      if (m && older(m[1], OWN)) return (await own(req)) || r;
    }
    return r;
  });
  const late = new Promise(res => { if (shell) setTimeout(() => own(req).then(r => { if (r) { quiet = Date.now() + 30000; res(r); } }), Date.now() < quiet ? 0 : WAIT); });

  e.respondWith(Promise.race([net, late]).catch(() => caches.open(VERSION).then(async c => (await c.match(req, {ignoreSearch:true})) || (page ? await c.match('index.html', {ignoreSearch:true}) : Response.error()))));
});
