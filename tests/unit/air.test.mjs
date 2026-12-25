import test from 'node:test';
import assert from 'node:assert/strict';
import { Air } from '../../src/air.js';

const cap = (ax, ay, az, bx, by, bz, r, v = [0, 0, 0]) => ({ ax, ay, az, bx, by, bz, ra: r, rb: r, vx: v[0], vy: v[1], vz: v[2] });
const at = (a, x, y, z) => a.sample(x, y, z, [0, 0, 0]);
const DT = 1 / 36;

test('한쪽을 밀면 옆으로 되돌아오는 흐름이 생긴다', () => {
  const a = new Air(); a.centerAt(0, 1, 0); for (let i = 0; i < 8; i++) { a.push(0, 1, 0, 0, 0, -.5); a.step(DT, []); }
  assert.ok(at(a, 0, 1, -.09)[2] < -.05, '앞으로 흐른다'); assert.ok(at(a, .18, 1, 0)[2] > .001, `옆은 되돌아온다 ${at(a, .18, 1, 0)[2]}`);
});
test('흐름은 고이거나 새지 않는다 (발산이 거의 없다)', () => {
  const a = new Air(); a.centerAt(0, 1, 0); for (let i = 0; i < 20; i++) { a.push(0, 1, .1, 0, 0, -.4); a.step(DT, []); }
  const { div, speed } = a.stats(); assert.ok(div < speed * .35, `${div} / ${speed}`);
});
test('지나간 손 뒤로 공기가 따라간다', () => {
  const a = new Air(); a.centerAt(0, 1, 0); for (let i = 0; i < 12; i++) { const x = -.2 + i * DT; a.step(DT, [cap(x, .92, 0, x, 1.08, 0, .03, [1, 0, 0])]); }
  assert.ok(at(a, .02, 1, 0)[0] > .2, `${at(a, .02, 1, 0)[0]}`);
});
test('가만히 있는 손바닥은 바람을 막는다', () => {
  const blow = (caps) => { const a = new Air(); a.centerAt(0, 1, 0); for (let i = 0; i < 30; i++) { a.push(0, 1, .2, 0, 0, -.6); a.step(DT, caps); } return -at(a, 0, 1, -.12)[2]; };
  const palm = [-.06, -.03, 0, .03, .06].map((x) => cap(x, .9, 0, x, 1.1, 0, .025)); const open = blow([]), shut = blow(palm); assert.ok(open > .03 && shut < open * .5, `${open} ${shut}`);
});
test('상자 밖은 고요하고, 상자를 옮겨도 흐름은 제자리에 있다', () => {
  const a = new Air(); a.centerAt(0, 1, 0); for (let i = 0; i < 8; i++) { a.push(0, 1, 0, .5, 0, 0); a.step(DT, []); }
  assert.deepEqual(at(a, 5, 5, 5), [0, 0, 0]); const before = at(a, .05, 1, 0)[0]; a.centerAt(.3, 1.1, -.2); assert.ok(Math.abs(at(a, .05, 1, 0)[0] - before) < 1e-5);
});
test('오래 밀어도 숫자가 깨지지 않고, 놔두면 잦아든다', () => {
  const a = new Air(); a.centerAt(0, 1, 0); for (let i = 0; i < 300; i++) { a.push(0, 1, 0, 3, 2, -3); a.step(.05, [cap(0, 1, 0, .1, 1, 0, .03, [4, 0, 0])]); } assert.ok(Number.isFinite(a.stats().speed) && a.stats().max < 8, `${a.stats().max}`);
  const s = a.stats().speed; for (let i = 0; i < 200; i++) a.step(DT, []); assert.ok(a.stats().speed < s * .3);
});
