'use strict';

const PenLog = {
  on: false, strokes: [], cur: null, MAX: 40,
  row(k, e) {
    const n = v => typeof v === 'number' && isFinite(v) ? v : null, deg = v => n(v) == null ? null : v * 180 / Math.PI;
    return [k, e.timeStamp - this.cur.t0, e.clientX, e.clientY, n(e.pressure), deg(e.altitudeAngle), deg(e.azimuthAngle), n(e.tiltX), n(e.tiltY), 1, null];
  },
  down(e) {
    this.cur = { id: e.pointerId, type: e.pointerType, t0: e.timeStamp, coalescedApi: typeof e.getCoalescedEvents === 'function', events: [[0, performance.now() - e.timeStamp, 1]], samples: [], up: null };
    this.cur.samples.push(this.row(0, e));
  },
  move(e, evs) {
    const c = this.cur; if (!c || c.id !== e.pointerId) return;
    c.events.push([e.timeStamp - c.t0, performance.now() - c.t0, evs.length]);
  },
  sample(e, used, sp) {
    const c = this.cur; if (!c) return;
    const r = this.row(c.events.length - 1, e); r[9] = used ? 1 : 0; r[10] = typeof sp === 'number' ? sp : null; c.samples.push(r);
  },
  end(e, info) {
    const c = this.cur; if (!c || c.id !== e.pointerId) return null;
    c.up = { type: e.type, row: this.row(c.events.length, e) }; this.cur = null;
    Object.assign(c, info); delete c.id;
    this.strokes.push(c); while (this.strokes.length > this.MAX) this.strokes.shift();
    return this.summary(c);
  },
  summary(c) {
    const S = c.samples, mv = S.slice(1), med = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : null;
    const dts = []; for (let i = 1; i < S.length; i++) dts.push(S[i][1] - S[i - 1][1]);
    const span = S[S.length - 1][1], P = S.map(r => r[4]).filter(v => v != null), A = S.map(r => r[5]).filter(v => v != null);
    let samePos = 0, close = 0, other = 0, last = null;
    S.forEach((r, i) => {
      if (r[9]) { last = r; return; }
      if (last && last[2] === r[2] && last[3] === r[3]) samePos++; else if (last && r[1] - last[1] <= 1) close++; else other++;
    });
    return { samples: S.length, events: c.events.length, ms: span, hz: span > 0 ? mv.length / span * 1000 : null, perEvent: c.events.length > 1 ? mv.length / (c.events.length - 1) : null,
      dtMed: med(dts), dtMin: dts.length ? Math.min(...dts) : null, dtMax: dts.length ? Math.max(...dts) : null, dtLe1: dts.filter(d => d <= 1).length,
      dropped: samePos + close + other, samePos, close, other,
      p0: S[0][4], p1: S[1] ? S[1][4] : null, pMin: P.length ? Math.min(...P) : null, pMax: P.length ? Math.max(...P) : null, pZero: P.filter(v => v === 0).length,
      altMin: A.length ? Math.min(...A) : null, altMax: A.length ? Math.max(...A) : null };
  },
  text(c, i) {
    const s = this.summary(c), f = (v, d = 1) => v == null ? '없음' : v.toFixed(d);
    return `획 ${i} · ${c.type === 'pen' ? '펜슬' : '손가락'} · ${c.brush || '?'}\n` +
      `  신호 ${s.samples}개, 초당 ${f(s.hz, 0)}개, 이벤트당 ${f(s.perEvent)}개\n` +
      `  간격 가운데 ${f(s.dtMed, 2)} · 최소 ${f(s.dtMin, 2)} · 최대 ${f(s.dtMax, 2)}ms, 1ms 이하 ${s.dtLe1}개\n` +
      `  앱이 버림 ${s.dropped}개 (같은 자리 ${s.samePos}, 시각 붙음 ${s.close}, 기타 ${s.other})\n` +
      `  필압 처음 ${f(s.p0, 3)} → ${f(s.p1, 3)}, 범위 ${f(s.pMin, 3)}~${f(s.pMax, 3)}, 0인 신호 ${s.pZero}개\n` +
      `  고도 ${s.altMin == null ? '없음' : f(s.altMin, 0) + '~' + f(s.altMax, 0) + '°'}`;
  },
  json(meta) {
    return JSON.stringify({ format: 'palette-penlog-1', ...meta, strokes: this.strokes }, (k, v) => typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v);
  },
};
if (typeof window !== 'undefined') window.PenLog = PenLog;
