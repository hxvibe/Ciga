// 손 가림: 헤드셋이 잰 손 크기와 가려지는 모양이 같은지 화면 점으로 잰다
import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const init = () => { // 손 크기를 바꾼다. 관절 위치는 손목을 중심으로, 두께는 따로
  window.__size = { k: 1, fat: 1 }; const orig = XRFrame.prototype.getJointPose; let w = null;
  XRFrame.prototype.getJointPose = function (j, ref) { const p = orig.call(this, j, ref); if (!p) return p; const m = Float32Array.from(p.transform.matrix); if (j.jointName === 'wrist') w = [m[12], m[13], m[14]]; else for (let i = 0; i < 3; i++) m[12 + i] = w[i] + (m[12 + i] - w[i]) * __size.k; return { transform: { matrix: m, position: p.transform.position, orientation: p.transform.orientation }, radius: p.radius * __size.k * __size.fat }; };
};
const { p, run, errors, shot } = await start({ mode: 'mr', mic: false, shelf: false, init, view: { width: 1440, height: 900 } });
await run(async () => { const { THREE: T, scene } = __ciga; __d.position.set(0, 1.5, 0); const d = G.dev('right'); d.poseId = 'fist'; d.position.set(.0, 1.4, -.26); const q = new T.Quaternion().setFromEuler(new T.Euler(1.45, 0, 0)); d.quaternion.set(q.x, q.y, q.z, q.w);
  const wall = window.__wall = new T.Mesh(new T.PlaneGeometry(3, 3), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); wall.position.set(0, 1.5, -.6); scene.add(wall); __ciga.station.visible = false; G.dev('left').position.set(-1, .3, .5); await G.frame(10); });
// 손가락 마디를 가로지르는 줄에서 벽이 가려진 폭(m)을 잰다
async function width(joint) {
  const img = (await p.screenshot()).toString('base64');
  return run(async ({ img, joint }) => {
    const T = __ciga.THREE, h = G.h('right'), J = h.hand.joints, i = new Image(); i.src = 'data:image/png;base64,' + img; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const r = document.querySelector('canvas').getBoundingClientRect(), cam = __ciga.camera().cameras[0], o = J[joint], next = J[joint.replace('intermediate', 'distal').replace('proximal', 'intermediate')], mid = o.position.clone().lerp(next.position, .5), along = next.position.clone().sub(o.position).normalize(), view = mid.clone().sub(new T.Vector3().setFromMatrixPosition(cam.matrixWorld)).normalize(), side = along.cross(view).normalize();
    const vp = window.__vp ??= (() => { const v = cam.viewport; return { w: v.z, h: v.w, x: v.x, y: v.y }; })();
    const lum = (s) => { const q = mid.clone().addScaledVector(side, s).project(cam), X = r.left + (vp.x + (q.x * .5 + .5) * vp.w) * r.width / __cw, Y = r.top + (__ch - vp.y - (q.y * .5 + .5) * vp.h) * r.height / __ch; return g.getImageData(Math.round(X), Math.round(Y), 1, 1).data[0]; };
    const cv = document.querySelector('canvas'); window.__cw = cv.width; window.__ch = cv.height; let a = 0, b = 0; if (lum(0) > 128) return { seen: 0, want: 0, note: 'open' }; while (a < .03 && lum(a) < 128) a += .0002; while (b < .03 && lum(-b) < 128) b += .0002; return { seen: a + b, want: o.jointRadius + next.jointRadius };
  }, { img, joint });
}
for (const [k, fat, name] of [[1, 1, '보통 손'], [1.2, 1, '20% 큰 손'], [.85, 1, '15% 작은 손'], [1, 1.2, '손가락이 굵은 손']]) {
  await run(async ({ k, fat }) => { __size.k = k; __size.fat = fat; await G.frame(8); }, { k, fat });
  for (const j of ['index-finger-phalanx-intermediate', 'pinky-finger-phalanx-intermediate']) {
    await run(async (f) => { const d = G.dev('right'); for (const n of ['index', 'middle', 'ring', 'pinky']) d.setFingerPose(n, n === f ? 'open' : 'fist', 1); await G.frame(6); }, j.split('-')[0]); const m = await width(j); check(`${name}: ${j.split('-')[0]} 가림 폭이 실제 두께와 1.2mm 안에서 같다`, Math.abs(m.seen - m.want) < .0012, `가림 ${(m.seen * 1000).toFixed(1)}mm, 실제 ${(m.want * 1000).toFixed(1)}mm ${m.note ?? ''}`); }
  await shot('fit-' + k + '-' + fat);
}
check('손보다 앞에 있는 물체는 가려지지 않는다', await run(async () => { __wall.position.z = -.2; await G.frame(3); return true; }) && (await width('index-finger-phalanx-intermediate')).note === 'open');
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
