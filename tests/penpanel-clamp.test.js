const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'pentool.js'), 'utf8').replace(/\r/g, '');
const CSS = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8').replace(/\r/g, '');

// 회전·기울기 패널(w×h)과 사이드바 사각형만 흉내 내는 가짜 DOM에서 pentool.js를 돌린다.
const run = ({ W, H, pos, w = 82, h = 252, side, margin = ['48px', '8px'] }) => {
  const style = {}, panel = {
    style, classList: { toggle() {} }, querySelector: () => ({ addEventListener() {} }), addEventListener() {},
    getBoundingClientRect: () => { const x = parseFloat(style.left) || 0, y = parseFloat(style.top) || 0; return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }; },
  };
  const els = { penPanel: panel, sidebar: { getBoundingClientRect: () => side } };
  let ready = null; const listeners = {};
  const ctx = {
    settings: { penPanelPos: pos, penPanelFold: false, tiltFix: null }, saveSettings() {}, requestAnimationFrame() {},
    getComputedStyle: el => (el === panel ? { scrollMarginTop: margin[0], scrollMarginBottom: margin[1] } : {}),
    document: { getElementById: id => els[id] || null, addEventListener: (t, f) => { if (t === 'DOMContentLoaded') ready = f; } },
  };
  ctx.window = { get innerWidth() { return W; }, get innerHeight() { return H; }, addEventListener: (t, f) => { listeners[t] = f; } };
  vm.createContext(ctx); vm.runInContext(SRC, ctx); ready();
  return { panel, resize: (w2, h2) => { W = w2; H = h2; listeners.resize(); } };
};
// 오른쪽 도구 막대일 때 992×744 화면의 사이드바(오른쪽 64 px 안쪽, 높이는 짧아진 상태)
const SIDE_R = { left: 876, right: 928, top: 64, bottom: 447, width: 52, height: 383 };

test('QA B9 순서: 저장 위치 y=638 → 992×744에서 패널 아래가 화면 바닥에서 8 px 떨어진다', () => {
  const { panel } = run({ W: 992, H: 744, pos: { x: 622, y: 638 }, side: SIDE_R });
  const top = parseFloat(panel.style.top);
  assert.equal(top, 744 - 8 - 252);
  assert.ok(top + 252 <= 744 - 8);
});

test('창이 줄어들 때(resize) 다시 맞춘다', () => {
  const t = run({ W: 1426, H: 992, pos: { x: 622, y: 638 }, side: SIDE_R });
  assert.equal(parseFloat(t.panel.style.top), 638);
  t.resize(992, 744);
  assert.equal(parseFloat(t.panel.style.top), 484);
});

test('홈 표시줄 안전 영역(20 px)만큼 더 올린다', () => {
  const { panel } = run({ W: 992, H: 744, pos: { x: 622, y: 638 }, side: SIDE_R, margin: ['48px', '28px'] });
  assert.equal(parseFloat(panel.style.top), 744 - 28 - 252);
});

test('위로는 상단 막대(44 px + 4 px)를 덮지 않는다', () => {
  const { panel } = run({ W: 992, H: 744, pos: { x: 400, y: 5 }, side: SIDE_R });
  assert.equal(parseFloat(panel.style.top), 48);
});

test('scroll-margin을 못 읽는 브라우저는 예전 동작(0 ~ innerHeight)', () => {
  const { panel } = run({ W: 992, H: 744, pos: { x: 622, y: 638 }, side: SIDE_R, margin: ['', ''] });
  assert.equal(parseFloat(panel.style.top), 744 - 252);
});

test('사이드바와 겹치면 사이드바 아래로, 아래 여백 안에서만 옮긴다', () => {
  const { panel } = run({ W: 992, H: 744, pos: { x: 860, y: 100 }, side: SIDE_R });
  // 447 + 8 + 252 = 707 ≤ 736 → 사이드바 아래
  assert.equal(parseFloat(panel.style.top), 455);
  const t2 = run({ W: 992, H: 720, pos: { x: 860, y: 100 }, side: SIDE_R });
  // 707 ≤ 712 → 아직 사이드바 아래
  assert.equal(parseFloat(t2.panel.style.top), 455);
  const t3 = run({ W: 992, H: 700, pos: { x: 860, y: 100 }, side: SIDE_R });
  assert.equal(parseFloat(t3.panel.style.top), 100);
  assert.equal(parseFloat(t3.panel.style.left), 876 - 8 - 82);
});

test('CSS가 위아래 여백을 scroll-margin으로 준다', () => {
  assert.match(CSS, /#penPanel \{ scroll-margin: calc\(var\(--hdr\) \+ var\(--safe-t\) \+ 4px\) 0 calc\(8px \+ env\(safe-area-inset-bottom, 0px\)\) 0; \}/);
});
