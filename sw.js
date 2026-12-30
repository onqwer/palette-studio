

const VERSION = 'palette-studio-v0.1.30';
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
let quiet = 0;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(path => new Request(path, {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('palette-studio-v') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const shell = SHELL.some(p => u.pathname.endsWith(p.replace('./', '/')) || u.pathname.endsWith('/' + p));
  const saved = async () => {
    const cache = await caches.open(VERSION);
    return cache.match(e.request, { ignoreSearch: !u.searchParams.has('v') });
  };
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => {
    quiet = 0;
    if (r.ok && shell) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); }
    return r;
  });
  const late = new Promise(res => { if (shell && !u.searchParams.has('v')) setTimeout(() => saved().then(r => { if (r) { quiet = Date.now() + 30000; res(r); } }), Date.now() < quiet ? 0 : WAIT); });

  e.respondWith(Promise.race([net, late]).catch(() => caches.open(VERSION).then(async c => (await c.match(e.request,{ignoreSearch:true})) || (e.request.mode === 'navigate' ? await c.match('index.html') : Response.error()))));
});
