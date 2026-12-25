import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../vendor/three.js';
import { Smoke, MAX } from '../../src/smoke.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), K = { size: 1, alpha: 1, speed: 1, vol: 1 }, DT = 1 / 72;
const M = V(0, 1.4, 0), F = V(0, 0, -1);
const run = (s, sec, movers = []) => { for (let t = 0; t < sec; t += DT) s.update(DT, movers); };
const hand = (pos, vel = V(0, 0, 0)) => ({ pos, vel, speed: vel.length(), tip: pos });

test('도넛은 앞으로 나아가며 커진다', () => { const s = new Smoke(); const r = s.addRing(M, F, { k: K }); run(s, .1); const r0 = r.radius, z0 = r.pos.z; run(s, 1); assert.ok(r.radius > r0 * 1.5); assert.ok(r.pos.z < z0 - .3); });
test('도넛 입자는 고리 위에 있다', () => { const s = new Smoke(); const r = s.addRing(M, F, { k: K }); run(s, .8); const ps = s.p.filter((p) => p.ring === r); assert.ok(ps.length >= 24); for (const p of ps) { const d = Math.hypot(p.x - r.pos.x, p.y - r.pos.y); assert.ok(Math.abs(d - r.radius) < .012, `${d} ${r.radius}`); } });
test('작은 도넛이 큰 도넛 안을 지나간다', () => {
  const s = new Smoke(), big = s.addRing(M, F, { k: K }); run(s, .5); const small = s.addRing(V(.012, 1.408, 0), F, { k: K, small: true });
  let passed = null; for (let i = 0; i < 200 && !passed; i++) { s.update(DT, []); if (small.pos.z < big.pos.z) passed = Math.hypot(small.pos.x - big.pos.x, small.pos.y - big.pos.y) + small.radius < big.radius; }
  assert.equal(passed, true); assert.ok(s.rings.includes(big), '큰 도넛이 깨지지 않는다');
});
test('뒤에서 손바닥으로 밀면 빨라지고 흩어지지 않는다', () => {
  const a = new Smoke(), b = new Smoke(), ra = a.addRing(M, F, { k: K }), rb = b.addRing(M, F, { k: K }); run(a, 1.2); run(b, 1.2);
  for (let i = 0; i < 40; i++) { a.update(DT, []); b.update(DT, [hand(rb.pos.clone().add(V(0, 0, .1)), V(0, 0, -.5))]); }
  assert.ok(rb.speed > ra.speed * 1.2, `${ra.speed} ${rb.speed}`); assert.ok(b.rings.includes(rb));
});
test('손으로 세게 휘저으면 도넛이 흩어진다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .6); s.update(DT, [hand(r.pos.clone(), V(1.5, 0, 0))]); assert.ok(!s.rings.includes(r)); assert.ok(s.p.length > 0); });
test('도넛 위쪽을 살짝 누르고 있으면 하트가 된다', () => {
  const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .6);
  const top = () => r.pos.clone().add(V(0, r.radius, 0)); s.update(DT, [hand(top())]); assert.equal(r.heart, false, '스치기만 하면 아니다');
  for (let i = 0; i < 8; i++) s.update(DT, [hand(top())]); assert.equal(r.heart, true);
});
test('도넛 옆이나 아래를 누르면 하트가 아니다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .6); for (let i = 0; i < 20; i++) s.update(DT, [hand(r.pos.clone().add(V(0, -r.radius, 0)))]); assert.equal(r.heart, false); });
test('고스트 덩어리를 삼키면 입으로 모여 사라진다', () => { const s = new Smoke(), ball = s.addBall(M, F, K); run(s, .5); assert.ok(s.balls.includes(ball)); s.swallow(ball, M); run(s, .6); assert.equal(s.p.filter((p) => p.ball === ball).length, 0); assert.ok(!s.balls.includes(ball)); });

const tray = () => { const g = new THREE.Group(); g.position.set(0, .9, -.4); g.updateMatrixWorld(true); return { object: g, w: .92, d: .4 }; };
test('폭포 연기는 트레이에 깔리고 아래로 뚫지 않는다', () => { const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, 1); const f = s.p.filter((p) => p.floor); assert.ok(f.length >= 20, `${f.length}`); assert.ok(f.every((p) => p.y >= .9)); });
test('깔린 연기를 손으로 훑어 올리면 소용돌이가 된다', () => {
  const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .4);
  assert.equal(s.vortices.length, 0); s.update(DT, [hand(V(0, .94, -.4), V(0, .6, 0))]); assert.equal(s.vortices.length, 1);
  run(s, 1); const up = s.p.filter((p) => p.vortex); assert.ok(up.length >= 15); assert.ok(Math.max(...up.map((p) => p.y)) > 1.0);
});
test('깔린 연기가 없으면 손을 들어도 소용돌이가 없다', () => { const s = new Smoke(); s.tray = tray(); s.update(DT, [hand(V(0, .94, -.4), V(0, .8, 0))]); assert.equal(s.vortices.length, 0); });
test('평범한 날숨은 도넛이나 덩어리를 만들지 않는다', () => { const s = new Smoke(); for (let i = 0; i < 100; i++) s.exhale(M, F, K, .5); run(s, 1); assert.equal(s.rings.length + s.balls.length + s.vortices.length, 0); });
test('입자는 640개를 넘지 않고 숫자가 깨지지 않는다', () => { const s = new Smoke(); s.tray = tray(); assert.equal(MAX, 640); for (let i = 0; i < 300; i++) { s.exhale(M, F, K, 1); s.pour(M, V(0, -1, 0), K); s.wisp(M); if (i % 10 === 0) s.addRing(M, F, { k: K }); s.update(DT, [hand(M, V(1, 1, 1))]); assert.ok(s.p.length <= 640); } assert.ok(s.p.every((p) => Number.isFinite(p.x + p.y + p.z))); });
test('시간이 지나면 모두 사라진다', () => { const s = new Smoke(); s.addRing(M, F, { k: K }); s.addBall(M, F, K); for (let i = 0; i < 30; i++) s.exhale(M, F, K, .5); run(s, 12); assert.equal(s.p.length + s.rings.length + s.balls.length, 0); });
test('폭포: 입이 트레이보다 앞에 있어도 바라본 곳에 닿는다', () => { const s = new Smoke(); s.tray = tray(); s.tray.object.position.set(0, 1, -.56); s.tray.object.updateMatrixWorld(true); const m = V(0, 1.42, 0), to = V(0, 1, -.5); for (let i = 0; i < 90; i++) { s.pour(m, V(0, -.7, -.7), K, to); s.update(DT, []); } run(s, 1.5); const f = s.p.filter((p) => p.floor); assert.ok(f.length > s.p.length * .5 && f.length >= 20, `${f.length}/${s.p.length}`); });
test('깔린 연기 속으로 손을 빠르게 넣어도 다 흩어지지 않고, 이어 들어 올리면 소용돌이가 된다', () => {
  const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 100; i++) { if (i % 3 === 0) s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .6);
  for (let i = 0; i < 10; i++) s.update(.05, [hand(V(.45 - i * .05, .91, -.4), V(-3, 0, 0))]);
  s.update(DT, [hand(V(0, .95, -.4), V(0, .6, 0))]); assert.equal(s.vortices.length, 1, `${s.p.filter((p) => p.floor).length}`);
});
test('손바닥이 트레이 위 12cm에 있어도 훑어 올리면 소용돌이가 된다', () => { const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .4); s.update(DT, [hand(V(0, 1.02, -.4), V(0, .6, 0))]); assert.equal(s.vortices.length, 1); });
