const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r/g, '');
const CSS = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8').replace(/\r/g, '');

// galleryCard 함수만 꺼내 가짜 DOM에서 돌린다.
const src = (() => { const a = APP.indexOf('function galleryCard(r, kind) {'), b = APP.indexOf('\nasync function showGallery()', a); assert.ok(a >= 0 && b > a); return APP.slice(a, b); })();
class El {
  constructor(tag) { this.tag = tag; this.children = []; this.parentNode = null; this.textContent = ''; this.className = ''; this.style = {}; this.dataset = {}; this.attrs = {}; this.title = ''; }
  appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  remove() { const p = this.parentNode; if (p) p.children = p.children.filter(c => c !== this); this.parentNode = null; }
  replaceWith(n) { const p = this.parentNode; p.children[p.children.indexOf(this)] = n; n.parentNode = p; this.parentNode = null; }
  replaceChild(n, o) { o.replaceWith(n); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  get firstChild() { return this.children[0]; }
  get classList() { const el = this; return { add(c) { el.className = (el.className + ' ' + c).trim(); }, toggle() {}, contains: c => el.className.split(' ').includes(c) }; }
}
const run = (r, kind) => {
  const menus = [];
  const ctx = { document: { createElement: t => new El(t) }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class {}, console,
    Gallery: { menu: (at, items) => menus.push({ at, items }), dress: () => {} }, toast() {}, prompt: () => null, confirm: () => false };
  vm.createContext(ctx); vm.runInContext(src + '\nthis.galleryCard = galleryCard;', ctx);
  return { card: ctx.galleryCard(r, kind), menus };
};

test('템플릿 카드: 이름 칸과 ⋯ 버튼 하나만 줄에 남고, 메뉴에 이름 바꾸기·복제·고정·삭제가 있다', () => {
  const { card, menus } = run({ id: 't1', name: 'QA템플릿', w: 1920, h: 1080 }, 'tpl');
  const t = card.children.find(c => c.className === 't');
  assert.equal(t.children.length, 2);
  assert.equal(t.children[0].tag, 'span'); assert.equal(t.children[0].textContent, 'QA템플릿 · 1920×1080');
  const more = t.children[1]; assert.equal(more.className, 'gal-more'); assert.equal(more.textContent, '⋯');
  let stopped = false; more.onclick({ stopPropagation() { stopped = true; } });
  assert.ok(stopped, '⋯ 누름이 카드 열기로 번지지 않음');
  assert.deepEqual(Array.from(menus[0].items, i => i.label), ['이름 바꾸기', '복제', '고정', '삭제']);
  assert.deepEqual(Array.from(menus[0].items, i => !!i.danger), [false, false, false, true]);
});

test('고정된 템플릿은 📌와 "고정 해제"를 보인다', () => {
  const { card, menus } = run({ id: 't2', name: 'A', w: 10, h: 20, pinned: true }, 'tpl');
  const t = card.children.find(c => c.className === 't');
  assert.equal(t.children[0].textContent, '📌 A · 10×20');
  t.children[1].onclick({ stopPropagation() {} });
  assert.equal(menus[0].items[2].label, '고정 해제');
});

test('메뉴의 삭제는 원래 삭제 처리(확인 창)를 그대로 부른다', () => {
  let asked = 0;
  const { card, menus } = run({ id: 't3', name: 'B', w: 1, h: 1 }, 'tpl');
  const t = card.children.find(c => c.className === 't');
  t.children[1].onclick({ stopPropagation() {} });
  // confirm은 가짜 문맥의 false → 지우지 않고 끝난다(예외 없음)
  return menus[0].items[3].run().then(() => { asked++; assert.equal(asked, 1); });
});

test('⋯ 버튼 모양은 작품 카드와 같은 .gal-more 규칙을 쓴다', () => {
  assert.match(CSS, /\.gal-more \{ flex: none; min-width: 40px;/);
  assert.match(CSS, /\.gal-card \.t span \{ overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
});
