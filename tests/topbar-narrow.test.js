const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const CSS = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8').replace(/\r/g, '');

// @media (max-width: Npx) { ... } 블록을 괄호 짝을 세어 꺼낸다.
const medias = () => {
  const out = [], re = /@media\s*\(\s*max-width\s*:\s*([\d.]+)px\s*\)\s*\{/g; let m;
  while ((m = re.exec(CSS))) {
    let i = re.lastIndex, d = 1; for (; i < CSS.length && d; i++) d += CSS[i] === '{' ? 1 : CSS[i] === '}' ? -1 : 0;
    out.push({ max: parseFloat(m[1]), body: CSS.slice(re.lastIndex, i - 1) });
  }
  return out;
};
const TOP = /#topbar|#docTitle|#zoomLabel/;

test('상단 막대 기본 규칙(1110 px 이상 배치)은 그대로다', () => {
  assert.match(CSS, /#topbar \.group\.mid \{ position: absolute; left: 50%; transform: translateX\(-50%\); bottom: 0; height: var\(--hdr\); gap: 10px; \}/);
  assert.match(CSS, /#docTitle \{ font-size: 15px; color: var\(--text\); white-space: nowrap; max-width: 40vw; overflow: hidden; text-overflow: ellipsis; \}/);
  for (const q of medias()) if (TOP.test(q.body)) assert.ok(q.max < 1110, '상단 막대를 바꾸는 미디어 쿼리는 1110 px 미만만: ' + q.max);
});

test('320 px부터 넓은 창까지 제목·배율이 실행 취소·다시 실행 버튼을 덮지 않는다 (상자 계산 모델)', () => {
  const q = medias().filter(x => TOP.test(x.body));
  const flow = q.find(x => /position:\s*static/.test(x.body)).max;
  const k = parseFloat(q.find(x => /calc\(100vw - [\d.]+px\)/.test(x.body)).body.match(/calc\(100vw - ([\d.]+)px\)/)[1]);
  const capMax = q.find(x => /calc\(100vw - /.test(x.body)).max;
  const zoomOff = q.find(x => /#zoomLabel \{ display: none; \}/.test(x.body)).max;
  const midOff = q.find(x => /\.group\.mid \{ display: none; \}/.test(x.body)).max;
  const Z = 60, BTN = 44, PAD = 6; // 배율 칸 최대 폭 추정(5자리 %), 버튼 44 px, 막대 좌우 안쪽 여백 6 px
  for (let W = 320; W < 1500; W++) {
    const gap = W <= midOff ? 0 : 4, right = 6 * BTN + 5 * gap, rightStart = W - PAD - right, leftEnd = PAD + BTN;
    assert.ok(rightStart >= leftEnd, `${W}px: 버튼 줄이 창보다 넓다`);
    assert.ok(rightStart >= 0 && rightStart + right <= W - PAD + 0.01, `${W}px: 오른쪽 버튼이 창 밖`);
    for (const natural of [30, 120, 400, 2000]) {
      if (W <= midOff) continue; // 가운데 묶음 숨김
      if (W <= flow) {
        const midL = leftEnd + 6, midR = rightStart - 6, z = W <= zoomOff ? 0 : Z + 8;
        assert.ok(midR - midL >= z, `${W}px: 배율 칸이 들어가지 않음`);
        const t = Math.max(0, Math.min(natural, midR - midL - z));
        assert.ok(midL + (midR - midL) / 2 + (t + z) / 2 <= midR + 0.01, `${W}px 제목 ${natural}: 겹침`);
      } else {
        const t = Math.min(natural, 0.4 * W, W <= capMax ? W - k : Infinity);
        const cap = Math.min(0.4 * W, W <= capMax ? W - k : Infinity);
        assert.ok(cap >= 90, `${W}px: 제목 칸이 너무 좁다 (${cap})`);
        assert.ok(W / 2 + (t + 10 + Z) / 2 <= rightStart + 0.01, `${W}px 제목 ${natural}: ${W / 2 + (t + 10 + Z) / 2 - rightStart} px 겹침`);
      }
    }
  }
});
