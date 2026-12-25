import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grip, isTuck, pinches } from '../../src/letgo.js';

const DT = 1 / 72, opened = (g, from, speed, to, lips) => { let d = from; for (let t = 0; t < 1; t += DT) { d = Math.min(to, d + speed * DT); if (g.push(d, DT, lips)) return { t, d }; } return null; };
const held = (kind, gap, sec = .5, noise = 0) => { const g = new Grip(kind); g.start(gap); let i = 0; for (let t = 0; t < sec; t += DT) assert.ok(!g.push(gap + noise * Math.sin(i++ * 2.1), DT), '쥐고 있는데 놓쳤다'); return g; };

test('손가락을 3cm만 벌려도 바로 놓인다', () => { const r = opened(held('pinch', .01), .01, .4, .032); assert.ok(r && r.t < .13, JSON.stringify(r)); });
test('두 손가락 사이에 끼운 담배도 1.5cm쯤 더 벌리면 놓인다', () => { const r = opened(held('scissor', .02), .02, .25, .035); assert.ok(r && r.t < .16, JSON.stringify(r)); });
test('손 인식이 6mm쯤 떨려도 놓치지 않는다', () => { held('pinch', .014, 3, .006); held('scissor', .022, 3, .004); });
test('한두 장면 튀는 것은 무시한다', () => { const g = held('pinch', .012); assert.ok(!g.push(.05, DT)); assert.ok(!g.push(.05, DT)); assert.ok(!g.push(.012, DT)); });
test('입가에서는 더 넉넉히 기다린다', () => { assert.equal(opened(held('pinch', .01), .01, .4, .04, true), null); assert.ok(opened(held('pinch', .01), .01, .4, .06, true)); });
test('쥐는 것은 엄지와 검지가 거의 닿았을 때', () => { assert.ok(pinches(.015)); assert.ok(!pinches(.03)); });
test('엄지만 천천히 떼면 옮겨 쥐고, 손을 펴면 놓는다', () => {
  const o = { thumb: .02, index: .002, slow: .16, gap: .022, beside: true }; assert.ok(isTuck(o));
  assert.ok(!isTuck({ ...o, slow: .05 }), '빨리 폈다'); assert.ok(!isTuck({ ...o, index: .014 }), '검지도 폈다'); assert.ok(!isTuck({ ...o, gap: .05 }), '검지와 중지가 벌어졌다'); assert.ok(!isTuck({ ...o, beside: false }), '중지에 닿지 않았다');
});
