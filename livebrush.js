'use strict';


function oilStampCoverage(r, g, b, multiStamp, split, smoothness) {
  const f = Math.fround;
  const red = f(r);
  if (!multiStamp) return red;
  const bristles = f(red + f(split) * f(f(b) - red));
  return f(bristles + f(smoothness) * f(f(g) - bristles));
}



function oilStampUniforms(preset, brushLoad, secondTexture) {
  const f = Math.fround;
  const load = f(brushLoad);
  const interpolate = (min, max) => f(f(f(1 - load) * f(min)) + f(load * f(max)));
  return {
    brushLoad: load,
    smoothness: interpolate(preset.smoothnessMin, preset.smoothnessMax),
    paintThickness: interpolate(preset.thicknessMin, preset.thicknessMax),
    split: f(preset.split),
    multiStamp: Boolean(secondTexture)
  };
}


function oilCoverageMask(data, {multiStamp, split, smoothness}) {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    const coverage = oilStampCoverage(Math.round(data[i] * a) / 255,
      Math.round(data[i+1] * a) / 255, Math.round(data[i+2] * a) / 255,
      multiStamp, split, smoothness);
    data[i] = data[i+1] = data[i+2] = 255;
    data[i+3] = Math.round(255 * coverage);
  }
}


function oilPickup(base, picked, amounts, brushLoad) {
  const f = Math.fround;
  const mix = Math.max(0, Math.min(1, f(amounts[0])));
  const loaded = f(f(amounts[2]) * f(brushLoad));
  const excess = f(f(amounts[1]) - loaded);
  const amount = excess > 0 ? f(loaded + Math.min(1, excess) * excess) : loaded;
  const rgba = new Float32Array(4);
  for (let i = 0; i < 4; i++) {
    const start = f(base[i]);
    rgba[i] = f(start + mix * f(f(picked[i]) - start));
  }
  return {rgba, amount};
}

function oilTipGap(pressure, tip) {
  const f = Math.fround;
  let gap = f(f(1.5 - f(pressure)) - tip);
  if (gap < f(0.1)) {
    const d = f(f(0.1) - gap);
    gap = f(f(0.1) - d * f(1 / f(1 + 3 * f(d * d))));
  }
  return Math.max(0, gap);
}


function oilDepositAmount({pressure, coverage, amount, canvasAmount, fiberHeight, fiberSample = 0.5, paintThickness}) {
  const f = Math.fround;
  const sat = v => v > 0 ? Math.min(v, 1) : 0;
  const smooth = v => f(f(v * v) * f(3 - 2 * v));
  const tip = f(coverage), load = f(amount), old = f(canvasAmount), height = f(fiberHeight);
  if (tip === 0) return 0;
  const gap = oilTipGap(pressure, tip);
  const contact = smooth(sat(f(f(pressure) * f(10 / 3))));
  const offset = f(gap - 0.5 * f(tip * contact));
  const relief = f(1 - smooth(sat(f(f(1 / height) * old))));
  const buildup = f(f(load * f(tip * old)) * f(0.15));
  const surface = f(relief * f(f(fiberSample) * height) + buildup);
  return sat(f(f(load * f(surface - offset)) * f(paintThickness)));
}



function oilOpticalMix({canvasAlpha, paintAlpha, canvasAmount, canvasAlphaAmount, deposit, lockTransparency}) {
  const f = Math.fround;
  const old = f(canvasAmount), alpha = f(canvasAlpha);
  const effective = lockTransparency ? Number(alpha > 0) : alpha;
  const t = Math.min(1, Math.max(0, f(10 * old)));
  const wet = f(f(t * t) * f(3 - 2 * t));
  const base = f(f(canvasAlphaAmount) * effective + old);
  const added = f(f(deposit) * wet);
  const result = oilWeightedMix(effective, paintAlpha, base, added, f(f(deposit) * wet + base));
  return {mix:result.mix, alpha:lockTransparency ? alpha : Math.max(alpha, result.alpha)};
}

function oilWeightedMix(effective, paintAlpha, base, added, sum) {
  const f = Math.fround;
  const density = a => -f(f(Math.log2(f(1 - a * 0.9816843867301941))) * f(Math.LN2));
  const incoming = f(added * density(f(paintAlpha)));
  const total = f(density(effective) * base + incoming);
  const mix = f(incoming / f(total + f(1e-6)));
  const mean = f(total / f(sum + f(1e-6)));
  const transmission = f(2 ** f(-mean * f(Math.LOG2E)));
  const scaled = f(f(1 - transmission) * 259.75762939453125);
  return {mix, alpha: f(oilRoundEven(scaled) * f(1 / 255))};
}


function oilRoundEven(scaled) {
  const lo = Math.floor(scaled);
  return scaled - lo === 0.5 ? lo + (lo & 1) : Math.round(scaled);
}


function oilRgbWeights([r, g, b]) {
  const xy = [(1-r)*(1-g), r*(1-g), (1-r)*g, r*g];
  return [...xy.map(x => x*(1-b)), ...xy.map(x => x*b)];
}



const ATELIER_RGB_PAIRS = Float32Array.of(
  0,0,0, 0.54902,0,0, 0,0.415686,0, 0.458824,0.458824,0.003922, 0,0.031373,0.513726, 0.431373,0,0.447059, 0,0.415686,0.372549, 0.407843,0.407843,0.407843,
  0.54902,0,0, 1,0,0, 0.752941,0.501961,0, 1,0.501961,0, 0.5,0,0.5, 1,0,0.564706, 0.9,0.3,0.9, 1,0.5,0.5,
  0,0.415686,0, 0.752941,0.501961,0, 0,1,0, 0.85098,0.980392,0.015686, 0,0.733333,0.705882, 0.721569,0.611765,0.27451, 0,0.882353,0.733333, 0.5,1,0.5,
  0.458824,0.458824,0.003922, 1,0.501961,0, 0.85098,0.980392,0.015686, 1,1,0, 0,0.882353,0.164706, 0.94902,0.360784,0.360784, 0.5,1,0.5, 1,1,0.5,
  0,0.031373,0.513726, 0.5,0,0.5, 0,0.733333,0.705882, 0,0.882353,0.164706, 0,0,1, 0.423529,0,0.8, 0,0.7,1, 0.5,0.5,1,
  0.431373,0,0.447059, 1,0,0.564706, 0.721569,0.611765,0.27451, 0.94902,0.360784,0.360784, 0.423529,0,0.8, 1,0,1, 0.615686,0.368627,0.992157, 1,0.5,1,
  0,0.415686,0.372549, 0.9,0.3,0.9, 0,0.882353,0.733333, 0.5,1,0.5, 0,0.7,1, 0.615686,0.368627,0.992157, 0,1,1, 0.5,1,1,
  0.407843,0.407843,0.407843, 1,0.5,0.5, 0.5,1,0.5, 1,1,0.5, 0.5,0.5,1, 1,0.5,1, 0.5,1,1, 1,1,1);


function packOilRgbPairs(pairs) {
  if (pairs.length !== 192) throw new RangeError('RGB 색 쌍 64개가 필요합니다.');
  const packed = new Float32Array(192);
  for (let canvas = 0; canvas < 8; canvas++) {
    for (let paint = 0; paint < 8; paint++) {
      const source = (paint * 8 + canvas) * 3;
      const offset = (paint >> 2) * 32 + canvas * 4 + (paint & 3);
      for (let c = 0; c < 3; c++) packed[c * 64 + offset] = pairs[source + c];
    }
  }
  return packed;
}



function oilRgbMix(canvas, paint, mix, matrices) {
  if (matrices.length !== 192) throw new RangeError('유화 RGB 행렬은 192개 값이 필요합니다.');
  const a = oilRgbWeights(canvas), b = oilRgbWeights(paint);
  const dot = (x, y) => x[0]*y[0] + x[1]*y[1] + x[2]*y[2];
  const [large, small] = dot(paint, paint) < dot(canvas, canvas) ? [canvas, paint] : [paint, canvas];
  const ratio = dot(large, small) / (dot(large, large) + 0.0001);
  let distance = 0;
  for (let c = 0; c < 3; c++) distance += (ratio*large[c] - small[c]) ** 2;
  const linear = Math.min(1, Math.max(0, 1.05 - 2*distance)) ** 4;
  const rgb = new Float32Array(3);
  for (let c = 0; c < 3; c++) {
    let pigment = 0;
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const index = c*64 + (j >> 2)*32 + i*4 + (j & 3);
        pigment += a[i]*b[j]*matrices[index];
      }
    }
    const mid = linear*(canvas[c] + paint[c])/2 + (1-linear)*pigment;
    rgb[c] = mix > 0.5 ? paint[c]*(2*mix-1) + mid*(2-2*mix)
      : canvas[c]*(1-2*mix) + mid*2*mix;
  }
  return rgb;
}


function oilCompositePixel(input, matrices) {
  const {canvas, canvasAmount, coverage, pressure, u, v, brushLoad, base, picked,
    amounts, lockTransparency, canvasAlphaAmount} = input;
  if (!coverage) return {rgba:new Float32Array(canvas), amount:canvasAmount};
  const paint = oilPickup(base, picked, amounts, brushLoad);
  const deposit = oilDepositAmount({...input, amount:paint.amount});
  const {mix, alpha} = oilOpticalMix({canvasAlpha:canvas[3], paintAlpha:paint.rgba[3],
    canvasAmount, canvasAlphaAmount, deposit, lockTransparency});
  const rgb = oilRgbMix(canvas, paint.rgba, mix, matrices);
  const rgba = new Float32Array(4);
  for (let c = 0; c < 3; c++) {
    rgba[c] = oilRoundEven(Math.fround(255 * Math.min(1, Math.max(0, rgb[c])))) / 255;
  }
  rgba[3] = alpha;
  const radius = Math.hypot(u-0.5, v-0.5);
  const t = Math.min(1, Math.max(0, 4*radius-1));
  const center = 0.7 * (1 - t*t*(3-2*t));
  const sum = deposit + canvasAmount;
  const target = sum + center*(Math.min(oilTipGap(pressure, coverage), sum)-sum);
  const amount = canvasAmount + coverage*(deposit/(sum+1e-6))*(target-canvasAmount);
  return {rgba, amount:Math.fround(Math.max(0, Math.min(1, amount)))};
}



function oilSampleRate(base, control, random, {
  enabled, amplitude, minimum, bipolar, adjustControl, multiplicative
}) {
  const f = Math.fround;
  if (!enabled) return f(base);
  const x = Math.max(0, f(control));
  const r = f(random);
  const low = f(minimum);
  const amp = f(amplitude);
  if (multiplicative) {
    if (x <= 0) return f(f(base) * low);
    let adjusted = x;
    const value = f(x * f(base));
    if (!bipolar) {
      adjusted = f(x * f(1 - f(r * amp)));
    } else if (value > 0) {

      const room = f(1 - value);
      const spread = Math.max(f(value * amp), f(room * amp));
      const upper = f(f(value + Math.min(room, spread)) / value);
      const lower = f(f(value - Math.min(value, spread)) / value);
      adjusted = f(x * f(f(lower * f(1 - r)) + f(upper * r)));
    }
    return f(f(adjusted + f(f(1 - adjusted) * low)) * f(base));
  }
  const offset = f((bipolar ? f(f(r + r) - 1) : r) * amp);
  if (adjustControl) {
    const adjusted = f(x + offset);
    return f(f(adjusted + f(f(1 - adjusted) * low)) * f(base));
  }
  return f(f(f(low + f(f(1 - low) * x)) * f(base)) + offset);
}



function oilPointPickupRate(kind, input1c, input24) {
  const f = Math.fround;
  const value = f(input1c);
  if (kind !== 1) return value;
  const scaled = f(value * 0.8);
  if (!(scaled > 0)) return 0;
  const square = f(scaled * scaled);
  return f(f(square + square) + f(input24));
}

function oilPickupBatches(count, interval, carried = 0) {
  const period = Math.trunc(Math.fround(interval));
  if (!Number.isSafeInteger(period) || period < 1 || period > 16 ||
      !Number.isSafeInteger(count) || count < 0 ||
      !Number.isInteger(carried) || carried < 0 || carried >= period) {
    throw new RangeError('유화 채취 간격 또는 찍기 개수가 잘못되었습니다.');
  }
  const batches = [];
  for (let start = 0; start < count;) {
    const end = Math.min(count, start + period - carried);
    carried += end - start;
    const pickup = carried === period;
    batches.push({start, end, pickup});
    if (pickup) carried = 0;
    start = end;
  }
  return {batches, carried};
}

function oilSolidReservoir({created, reset, dry, initialAmount, previous}) {
  const amount = Math.fround(initialAmount);
  const infiniteReservoir = amount >= 1;
  if (!created && !reset) {
    if (!previous || previous.length !== 3) throw new RangeError('기존 채취량 3개가 필요합니다.');
    return {infiniteReservoir, amounts:new Float32Array(previous)};
  }
  return {infiniteReservoir, amounts:new Float32Array([0, 0, dry ? 0 : amount])};
}



function oilUpdatePickup(input, matrices) {
  const {canvas, canvasAmount, canvasAlphaAmount, pressure, pickupRate,
    pickupRunoutRate, brushLoad, lockTransparency} = input;
  const base = new Float32Array(input.base), picked = new Float32Array(input.picked);
  const amounts = new Float32Array(input.amounts);
  const sat = x => Math.min(1, Math.max(0, x));
  const alpha = lockTransparency ? Number(canvas[3] > 0) : canvas[3];
  const available = sat(alpha * (canvasAmount + canvasAlphaAmount));
  const strength = Math.sqrt(sat(pressure));
  const transfer = available < 0.1 ? 10 * available * available
    : 0.1 + 0.9 * Math.sqrt((available - 0.1) / 0.9);
  const added = Math.fround(transfer * strength * pickupRate);
  const filling = amounts[2] < 1;
  if (filling) amounts[0] = amounts[1] = 0;
  if (added > 0.0001 && alpha > 0.0001) {
    const dst = filling ? base : picked;
    const prior = filling ? amounts[2] : amounts[0];
    const sum = Math.fround(prior + added);
    const result = oilWeightedMix(dst[3], alpha, prior, added, sum);
    const rgb = oilRgbMix(dst, canvas, result.mix, matrices);
    for (let c = 0; c < 3; c++) {
      dst[c] = oilRoundEven(Math.fround(255 * Math.min(1, Math.max(0, rgb[c])))) / 255;
    }
    dst[3] = result.alpha;
    if (filling) amounts[2] = sat(sum);
    else {
      if (picked[3] < base[3]) picked[3] += 0.2 * base[3] * (base[3] - picked[3]);
      amounts[0] = sat(sat(prior - 0.05 * pickupRunoutRate * pickupRate) + added);
      const next = amounts[1] + 0.2 * strength * Math.sqrt(available);
      amounts[1] = sat(next > brushLoad ? (next + brushLoad) / 2 : next);
    }
  }
  return {base, picked, amounts};
}


function oilContactSeries(initial, contacts, settings, matrices) {
  const {batches, carried} = oilPickupBatches(contacts.length, settings.pickupInterval, initial.carried);
  let {canvas, canvasAmount, base, picked, amounts} = initial;
  for (const {start, end, pickup} of batches) {
    for (let i = start; i < end; i++) {
      const result = oilCompositePixel({...settings, ...contacts[i],
        canvas, canvasAmount, base, picked, amounts}, matrices);
      canvas = result.rgba;
      canvasAmount = result.amount;
    }
    if (pickup) {
      ({base, picked, amounts} = oilUpdatePickup({...settings, ...contacts[end-1],
        canvas, canvasAmount, base, picked, amounts}, matrices));
    }
  }
  return {canvas, canvasAmount, base, picked, amounts, carried};
}


const stampOilSpacing = Object.freeze({ scale: 0.0863, power: 0.6826 });


function stampOilStrokeSpacing({ size, curveIndex }) {
  const strokeSize = Math.fround(size);
  const spacingRatio = oilStampSpacingRatio(strokeSize, stampOilSpacing, curveIndex);
  return { size: strokeSize, spacingRatio };
}


function oilTrialStamp(size) {
  const spacing = stampOilStrokeSpacing({size, curveIndex:0});
  const tip = oilTrackerTip({angleMode:4, brushAngle:0, dynamicsAngle:0, hasStampTexture:false});
  return {spacing:Math.max(1, Math.fround(spacing.size * spacing.spacingRatio)), tip};
}

function oilTrialAngle(stamp, x, y, size) {
  const sample = {x,y,size};
  const matrix = oilTransformForSample(stamp.last || sample, sample, stamp.tip);
  stamp.last = sample;
  return Math.atan2(matrix[2], matrix[0]);
}


const oilCurvePairs = [[400, 2.25], [200, 4], [100, Math.fround(4.4)]];

function oilStampSpacingRatio(size, { scale, power }, curveIndex) {
  const f = Math.fround;
  const x = f(size), m = f(scale), p = f(power);
  if (!(x > 0) || ![x, m, p].every(Number.isFinite) || !Number.isInteger(curveIndex)) {
    throw new RangeError('유화 계산에는 양의 브러시 크기, 유한한 계수와 정수 인덱스가 필요합니다.');
  }
  const [t, q] = oilCurvePairs[Math.min(2, Math.max(0, curveIndex))];
  let y;
  if (x < t) {
    y = f(m * f(x ** p));
  } else {
    const k = f(p ** q);
    const adjustedScale = f(f(t ** f(p - k)) * m);
    y = f(adjustedScale * f(x ** k));
  }

  return f((y > 1 ? y : 1) / x);
}



function oilCurveValue(point, { mode, first, second, domain, output, limit }, base) {
  const f = Math.fround;
  const clamp = x => x > 0 ? Math.min(1, x) : 0;
  function blend([left, right], t) {
    return f(f(f(1 - t) * f(left)) + f(t * f(right)));
  }
  const start = f(domain[0]);
  const t = clamp(f(f(f(point[3]) - start) / f(f(domain[1]) - start)));
  const value = f(blend(output, t) * f(base));
  const cap = f(limit);
  const bounded = value < cap ? value : cap;
  if (mode !== 0 && mode !== 1) return bounded;
  const a = clamp(f(point[1]));
  const b = f(point[2]);
  if (b < 0) return f(bounded * blend(first, a));
  if (mode === 1) return f(bounded * blend(second, a));
  return f(f(bounded * blend(first, clamp(b))) * blend(second, a));
}


function oilFlowRanges({ first, second }) {
  const f = Math.fround;
  function upper([left, right]) {
    const halfSpan = f(Math.abs(f(f(right) - f(left))) * 0.5);
    const normalized = f(halfSpan + f(f(1 - halfSpan) * f(0.8)));
    return f(normalized * (1 / 2.3));
  }
  return { flowDivisor: 2, negativeRange: [0, upper(first)], nonnegativeRange: [0, upper(second)] };
}


const oilUnitRange = Object.freeze([1, 1]);
const oilDefaultCurve = Object.freeze({
  mode: 0, first: oilUnitRange, second: oilUnitRange,
  domain: Object.freeze([0.62, 0.37]), output: oilUnitRange,
  limit: 3.4028234663852886e38,
});



function oilPointRanges(flow) {
  return flow === undefined
    ? { flowDivisor: 1, negativeRange: [0, 1], nonnegativeRange: [0, 1] }
    : oilFlowRanges(flow);
}



function evaluateOilLastPoint(point, { width = oilDefaultCurve, flow, angle }) {
  const f = Math.fround;
  function factor({ first, second }) {
    if (f(point[2]) < 0) return f(f(f(first[0]) + f(first[1])) * 0.5);
    const v = f(point[1]);
    const t = v > 0 ? Math.min(v, 1) : 0;
    return f(f(f(1 - t) * f(second[0])) + f(t * f(second[1])));
  }
  return oilDynamicsPoint(point, {
    width: f(f(point[0]) * factor(width)),
    flow: factor(flow === undefined ? oilDefaultCurve : flow),
    sampleValue: 0,
  }, { ...oilPointRanges(flow), angle });
}

function evaluateOilPoint(point, sampleValue, { width = oilDefaultCurve, flow, angle }) {
  return oilDynamicsPoint(point, {
    width: oilCurveValue(point, width, point[0]),
    flow: oilCurveValue(point, flow === undefined ? oilDefaultCurve : flow, 1),
    sampleValue,
  }, { ...oilPointRanges(flow), angle });
}



function oilDynamicsPoint(point, { width, flow, sampleValue }, {
  flowDivisor, negativeRange, nonnegativeRange, angle,
}) {
  const f = Math.fround;
  const t = f(f(flow) / f(flowDivisor));
  const [lo, hi] = f(point[2]) < 0 ? negativeRange : nonnegativeRange;
  const mixed = f(f(f(1 - t) * f(lo)) + f(t * f(hi)));
  const fallback = !(f(point[4]) < 100);
  return new Float32Array([
    f(width) + 4, mixed,
    fallback ? Math.PI / 4 : point[3],
    fallback ? -f(angle) : point[4],
    sampleValue,
  ]);
}



function oilTrackerTip({ angleMode, brushAngle, dynamicsAngle, hasStampTexture }) {
  const f = Math.fround;
  const mode = [0, 2, 3, 0, 6, 5, 1][angleMode] ?? 0;
  const base = mode === 0 ? f(f(brushAngle) - f(dynamicsAngle)) : f(brushAngle);
  return { mode, angle: f(base / (2 * Math.PI)), resetAngle: hasStampTexture };
}




function oilTipTransform({ size, angle, mode, turns, angleOffset, dx, dy, resetAngle }) {
  const f = Math.fround;
  const radius = f(f(size) * 0.5);
  let theta = f(angle);
  if (resetAngle) theta = 0;
  else if (mode === 2) theta = f(theta + f(turns) * (2 * Math.PI));
  else if (mode === 3) theta = f(theta + f(angleOffset));
  else if (mode === 6) theta = f(theta + f(Math.atan2(f(dy), f(dx))));
  const c = f(f(Math.cos(theta)) * radius);
  const s = f(f(Math.sin(theta)) * radius);
  return new Float32Array([c, -s, s, c]);
}


function oilTransformForSample(previous, sample, settings) {
  const f = Math.fround;
  return oilTipTransform({
    size: sample.size,
    angle: settings.angle,
    mode: settings.mode,
    turns: sample.turns,
    angleOffset: sample.angleOffset,
    dx: f(sample.x) - f(previous.x),
    dy: f(sample.y) - f(previous.y),
    resetAngle: settings.resetAngle,
  });
}

const oilBaseCoefficients = Object.freeze([0.2, 0.2, 0.05, 0.05, 0.05, 0.05]);


function startOilFilter(input, derivative, rateExponent = 0, base = oilBaseCoefficients) {
  return {
    coefficients: Float32Array.from(base),
    input: Float32Array.from(input), value: Float32Array.from(input),
    derivative: Float32Array.from(derivative), speed: 0,
    rate: Math.fround(rateExponent) > 0 ? 90 : 60,
  };
}


function advanceOilFilter(previous, input, dt, {
  base = oilBaseCoefficients,
  rateExponent = 0, smoothing = 0, gain = 50, low = 1, high = 20,
} = {}) {
  const f = Math.fround;
  const exponent = f(rateExponent);
  const next = Float32Array.from(input);
  const hz = exponent > 0 ? Math.min(400, f(1 / f(f(dt) + 2 ** -23))) : 60;
  const rate = exponent > 0
    ? f(f(previous.rate * f(0.8)) + f(hz * (1 - f(0.8)))) : previous.rate;
  const dx = f(next[0] - previous.input[0]), dy = f(next[1] - previous.input[1]);
  const distance = f(Math.sqrt(f(f(dx * dx) + f(dy * dy))));
  const weight = f(smoothing);
  const speed = f(f(f(distance * hz) * f(1 - weight)) + f(weight * previous.speed));
  const scale = f(f(rate / 60) ** exponent);
  const coefficients = previous.frozen
    ? previous.coefficients.slice()
    : Float32Array.from(base, x => f(x) * scale);
  const movement = f(speed / 60);
  const g = f(gain);
  if (!previous.frozen && g !== -1 && movement < f(high)) {
    const t = Math.max(0, f(f(movement - f(low)) / f(f(high) - f(low))));
    const factor = f(g / f(1 + f(t * f(g - 1))));
    coefficients[0] *= factor;
    coefficients[1] *= factor;
  }
  const state = oilCriticalEndpoint(oilCriticalCoefficients(previous.input, next, previous, coefficients));
  return { ...state, input: next, rate, speed, coefficients, frozen: !!previous.frozen };
}


function oilCubicSegment(points, tolerance) {
  const f = Math.fround;
  tolerance = f(tolerance);
  if (!(tolerance > 0) || !Number.isFinite(tolerance)) return null;
  function axis(key) {
    const [a,b,c,d] = points.map(p => f(p[key]));
    const ab = f(b-a), bc = f(c-b), cd = f(d-c);
    return {a, ab, first:f(bc-ab), second:f(cd-bc),
      quadratic:f(a + f(c - f(b+b))),
      cubic:f(f(f(3*b) + f(d - f(3*c))) - a)};
  }
  const x = axis('x'), y = axis('y');
  const norm = k => f(Math.sqrt(f(f(x[k]*x[k]) + f(y[k]*y[k]))));
  const bend = Math.max(norm('first'), norm('second'));
  const count = Math.max(1, Math.ceil(f(Math.sqrt(0.75 * bend / tolerance))));
  if (!Number.isSafeInteger(count) || count > 0x7fffffff) return null;
  const h = f(1/count), h2 = f(h*h), h3 = f(h2*h);
  function differences(v) {
    const linear = f(f(3*v.ab)*h);
    const quadratic = f(f(3*v.quadratic)*h2);
    const cubic = f(v.cubic*h3);
    const third = f(6*cubic);
    return [f(linear + f(quadratic+cubic)), f(f(2*quadratic)+third), third];
  }
  const [dx,ddx,dddx] = differences(x), [dy,ddy,dddy] = differences(y);
  return {x:x.a,y:y.a,dx,dy,ddx,ddy,dddx,dddy,count};
}


function oilSampleCursor(segments) {
  const cursor = {segments, index:-1};
  return oilNextSegment(cursor) ? cursor : null;
}

function oilSampleLength(c) {
  const f = Math.fround;
  const x = f(f(c.x + c.dx) - c.x), y = f(f(c.y + c.dy) - c.y);
  return f(Math.sqrt(f(f(x * x) + f(y * y))));
}

function oilNextSegment(c) {
  while (++c.index < c.segments.length) {
    const s = c.segments[c.index];
    c.step = c.offset = 0;
    c.count = s.count;
    for (const key of ['x','y','dx','dy','ddx','ddy','dddx','dddy']) {
      c[key] = Math.fround(s[key] ?? 0);
    }
    c.length = oilSampleLength(c);
    if (c.length > 0) return true;
  }
  return false;
}

function advanceOilSample(c, distance) {
  const f = Math.fround;
  let left = f(distance);
  while (c.index < c.segments.length && left > 0) {
    const next = f(c.offset + left);
    if (next <= c.length) {
      if (next === c.offset) return false;
      c.offset = next;
      return true;
    }
    left = f(left - f(c.length - c.offset));
    if (c.step < c.count - 1) {
      c.x = f(c.x + c.dx); c.y = f(c.y + c.dy);
      c.dx = f(c.dx + c.ddx); c.dy = f(c.dy + c.ddy);
      c.ddx = f(c.ddx + c.dddx); c.ddy = f(c.ddy + c.dddy);
      c.step++;
      c.offset = 0;
      c.length = oilSampleLength(c);
    } else if (!oilNextSegment(c)) return false;
  }
  return c.index < c.segments.length;
}

function oilSamplePosition({x, y, dx, dy, offset, length}) {
  const f = Math.fround;
  const t = f(f(offset) / f(length)), u = f(1 - t);
  const mix = (base, delta) => f(f(f(f(base) + f(delta)) * t) + f(f(base) * u));
  return [mix(x, dx), mix(y, dy)];
}


function oilClosestSamplePair(first, second, step, advance = advanceOilSample) {
  const f = Math.fround;
  step = f(step);
  if (!(step > 0) || !Number.isFinite(step)) return null;
  let best;
  do {
    const [ax, ay] = oilSamplePosition(first), [bx, by] = oilSamplePosition(second);
    const dx = f(bx - ax), dy = f(by - ay);
    const squared = f(f(dx * dx) + f(dy * dy));
    if (!best || squared < best.squared) {
      best = {first:{...first}, second:{...second}, squared};
    }
    if (!advance(second, step)) break;
    advance(first, step);
  } while (true);
  return best;
}

function oilSampleBefore(cursor, end) {
  const f = Math.fround;
  const progress = c => f(f(f(c.step) + f(c.offset / c.length)) / f(c.count));
  return cursor.index < end.index || (cursor.index === end.index && progress(cursor) < progress(end));
}


function oilTurnAngle(pair, step) {
  if (!(Math.fround(step) > 0)) return NaN;
  const f = Math.fround;
  const cursor = {...pair.first};
  let [x,y] = oilSamplePosition(cursor);
  let px, py, angle = 0;
  while (advanceOilSample(cursor, step) && oilSampleBefore(cursor, pair.second)) {
    const [nx,ny] = oilSamplePosition(cursor);
    const dx = f(nx-x), dy = f(ny-y);
    if (px !== undefined) {
      const cross = f(f(dx*py) - f(px*dy));
      const dot = f(f(dx*px) + f(dy*py));
      angle = f(angle + f(Math.atan2(cross, dot)));
    }
    px = dx; py = dy; x = nx; y = ny;
  }
  return angle;
}


function oilTurnSample(pair, directions, step) {
  const f = Math.fround;
  step = f(step);
  if (!(step > 0) || !Number.isFinite(step)) return null;
  const {a,b} = directions;
  const sx = f(a.x + b.x), sy = f(a.y + b.y);
  function projection(c) {
    const vx = f(f(c.x + c.dx) - c.x), vy = f(f(c.y + c.dy) - c.y);
    return f(f(vx * sx) + f(vy * sy));
  }

  const cursor = {...pair.first}, end = pair.second;
  let selected = {...cursor}, previous = projection(cursor);
  while (advanceOilSample(cursor, step)) {
    if (!oilSampleBefore(cursor, end)) break;
    const current = projection(cursor);
    if (f(previous * current) < 0) break;
    selected = {...cursor};
    previous = current;
  }
  advanceOilSample(selected, f(0.5 * step));
  return selected;
}


function oilTurnScale(pair, turn, {a,b}) {
  const f = Math.fround;
  const sx = f(a.x + b.x), sy = f(a.y + b.y);
  const norm = f(Math.sqrt(f(f(sx*sx) + f(sy*sy))));
  if (norm < 2 ** -23) return 2 ** 23;
  const u = f(sx/norm), v = f(sy/norm);
  function rotate(sample) {
    const [x,y] = oilSamplePosition(sample);
    return [f(f(u*x) - f(v*y)), f(f(v*x) + f(u*y))];
  }
  const [x0,y0] = rotate(pair.first), [x1,y1] = rotate(turn), [x2,y2] = rotate(pair.second);
  const d0 = f(x1-x2), d1 = f(x2-x0), d2 = f(x0-x1);
  const den = f(f(f(y0*d0) + f(y1*d1)) + f(y2*d2));
  if (Math.abs(den) < 2 ** -23) return 2 ** 23;
  const num = f(f(f(f(x1*d1)*x1) + f(f(x0*d0)*x0)) + f(f(x2*d2)*x2));
  return f(Math.abs(0.5 * num / den));
}


function oilBernstein(coefficients, t) {
  const f = Math.fround;
  t = f(t);
  const n = coefficients.length - 1, reverse = t < 0.5;
  const u = f(1-t), base = reverse ? u : t;
  const ratio = f((reverse ? t : u) / base);
  let sum = coefficients[reverse ? n : 0], power = 1;
  for (let k = 1; k <= n; k++) {
    power = f(power * base);
    const term = f(f(f(sum * ratio) * k) / (n+1-k));
    sum = f(term + coefficients[reverse ? n-k : k]);
  }
  return f(sum * power);
}


function oilSquaredQuadratic(values) {
  const f = Math.fround, choose = [1,2,1];
  return [1,4,6,4,1].map((den,k) => {
    let sum = 0;
    for (let i = Math.max(0,k-2); i <= Math.min(2,k); i++) {
      const weight = f(choose[i]*choose[k-i]/den);
      sum = f(sum + f(f(weight*values[i])*values[k-i]));
    }
    return sum;
  });
}


function oilCubicCurvature(points, t) {
  const f = Math.fround;
  function derivative(key) {
    const p = points.map(v => f(v[key]));
    return [0,1,2].map(i => f(3*f(p[i+1]-p[i])));
  }
  const x = derivative('x'), y = derivative('y');
  const cross = (i,j) => f(f(x[i]*y[j]) - f(y[i]*x[j]));
  const num = oilBernstein([f(2*cross(0,1)),cross(0,2),f(2*cross(1,2))], t);
  const xx = oilSquaredQuadratic(x), yy = oilSquaredQuadratic(y);
  const speed2 = oilBernstein(xx.map((v,i) => f(v+yy[i])), t);
  const den = f(Math.pow(speed2,1.5));
  const bound = f(1e10*den);
  if (num >= bound) return 1e10;
  if (num <= -bound) return -1e10;
  return den <= 1e-25 ? 1e10 : f(num/den);
}


function* oilTurnCurvatures(start, end, curves, step) {
  if (!(Math.fround(step) > 0)) return;
  const c = {...start}, f = Math.fround;
  while (oilSampleBefore(c,end)) {
    const t = f(f(f(c.step) + f(c.offset/c.length)) / f(c.count));
    yield oilCubicCurvature(curves[c.index], t);
    if (!advanceOilSample(c,step)) break;
  }
}


function oilTurnStatistics({count,mean,variance}, samples, minWeight) {
  const f = Math.fround;
  mean = f(mean);
  variance = f(variance);
  for (const raw of samples) {
    const value = f(raw);
    const log = f(value < 0 ? -Math.log(1-value) : Math.log(1+value));
    const weight = Math.max(f(minWeight), f(1/f(++count)));
    const delta = f(log-mean), change = f(delta*weight);
    mean = f(mean+change);
    variance = f(f(variance+f(change*delta)) * (1-weight));
  }
  return {count,mean,variance};
}


function oilTurnPoint(candidate, points, stats, maxMean) {
  const f = Math.fround;
  if (!candidate || !(Math.abs(stats.mean) <= f(maxMean))) return null;
  const c = candidate.turn;
  const a = points[c.index], b = points[c.index+1];
  if (!a || !b) return null;
  const t = f(f(f(c.step) + f(c.offset/c.length)) / f(c.count)), u = f(1-t);
  const [x,y] = oilSamplePosition(c);
  const components = Float32Array.from(a.components, (v,i) =>
    f(f(f(v)*u) + f(f(b.components[i])*t)));
  return {x,y,time:a.time*u + b.time*t,components};
}

function oilTurnCandidate(pair, step, minDot, maxScale) {
  const directions = oilInitialDirections(pair.first, pair.second, minDot);
  if (!directions) return null;
  const turn = oilTurnSample(pair, directions, step);
  if (!turn || !turn.index || turn.index >= turn.segments.length) return null;
  const scale = oilTurnScale(pair, turn, directions);
  if (!(scale <= Math.fround(maxScale))) return null;
  const angle = oilTurnAngle(pair, step);
  if (Math.abs(angle) > 3.490658503988659) return null;
  return {turn, directions, scale, angle};
}


function oilInitialDirections(first, second, minDot) {
  const f = Math.fround;
  function unit({x, y, dx, dy}, sign) {
    const vx = f(f(f(x) + f(dx)) - f(x));
    const vy = f(f(f(y) + f(dy)) - f(y));
    const length = f(Math.sqrt(f(f(vx * vx) + f(vy * vy))));
    if (!(length > 0)) return null;
    return {x:sign * f(vx / length), y:sign * f(vy / length)};
  }
  const a = unit(first, 1), b = unit(second, -1);
  if (!a || !b || f(f(a.x * b.x) + f(a.y * b.y)) < f(minDot)) return null;
  return {a, b};
}


function oilInitialDerivative(point, last, a, b) {
  const f = Math.fround;
  const length = (x, y) => f(Math.sqrt(f(f(x * x) + f(y * y))));
  const x = f(f(a.x) + f(b.x)), y = f(f(a.y) + f(b.y));
  const norm = length(x, y);

  if (!(norm > 0)) return null;
  const dx = f(f(last.x) - f(point.x)), dy = f(f(last.y) - f(point.y));
  const scale = f(length(dx, dy) / 3);
  return [f(-f(x / norm) * scale), f(-f(y / norm) * scale)];
}


function startOilPointStream(point, dx, dy, settings = {}) {
  return startOilFilter(oilFilterInput(point), [dx, dy, 0, 0, 0, 0],
    settings.rateExponent, settings.base);
}



function oilInputTransform(point, matrix) {
  const f = Math.fround;
  const [xx,xy,yx,yy,tx,ty] = matrix.map(f);
  const x = f(point.x), y = f(point.y);
  const det = f(f(xx*yy) - f(yx*xy));
  const components = Float32Array.from(point.components);
  components[0] *= f(Math.sqrt(Math.abs(det)));
  return {...point, components,
    x:f(f(f(x*xx) + f(y*xy)) + tx),
    y:f(f(f(x*yx) + f(y*yy)) + ty)};
}



function oilInputPoints(raw, confirmedCount, scalar, pending = null, starting = false) {
  if (!Number.isInteger(confirmedCount) || confirmedCount < 0 || confirmedCount > raw.length) {
    throw new RangeError('잘못된 확정 표본 개수');
  }
  const points = [];
  let count = 0;
  for (let i = 0; i < raw.length; i++) {
    const {time,x,y,components:c} = raw[i];

    if (![time,x,y].every(Number.isFinite)) continue;
    const position = {time,x:Math.fround(x),y:Math.fround(y)};
    if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) {
      if (starting && i === 0 && i < confirmedCount) pending = position;
      continue;
    }
    const components = new Float32Array([scalar,c[1],c[0],c[3],c[4]]);
    if (pending) {
      points.push({...pending,components:components.slice()});
      count++;
      pending = null;
    }
    points.push({...position,components});
    if (i < confirmedCount) count++;
  }
  return {points,confirmedCount:count,pending};
}


function feedOilPressure(stream, point, pressure, time) {
  const sample = {x:point.x, y:point.y, time, components:[1,pressure,0,0,0]};
  const result = dispatchOilMilliseconds(stream, [sample], 1, {}, p => startOilPointStream(p,0,0));
  const endpoint = result.first || result.confirmed[0];
  return {stream:result.stream, pressure:Math.max(0,Math.min(1,endpoint.components[1]))};
}



function dispatchOilMilliseconds(stream, points, confirmedCount, settings, initialize) {
  let anchor = stream?.time;
  let committed = anchor;
  const samples = points.map((point, i) => {
    if (!Number.isFinite(point.time)) throw new RangeError('잘못된 유화 입력 시각');
    const time = point.time / 1000;
    const dt = anchor == null ? 0 : Math.fround(time - anchor);
    if (anchor == null || dt >= 0.0001) anchor = time;
    if (i < confirmedCount) committed = anchor;
    return {point:{...point,time}, dt};
  });
  const result = dispatchOilBatch(stream, samples, confirmedCount, settings, initialize);
  if (result.stream) result.stream = {...result.stream, time:committed};
  return result;
}


function dispatchOilBatch(stream, samples, confirmedCount, settings, initialize) {
  if (!Number.isInteger(confirmedCount) || confirmedCount < 0 || confirmedCount > samples.length) {
    throw new RangeError('잘못된 확정 표본 개수');
  }
  const count = stream?.count ?? 0;
  if (!count && !confirmedCount) return {stream, confirmed:[], preview:[]};
  let state = stream?.state, first = null;
  if (!count) {
    const point = samples[0].point;
    first = settings.inputMatrix ? oilInputTransform(point, settings.inputMatrix) : point;
    state = initialize(first, settings);
  }
  const rest = advanceOilBatch(state, count ? samples : samples.slice(1),
    count ? confirmedCount : confirmedCount - 1, settings);
  return {stream:{state:rest.state, count:count+confirmedCount}, first,
    confirmed:rest.confirmed, preview:rest.preview};
}





function advanceOilBatch(state, samples, confirmedCount, settings = {}) {
  const maxScale = Math.fround(settings.maxScale ?? 0);
  if (!Number.isInteger(confirmedCount) || confirmedCount < 0 || confirmedCount > samples.length) {
    throw new RangeError('잘못된 확정 표본 개수');
  }
  const confirmed = [], preview = [];
  let committed = state, current = state;
  for (let i = 0; i < samples.length; i++) {
    const temporary = i >= confirmedCount;
    if (temporary && maxScale !== 0) break;
    const {point, dt} = samples[i];
    const input = settings.inputMatrix ? oilInputTransform(point, settings.inputMatrix) : point;
    const result = advanceOilPointStream(current, input, dt, settings);
    current = result.state;
    if (!temporary) committed = current;
    (temporary ? preview : confirmed).push(result.endpoint);
  }
  return {state:committed, confirmed, preview};
}

function advanceOilPointStream(previous, point, dt, settings) {
  const state = advanceOilFilter(previous, oilFilterInput(point), dt, settings);
  return { state, endpoint: oilFilteredEndpoint(point, state.value) };
}


function oilSettleInput(point, control2, control3, distance, maxScale) {
  const f = Math.fround;
  const dx = f(3 * f(f(control3.x) - f(control2.x)));
  const dy = f(3 * f(f(control3.y) - f(control2.y)));
  const length = f(Math.sqrt(f(f(dx * dx) + f(dy * dy))));
  const ratio = f(f(distance) / length);
  const limit = f(maxScale);

  const scale = ratio < limit ? ratio : limit;
  return new Float32Array([f(point.x) + f(dx * scale), f(point.y) + f(dy * scale), 0, 0, 0, 0]);
}


function settleOilFilter(previous, input, dt, settings = {}) {
  const f = Math.fround;
  const [dx, dy] = previous.derivative;
  const squared = f(f(dx * dx) + f(dy * dy));
  const frozen = { ...previous, frozen: true };
  if (squared <= f(settings.low ?? 1)) return { state: frozen, done: true };
  return { state: advanceOilFilter(frozen, input, dt, settings), done: false };
}


function oilCriticalCoefficients(start, end, previous, coefficients) {
  const f = Math.fround;
  const [offset, slope, z, a, b] = Array.from({ length: 5 }, () => new Float32Array(6));
  for (let i = 0; i < 6; ++i) {
    const root = f(Math.sqrt(f(coefficients[i])));
    if (!(root > 0 && Number.isFinite(root))) throw new RangeError('유화 필터 계수는 양의 유한값이어야 합니다.');
    const x = f(start[i]);
    slope[i] = f(end[i]) - x;
    const shift = f(f(root + root) * slope[i]);
    offset[i] = x - shift;
    z[i] = -1 / root;
    a[i] = f(f(previous.value[i]) - x) + shift;
    b[i] = f(f(previous.derivative[i]) - slope[i]) - f(z[i] * a[i]);
  }
  return { offset, slope, z, a, b };
}



function oilCriticalEndpoint({ offset, slope, z, a, b }) {
  const f = Math.fround;
  const value = new Float32Array(6);
  const derivative = new Float32Array(6);
  for (let i = 0; i < 6; ++i) {
    const k = f(z[i]), u = f(a[i]), v = f(b[i]), m = f(slope[i]);
    const decay = f(Math.exp(k));
    value[i] = f(f(decay * f(u + v)) + m) + f(offset[i]);
    derivative[i] = f(decay * f(f(f(k + 1) * v) + f(k * u))) + m;
  }
  return { value, derivative };
}



function oilFilterInput({ x, y, components }) {
  return new Float32Array([x, y, components[1], components[2], components[3], components[4]]);
}

function oilFilteredEndpoint({ x, y, components }, filtered) {
  return {
    x: Math.fround(x), y: Math.fround(y),
    components: new Float32Array([components[0], filtered[2], filtered[3], filtered[4], filtered[5]]),
  };
}



function oilPoseForPoint(previous, { x, y, components }, dynamics, tip) {
  const values = evaluateOilPoint(components, 0, dynamics);

  const channels = new Float32Array([values[0], values[1], values[4], values[2], values[3]]);
  const sample = {
    x: Math.fround(x), y: Math.fround(y),
    size: channels[0], turns: channels[1], angleOffset: channels[4],
  };
  return { sample, channels, transform: oilTransformForSample(previous, sample, tip) };
}
