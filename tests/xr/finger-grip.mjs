import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { run, errors, shot } = await start({ mic: false, shelf: false, mode: 'vr' });
// 검지와 중지 사이 간격을 원하는 만큼 둔다. 0: 붙임, 1: 벌림(peace)
await run(() => { G.v2 = async (s, k) => { const d = G.dev(s); d.poseId = 'peace'; d.setFingerPose('index', 'flat', 1 - k); d.setFingerPose('middle', 'flat', 1 - k); await G.frame(4); }; G.at = (it, z) => it.world(new __ciga.V3(0, 0, z), new __ciga.V3()); });
const T = await run(async () => { // 왼손으로 든 담배를 오른손 검지와 중지 사이에 밀어 넣는다
  const it = window.it = await G.give('left', 'marlboro'), h = G.h('right'); await G.v2('right', .25); const gap = h.gap;
  // 손등이 담배 끝 쪽을 보게 돌린다
  const a = h.dorsal.clone(), b = new __ciga.V3(0, 0, 1).applyQuaternion(it.group.quaternion), q = new __ciga.Q4().setFromUnitVectors(a, b), d = G.dev('right'), q2 = q.multiply(new __ciga.Q4(d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w)); d.quaternion.set(q2.x, q2.y, q2.z, q2.w); await G.frame(4);
  await G.move('right', () => G.at(it, it.grip.z + .02), { read: () => h.scissorPos, speed: .4, stop: () => h.item === it }); await G.frame(20); return { gap, got: h.item === it, grip: h.grip, left: G.h('left').item === null, s: it.state };
});
check('다른 손에 든 담배를 검지와 중지 사이에 넣으면 끼워진다', T.got && T.grip === 'scissor' && T.left && T.s === 'held', JSON.stringify(T));
check('끼운 담배는 두 손가락 사이에 있고 손등 쪽으로 뻗는다', await run(async () => { await G.frame(20); const h = G.h('right'), p = G.at(it, it.grip.z), dir = new __ciga.V3(0, 0, 1).applyQuaternion(it.group.quaternion); return p.distanceTo(h.scissorPos) < .012 && dir.dot(h.dorsal) > .8; })); await shot('scissor');
check('손을 움직여도 빠지지 않는다', await run(async () => { await G.move('right', G.v(__ciga.head.pos).add(new __ciga.V3(.2, -.2, -.4))); await G.turn('right', [0, 1, 0], .8, .5); return G.h('right').item === it; }));
check('두 손가락을 벌리면 놓는다', await run(async () => { await G.v2('right', 1); await G.frame(10); return G.h('right').item === null && it.state !== 'held'; }));
// 중지를 검지에 붙이고(실제 담배 쥐는 손), 엄지와 검지를 sec초 동안 편다. 헤드셋이 준 관절 자리를 그만큼 옮긴다
await run(() => { const V3 = __ciga.V3; G.bend = (s) => { const h = G.h(s), o = { thumb: 0, index: 0 }, read = Object.getPrototypeOf(h).readHand; h.readHand = function (j, dt) {
  const w = j.wrist, at = (x, y, z) => new V3(x, y, z).applyQuaternion(w.quaternion), side = s === 'left' ? 1 : -1; for (const n of ['tip', 'phalanx-distal', 'phalanx-intermediate']) j['middle-finger-' + n].position.copy(j['index-finger-' + n].position).add(at(-side * (.019 + (o.spread || 0)), 0, 0));
  j['thumb-tip'].position.add(at(0, -1, 0).multiplyScalar(o.thumb)); j['index-finger-tip'].position.add(at(0, 1, 0).multiplyScalar(o.index)); read.call(this, j, dt); }; return o; };
  G.open = async (o, to, sec) => { const t0 = __ciga.time; let k; do { k = Math.min(1, (__ciga.time - t0) / sec); o.thumb = to.thumb * k; o.index = to.index * k; o.spread = (to.spread || 0) * k; await G.frame(); } while (k < 1); await G.frame(6); }; });
const P = await run(async () => { __ciga.hold.remove(it); const s = window.it = await G.give('left', 'marlboro'), h = G.h('left'), o = window.bent = G.bend('left'); await G.frame(6); const gap = h.gap; await G.open(o, { thumb: .035, index: .003 }, .4); return { got: h.item === s, grip: h.grip, gap, s: s.state }; });
check('집은 담배에서 엄지만 천천히 떼면 검지와 중지 사이에 끼워진다', P.got && P.grip === 'scissor', JSON.stringify(P));
const Q = await run(async () => { const h = G.h('left'); await G.open(bent, { thumb: 0, index: 0 }, .2); const kept = h.item === it; await G.frame(10); await G.open(bent, { thumb: .02, index: .015, spread: .016 }, .12); return { kept, s: it.state, item: !!h.item }; });
check('다시 집었다가 손을 펴면 놓인다', Q.kept && !Q.item && Q.s !== 'held', JSON.stringify(Q));
const R = await run(async () => { delete G.h('left').readHand; await G.pinch('left', false); const s = await G.give('left', 'marlboro'), h = G.h('left'), o = G.bend('left'); await G.frame(20); const rest = h.reach, t0 = __ciga.time; let left = null; const w = G.until(() => !h.item && (left ??= __ciga.time - t0, true), 2); await G.open(o, { thumb: .015, index: .015 }, .1); const now = h.reach; await w; return { left, rest, now, grip: h.grip, pinch: h.pinch, sc: h.scissor, gap: h.gap, s: s.state }; });
check('두 손가락을 3cm만 벌려도 바로 빠진다', R.left !== null && R.left < .35, JSON.stringify(R));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
