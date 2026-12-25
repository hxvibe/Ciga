import test from 'node:test';
import assert from 'node:assert/strict';
import { between, SpreadMeter, spreadOf } from '../../src/fingergrip.js';

const v = (x, y, z) => ({ x, y, z });
// 앞(-Z)으로 뻗은 검지와 중지. gap: 두 손가락 축 사이, 관절은 끝, 첫째, 둘째 마디 순서
const hand = (gap) => ({ index: [v(-gap / 2, 0, -.05), v(-gap / 2, 0, -.025), v(-gap / 2, 0, 0)], middle: [v(gap / 2, 0, -.055), v(gap / 2, 0, -.027), v(gap / 2, 0, 0)] });
const stick = (x, z, dir = v(0, 1, 0)) => [v(x - dir.x * .04, -dir.y * .04, z - dir.z * .04), v(x + dir.x * .04, dir.y * .04, z + dir.z * .04)];
const D = 1 / 72;

test('두 손가락 사이를 지나는 담배를 알아본다', () => { const h = hand(.026), r = between(h.index, h.middle, ...stick(0, -.03)); assert.ok(r && Math.abs(r.gap - .026) < .003 && r.depth > .5 && r.depth < 1.2, JSON.stringify(r)); });
test('마디 쪽 깊숙이 넣으면 깊이가 커진다', () => { const h = hand(.026); assert.ok(between(h.index, h.middle, ...stick(0, -.008)).depth > between(h.index, h.middle, ...stick(0, -.045)).depth + .8); });
test('손가락 바깥, 손끝 너머, 손가락과 나란한 담배는 아니다', () => {
  const h = hand(.026); assert.equal(between(h.index, h.middle, ...stick(-.03, -.03)), null); assert.equal(between(h.index, h.middle, ...stick(0, -.09)), null);
  assert.equal(between(h.index, h.middle, ...stick(0, -.03, v(0, 0, 1))), null); assert.equal(between(h.index, h.middle, ...stick(0, -.03, v(1, 0, 0))), null);
});
test('벌어진 정도: 옆으로 벌린 것은 그대로, 한 손가락만 굽힌 것은 덜 센다', () => { const right = v(1, 0, 0); assert.ok(Math.abs(spreadOf(v(0, 0, 0), v(.04, 0, 0), right) - .04) < 1e-9); assert.ok(spreadOf(v(0, 0, 0), v(.02, .03, .03), right) < .03); });
test('많이 벌리지 않아도 오므리는 순간을 안다', () => { const m = new SpreadMeter(); for (let i = 0; i < 30; i++) assert.equal(m.push(.038, D), false); let n = 0; for (const s of [.036, .033, .03, .027, .026, .026, .026]) n += m.push(s, D); assert.equal(n, 1); });
test('붙이고 있기만 하면 오므린 것이 아니다', () => { const m = new SpreadMeter(); for (let i = 0; i < 200; i++) assert.equal(m.push(.024 + .002 * Math.sin(i), D), false); });
test('다시 벌렸다 오므리면 또 안다', () => { const m = new SpreadMeter(); let n = 0; for (let k = 0; k < 2; k++) { for (let i = 0; i < 10; i++) n += m.push(.04, D); for (let i = 0; i < 10; i++) n += m.push(.025, D); } assert.equal(n, 2); });
