import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { run, errors } = await start({ mic: false, shelf: false });
// 빼기
await run(async () => { const p = window.pk = __ciga.placeForTest('esse'); await G.until(() => p.state === 'rest' && p.lidK > .9, 4); await G.move('right', () => p.topWorld()); await G.pinch('right', true); window.it = G.h('right').item; window.y0 = G.h('right').pinchPos.y; window.g0 = it.group.position.y; });
const early = await run(async () => { await G.move('right', G.v(G.h('right').pinchPos).setY(y0 + .018), { speed: .15, tol: .002 }); await G.frame(2); return { s: it.state, off: it.group.position.y - g0, moved: G.h('right').pinchPos.y - y0, x: it.group.position.x - it.spot.x }; });
check('빼기: 처음에는 손보다 덜 따라오고 갑 축을 벗어나지 않는다', early.s === 'pull' && early.off > .005 && early.off < early.moved * .75 && Math.abs(early.x) < 1e-6, JSON.stringify(early));
check('빼기: 더 당기면 빠져서 손을 따라온다', await run(async () => { await G.move('right', G.v(G.h('right').pinchPos).setY(y0 + .08), { speed: .3 }); await G.frame(12); return it.state === 'held' && it.world(it.grip, new __ciga.V3()).distanceTo(G.h('right').pos) < .02; }));
await run(async () => { it.comb.light(); });
// 라이터: 엄지 (손가락 자세를 바꿔 엄지를 올리고 내린다)
await run(async () => { await G.move('left', () => __ciga.tools.lighter.group.getWorldPosition(new __ciga.V3())); await G.pinch('left', true); });
const L = await run(async () => {
  const li = __ciga.tools.lighter, h = G.h('left'), d = __d.hands.left, seen = [li.mech.state]; let hi = 0;
  d.poseId = 'fist'; d.updatePinchValue(0); await G.frame(14); const up = new __ciga.V3(0, 1, 0).applyQuaternion(li.relQ), base = h.thumbLocal.dot(up); li.mech.reset(); // 에뮬레이터는 집는 동안 엄지를 못 움직여 주먹 쥔 자세로 바꾼다
  const go = async (to) => { const from = d.fingerPoses.thumb?.weight ?? 0; for (let i = 1; i <= 8; i++) { d.setFingerPose('thumb', 'thumbs-up', from + (to - from) * i / 8); await G.frame(); hi = Math.max(hi, h.thumbLocal.dot(up) - base); if (seen.at(-1) !== li.mech.state) seen.push(li.mech.state); } };
  await go(.8); await go(0); return { seen, hi, held: h.item === li };
});
check('라이터: 엄지를 올리면 열리고 내리면 켜진다', L.seen.join() === 'closed,open,lit' && L.held, JSON.stringify(L));
check('라이터: 놓으면 꺼지고 제자리로 돌아간다', await run(async () => { __d.hands.left.poseId = 'default'; await G.until(() => __ciga.tools.lighter.state === 'rest', 3); return !__ciga.tools.lighter.on && __ciga.tools.lighter.state === 'rest'; }));
// 점화 속도: 빨면서 대면 더 빠르다
const T = await run(async () => { const S = __ciga.smoking, t = {}; for (const act of [false, true]) { const s = __ciga.give('marlboro', G.h('left')); __ciga.hold.release(G.h('left')); s.state = 'lips'; s.lightTest = act; const li = __ciga.tools.lighter; li.state = 'still'; __ciga.station.attach(li.group); li.mech.state = 'lit'; const upd = li.mech.update; li.mech.update = () => {}; await G.frame(2); const t0 = __ciga.time; for (let i = 0; i < 300 && !s.lit; i++) { if (!act) s.state = 'still'; const p = s.world(s.tip, new __ciga.V3()); li.group.position.copy(__ciga.station.worldToLocal(p.sub(new __ciga.V3(0, .015, 0)))).sub(new __ciga.V3(0, .021, 0)); li.group.quaternion.identity(); await G.frame(); } t[act] = __ciga.time - t0; li.mech.update = upd; li.mech.state = 'closed'; li.state = 'rest'; __ciga.hold.remove(s); } return t; });
check('불: 빨면서 대면 1.5배 이상 빨리 붙는다', T.false / T.true >= 1.5, JSON.stringify(T));
// 필터 튕기기
check('재: 끼운 채 엄지로 필터를 튕기면 떨어진다', await run(async () => { __ciga.hold.remove(it); await G.pinch('right', false); const s = window.it = await G.give('right', 'marlboro', { grip: 'scissor' }); s.comb.ash = 10; const h = G.h('right'); await G.frame(4); const before = s.comb.ash; const real = h.update.bind(h); let n = 0; h.update = (dt) => { real(dt); if (n++ % 2) { h.thumb.copy(s.world(s.mouth, new __ciga.V3())); h.thumbSpeed = .8; } }; await G.frame(8); h.update = real; return before > 9 && s.comb.ash < 2; }));
// 입가에서 인식 끊김
const lost = await run(async () => { await G.toMouth('right', it); __d.hands.left.connected = __d.hands.right.connected = false; let worst = 0; const t0 = __ciga.time; while (__ciga.time < t0 + 5) { __d.position.set(Math.sin((__ciga.time - t0) * 2) * .05, 1.5, 0); await G.frame(); worst = Math.max(worst, it.world(it.mouth, new __ciga.V3()).distanceTo(__ciga.head.mouth)); } return { worst, s: it.state }; });
check('입가에서 양손 인식이 5초 끊겨도 입에서 8cm 안에 남는다', lost.worst < .08 && lost.s === 'lips', JSON.stringify(lost));
check('손이 다시 보이고 아직 쥐고 있으면 이어서 잡는다', await run(async () => { __d.position.set(0, 1.5, 0); __d.hands.right.connected = true; return G.until(() => G.h('right')?.item === it, 3); }));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
