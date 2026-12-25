import test from 'node:test';
import assert from 'node:assert/strict';
import { LighterMech, PullOut, isFilterFlick, RollMeter } from '../../src/feel.js';
import { isTwirl } from '../../src/tricks.js';

const step = (m, over, n = 1) => { for (let i = 0; i < n; i++) m.update(.02, { held: true, controller: false, thumbH: 0, wristSpeed: 0, ...over }); return m.state; };
test('라이터: 엄지를 15mm 올리면 뚜껑이 열린다', () => { const m = new LighterMech(); step(m, { thumbH: 0 }); assert.equal(step(m, { thumbH: .012 }), 'closed'); assert.equal(step(m, { thumbH: .016 }), 'open'); });
test('라이터: 연 뒤 엄지를 10mm 내리면 켜진다', () => { const m = new LighterMech(); step(m, {}); step(m, { thumbH: .02 }); assert.equal(step(m, { thumbH: .013 }), 'open'); assert.equal(step(m, { thumbH: .009 }), 'lit'); });
test('라이터: 손목을 털면 뚜껑이 열린다', () => { const m = new LighterMech(); step(m, {}); assert.equal(step(m, { wristSpeed: 5.9 }), 'closed'); assert.equal(step(m, { wristSpeed: 6 }), 'open'); });
test('라이터: 놓으면 닫히고 꺼진다', () => { const m = new LighterMech(); step(m, {}); step(m, { thumbH: .02 }); step(m, {}); assert.equal(m.state, 'lit'); assert.equal(step(m, { held: false }), 'closed'); });
test('라이터: 켜지 못한 채 2초를 두 번 넘기면 쥐기만 해도 켜진다', () => {
  const m = new LighterMech(); assert.equal(step(m, {}, 105), 'closed'); step(m, { held: false });
  assert.equal(step(m, {}, 90), 'closed'); step(m, {}, 40); assert.equal(m.state, 'lit');
  step(m, { held: false }); step(m, {}, 20); assert.equal(m.state, 'lit', '다음부터는 바로');
});
test('라이터: 컨트롤러는 쥐면 켜진다', () => { const m = new LighterMech(); assert.equal(step(m, { controller: true }, 20), 'lit'); });

test('빼기: 15mm까지는 손보다 덜 따라오고 그 뒤 빠진다', () => { const p = new PullOut(); assert.deepEqual([p.update(0).free, p.update(.01).free], [false, false]); assert.ok(p.offset > 0 && p.offset < .01); assert.equal(p.update(.02).free, false); assert.equal(p.update(.026).free, true); assert.ok(p.offset >= .015); });
test('빼기: 아래로 눌러도 갑을 뚫지 않는다', () => { const p = new PullOut(); p.update(-.03); assert.equal(p.offset, 0); });

test('필터 튕기기: 끼운 채 엄지가 필터 20mm 안에서 빠를 때만', () => {
  assert.equal(isFilterFlick({ grip: 'scissor', dist: .02, speed: .4 }), true);
  assert.equal(isFilterFlick({ grip: 'scissor', dist: .021, speed: .9 }), false);
  assert.equal(isFilterFlick({ grip: 'scissor', dist: .01, speed: .39 }), false);
  assert.equal(isFilterFlick({ grip: 'pinch', dist: .01, speed: .9 }), false);
});

// 화면은 fps, 손 자세는 hz로 갱신될 때 rad만큼 sec초 동안 비튼 결과
function twist(fps, hz, rad, sec) { const m = new RollMeter(); let seen = 0, hit = false; for (let t = 0; t < sec + .1; t += 1 / fps) { const a = rad * Math.min(1, Math.floor(t * hz) / hz / sec), r = m.push(a - seen, 1 / fps); seen = a; hit ||= isTwirl({ grip: 'scissor', ...r }); } return hit; }
test('돌리기: 손 인식이 화면보다 느려도 빠른 비틀기를 알아본다', () => { for (const [fps, hz] of [[72, 72], [72, 60], [90, 60], [72, 30], [20, 20]]) assert.equal(twist(fps, hz, 2.8, .25), true, `${fps}/${hz}`); });
test('돌리기: 천천히 비틀면 어느 주기에서도 아니다', () => { for (const [fps, hz] of [[72, 72], [72, 60], [90, 60], [72, 30], [20, 20], [20, 10]]) assert.equal(twist(fps, hz, 2.8, .9), false, `${fps}/${hz}`); });
