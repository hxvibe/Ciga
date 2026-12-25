import * as THREE from '../vendor/three.js';
import { Hand } from './input.js';
import { Station, TRAY, ASH } from './station.js';
import { Shelf } from './shelf.js';
import { Flame, Pack } from './items.js';
import { enabledProducts } from './products.js';
import { Smoke } from './smoke.js';
import { buildWorld } from './world.js';
import { createInteraction } from './interact.js';
import { createSmoking } from './smoking.js';
import { Physics, loadPhysics } from './physics.js';
import { Room, trayOn, inside } from './room.js';
import { openMic } from './mic.js';
import { Calibrator } from './calibration.js';
import { BreathDetector, STEP } from './breath.js';
import { initAudio, audioContext, setLoop } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, $ = (id) => document.getElementById(id);
const a = V();

/* ---------- 장면 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1); $('view').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, .01, 400);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new THREE.RoomEnvironment(), .04).texture;
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1), key = new THREE.DirectionalLight(0xfff1dd, 1.2), flameLight = new THREE.PointLight(0xff9440, 0, 1.6, 1); key.position.set(.6, 2, 1); scene.add(hemi, key, flameLight);
const world = buildWorld(), station = new Station(), products = enabledProducts(), shelf = new Shelf(products), smoke = new Smoke(), flame = new Flame(1);
shelf.position.set(0, .12, .0); shelf.rotation.x = -.1; station.add(shelf); smoke.tray = { object: station, w: TRAY.w, d: TRAY.d };
// 깔리는 연기의 바닥: 트레이와, 공간 설정에서 읽은 진짜 책상
function layDesk() {
  const y = station.position.y - .014, desk = mode === 'mr' && room.heightAt({ x: station.position.x, y, z: station.position.z }, .03), p = V(), on = (x, z) => Math.abs(x) < TRAY.w / 2 && Math.abs(z) < TRAY.d / 2, real = (x, z) => { station.localToWorld(p.set(x, 0, z)); return inside(desk.poly, p.x, p.z); };
  smoke.laid = smoke.tray; if (desk) smoke.pool.shape((x, z) => on(x, z) || real(x, z), (x, z) => (on(x, z) ? 0 : .013)); else smoke.pool.shape(on); laidAt = station.position.clone(); laidTurn = station.rotation.y; laidKey = room.key; blockT = 0;
}
function tendDesk() { // 트레이나 방이 바뀌면 다시 재고, 놓인 물건을 돌아 흐르게 한다
  if (!hold.dragging && (!laidAt || laidAt.distanceTo(station.position) > .002 || Math.abs(laidTurn - station.rotation.y) > .005 || laidKey !== room.key)) layDesk();
  blockT -= dt; if (blockT > 0) return; blockT = .3; const L = [{ x: ASH.pos.x, z: ASH.pos.z, r: .058 }]; for (const it of ctx.items) if (['rest', 'fall'].includes(it.state) && it.rigid) { const p = station.worldToLocal(it.group.getWorldPosition(V())); if (p.y > -.03 && p.y < .06) L.push({ x: p.x, z: p.z, r: it instanceof Pack ? .032 : .02 }); } smoke.pool.block(L);
} scene.add(world, station, smoke.mesh, flame);

/* ---------- 손 ---------- */
const url = (p) => new URL(p, document.baseURI).href, skin = new THREE.MeshStandardMaterial({ color: 0xc58a68, roughness: .62 });
const occluder = new THREE.MeshBasicMaterial({ colorWrite: false }); // MR: 실제 손이 가상 물체를 가리도록 깊이만 기록
let laidAt = null, laidTurn = 0, laidKey = '', blockT = 0, mode = null, placed = false, onDesk = false, frames = 0, time = 0, dt = .014, notice = '', noticeT = 0;
const handMeshes = new Set(), styleHand = (m) => { m.material = mode === 'mr' ? occluder : skin; m.renderOrder = mode === 'mr' ? -5 : 0; };
const handFactory = new THREE.XRHandModelFactory(null, (o) => o.traverse((m) => { if (m.isSkinnedMesh) { handMeshes.add(m); styleHand(m); } })).setPath(url('assets/generic-hand/'));
const ctrlFactory = new THREE.XRControllerModelFactory(new THREE.GLTFLoader()).setPath(url('assets'));
const hands = [0, 1].map((i) => new Hand(renderer, scene, i, handFactory, ctrlFactory));
const head = { pos: V(0, 1.4, 0), prev: V(), vel: V(), quat: new THREE.Quaternion(), fwd: V(0, 0, -1), mouth: V() };

const say = (t, s = 3.5) => { notice = t; noticeT = s; };
await loadPhysics(); const physics = new Physics(), room = new Room(scene, physics); physics.setTray(station.solids());
const ctx = { scene, station, shelf, smoke, hands, head, flame, flameLight, say, physics, room, mic: null, detector: null, focus: null };
const hold = createInteraction(ctx), smoking = createSmoking(ctx, hold), { lungs } = smoking;

// 트레이 자리. MR이고 공간 설정에 책상이 있으면 그 책상 위, 아니면 앞에 띄운다
function placeStation() {
  a.copy(head.fwd).setY(0).normalize(); if (!(a.lengthSq() > .5)) a.set(0, 0, -1);
  const desk = mode === 'mr' && trayOn(room.desks, head.pos, a, TRAY); onDesk = !!desk;
  if (desk) { station.position.set(desk.x, 0, desk.z); hold.planeY(desk.y + .014); station.rotation.y = desk.yaw; }
  else { station.position.copy(head.pos).addScaledVector(a, .56); hold.planeY(clamp(head.pos.y - .5, .5, 1.12)); station.rotation.y = Math.atan2(-a.x, -a.z); } station.updateMatrixWorld(true);
  world.position.set(head.pos.x, 0, head.pos.z); world.rotation.y = station.rotation.y; placed = true;
}
// 공간 설정은 시작하고 조금 뒤에 들어온다. 그때 아직 트레이를 옮기지 않았으면 진짜 책상으로 옮긴다
function readRoom(xr) {
  if (mode !== 'mr') return; if (room.update(xr, renderer.xr.getReferenceSpace(), dt) === 'ask') { say('방의 공간 설정이 없어요. 설정하면 진짜 책상과 바닥에 물건이 놓여요.', 7); renderer.xr.getSession()?.initiateRoomCapture?.().catch(() => {}); }
  if (!room.changed) return; room.changed = false; if (placed && !onDesk && !hold.moved && trayOn(room.desks, head.pos, a.copy(head.fwd).setY(0).normalize(), TRAY)) { placeStation(); say('진짜 책상 위에 트레이를 놓았어요.', 4); }
}

/* ---------- 안내판 ---------- */
const TIPS = {
  pick: '진열장에서 갑을 집어 트레이에 놓으세요.\n트레이는 앞쪽 금색 손잡이로 옮겨요.', pull: '갑 위쪽 필터를 집어 위로 뽑으세요.',
  light: '라이터를 쥐고 엄지로 뚜껑을 젖힌 뒤 바퀴를 굴려 켜세요. 입에 물고 빨면서 대면 빨리 붙어요.', cut: '시가 머리(무는 쪽)를 커터 구멍에 대서 자르세요.',
  insert: '스틱 끝을 기기 구멍에 꽂으세요.', heat: '예열 중이에요.', done: '다 탔어요. 재떨이 위에서 놓으면 버려져요.', doneHeated: '다 피웠어요. 스틱을 빼서 재떨이에 버리세요.',
};
function board(dt) {
  noticeT -= dt; const held = hands.map((h) => h.item).find((i) => i?.type === 'smoke') || ctx.items.find((i) => i.state === 'lips'), pack = hands.map((h) => h.item).find((i) => i instanceof Pack) || hold.packs()[0];
  const p = held?.product || pack?.product; let title = p?.name ?? '담배를 고르세요', sub = p?.maker ?? '', hint = pack ? TIPS.pull : TIPS.pick;
  if (held?.isDevice) { title = held.name ?? title; const s = held.heater.state; hint = s === 'empty' ? TIPS.insert : s === 'done' ? TIPS.doneHeated : s === 'ready' ? breathTip() : TIPS.heat; }
  else if (held) hint = held.heated ? (held.used ? TIPS.done : TIPS.insert) : !held.cut ? TIPS.cut : held.spent ? TIPS.done : held.lit ? breathTip() : TIPS.light;
  station.drawBoard({ title, sub, hint: noticeT > 0 ? notice : hint }); station.drawGauge(smoking.gauge());
}
const breathTip = () => (lungs.mode === 'mic' ? '입에 대면 연기를 머금어요. 입에서 떼고 "후-" 불면 나오고, 촛불을 끄듯 "훅" 끊으면 도넛이 돼요.' : '입에 대면 연기를 머금고, 떼면 저절로 내쉬어요.\n짧게 빨면 도넛이 돼요.') + '\n끄려면 재떨이 바닥에 끝을 누르세요.';

/* ---------- 매 프레임 ---------- */
let last = 0, cal = null;
function frame(now, xr) {
  const real = Math.max(.001, (now - last) / 1000); dt = clamp(real, .001, .05); last = now; time += dt;
  if (cal && ctx.mic) calibrating();
  if (renderer.xr.isPresenting) {
    const pose = xr?.getViewerPose(renderer.xr.getReferenceSpace());
    if (pose) {
      const p = pose.transform.position, o = pose.transform.orientation; head.pos.set(p.x, p.y, p.z); head.quat.set(o.x, o.y, o.z, o.w); head.fwd.set(0, 0, -1).applyQuaternion(head.quat); head.mouth.set(0, -.075, -.03).applyQuaternion(head.quat).add(head.pos);
      if (frames === 0) head.prev.copy(head.pos); head.vel.lerp(a.subVectors(head.pos, head.prev).divideScalar(dt), .4); head.prev.copy(head.pos); if (!placed && frames > 8) placeStation(); frames++;
    }
    readRoom(xr);
  } else preview();
  station.setHeight(station.position.y); station.updateMatrixWorld(); hold.update(dt, placed); tendDesk(); smoke.pace(dt); smoking.update(dt); board(dt); renderer.render(scene, camera);
}

/* ---------- 첫 화면 ---------- */
function resize() { if (renderer.xr.isPresenting) return; const el = $('view'), w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
function preview() { const s = Math.sin(time * .16) * .1, wide = Math.max(1, 1.05 / camera.aspect); camera.position.set(s, 1.4, 1.34 * wide); camera.lookAt(0, 1.15, -.05); head.pos.set(0, 1.4, 6); head.mouth.set(0, 1.3, 6); }
function landing() { mode = null; room.reset(); placed = false; look(); shelf.folded = false; station.position.set(0, .82, 0); station.rotation.y = 0; world.position.set(0, 0, .5); world.rotation.y = 0; station.updateMatrixWorld(true); }
function look() {
  const mr = mode === 'mr'; world.visible = !mr; station.table.visible = !mr; scene.environmentIntensity = mr ? .75 : .32; hemi.intensity = mr ? 1.3 : .35; key.intensity = mr ? 1.5 : .7;
  smoke.material.uniforms.tint.value.set(mr ? 0xe6e8ec : 0xb4b9c6); smoke.pool.material.uniforms.tint.value.set(mr ? 0xe6e8ec : 0xb4b9c6); smoke.sheets.material.uniforms.tint.value.set(mr ? 0xeef0f5 : 0xc3c9d6); handMeshes.forEach(styleHand); setLoop('city', mode === 'vr' ? .5 : 0);
}

const phase = (p, text) => { document.body.dataset.phase = p; $('breath').textContent = text; };
async function calibrate() {
  $('mic').disabled = true;
  try {
    initAudio(); await audioContext().resume();
    if (!ctx.mic) { ctx.mic = await openMic(audioContext()); ctx.mic.onlost = () => { ctx.mic = ctx.detector = cal = null; if (lungs.mode === 'mic') { lungs.micLost(); say('마이크가 끊겨서 자동으로 내쉬게 바꿨어요.', 6); } $('mic').disabled = false; phase('lost', '마이크가 끊겼어요. 다시 맞추거나 그대로 시작하세요.'); }; }
    ctx.detector = null; cal = new Calibrator(); phase(cal.phase, cal.text);
  } catch (e) { console.warn(e.name || e); $('mic').disabled = false; phase('nomic', '마이크를 쓸 수 없어요. 그대로 시작하면 저절로 내쉬어요.'); }
}
function calibrating() {
  const before = cal.phase; let r = null; for (const level of ctx.mic.read()) if (!r) r = cal.push(level, STEP);
  if (r) { cal = null; $('mic').disabled = false; $('mic').textContent = '숨 다시 맞추기'; if (r.ok) { ctx.detector = new BreathDetector(r); phase('ok', '숨을 맞췄어요. MR이나 VR로 시작하세요.'); } else phase('unclear', '숨소리와 주변 소리가 구분되지 않아요. 더 조용한 곳에서 다시 맞추거나 그대로 시작하세요.'); }
  else if (cal.phase !== before) phase(cal.phase, cal.text);
}

async function start(m) {
  try {
    initAudio(); const session = await navigator.xr.requestSession(m === 'mr' ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', ...(m === 'mr' ? ['plane-detection', 'mesh-detection'] : [])] });
    cal = null; $('mic').disabled = false; mode = m; placed = onDesk = hold.moved = false; frames = 0; room.reset(); hold.reset(); hold.setProp($('prop').checked); noticeT = 0; shelf.folded = false; smoking.setMode(ctx.mic && ctx.detector ? 'mic' : 'auto'); look();
    session.addEventListener('end', () => { for (const h of hands) { h.src = null; h.item = null; } hold.dragging = null; hold.reset(); for (const l of ['draw', 'crackle', 'flame', 'exhale']) setLoop(l, 0); smoking.setMode('auto'); landing(); resize(); });
    await renderer.xr.setSession(session); renderer.xr.getReferenceSpace()?.addEventListener('reset', () => { placed = false; frames = 0; room.reset(); });
  } catch (e) { console.error(e); landing(); $('status').textContent = `시작하지 못했어요: ${e.message}`; }
}
$('mic').onclick = calibrate; $('mr').onclick = () => start('mr'); $('vr').onclick = () => start('vr');

(async () => {
  const st = $('status');
  if (!navigator.xr) { st.textContent = window.isSecureContext ? '이 브라우저는 WebXR을 지원하지 않아요. Meta Quest 3의 브라우저에서 이 주소를 열어 주세요.' : 'WebXR은 HTTPS 주소에서만 동작해요. https:// 로 열어 주세요.'; return; }
  const [ar, vr] = await Promise.all(['immersive-ar', 'immersive-vr'].map((m) => navigator.xr.isSessionSupported(m).catch(() => false))); $('mr').disabled = !ar; $('vr').disabled = !vr;
  st.textContent = ar && vr ? '앉아서도 서서도 할 수 있어요.' : ar || vr ? `이 기기에서는 ${ar ? 'MR' : 'VR'}만 쓸 수 있어요.` : 'VR 헤드셋이 없어요. Meta Quest 3의 브라우저에서 이 주소를 열어 주세요.';
})();
new ResizeObserver(resize).observe($('view')); resize(); landing(); renderer.setAnimationLoop(frame);

// 자동 시험과 문제 확인용
const byId = (id) => products.find((p) => p.id === id); smoking.kind = (id) => smoking.use(byId(id));
window.__ciga = {
  camera: () => renderer.xr.getCamera(), scene, THREE, endXR: () => renderer.xr.getSession()?.end(), refSpace: () => renderer.xr.getReferenceSpace(),
  placeForTest(id) { const p = new Pack(byId(id)); ctx.items.push(p); station.add(p.group); p.group.position.set(-.3, .02, -.12); p.group.updateMatrixWorld(true); const f = shelf.folded; shelf.folded = true; hold.placePack(p); shelf.folded = f; return p; },
  station, shelf, hands, head, smoke, lungs, hold, smoking, products, physics, room, V3: THREE.Vector3, Q4: THREE.Quaternion, ASH: ASH.pos, info: renderer.info, ctx,
  get tools() { return ctx.tools; }, get items() { return ctx.items; }, get mode() { return mode; }, get placed() { return placed; }, get frames() { return frames; }, get time() { return time; }, get dt() { return dt; }, get notice() { return noticeT > 0 ? notice : ''; },
  give(id, hand, grip) { const it = hold.newStick(byId(id)); scene.add(it.group); it.group.position.copy(hand.pos); it.group.updateMatrixWorld(); hold.grab(it, hand, grip); return it; },
};
