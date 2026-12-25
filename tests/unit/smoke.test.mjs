import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../vendor/three.js';
import { Smoke, MAX } from '../../src/smoke.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), K = { size: 1, alpha: 1, speed: 1, vol: 1 }, DT = 1 / 72;
const M = V(0, 1.4, 0), F = V(0, 0, -1);
const run = (s, sec, movers = []) => { for (let t = 0; t < sec; t += DT) s.update(DT, movers); };
const hand = (pos, vel = V(0, 0, 0)) => ({ pos, vel, speed: vel.length(), tip: pos });

test('도넛은 앞으로 나아가며 커진다', () => { const s = new Smoke(); const r = s.addRing(M, F, { k: K }); run(s, .1); const r0 = r.radius, z0 = r.pos.z; run(s, 1); assert.ok(r.radius > r0 * 1.5); assert.ok(r.pos.z < z0 - .15); });
test('도넛은 손이 닿는 곳에 오래 머문다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, 1); assert.ok(-r.pos.z > .15 && -r.pos.z < .35, `1초 ${r.pos.z}`); run(s, 3); assert.ok(s.rings.includes(r)); assert.ok(-r.pos.z < .65, `4초 ${r.pos.z}`); assert.ok(r.radius > .04 && r.radius < .11, r.radius); });
test('도넛 위쪽 3.5cm 안에서 천천히 움직이는 손끝도 하트를 만든다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .8); for (let i = 0; i < 20; i++) { const h = hand(V(9, 9, 9), V(0, -.4, 0)); h.tip = r.pos.clone().add(V(0, r.radius + .033, 0)); s.update(DT, [h]); } assert.equal(r.heart, true); });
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
test('폭포 연기는 트레이에 깔리고 아래로 뚫지 않는다', () => { const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } assert.ok(s.p.every((p) => p.y >= .9)); run(s, 1.2); const wide = [...s.pool.h].map((h, n) => (h > .002 ? Math.abs(s.pool.at(n).x) : 0)); assert.ok(s.pool.total > 5e-4, s.pool.total); assert.ok(Math.max(...wide) > .12, Math.max(...wide)); assert.ok(s.p.filter((p) => p.heavy).length < 10, '떨어진 줄기는 깔린 층이 된다'); });
test('깔린 연기를 손으로 훑어 올리면 소용돌이가 된다', () => {
  const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .4);
  assert.equal(s.vortices.length, 0); s.update(DT, [hand(V(0, .94, -.4), V(0, .6, 0))]); assert.equal(s.vortices.length, 1);
  run(s, 1); const up = s.p.filter((p) => p.vortex); assert.ok(up.length >= 15); assert.ok(Math.max(...up.map((p) => p.y)) > 1.0);
});
test('깔린 연기가 없으면 손을 들어도 소용돌이가 없다', () => { const s = new Smoke(); s.tray = tray(); s.update(DT, [hand(V(0, .94, -.4), V(0, .8, 0))]); assert.equal(s.vortices.length, 0); });
test('평범한 날숨은 도넛이나 덩어리를 만들지 않는다', () => { const s = new Smoke(); for (let i = 0; i < 100; i++) s.exhale(M, F, K, .5); run(s, 1); assert.equal(s.rings.length + s.balls.length + s.vortices.length, 0); });
test('입자는 640개를 넘지 않고 숫자가 깨지지 않는다', () => { const s = new Smoke(); s.tray = tray(); assert.equal(MAX, 640); for (let i = 0; i < 300; i++) { s.exhale(M, F, K, 1); s.pour(M, V(0, -1, 0), K); s.wisp(M); if (i % 10 === 0) s.addRing(M, F, { k: K }); s.update(DT, [hand(M, V(1, 1, 1))]); assert.ok(s.p.length <= 640); } assert.ok(s.p.every((p) => Number.isFinite(p.x + p.y + p.z))); });
test('시간이 지나면 모두 사라진다', () => { const s = new Smoke(); s.addRing(M, F, { k: K }); s.addBall(M, F, K); for (let i = 0; i < 30; i++) s.exhale(M, F, K, .5); run(s, 12); assert.equal(s.p.length + s.rings.length + s.balls.length, 0); });
test('폭포: 입이 트레이보다 앞에 있어도 바라본 곳에 닿는다', () => { const s = new Smoke(); s.tray = tray(); s.tray.object.position.set(0, 1, -.56); s.tray.object.updateMatrixWorld(true); const m = V(0, 1.42, 0), to = V(0, 1, -.5); for (let i = 0; i < 90; i++) { s.pour(m, V(0, -.7, -.7), K, to); s.update(DT, []); } run(s, 1.5); const c = s.pool.around(0, .06, .15), all = s.pool.total; assert.ok(c > all * .6 && all > 5e-4, `${c}/${all}`); });
test('깔린 연기 속으로 손을 빠르게 넣어도 다 흩어지지 않고, 이어 들어 올리면 소용돌이가 된다', () => {
  const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 100; i++) { if (i % 3 === 0) s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .6);
  for (let i = 0; i < 10; i++) s.update(.05, [hand(V(.45 - i * .05, .91, -.4), V(-3, 0, 0))]);
  s.update(DT, [hand(V(0, .95, -.4), V(0, .6, 0))]); assert.equal(s.vortices.length, 1, `${s.pool.total}`);
});
test('손바닥이 트레이 위 12cm에 있어도 훑어 올리면 소용돌이가 된다', () => { const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .4); s.update(DT, [hand(V(0, 1.02, -.4), V(0, .6, 0))]); assert.equal(s.vortices.length, 1); });
const finger = (ax, ay, az, bx, by, bz, r = .01, v = [0, 0, 0]) => ({ ax, ay, az, bx, by, bz, ra: r, rb: r, vx: v[0], vy: v[1], vz: v[2] });
const solid = (caps, vel = V(0, 0, 0)) => ({ pos: V(9, 9, 9), vel, speed: vel.length(), tip: V(9, 9, 9), caps });
const palmCaps = (z) => [-.06, -.03, 0, .03, .06].map((x) => finger(x, 1.3, z, x, 1.5, z, .022));
test('내쉰 연기는 앞을 막은 손바닥을 뚫지 않는다', () => {
  const s = new Smoke(), h = [solid(palmCaps(-.25))]; for (let i = 0; i < 120; i++) { s.exhale(M, F, K, .7); s.update(DT, h); }
  const cover = s.p.filter((p) => Math.abs(p.x) < .05 && p.y > 1.32 && p.y < 1.48); assert.ok(cover.filter((p) => p.z < -.28).length < cover.length * .08, `${cover.filter((p) => p.z < -.28).length}/${cover.length}`);
  for (const p of s.p) for (const c of h[0].caps) if (p.y > c.ay && p.y < c.by) assert.ok(Math.hypot(p.x - c.ax, p.z - c.az) > .0215);
});
test('손이 지나간 자리의 연기가 끌려간다', () => {
  const mean = (sweep) => { const s = new Smoke(); for (let i = 0; i < 60; i++) { s.exhale(M, F, K, .3); s.update(DT, []); } const x0 = s.p.reduce((a, p) => a + p.x, 0) / s.p.length; for (let i = 0; i < 30; i++) { const x = -.15 + i * .01; s.update(DT, sweep ? [solid([-.35, -.3, -.25, -.2, -.15, -.1].map((z) => finger(x, 1.3, z, x, 1.5, z, .02, [.72, 0, 0])), V(.72, 0, 0))] : []); } return s.p.reduce((a, p) => a + p.x, 0) / s.p.length - x0; };
  assert.ok(mean(true) > mean(false) + .04, `${mean(true)} ${mean(false)}`);
});
test('손가락 하나가 스치면 도넛이 휘고, 손바닥에 부딪히면 흩어진다', () => {
  const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .8); const y = r.pos.y + r.radius, z0 = r.pos.z; s.update(DT, [solid([finger(0, y, z0, 0, y + .08, z0, .008)])]); assert.ok(s.rings.includes(r));
  for (const p of s.p) if (p.y > y) assert.ok(Math.hypot(p.x, p.z - z0) > .0105); const z = r.pos.z - .1; run(s, 1.2, [solid(palmCaps(z))]); assert.ok(!s.rings.includes(r));
});
test('연기 속은 위쪽보다 아래쪽이 어둡다', () => { const s = new Smoke(); for (let i = 0; i < 160; i++) { s.exhale(M, F, K, .15); s.update(DT, []); } const L = [...s.p].sort((a, b) => a.y - b.y), n = L.length / 4 | 0, m = (q) => q.reduce((a, p) => a + p.shade, 0) / q.length; assert.ok(m(L.slice(0, n)) < m(L.slice(-n)) - .05, `${m(L.slice(0, n))} ${m(L.slice(-n))}`); });
const film = (s, key) => s.sheets.strands.filter((q) => q.key === key || String(q.key).startsWith(key + '/')), dots = (s, key) => film(s, key).flatMap((q) => q.rows.flatMap((r) => r.pts));
test('도넛은 이음매 없이 닫힌 막이고 고리를 따라간다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .8); const P = film(s, r)[0].rows.flatMap((q) => q.pts); assert.ok(P.length > 100); for (const p of P) { const d = Math.hypot(Math.hypot(p.x - r.pos.x, p.y - r.pos.y) - r.radius, p.z - r.pos.z); assert.ok(d < .014, `${d}`); } assert.ok(film(s, r).every((q) => q.closed)); });
test('손가락에 닿은 도넛 막은 손가락을 피해 휜다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .8); const y = r.pos.y + r.radius, z = r.pos.z; s.update(DT, [solid([finger(0, y, z, 0, y + .08, z, .008)])]); for (const p of dots(s, r)) if (p.y > y) assert.ok(Math.hypot(p.x, p.z - z) > .0085); });
test('깨진 도넛은 막이 풀려 흩어지다 사라진다', () => { const s = new Smoke(), r = s.addRing(M, F, { k: K }); run(s, .6); s.breakRing(r); run(s, .5); const P = dots(s, r), d = P.map((p) => Math.abs(Math.hypot(p.x - r.pos.x, p.y - r.pos.y) - r.radius)); assert.ok(P.length > 100); assert.ok(Math.max(...d) > .015); run(s, 3); assert.equal(dots(s, r).length, 0); });
test('책상을 향해 세게 불면 부딪혀 옆으로 퍼지고, 책상을 뚫지 않는다', () => { const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.exhale(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K, .7); s.update(DT, []); assert.ok(s.p.every((p) => p.y > .899 || Math.abs(p.x) > .46 || Math.abs(p.z + .4) > .2)); } const x = s.p.filter((p) => p.y < .96).map((p) => Math.abs(p.x)); assert.ok(Math.max(...x) > .1, Math.max(...x)); assert.ok(s.pool.total > 1e-4); });
test('책상 가장자리로 넘친 연기는 아래로 흘러내린다', () => { const s = new Smoke(); s.tray = tray(); let low = 9; for (let i = 0; i < 220; i++) { if (i < 120) s.pour(V(0, 1.2, -.22), V(0, -1, 0), K, V(0, .9, -.24)); s.update(DT, []); for (const p of s.p) if (p.spilled) low = Math.min(low, p.y); } assert.ok(low < .8, low); });
test('덩어리와 소용돌이는 끝나면 남지 않는다', () => { const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 90; i++) { s.pour(V(0, 1.2, -.35), V(0, -1, -.1).normalize(), K); s.update(DT, []); } run(s, .4); s.update(DT, [hand(V(0, .94, -.4), V(0, .6, 0))]); run(s, 1); assert.ok(Math.max(...s.p.filter((p) => p.vortex).map((p) => p.y)) > 1.05); run(s, 9); assert.equal(s.p.length, 0); assert.equal(s.vortices.length, 0); });
const blow = (s, sec) => { for (let t = 0; t < sec; t += DT) { s.exhale(M, F, K, .5); s.update(DT, []); } }, mean = (L, f) => L.reduce((a, p) => a + f(p), 0) / L.length;
test('내쉰 연기는 멈춘 뒤 천천히 위로 뜬다', () => { const s = new Smoke(); blow(s, .6); run(s, .8); const y = mean(s.p, (p) => p.y); run(s, 1); const d = mean(s.p, (p) => p.y) - y; assert.ok(d > .015 && d < .14, d); });
test('내쉰 숨은 앞으로 나가며 넓어지고 속이 차 있다', () => { for (let n = 0; n < 4; n++) { const s = new Smoke(); blow(s, 1.4); const off = (lo, hi) => { const L = s.p.filter((p) => M.z - p.z > lo && M.z - p.z < hi), cx = mean(L, (p) => p.x), cy = mean(L, (p) => p.y); return L.map((p) => Math.hypot(p.x - cx, p.y - cy)).sort((a, b) => a - b); }, near = off(0, .08), far = off(.2, .45); assert.ok(mean(far, (r) => r) > mean(near, (r) => r) * 1.6, `${mean(near, (r) => r)} ${mean(far, (r) => r)}`); const out = far[Math.floor(far.length * .9)]; assert.ok(far.filter((r) => r < out * .5).length > far.length * .15); } });
test('옅게 깔린 연기도 손을 편하게 들어 올리면 소용돌이가 되고, 그냥 스치면 되지 않는다', () => {
  const s = new Smoke(); s.tray = tray(); for (let i = 0; i < 16; i++) { s.pour(V(0, 1, -.4), V(0, -1, 0), K, V(0, .9, -.4)); s.update(DT, []); } run(s, .8); assert.ok(s.pool.total < 4e-4, s.pool.total);
  s.update(DT, [hand(V(0, 1, -.4), V(.6, .1, 0))]); assert.equal(s.vortices.length, 0); s.update(DT, [hand(V(0, 1.08, -.4), V(0, .4, 0))]); assert.equal(s.vortices.length, 1);
});
