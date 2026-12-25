import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { p, run, errors } = await start({ mic: false, shelf: false, prop: true });
check('첫 화면에 소품 안내가 있다', (await p.textContent('main')).includes('소품에는 불을 붙이지 마세요'));
check('손가락을 벌려도 담배가 남는다', await run(async () => { const it = window.it = await G.give('right', 'marlboro'); await G.pinch('right', false); G.dev('right').poseId = 'open'; await G.frame(20); return G.h('right').item === it && it.state === 'held'; }));
check('담배는 검지와 중지 사이에 있다', await run(() => { const h = G.h('right'); return it.world(it.grip, new __ciga.V3()).distanceTo(h.scissorPos) < .02; }));
check('손 인식이 3초 끊겨도 남는다', await run(async () => { G.dev('right').connected = false; const t = __ciga.time; await G.until(() => __ciga.time > t + 3, 5); G.dev('right').connected = true; await G.frame(5); return it.state === 'held'; }));
check('내려놓기를 누르면 놓인다', await run(async () => { __d.hands.left.poseId = 'point'; const b = __ciga.station.buttons.find((b) => b.id === 'putdown'); if (!b.mesh.visible) return false; await G.frame(3); const read = () => G.h('left').poke; await G.move('left', () => G.local(b.c.x, .08, b.c.z), { read }); await G.move('left', () => G.local(b.c.x, .008, b.c.z), { read, speed: .4 }); await G.frame(3); return !G.h('right').item && it.state !== 'held'; }));
check('재떨이에 눌러 끄면 저절로 놓인다', await run(async () => { const s = await G.give('right', 'marlboro'); await G.pinch('right', false); await G.tipDown('right'); await G.move('right', G.local(__ciga.ASH.x, .008, __ciga.ASH.z), { read: () => s.world(s.tip, new __ciga.V3()), max: 120 }); await G.until(() => s.state === 'trash', 3); return s.state === 'trash' && !G.h('right').item; }));
check('끄면 원래대로 놓으면 떨어진다', await run(async () => { __ciga.hold.setProp(false); const s = await G.give('right', 'marlboro'); await G.pinch('right', false); await G.frame(5); return s.state !== 'held'; }));
check('MR에서 손잡이를 놓으면 실제 탁자 높이에 맞춘다', (window_ => window_ === 'ok')(globalThis.MR = await run(async () => {
  const y = __ciga.station.position.y - .06, st = __ciga.station.position, ref = __ciga.refSpace().getOffsetReferenceSpace(new XRRigidTransform({ x: st.x, y, z: st.z })), sq = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ x, y: 0, z }));
  const F = XRFrame.prototype; Object.defineProperty(F, 'detectedPlanes', { configurable: true, get: () => new Set([{ orientation: 'horizontal', planeSpace: ref, polygon: sq }]) });
  G.dev('right').poseId = 'default'; await G.frame(12); const s = __ciga.station; await G.move('right', () => s.localToWorld(s.handleLocal.clone())); await G.pinch('right', true); if (!__ciga.hold.dragging) return 'no drag'; await G.move('right', G.v(G.h('right').pinchPos).add(new __ciga.V3(0, -.04, 0)), { speed: .3 }); await G.pinch('right', false); await G.frame(2);
  return Math.abs(s.position.y - y - .014) < .002 ? 'ok' : `${s.position.y} ${y}`;
})), globalThis.MR);
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
