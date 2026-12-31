const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const SW = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const HTML = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const OWN = SW.match(/'palette-studio-v([\d.]+)'/)[1];
const BASE = 'https://ps.test/app/';
const at = (v, s) => s.split('?v=' + OWN).join('?v=' + v);

// 가짜 시계: 서비스 워커의 setTimeout과 Date.now, 가짜 망의 지연이 모두 이 시계를 쓴다.
const clock = () => {
  let now = 0, jobs = [];
  return {
    now: () => now,
    later: (fn, ms) => { jobs.push({ t: now + Math.max(0, ms || 0), fn }); },
    async run(ms) {
      const end = now + ms;
      for (;;) {
        for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
        jobs.sort((a, b) => a.t - b.t);
        const j = jobs[0];
        if (!j || j.t > end) break;
        jobs.shift(); now = j.t; j.fn();
      }
      now = end;
      for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
    }
  };
};

class Res {
  constructor(body, init = {}) { this.body = String(body); this.status = init.status ?? 200; this.ok = this.status >= 200 && this.status < 300; this.version = init.version; }
  clone() { return new Res(this.body, this); }
  async text() { return this.body; }
  static error() { return new Res('', { status: 0 }); }
}
class Req {
  constructor(u, init = {}) {
    const from = typeof u === 'object' ? u : null;
    this.url = new URL(from ? from.url : u, BASE).href;
    this.method = init.method || from?.method || 'GET';
    this.mode = init.mode || from?.mode || 'cors';
    this.cache = init.cache || from?.cache || 'default';
  }
}
const strip = u => { const x = new URL(u); x.search = ''; return x.href; };
class Store {
  constructor(net) { this.net = net; this.rows = []; }
  async match(r, o = {}) {
    const url = typeof r === 'string' ? new URL(r, BASE).href : r.url;
    const hit = this.rows.find(e => o.ignoreSearch ? strip(e.url) === strip(url) : e.url === url);
    return hit && hit.res.clone();
  }
  async put(r, res) { const url = typeof r === 'string' ? new URL(r, BASE).href : r.url; this.rows = this.rows.filter(e => e.url !== url); this.rows.push({ url, res }); }
  async addAll(list) {
    const got = await Promise.all(list.map(r => this.net.fetch(r)));
    if (got.some(r => !r.ok)) throw new TypeError('addAll');
    got.forEach((res, i) => { const url = list[i].url; this.rows = this.rows.filter(e => e.url !== url); this.rows.push({ url, res }); });
  }
}
// 한 기기의 저장소와 그 기기에서 본 망. 서버는 GitHub Pages처럼 ?v=를 무시하고 지금 올라간 판을 준다.
const device = () => {
  const c = clock(), stores = new Map();
  const net = {
    version: OWN, delay: 50, offline: false, stale: null, log: [],
    file(p) {
      const v = p === 'index.html' && net.stale ? net.stale : net.version;
      if (p === 'index.html') return new Res(at(v, HTML), { version: v });
      return new Res(p + '@' + v, { version: v });
    },
    fetch(r) {
      const req = typeof r === 'string' ? new Req(r) : r, u = new URL(req.url);
      net.log.push('/' + u.pathname.slice(5) + u.search);
      return new Promise((ok, no) => c.later(() => {
        if (net.offline) return no(new TypeError('offline'));
        if (net.error) return ok(new Res('server error', { status: net.error }));
        let p = decodeURIComponent(u.pathname.slice('/app/'.length)) || 'index.html';
        ok(net.file(p));
      }, net.delay));
    }
  };
  const caches = {
    async open(n) { if (!stores.has(n)) stores.set(n, new Store(net)); return stores.get(n); },
    async has(n) { return stores.has(n); },
    async keys() { return [...stores.keys()]; },
    async delete(n) { return stores.delete(n); },
    async match(r, o = {}) { for (const [n, s] of stores) { if (o.cacheName && o.cacheName !== n) continue; const m = await s.match(r, o); if (m) return m; } }
  };
  return { c, net, caches, stores };
};
// 서비스 워커 하나를 띄운다. src를 바꾸면 다른 판의 sw.js가 된다.
const worker = (d, v = OWN, src = SW) => {
  const on = {};
  const self = { addEventListener: (t, f) => { on[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(src.split("'palette-studio-v" + OWN + "'").join("'palette-studio-v" + v + "'"), {
    self, caches: d.caches, fetch: (r, init) => d.net.fetch(new Req(r, init)), Request: Req, Response: Res, URL,
    location: new URL(BASE), setTimeout: d.c.later, Date: { now: d.c.now }, console
  });
  const life = async (type) => { let p; on[type]({ waitUntil: x => { p = x; p.catch(() => {}); } }); await d.c.run(1000); return p; };
  return {
    install: () => life('install'), activate: () => life('activate'),
    fetch(url, mode = 'no-cors') {
      let p = null; const req = new Req(url, { mode });
      on.fetch({ request: req, respondWith: x => { p = Promise.resolve(x); } });
      return p || d.net.fetch(req);
    }
  };
};
// 화면 한 번 열기: index.html을 받고 그 안의 스크립트·CSS를 모두 받는다. 각 응답의 판과 도착 시각을 적는다.
const load = async (d, sw, url = BASE, ms = 30000) => {
  const out = [], t0 = d.c.now(); let subs = [];
  const note = (name, p) => p.then(r => { out.push({ name, at: d.c.now() - t0, ok: r.ok, body: r.body }); return r; }, () => { out.push({ name, at: d.c.now() - t0, ok: false, body: '' }); return null; });
  const done = note('index.html', sw.fetch(url, 'navigate')).then(r => {
    subs = r && r.ok ? [...r.body.matchAll(/(?:src|href)="([^"#]+\.(?:js|css)(?:\?v=[\d.]+)?)"/g)].map(m => m[1]) : [];
    return Promise.all(subs.map(s => note(s, sw.fetch(new URL(s, BASE).href))));
  });
  await d.c.run(ms); await done;
  const ver = r => r.name === 'index.html' ? (r.body.match(/\?v=([\d.]+)/) || [])[1] : r.body.split('@')[1];
  const versions = [...new Set(out.filter(r => r.ok).map(ver))];
  return { out, subs, versions, failed: out.filter(r => !r.ok).length, last: Math.max(...out.map(r => r.at)) };
};
const ready = async (d, v = OWN) => { const sw = worker(d, v); await sw.install(); await sw.activate(); return sw; };

test('index.html의 스크립트는 모두 이 판의 ?v=를 달고 오프라인 목록에 있다', () => {
  const shell = vm.runInNewContext(SW + '\nSHELL', { self: { addEventListener() {} } });
  const scripts = [...HTML.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.equal(scripts.length, 44);
  for (const s of scripts) {
    const [file, q] = s.split('?');
    assert.equal(q, 'v=' + OWN, s);
    assert.ok(shell.includes(file), file);
  }
  assert.match(HTML.match(/\?v=[\d.]+/)[0], new RegExp('\\?v=' + OWN.replace(/\./g, '\\.')));
});

test('설치는 모든 파일을 이 판의 ?v= 주소로 새로 받고, 하나라도 실패하면 캐시를 채우지 않는다', async () => {
  const d = device(); const sw = worker(d);
  await assert.doesNotReject(sw.install());
  const rows = d.stores.get('palette-studio-v' + OWN).rows;
  assert.ok(rows.length > 200);
  assert.ok(rows.every(e => new URL(e.url).searchParams.get('v') === OWN));
  const bad = device(); const real = bad.net.file;
  bad.net.file = p => p === 'oil.js' ? new Res('', { status: 404 }) : real(p);
  await assert.rejects(worker(bad).install());
  assert.equal((bad.stores.get('palette-studio-v' + OWN) || { rows: [] }).rows.length, 0);
});

test('느린 망(10초): 4초 뒤 캐시의 index.html과 같은 판의 파일로 화면이 열린다', async () => {
  const d = device(); const sw = await ready(d);
  d.net.delay = 10000;
  const r = await load(d, sw);
  assert.equal(r.failed, 0);
  assert.equal(r.subs.length, 45);
  assert.ok(r.last <= 4000, 'last ' + r.last);
  assert.deepEqual(r.versions, [OWN]);
  // update.html이 여는 index.html?v= 주소도 4초 뒤 캐시로 넘어간다.
  const again = await load(d, sw, BASE + 'index.html?v=' + OWN);
  assert.equal(again.failed, 0);
  assert.ok(again.out[0].at <= 4000);
});

test('오프라인: index.html과 ?v= 파일 모두 캐시에서 한 판으로 열린다', async () => {
  const d = device(); const sw = await ready(d);
  d.net.offline = true;
  for (const url of [BASE, BASE + 'index.html', BASE + 'index.html?v=' + OWN]) {
    const r = await load(d, sw, url);
    assert.equal(r.failed, 0, url);
    assert.deepEqual(r.versions, [OWN], url);
  }
});

test('보통 망: ?v= 파일은 캐시에서 바로 나가고 망에는 index.html만 묻는다', async () => {
  const d = device(); const sw = await ready(d);
  d.net.log.length = 0;
  const r = await load(d, sw);
  assert.deepEqual(r.versions, [OWN]);
  assert.deepEqual(d.net.log, ['/']);
});

test('판 교체 직후: 새 index.html을 받으면 새 판 파일만 받고, 옛 캐시는 새 판으로 오염되지 않는다', async () => {
  const d = device(); const sw = await ready(d);
  d.net.version = '9.9.9';
  const online = await load(d, sw);
  assert.equal(online.failed, 0);
  assert.deepEqual(online.versions, ['9.9.9']);
  assert.ok(d.stores.get('palette-studio-v' + OWN).rows.every(e => e.res.version === OWN));
  d.net.offline = true;
  const off = await load(d, sw);
  assert.equal(off.failed, 0);
  assert.deepEqual(off.versions, [OWN]);
});

test('판 교체 직후 느린 망: 옛 index.html이 캐시에서 나오면 파일도 모두 옛 판이다', async () => {
  const d = device(); const sw = await ready(d);
  d.net.version = '9.9.9'; d.net.delay = 10000;
  const r = await load(d, sw);
  assert.equal(r.failed, 0);
  assert.deepEqual(r.versions, [OWN]);
});

test('판 교체 중 새 워커 설치가 끝났으면 옛 워커도 새 index.html의 파일을 새 캐시에서 준다', async () => {
  const d = device(); const old = await ready(d);
  d.net.version = '9.9.9';
  await worker(d, '9.9.9').install();
  d.net.log.length = 0;
  const r = await load(d, old);
  assert.deepEqual(r.versions, ['9.9.9']);
  assert.deepEqual(d.net.log, ['/']);
});

test('새 판이 활성화되면 섞인 옛 캐시를 지우고, CDN에 남은 옛 index.html 대신 새 판을 연다', async () => {
  const d = device();
  // 옛 워커가 남긴 섞인 캐시: 옛 판 이름 아래 새 판 내용이 일부 들어 있다.
  const mixed = await d.caches.open('palette-studio-v0.0.1');
  await mixed.put(BASE + 'look.js', new Res('look.js@' + OWN, { version: OWN }));
  await mixed.put(BASE + 'app.js', new Res('app.js@0.0.1', { version: '0.0.1' }));
  const sw = await ready(d);
  assert.deepEqual(await d.caches.keys(), ['palette-studio-v' + OWN]);
  d.net.stale = '0.0.1';
  const r = await load(d, sw);
  assert.equal(r.failed, 0);
  assert.deepEqual(r.versions, [OWN]);
});

test('설치가 안 된 판의 ?v= 파일은 다른 판의 캐시로 대신하지 않는다', async () => {
  const d = device(); const sw = await ready(d);
  d.net.offline = true;
  const p = sw.fetch(BASE + 'hair.js?v=9.9.9').then(x => x, () => null);
  await d.c.run(100);
  assert.equal(await p, null);
});

test('서버가 404나 503을 줘도 캐시의 앱이 열리고, 캐시가 없으면 받은 응답을 그대로 준다', async () => {
  for (const status of [404, 503]) {
    const d = device(); const sw = await ready(d);
    d.net.error = status;
    for (const url of [BASE, BASE + 'index.html', BASE + 'index.html?v=' + OWN]) {
      const r = await load(d, sw, url);
      assert.equal(r.failed, 0, status + ' ' + url); assert.deepEqual(r.versions, [OWN], status + ' ' + url);
    }
    const bare = device(); bare.net.error = status;
    const p = worker(bare).fetch(BASE, 'navigate'); await bare.c.run(9000);
    assert.equal((await p).status, status);
  }
});
