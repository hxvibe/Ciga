import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrate, BreathDetector, PULSE_MAX } from '../../src/breath.js';

const cal = { noise: .01, soft: .1 };
const feed = (det, level, seconds) => Array.from({ length: Math.round(seconds / .01) }, () => det.push(level, .01));

test('감도: 숨과 소음이 구분되면 ok', () => assert.equal(calibrate([.01, .01, .02], [.08, .1, .1]).ok, true));
test('감도: 차이가 없으면 ok가 아니다', () => assert.equal(calibrate([.05, .05], [.06, .07]).ok, false));
test('감도: noise는 중앙값이라 한 번 튄 소리에 흔들리지 않는다', () => assert.equal(calibrate([.01, .01, .9, .01, .01], [.1, .1]).noise, .01));
test('감도: 측정값이 비어 있으면 ok가 아니다', () => assert.equal(calibrate([], []).ok, false));

test('후 하고 불면 100ms 안에 시작된다', () => {
  const d = new BreathDetector(cal);
  assert.equal(feed(d, .01, .5).at(-1).blowing, false);
  assert.equal(feed(d, .1, .1).at(-1).blowing, true);
});
test('20ms짜리 딱 소리는 무시한다', () => {
  const d = new BreathDetector(cal);
  const all = [...feed(d, .3, .02), ...feed(d, .01, .3)];
  assert.ok(all.every((r) => !r.blowing && !r.ended));
});
test('끝나면 실제로 분 길이와 최고 세기를 한 번 알려준다', () => {
  const d = new BreathDetector(cal); feed(d, .1, 1);
  const ends = feed(d, .01, .3).filter((r) => r.ended);
  assert.equal(ends.length, 1);
  assert.ok(Math.abs(ends[0].ended.duration - 1) < .06, `${ends[0].ended.duration}`);
  assert.ok(ends[0].ended.peak > 0);
});
test('부는 중 50ms 끊김은 한 번의 숨으로 본다', () => {
  const d = new BreathDetector(cal);
  const all = [...feed(d, .1, .4), ...feed(d, .01, .05), ...feed(d, .1, .4), ...feed(d, .01, .3)];
  assert.equal(all.filter((r) => r.ended).length, 1);
});
test('세게 불수록 strength가 크고 0~1 안에 있다', () => {
  const s = (v) => feed(new BreathDetector(cal), v, .3).at(-1).strength;
  assert.ok(s(.06) > 0 && s(.06) < s(.12) && s(.12) < s(.18) && s(5) === 1);
});
test('지속 소음은 10초 안에 배경으로 받아들이고, 그 위로 불면 다시 잡힌다', () => {
  const d = new BreathDetector(cal);
  assert.equal(feed(d, .08, 10).at(-1).blowing, false);
  assert.equal(feed(d, .3, .2).at(-1).blowing, true);
});
test('소음이 멈추면 3초 안에 원래 감도로 돌아온다', () => {
  const d = new BreathDetector(cal); feed(d, .08, 10);
  feed(d, .01, 3);
  assert.equal(feed(d, .1, .2).at(-1).blowing, true);
});

// 사람이 내는 "훅": 빠르게 커지고 잠깐 이어진 뒤 꼬리를 끌며 잦아든다
const huff = (t, hold, tail) => (t < 0 ? 0 : t < .03 ? t / .03 : t < .03 + hold ? 1 : Math.exp(-(t - .03 - hold) / tail));
const ends = (det, level, sec) => { const out = []; for (let t = 0; t < sec; t += .01) { const r = det.push(level(t), .01); if (r.ended) out.push(r.ended); } return out; };
test('꼬리를 끄는 "훅"도 세기와 길이가 달라도 짧은 숨 하나로 본다', () => {
  for (const k of [.5, .8, 1, 2, 3]) for (const hold of [.06, .12, .22]) for (const tail of [.03, .06, .1]) {
    const e = ends(new BreathDetector(cal), (t) => .01 + .1 * k * huff(t - .2, hold, tail), 1.5);
    assert.ok(e.length === 1 && e[0].short, `세기 ${k} 유지 ${hold} 꼬리 ${tail}: ${JSON.stringify(e)}`);
  }
});
test('"후-" 길게 불면 짧은 숨이 아니다', () => { for (const sec of [.6, 1, 2.5]) { const e = ends(new BreathDetector(cal), (t) => .01 + .1 * huff(t - .2, sec, .1), sec + 1.5); assert.ok(e.length === 1 && !e[0].short, `${sec}: ${JSON.stringify(e)}`); } });
test('숨을 완전히 멈추지 않고 "훅훅훅" 이어도 세 번으로 센다', () => { const e = ends(new BreathDetector(cal), (t) => .01 + .12 * Math.max(...[.2, .55, .9].map((s) => huff(t - s, .08, .07))), 2); assert.equal(e.length, 3); assert.ok(e.every((x) => x.short)); });
test('맞출 때보다 훨씬 약하게 불어도 잡힌다', () => assert.equal(feed(new BreathDetector(cal), .035, .3).at(-1).blowing, true));
test('배경 소음이 조금씩 커져도 숨으로 잘못 보지 않는다', () => { const d = new BreathDetector(cal); let hit = false; for (let t = 0; t < 20; t += .01) hit ||= d.push(.01 + .03 * Math.min(1, t / 15), .01).blowing; assert.equal(hit, false); assert.equal(feed(d, .15, .2).at(-1).blowing, true); });
test('맞출 때만큼 불면 세기가 가운데쯤이다', () => { const s = feed(new BreathDetector(cal), .1, .3).at(-1).strength; assert.ok(s > .4 && s < .6, s); });
test('감도를 맞출 때 낸 "훅"의 길이와 세기를 기억한다', () => {
  const lv = Array.from({ length: 300 }, (_, i) => .01 + .3 * Math.max(...[.3, 1.2, 2.1].map((s) => huff(i / 100 - s, .3, .05)))), c = calibrate([.01], [.1], lv);
  assert.ok(c.pulseMax >= PULSE_MAX && c.pulseMax <= .65, c.pulseMax); const e = ends(new BreathDetector(c), (t) => .01 + .3 * huff(t - .2, .3, .05), 1.5); assert.ok(e[0].short && e[0].peak > .35 && e[0].peak < .65, JSON.stringify(e));
});
test('"훅"을 하지 않았으면 기본값을 쓴다', () => { const c = calibrate([.01], [.1], Array(300).fill(.01)); assert.equal(c.ok, true); assert.equal(c.pulseMax, PULSE_MAX); });
test('cut() 뒤에 이어지는 같은 소리는 잠시 무시하고, 더 크게 불면 바로 잡는다', () => {
  const d = new BreathDetector(cal); feed(d, .06, .3); d.cut(); assert.ok(feed(d, .06, .12).every((r) => !r.blowing)); assert.equal(feed(d, .15, .08).at(-1).blowing, true);
  const e = new BreathDetector(cal); feed(e, .1, .3); e.cut(); assert.equal(feed(e, .1, .5).at(-1).blowing, true);
});
