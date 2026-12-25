import test from 'node:test';
import assert from 'node:assert/strict';
import { Lungs } from '../../src/lungs.js';
import { BreathDetector } from '../../src/breath.js';

const DT = 1 / 72;
// 실제 판정기를 통과시켜 폐를 움직인다. level: 마이크 세기
function rig(mode = 'mic') {
  const l = new Lungs({ mode }), d = new BreathDetector({ noise: .01, soft: .1 });
  const run = (sec, { drawing = false, level = .01 } = {}) => Array.from({ length: Math.round(sec / DT) }, () => ({ ...l.update(DT, { drawing, breath: mode === 'mic' ? d.push(level, DT) : null }), amount: l.amount }));
  return { l, run };
}
const emitted = (rs) => rs.reduce((s, r) => s + r.emit, 0);
const pulses = (rs) => rs.filter((r) => r.pulse);

test('빨면 2.6초에 가득 찬다', () => { const { l, run } = rig(); run(1.3, { drawing: true }); assert.ok(Math.abs(l.amount - .5) < .02); run(1.4, { drawing: true }); assert.equal(l.amount, 1); });
test('마이크 모드는 불기 전까지 머금는다', () => { const { l, run } = rig(); run(2, { drawing: true }); const a = l.amount; assert.equal(emitted(run(2)), 0); assert.equal(l.amount, a); });
test('부는 동안만 나온다', () => {
  const { run } = rig(); run(2.6, { drawing: true });
  const blow = run(.6, { level: .1 }); assert.ok(blow.at(-1).emit > 0);
  assert.ok(run(.03)[1].emit === 0, '멈추면 바로 그친다');
});
test('숨을 시작하고 0.25초 안에 연기가 보인다', () => { const { run } = rig(); run(2, { drawing: true }); run(.5); assert.ok(emitted(run(.25, { level: .1 })) > 0); });
test('나온 양과 줄어든 양이 같다', () => { const { l, run } = rig(); run(2, { drawing: true }); const a = l.amount; const e = emitted(run(.7, { level: .1 })); assert.ok(Math.abs(a - l.amount - e) < 1e-6); });
test('세게 불면 speed가 크다', () => { const s = (level) => { const { run } = rig(); run(2, { drawing: true }); return run(.4, { level }).at(-1).speed; }; assert.ok(s(.18) > s(.06)); });
test('0.18초 이하로 끊으면 pulse만 나온다', () => { const { run } = rig(); run(2, { drawing: true }); run(.5); const rs = [...run(.12, { level: .1 }), ...run(.4)]; assert.equal(pulses(rs).length, 1); assert.equal(emitted(rs), 0); assert.ok(pulses(rs)[0].pulse.strength > 0); });
test('한 번 머금고 짧게 네 번 끊을 수 있다', () => { const { run } = rig(); run(2.6, { drawing: true }); let n = 0; for (let i = 0; i < 4; i++) n += pulses([...run(.12, { level: .1 }), ...run(.25)]).length; assert.equal(n, 4); });
test('빈 폐로 불면 아무것도 안 나온다', () => { const { run } = rig(); const rs = [...run(.12, { level: .1 }), ...run(.5), ...run(1, { level: .1 })]; assert.equal(emitted(rs), 0); assert.equal(pulses(rs).length, 0); });
test('담배를 문 채로 불어도 연기가 나온다', () => { const { run } = rig(); run(2, { drawing: true }); assert.ok(emitted(run(.6, { drawing: true, level: .1 })) > 0); });
test('10초 동안 안 불면 leak으로 비워진다', () => { const { l, run } = rig(); run(2, { drawing: true }); assert.ok(run(9.9).every((r) => !r.leak)); const rs = run(4); assert.ok(rs.some((r) => r.leak && r.emit > 0)); assert.equal(l.amount, 0); });
test('세 번 연속 leak이면 auto로 바뀌고 한 번만 알린다', () => { const { l, run } = rig(); let n = 0; for (let i = 0; i < 4; i++) { run(1.5, { drawing: true }); n += run(14).filter((r) => r.switched).length; if (i === 1) assert.equal(l.mode, 'mic'); } assert.equal(l.mode, 'auto'); assert.equal(n, 1); });
test('중간에 숨이 잡히면 연속 횟수가 0으로 돌아간다', () => { const { l, run } = rig(); const miss = () => { run(1.5, { drawing: true }); run(14); }; miss(); miss(); run(1.5, { drawing: true }); run(3, { level: .1 }); miss(); miss(); assert.equal(l.mode, 'mic'); });
test('micLost()면 머금은 연기를 잃지 않고 auto로 내쉰다', () => { const { l, run } = rig(); run(2, { drawing: true }); const a = l.amount; l.micLost(); assert.equal(l.mode, 'auto'); assert.equal(l.amount, a); assert.ok(emitted(run(3)) > a - .05); });
test('auto: 0.8초 미만으로 빨면 pulse', () => { const { run } = rig('auto'); run(.5, { drawing: true }); const rs = run(1); assert.equal(pulses(rs).length, 1); assert.equal(emitted(rs), 0); });
test('auto: 길게 빨면 0.22초 뒤 줄기', () => { const { run } = rig('auto'); run(1.6, { drawing: true }); assert.equal(emitted(run(.2)), 0); assert.ok(emitted(run(3)) > .5); });
test('auto: 계속 물고 있어도 가득 차면 내쉬고 다시 빤다', () => { const { run } = rig('auto'); const rs = run(8, { drawing: true }); assert.ok(emitted(rs) > .9); assert.ok(rs.at(-1).drew || rs.some((r, i) => i > 400 && r.drew)); });
test('take()는 되삼킨 만큼 더한다', () => { const { l, run } = rig(); run(.6, { drawing: true }); const a = l.amount; l.take(.1); assert.ok(Math.abs(l.amount - a - .1) < 1e-9); l.take(5); assert.equal(l.amount, 1); });
test('auto: 턱을 들고 있으면 머금고 기다리되 3초를 넘기지 않는다', () => {
  const l = new Lungs({ mode: 'auto' }), step = (sec, o) => { let e = 0; for (let t = 0; t < sec; t += DT) e += l.update(DT, { drawing: false, breath: null, ...o }).emit; return e; };
  step(1.6, { drawing: true }); assert.equal(step(2.5, { wait: true }), 0); assert.ok(step(2, { wait: true }) > 0);
});

test('0.3초짜리 "훅"도 도넛이 되고 새는 연기는 조금뿐이다', () => { const { run } = rig(); run(2, { drawing: true }); run(.5); const rs = [...run(.3, { level: .1 }), ...run(.4)]; assert.equal(pulses(rs).length, 1); assert.ok(emitted(rs) < .05, emitted(rs)); });
test('자동으로 바뀐 뒤에도 숨이 다시 잡히면 마이크로 돌아온다', () => {
  const l = new Lungs({ mode: 'mic' }), d = new BreathDetector({ noise: .01, soft: .1 }), run = (sec, level = .01, drawing = false) => Array.from({ length: Math.round(sec / DT) }, () => l.update(DT, { drawing, breath: d.push(level, DT) }));
  for (let i = 0; i < 3; i++) { run(1.5, .01, true); run(14); } assert.equal(l.mode, 'auto'); const rs = run(.4, .1); assert.equal(l.mode, 'mic'); assert.equal(rs.filter((r) => r.back).length, 1);
});
test('마이크가 끊겨서 바뀐 것은 돌아오지 않는다', () => { const l = new Lungs({ mode: 'mic' }); l.micLost(); l.update(DT, { drawing: false, breath: { blowing: true, loud: true, duration: 1, strength: .5 } }); assert.equal(l.mode, 'auto'); });
