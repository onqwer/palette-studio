

const VERSION = 'palette-studio-v0.1.7';
const SHELL = ['./', 'index.html', 'style.css', 'penlog.js', 'look.js', 'axissnap.js', 'brushlib.js', 'vector.js', 'vectrim.js', 'swatch.js', 'veclayer.js', 'gallery.js', 'jpgenc.js', 'app.js', 'glstroke.js', 'livebrush.js', 'brushpack.js', 'watercolor.js', 'mixer.js', 'blend.js', 'oil.js', 'ribbon.js', 'dynrange.js', 'gpuview.js', 'atelierlib.js', 'ui.js', 'pcurve.js', 'shapes.js', 'tools.js', 'outside.js', 'liquify.js', 'fonts.js', 'localfile.js', 'perspcap.js', 'aids.js', 'touchkey.js', 'artfile.js', 'procgen.js', 'brushio.js', 'palettes.js', 'brushctl.js', 'brushdial.js', 'brushicons.js', 'pentool.js',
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
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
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
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => {
    quiet = 0;
    if (r.ok && shell) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); }
    return r;
  });
  const late = new Promise(res => { if (shell) setTimeout(() => saved().then(r => { if (r) { quiet = Date.now() + 30000; res(r); } }), Date.now() < quiet ? 0 : WAIT); });

  e.respondWith(Promise.race([net, late]).catch(() => saved().then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
