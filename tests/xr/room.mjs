// 공간 설정: 진짜 책상 위에 트레이가 놓이고, 진짜 가구에도 물건이 부딪힌다
import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { run, errors, shot } = await start({ mic: false, shelf: false, mode: 'mr', init: `(() => { window.ROOM = { planes: [], meshes: [] }; const P = XRSystem.prototype.requestSession; XRSystem.prototype.requestSession = function (m, o) { window.ASKED = o; return P.call(this, m, o); }; const F = XRFrame.prototype; for (const k of ['Planes', 'Meshes']) Object.defineProperty(F, 'detected' + k, { configurable: true, get: () => new Set(ROOM[k.toLowerCase()]) }); XRSession.prototype.initiateRoomCapture = async () => { window.CAPTURE = (window.CAPTURE || 0) + 1; }; })()` });
check('공간 설정(면과 그물)을 요청한다', await run(() => ['plane-detection', 'mesh-detection'].every((f) => ASKED.optionalFeatures.includes(f))));
check('공간 설정이 비어 있으면 한 번만 설정을 띄운다', await run(async () => { await G.until(() => window.CAPTURE, 7); await G.until(() => false, 1.5); return window.CAPTURE === 1; }), await run(() => String(window.CAPTURE)));
const A = await run(async () => {
  const at = (x, y, z) => __ciga.refSpace().getOffsetReferenceSpace(new XRRigidTransform({ x, y, z })), poly = (w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ x: x * w / 2, y: 0, z: z * d / 2 }));
  ROOM.planes = [{ planeSpace: at(.2, .74, -.75), polygon: poly(1.6, .8), semanticLabel: 'desk', lastChangedTime: 1 }, { planeSpace: at(0, 0, 0), polygon: poly(4, 4), semanticLabel: 'floor', lastChangedTime: 1 }];
  ROOM.meshes = [{ meshSpace: at(.7, .45, .1), vertices: new Float32Array([-.25, 0, -.25, .25, 0, -.25, .25, 0, .25, -.25, 0, .25]), indices: new Uint32Array([0, 2, 1, 0, 3, 2]), semanticLabel: 'global mesh', lastChangedTime: 1 }];
  await G.until(() => Math.abs(__ciga.station.position.y - .754) < .002, 3); await G.frame(4); const s = __ciga.station.position; return { x: s.x, y: s.y, z: s.z, r: __ciga.station.rotation.y, say: __ciga.notice };
});
check('늦게 들어온 책상 위로 트레이가 옮겨 간다', Math.abs(A.y - .754) < .002 && Math.abs(A.z + .625) < .02 && Math.abs(A.r) < .02, JSON.stringify(A)); await shot('room');
const B = await run(async () => { const s = await G.give('right', 'marlboro', { lit: false }); await G.move('right', new __ciga.V3(.7, .75, .1), { tol: .03, speed: 2 }); await G.frame(4); await G.pinch('right', false); let y = 9; await G.until(() => { y = s.group.getWorldPosition(new __ciga.V3()).y; return __ciga.physics.things.get(s).touch; }, 3); return { y }; });
check('놓은 담배가 진짜 의자 위에 떨어진다', Math.abs(B.y - .454) < .03, JSON.stringify(B));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
