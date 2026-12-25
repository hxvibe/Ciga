// 연기 가닥의 생김새를 화면 점으로 잰다
import { check, finish, chromium, GL, url } from './_lib.mjs';
const b = await chromium.launch({ args: GL }), p = await b.newPage({ viewport: { width: 400, height: 400 } }), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.route('**/look.html', (r) => r.fulfill({ contentType: 'text/html', body: `<script type="module">
Math.random = () => .37; // 결의 시작 위치를 고정한다
import * as THREE from '/vendor/three.js'; import { Smoke } from '/src/smoke.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(400, 400, false); const cam = new THREE.PerspectiveCamera(40, 1, .01, 10); cam.position.set(0, 1, .4); cam.updateMatrixWorld();
const gl = r.getContext(), px = new Uint8Array(400 * 400 * 4);
// 반지름 R인 연기 관. handZ: 그 앞이나 뒤에 놓인 손가락(깊이만 기록)
window.look = ({ R = .04, handZ = null }) => {
  const scene = new THREE.Scene(), s = new Smoke(); scene.background = new THREE.Color(0); scene.add(s.mesh);
  const tube = () => s.sheets.shape('t', 0, 10, 16, 3e-5, (i, l, q) => { const a = l / 16 * Math.PI * 2; q.x = Math.cos(a) * R; q.y = 1 + (i - 4.5) * .02; q.z = Math.sin(a) * R; }); tube(); s.update(.01, []);
  if (handZ !== null) { const h = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .4), new THREE.MeshBasicMaterial({ colorWrite: false })); h.position.set(0, 1, handZ); h.renderOrder = -5; scene.add(h); }
  r.render(scene, cam); gl.readPixels(0, 0, 400, 400, gl.RGBA, gl.UNSIGNED_BYTE, px); const at = (x) => { let sum = 0; const v = new THREE.Vector3(x, 1, 0).project(cam), X = Math.round((v.x * .5 + .5) * 400); for (let y = 170; y < 230; y++) sum += px[(y * 400 + X) * 4]; return sum / 60; };
  let edge = 0; for (let x = R * .85; x < R * 1.05; x += .0008) edge = Math.max(edge, at(x)); return { mid: at(0), side: at(.02), edge };
}; </script>` }));
await p.goto(await url('/look.html')); await p.waitForFunction(() => window.look); const look = (o) => p.evaluate((o) => window.look(o), o);
const a = await look({}), wide = await look({ R: .06 }), behind = await look({ handZ: .15 }), front = await look({ handZ: -.15 }), J = JSON.stringify;
check('가장자리가 선으로 끝나지 않고 가운데에서 바깥으로 옅어진다', a.mid > 8 && a.side < a.mid && a.edge < a.mid * .4, J(a));
check('같은 양이 넓게 퍼지면 옅어진다', wide.mid < a.mid * .9, J([a, wide]));
check('손가락 뒤의 연기는 가려진다', behind.mid < 2 && Math.abs(behind.side - a.side) < 3, J([a, behind]));
check('손가락 앞의 연기는 그대로 보인다', Math.abs(front.mid - a.mid) < 3, J([a, front]));
check('셰이더 오류가 없다', !errors.length, errors.join(' | ')); finish();
