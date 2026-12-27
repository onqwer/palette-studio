

const VERSION = 'brushlab-v0.1.1';
const SHELL = ['./', 'index.html', 'style.css', 'penlog.js', 'look.js', 'axissnap.js', 'brushlib.js', 'vector.js', 'vectrim.js', 'swatch.js', 'veclayer.js', 'gallery.js', 'jpgenc.js', 'app.js', 'glstroke.js', 'livebrush.js', 'watercolor.js', 'mixer.js', 'blend.js', 'oil.js', 'ribbon.js', 'dynrange.js', 'gpuview.js', 'atelierlib.js', 'ui.js', 'pcurve.js', 'shapes.js', 'tools.js', 'outside.js', 'liquify.js', 'fonts.js', 'localfile.js', 'perspcap.js', 'aids.js', 'touchkey.js', 'artfile.js', 'procgen.js', 'brushio.js', 'palettes.js', 'brushctl.js', 'brushdial.js', 'brushicons.js', 'pentool.js',
  'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
];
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
