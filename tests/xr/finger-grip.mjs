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
const P = await run(async () => { // 엄지와 검지로 집었다가 엄지만 뗀다
  __ciga.hold.remove(it); const s = window.it = await G.give('left', 'marlboro'), h = G.h('left'); const d = G.dev('left'); await G.frame(6); d.poseId = 'peace'; d.setFingerPose('index', 'flat', .9); d.setFingerPose('middle', 'flat', .9); d.updatePinchValue(0); await G.until(() => !h.pinch || h.grip === 'scissor', 3); await G.frame(12); return { got: h.item === s, grip: h.grip, gap: h.gap, s: s.state };
});
check('집은 담배에서 엄지를 떼면 검지와 중지 사이에 끼워진다', P.got && P.grip === 'scissor', JSON.stringify(P));
check('끼운 채 엄지와 검지로 다시 집을 수 있다', await run(async () => { const h = G.h('left'); await G.pinch('left', true); G.dev('left').setFingerPose('middle', 'peace', 1); await G.frame(12); return h.item === it && it.state === 'held'; }), await run(() => JSON.stringify({ g: G.h('left').grip, p: G.h('left').pinch, gap: G.h('left').gap, s: it.state })));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
