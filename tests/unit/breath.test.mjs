import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrate, BreathDetector } from '../../src/breath.js';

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
