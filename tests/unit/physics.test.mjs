import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { Physics, loadPhysics, swing } from '../../src/physics.js';

const I = { x: 0, y: 0, z: 0, w: 1 }, DT = 1 / 72, V = (x, y, z) => ({ x, y, z });
const CIG = { parts: [{ rod: [.0039, .084], z: 0 }], mass: .0008, area: 6.5e-4, friction: .45, bounce: .2, round: .0039, tool: false };
const PACK = { parts: [{ box: [.028, .044, .0115], c: [0, .044, 0] }], mass: .022, area: .0049, friction: .4, bounce: .12 };
const run = (w, sec, each) => { for (let t = 0; t < sec; t += DT) { each?.(t); w.step(DT); } };
const at = (w, k) => w.things.get(k).body.translation();
function table() { const w = new Physics(); w.setTray([{ h: [.49, .015, .23], c: [0, -.015, 0] }]); w.moveTray(V(0, .8, 0), I, () => false); return w; }
before(loadPhysics);

test('떨어진 담배는 실제와 같은 시간에 닿고, 트레이 위에서 멈춘다', () => {
  const w = table(); w.add('c', CIG, V(0, 1.1, 0), I); let land = 0; run(w, 3, (t) => { if (!land && w.things.get('c').touch) land = t; });
  assert.ok(land > .22 && land < .31, `30cm를 ${land.toFixed(3)}초에`); assert.ok(Math.abs(at(w, 'c').y - .8039) < .0008, `높이 ${at(w, 'c').y}`); assert.ok(w.things.get('c').still > .5);
});
test('굴러가던 담배는 한없이 구르지 않는다', () => {
  const w = table(); w.add('c', CIG, V(-.2, .8045, 0), I); w.things.get('c').body.setLinvel(V(.3, 0, 0), true); run(w, 4); const x = at(w, 'c').x;
  assert.ok(x > -.17 && x < .2, `x ${x}`); assert.ok(w.things.get('c').still > .3);
});
test('가벼운 담배는 바람을 받아 라이터보다 천천히 떨어진다', () => {
  const w = new Physics(); w.add('c', CIG, V(0, 3, 0), I); w.add('l', { parts: [{ box: [.018, .028, .006], c: [0, 0, 0] }], mass: .057, area: .002, friction: .3, bounce: .2, tool: true }, V(1, 3, 0), I); run(w, .7);
  assert.ok(at(w, 'c').y > at(w, 'l').y + .15, `${at(w, 'c').y} / ${at(w, 'l').y}`);
});
test('쥔 물건은 손을 바로 따라오고, 트레이를 뚫지 않는다', () => {
  const w = table(); w.add('p', PACK, V(0, 1, 0), I); w.hold('p'); w.aim('p', V(.05, 1.02, 0), I); w.step(DT); const a = at(w, 'p'); assert.ok(Math.hypot(a.x - .05, a.y - 1.02) < .001);
  run(w, .5, (t) => w.aim('p', V(.05, Math.max(.72, 1.02 - t), 0), I)); assert.ok(at(w, 'p').y > .797, `바닥 ${at(w, 'p').y}`);
  w.aim('p', V(.05, 1, 0), I); w.step(DT); w.step(DT); assert.ok(at(w, 'p').y > .95);
});
test('던지면 손이 움직이던 빠르기로 날아간다', () => {
  const w = new Physics(); w.add('p', PACK, V(0, 1, 0), I); w.hold('p'); run(w, .3, (t) => w.aim('p', V(t * 2, 1 + t, 0), I)); w.free('p'); const v = w.things.get('p').body.linvel();
  assert.ok(Math.abs(v.x - 2) < .2 && Math.abs(v.y - 1) < .2, JSON.stringify(v));
});
test('손목을 돌리며 놓으면 돌면서 날아간다', () => {
  const w = new Physics(); w.add('p', PACK, V(0, 1, 0), I); w.hold('p'); run(w, .3, (t) => w.aim('p', V(0, 1, 0), { x: 0, y: Math.sin(t * 3), z: 0, w: Math.cos(t * 3) })); w.free('p'); assert.ok(Math.abs(w.things.get('p').body.angvel().y - 6) < .8);
});
test('가만히 손가락만 펴면 옆으로 밀려나지 않고, 손목을 휘두르면 그만큼 날아간다', () => {
  const w = new Physics(); w.add('p', PACK, V(0, 1, 0), I); w.hold('p'); run(w, .3, (t) => w.aim('p', V(Math.max(0, t - .2) * .5, 1, 0), I, V(0, 1, .1), I)); w.free('p'); assert.ok(Math.abs(w.things.get('p').body.linvel().x) < .02);
  const u = new Physics(); u.add('p', PACK, V(0, 1, 0), I); u.hold('p'); run(u, .3, (t) => { const a = t * 6 - 1.8, q = { x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }; u.aim('p', V(0, 1 + .15 * Math.sin(-a), -.15 * Math.cos(a)), q, V(0, 1, 0), q); }); u.free('p'); const v = u.things.get('p').body.linvel(); assert.ok(Math.hypot(v.y, v.z) > .6 && Math.hypot(v.y, v.z) < 1.4, JSON.stringify(v));
});
test('swing: 손가락을 펴느라 느려진 마지막 순간은 빼고 본다', () => {
  const log = []; for (let i = 0; i <= 10; i++) log.push({ t: i * .01, x: Math.min(i, 9) * .02, y: 0, z: 0, q: I }); assert.ok(swing(log, .1).v.x > 1.95);
});
test('세워 놓은 갑은 서 있고, 손가락으로 밀면 밀린다', () => {
  const w = table(); w.add('p', PACK, V(0, .805, 0), I); run(w, 1); const q = w.things.get('p').body.rotation(); assert.ok(Math.abs(q.w) > .999);
  const cap = (x) => [{ ax: x, ay: .82, az: .05, bx: x, by: .82, bz: -.05, ra: .008, rb: .008 }]; w.finger(0, cap(-.1)); run(w, .5, (t) => w.finger(0, cap(-.1 + t * .2))); assert.ok(at(w, 'p').x > .015, `x ${at(w, 'p').x}`);
});
test('트레이를 옮기면 위에 놓인 것도 따라온다', () => {
  const w = table(); w.add('c', CIG, V(.1, .8045, 0), I); run(w, 1); w.moveTray(V(1, .9, 0), I, (l) => Math.abs(l.x) < .5 && l.y > -.02 && l.y < .3); run(w, .5); const p = at(w, 'c'); assert.ok(Math.abs(p.x - 1.1) < .02 && p.y > .9, JSON.stringify(p));
});
test('방의 탁자 위에도 떨어지고, 바로 아래 높이를 알려 준다', () => {
  const w = new Physics(); w.setRoom({ boxes: [{ h: [.4, .01, .3], p: V(2, .69, 0), q: I }] }); w.add('p', PACK, V(2, 1, 0), I); run(w, 1.5); assert.ok(at(w, 'p').y > .69); assert.ok(Math.abs(w.below(2.2, 1, 0) - .7) < .002); assert.ok(Math.abs(w.below(0, 1, 0)) < .002);
});
test('느린 장면에서 담배를 어떤 각도로 휘둘러도 트레이 아래에 갇히지 않는다', () => {
  for (const dt of [1 / 72, 1 / 30, .05]) for (let k = 0; k < 12; k++) {
    const w = table(); w.add('c', CIG, V(-.3, 1.2, .1), I); w.hold('c'); const a = k / 12 * 6.28, q = { x: Math.sin(.5) * Math.cos(a), y: Math.sin(.5) * Math.sin(a), z: 0, w: Math.cos(.5) };
    for (let t = 0; t < 1; t += dt) { w.aim('c', V(-.3 + t * .5, Math.max(.74, 1.2 - t * 1.6), .1 - t * .1), q); w.step(dt); } for (const t of w.things.get('c').cols) assert.ok(t.translation().y > .795, `dt ${dt.toFixed(3)} 각도 ${k}: 높이 ${t.translation().y}`);
    for (let t = 0; t < .5; t += dt) { w.aim('c', V(.2, .9, 0), q); w.step(dt); } assert.ok(Math.hypot(at(w, 'c').x - .2, at(w, 'c').y - .9) < .004, `돌아오지 못했다 dt ${dt} ${k} ${JSON.stringify(at(w, 'c'))}`);
  }
});
test('물건이 판 아래쪽에 끼었어도 손이 빈 곳에 있으면 손으로 돌아온다', () => {
  const w = table(); w.add('c', CIG, V(0, .72, 0), I); w.hold('c'); run(w, .6, () => w.aim('c', V(0, .84, 0), I)); assert.ok(Math.abs(at(w, 'c').y - .84) < .004, `높이 ${at(w, 'c').y}`);
});
