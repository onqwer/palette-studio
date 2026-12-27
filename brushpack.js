'use strict';
const BrushPack = (() => {
  const digest = 'de3c21a6080d0b76b283fed1ecb248e14e64e681df69c0f44b63be4f0d90a23e';
  const key = path => new URL('./local-brushes/' + path, location.href).href;
  const cache = window.caches ? caches.open('local-brushes-' + digest).catch(() => null) : Promise.resolve(null);
  let active = false;
  const ready = cache.then(async store => {
    const result = store && await store.match(key('index'));
    if (!result) return null;
    const man = await result.json();
    active = true;
    return man;
  }).catch(() => null);
  async function install(file) {
    const store = await cache;
    if (!store) throw new Error('기기 저장소를 사용할 수 없어요');
    if (file.size !== 132632184) throw new Error('Classic 브러시 파일 크기가 다릅니다');
    const data = await file.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== digest)
      throw new Error('Classic 브러시 파일을 확인하세요');
    const zip = await ArtFile._test.unzip(data);
    const files = [];
    for (const path of zip.names) {
      const png = path.endsWith('.png');
      const type = png ? 'image/png' : 'application/octet-stream';
      await store.put(key(path), new Response(await zip.get(path), { headers: { 'Content-Type': type } }));
      if (/\.(abr|zip)$/.test(path)) {
        const id = 'fr:' + path.split('/').pop().replace(/\.(abr|zip)$/, '');
        files.push({ path, settings: { id } });
      }
    }
    files.sort((a,b) => Number(a.path.endsWith('.zip')) - Number(b.path.endsWith('.zip')) || (a.path < b.path ? -1 : 1));
    if (files.length !== 186) throw new Error('브러시 목록 오류');
    await store.put(key('index'), new Response(JSON.stringify({ classic: true, version: digest, files })));
  }
  async function bytes(path) {
    const r = await (await cache).match(key(path));
    if (!r) throw new Error('Classic 브러시 파일을 다시 가져오세요');
    return r.arrayBuffer();
  }
  async function read(url) {
    if (await ready) {
      const r = await (await cache).match(key(url.replace(/^assets\/studio\//, '')));
      if (r) return r;
    }
    return fetch(url);
  }
  async function image(img, url) {
    if (!await ready) { img.src = url; return; }
    try {
      const src = URL.createObjectURL(await (await read(url)).blob());
      const release = () => URL.revokeObjectURL(src);
      img.addEventListener('load', release, { once: true });
      img.addEventListener('error', release, { once: true });
      img.src = src;
    } catch { img.src = url; }
  }
  return { ready, install, read, bytes, image, get active() { return active; } };
})();
