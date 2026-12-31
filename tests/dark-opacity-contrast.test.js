const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const CSS = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8').replace(/\r/g, '');

const hex = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const lum = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (rgba, bg) => bg.map((c, i) => rgba[3] * rgba[i] + (1 - rgba[3]) * c);
const rule = sel => { const i = CSS.indexOf(sel + ' {'); assert.ok(i >= 0, sel); return CSS.slice(i, CSS.indexOf('}', i)); };
const checker = body => body.match(/repeating-conic-gradient\((#[0-9a-f]{3,6}) 0 25%, (#[0-9a-f]{3,6}) 0 50%\)/i).slice(1).map(hex);
const rgba = body => body.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/).slice(1).map(Number);
const darkText = hex(rule(':root.dark').match(/--text:\s*(#[0-9a-f]{3,6})/i)[1]);

test('어두운 테마 불투명도·흐름 칸: 값 글씨가 체커와 채움 위 모두에서 4.5:1 이상', () => {
  const cells = checker(rule(':root.dark #opacitySlider')), fill = rgba(rule(':root.dark #opacitySlider .fill'));
  for (const c of cells) {
    assert.ok(ratio(darkText, c) >= 4.5, `체커 ${c}: ${ratio(darkText, c).toFixed(2)}`);
    const f = over(fill, c);
    assert.ok(ratio(darkText, f) >= 4.5, `채움 ${f}: ${ratio(darkText, f).toFixed(2)}`);
    assert.ok(ratio(f, c) >= 1.4, `채움과 빈 칸 구분 ${ratio(f, c).toFixed(2)}`);
  }
});

test('예전 밝은 체커 위 흰 글씨는 실제로 안 읽혔다(QA B10 재확인), 밝은 테마 규칙은 그대로', () => {
  const light = checker(rule('#opacitySlider'));
  for (const c of light) assert.ok(ratio(darkText, c) < 1.5);
  assert.match(CSS, /#opacitySlider \{ background: repeating-conic-gradient\(#d8d8d8 0 25%, #f4f4f4 0 50%\) 0 0\/8px 8px; \}/);
  assert.match(CSS, /#opacitySlider \.fill \{ background: rgba\(60,60,60,\.55\); \}/);
});
