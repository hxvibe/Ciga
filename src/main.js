import * as THREE from '../vendor/three.js';
import { Hand } from './input.js';
import { Station, TRAY, ASH } from './station.js';
import { KINDS, KIND_IDS, M, Stick, Pipe, Vape, HookahHose, Lighter, Match, Cutter, Flame } from './items.js';
import { Smoke } from './smoke.js';
import { buildWorld } from './world.js';
import { initAudio, setLoop, sfx, toggleMute } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const UP = V(0, 1, 0);

/* ---------- 장면 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .01, 400);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new THREE.RoomEnvironment(), .04).texture;
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1);
const key = new THREE.DirectionalLight(0xfff1dd, 1.2); key.position.set(.6, 2, 1);
const flameLight = new THREE.PointLight(0xff9440, 0, 1.6, 1);
scene.add(hemi, key, flameLight);

const world = buildWorld(); scene.add(world);
const station = new Station(); scene.add(station);
const smoke = new Smoke(); scene.add(smoke.mesh);

/* ---------- 손 ---------- */
const url = (p) => new URL(p, document.baseURI).href;
const skin = new THREE.MeshStandardMaterial({ color: 0xc58a68, roughness: .62 });
const occluder = new THREE.MeshBasicMaterial({ colorWrite: false }); // MR: 실제 손이 가상 물체를 가리도록 깊이만 기록
let mode = null; // 'mr' | 'vr' | null
const handMeshes = new Set();
const styleHand = (m) => { m.material = mode === 'mr' ? occluder : skin; m.renderOrder = mode === 'mr' ? -5 : 0; };
const handFactory = new THREE.XRHandModelFactory(null, (o) => o.traverse((m) => { if (m.isSkinnedMesh) { handMeshes.add(m); styleHand(m); } })).setPath(url('assets/generic-hand/'));
const ctrlFactory = new THREE.XRControllerModelFactory(new THREE.GLTFLoader()).setPath(url('assets'));
const hands = [0, 1].map((i) => new Hand(renderer, scene, i, handFactory, ctrlFactory));

/* ---------- 게임 상태 ---------- */
let items = [], ashBits = [], T = 0;
const head = { pos: V(0, 1.4, 0), quat: Q(), fwd: V(0, 0, -1), mouth: V() };
const breath = { lung: 0, puffT: 0, kind: 'king', out: 0, outDur: 1, outT: 0, wait: 0, acc: 0, must: false, active: null, lipsT: 0 };
const store = (() => { try { return JSON.parse(localStorage.getItem('ciga')) || {}; } catch { return {}; } })();
const stats = { puffs: store.puffs || 0, rings: store.rings || 0, tried: (store.tried || []).filter((k) => KINDS[k]) };
const save = () => { try { localStorage.setItem('ciga', JSON.stringify(stats)); } catch { /* 저장 불가 환경 */ } };
let focus = null, hover = null, notice = '', noticeT = 0, dragging = null, placed = false, frames = 0;
const say = (t, s = 3.5) => { notice = t; noticeT = s; };

const tools = {};
function addTool(name, item, x, y, z, dir, up) {
  item.home = { pos: V(x, y, z), quat: basis(Q(), dir, up) };
  item.group.position.copy(item.home.pos); item.group.quaternion.copy(item.home.quat);
  station.add(item.group); items.push(item); tools[name] = item;
}
function basis(out, dir, up = UP) {
  _z.copy(dir).normalize(); _x.crossVectors(up, _z);
  if (_x.lengthSq() < 1e-6) _x.crossVectors(_z.x * _z.x < .5 ? V(1, 0, 0) : V(0, 0, 1), _z);
  _x.normalize(); _y.crossVectors(_z, _x);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();
const a = V(), b = V(), c = V(), d = V(), q = Q(), q2 = Q();

addTool('pipe', new Pipe(), -.43, .02, .085, V(1, 0, .12));
addTool('vape', new Vape(), -.265, .0068, .095, V(1, 0, -.12));
addTool('cutter', new Cutter(), -.09, .0035, .1, V(0, 0, 1));
addTool('lighter', new Lighter(), .185, .0285, .1, V(.15, 0, 1));
addTool('hookah', new HookahHose(), .27, .011, -.01, V(-1, 0, -.05));
const flames = { lighter: new Flame(1) }; scene.add(flames.lighter);

function attach(item, parent) { parent.attach(item.group); }

function grab(item, hand, grip = 'pinch') {
  if (item.hand && item.hand !== hand) item.hand.item = null;
  if (item.notch) { item.notch.item = null; item.notch = null; }
  item.hand = hand; hand.item = item; hand.grip = grip; item.state = 'held'; item.vel.set(0, 0, 0);
  attach(item, scene);
  item.relQ.copy(hand.quat).invert().multiply(item.group.quaternion);
  item.blend = 0; item.fromP = item.group.position.clone(); item.fromQ = item.group.quaternion.clone();
  if (item === tools.lighter) { item.onT = .28; sfx.lidOpen(); sfx.spark(); }
  sfx.pick(); hand.buzz(.35, 25);
  if (item.type === 'smoke') focus = item;
}

function release(hand) {
  const it = hand.item; if (!it) return;
  hand.item = null; it.hand = null;
  if (it === tools.lighter) { it.on = false; it.onT = 0; sfx.lidClose(); }
  if (it.type === 'smoke' && !it.noLips && it.mouthD < .1) { it.state = 'lips'; breath.lipsT = 0; sfx.tap(); return; }
  drop(it, hand.vel);
}

function drop(it, vel) {
  if (it.unique) { it.state = 'fly'; it.blend = 0; attach(it, station); it.fromP = it.group.position.clone(); it.fromQ = it.group.quaternion.clone(); return; }
  // 재떨이 근처에 놓으면 걸치거나 버린다
  if (it instanceof Stick) {
    station.worldToLocal(it.world(it.tip, a)); station.worldToLocal(it.world(it.grip, b)); a.lerp(b, .5);
    if (Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z) < .095 && a.y > -.02 && a.y < .16) {
      if (it.spent) return trash(it);
      const n = station.notches.find((s) => !s.item); if (n) return restOn(it, n);
    }
  }
  it.state = 'fall'; it.vel.copy(vel).multiplyScalar(.8).clampLength(0, 3);
}

function restOn(it, n) {
  attach(it, station); it.state = 'rest'; it.rest = 0; it.notch = n; n.item = it;
  a.set(Math.sin(n.a), .13, Math.cos(n.a)).normalize(); // 바깥쪽 = 입에 무는 쪽
  b.copy(ASH.pos).add(c.set(Math.sin(n.a) * ASH.rim, ASH.top + it.k.r, Math.cos(n.a) * ASH.rim));
  it.group.position.copy(b).addScaledVector(a, it.tip.z - .022); it.group.quaternion.copy(basis(q, c.copy(a).negate()));
  sfx.tap();
}
function trash(it) {
  attach(it, station); it.state = 'trash'; it.lit = false; const ang = Math.random() * 6.28, r = Math.random() * .012;
  a.set(Math.cos(ang), .22, Math.sin(ang)).normalize();
  it.group.quaternion.copy(basis(q, a)); it.group.position.copy(ASH.pos).add(b.set(Math.cos(ang + 1.6) * r, .014 + Math.random() * .006, Math.sin(ang + 1.6) * r)).addScaledVector(a, -Math.min(.03, it.tip.z / 2));
  sfx.drop();
  const t = items.filter((i) => i.state === 'trash'); if (t.length > 12) remove(t[0]);
}
function remove(it) {
  it.group.removeFromParent(); it.dispose?.(); items = items.filter((i) => i !== it);
  if (it.hand) it.hand.item = null; if (it.notch) it.notch.item = null; if (focus === it) focus = null;
  if (it.flame) { it.flame.removeFromParent(); it.flame.material.dispose(); it.flame.glow.material.dispose(); }
}
function reset() {
  for (const it of [...items]) if (!it.unique) remove(it);
  for (const it of items) { if (it.hand) it.hand.item = null; it.hand = null; if (it.state !== 'rest') drop(it, V()); }
  if (tools.lighter.on) tools.lighter.on = false;
  Object.assign(tools.pipe, { fuel: 1, lit: false, heat: 0, spent: false });
  for (const b of ashBits) b.mesh.removeFromParent(); ashBits = []; station.setAsh(0); say('트레이를 깨끗이 비웠어요.');
}

/* ---------- 집기 대상 찾기 ---------- */
const boxDist = (p, z) => Math.hypot(Math.max(0, Math.abs(p.x - z.c.x) - z.h.x), Math.max(0, Math.abs(p.y - z.c.y) - z.h.y), Math.max(0, Math.abs(p.z - z.c.z) - z.h.z));
const _l = new THREE.Line3(), _cp = V();
function itemDist(it, p) {
  if (it === tools.cutter) return Math.max(0, p.distanceTo(it.group.getWorldPosition(_cp)) - .03);
  if (it === tools.lighter) return Math.max(0, p.distanceTo(it.group.getWorldPosition(_cp)) - .022);
  it.world(it.mouth || _o, _l.start); it.world(it.tip || it.wick, _l.end);
  _l.closestPointToPoint(p, true, _cp); return _cp.distanceTo(p);
}
const _o = V();

function findTarget(p, hand) {
  let best = null, bd = .05;
  for (const it of items) { if (it.hand === hand || it.state === 'trash') continue; const x = itemDist(it, p) - (it.state === 'rest' ? 0 : .012); if (x < bd) { bd = x; best = { item: it }; } }
  station.worldToLocal(a.copy(p));
  for (const z of station.dispensers) { const x = boxDist(a, z); if (x < bd && x < .035) { bd = x; best = { spawn: z.id }; } }
  { const x = boxDist(a, station.matchbox); if (x < bd && x < .03) { bd = x; best = { match: true }; } }
  { const x = Math.max(0, Math.hypot(Math.max(0, Math.abs(a.x - station.handleLocal.x) - .075), a.y - station.handleLocal.y, a.z - station.handleLocal.z) - .008); if (x < bd) best = { handle: true }; }
  return best;
}

function tryGrab(hand) {
  const t = findTarget(hand.pinchPos, hand); if (!t) return;
  if (t.handle) { dragging = { hand, y: station.position.y }; hand.buzz(.5, 40); sfx.pick(); return; }
  if (t.item) {
    const it = t.item;
    // 멘솔: 들고 있는 담배의 필터를 반대 손으로 꼬집으면 캡슐이 터진다
    if (it.k?.capsule && !it.popped && (it.hand || it.state === 'lips') && it.world(a.set(0, 0, .013), b).distanceTo(hand.pinchPos) < .035 && it.hand !== hand) {
      it.popped = true; sfx.pop(); hand.buzz(.8, 30); it.hand?.buzz(.8, 30); say('톡! 캡슐이 터졌어요. 더 시원하고 진한 연기가 나와요.'); return;
    }
    grab(it, hand); return;
  }
  const loose = items.filter((i) => !i.unique && i.state === 'rest');
  if (loose.length > 9) remove(loose[0]);
  const it = t.match ? new Match() : new Stick(t.spawn);
  scene.add(it.group); it.group.position.copy(hand.pinchPos); basis(it.group.quaternion, hand.stickDir(a, t.match)); items.push(it); it.group.updateMatrixWorld();
  if (t.match) { it.flame = new Flame(.72); scene.add(it.flame); say('성냥 머리를 성냥갑 옆면에 빠르게 그으세요.'); }
  grab(it, hand);
}

/* ---------- 매 프레임 ---------- */
function updateHands(dt) {
  for (const h of hands) {
    h.update(dt);
    if (!h.tracked) { // 입가에서 트래킹이 끊기면 입에 문 것으로 처리
      if (h.item && h.lost > 1.5) { h.vel.set(0, 0, 0); release(h); }
      if (dragging?.hand === h && h.lost > .4) endDrag();
      continue;
    }
    if (dragging?.hand === h) { if (h.pinchEnd || !h.pinch) endDrag(); continue; }
    if (h.item) {
      if ((h.grip === 'pinch' && !h.pinch) || (h.grip === 'scissor' && !h.scissor)) release(h);
    } else if (h.pinchStart) tryGrab(h);
    else if (h.scissorStart && !h.pinch) {
      let best = null, bd = .03;
      for (const it of items) if ((it instanceof Stick) && it.state !== 'trash') { const x = itemDist(it, h.scissorPos); if (x < bd) { bd = x; best = it; } }
      if (best) grab(best, h, 'scissor');
    }
    if (h.stickY && placed) setStationY(station.position.y - h.stickY * dt * .35);
  }
  // 이름 미리보기
  hover = null; let hd = .06;
  for (const h of hands) if (h.tracked && !h.item) { station.worldToLocal(a.copy(h.pinchPos)); for (const z of station.dispensers) { const x = boxDist(a, z); if (x < hd) { hd = x; hover = z.id; } } for (const n of ['pipe', 'vape', 'hookah']) { const x = itemDist(tools[n], h.pinchPos) + .015; if (x < hd) { hd = x; hover = n; } } }
}

function setStationY(y) { station.position.y = clamp(y, .3, 1.4); }
function dragStation() {
  let hot = 0;
  for (const h of hands) if (h.tracked && !h.item) { station.localToWorld(a.copy(station.handleLocal)); if (a.distanceTo(h.pinchPos) < .1) hot = .25; }
  if (dragging) {
    hot = .8; const h = dragging.hand;
    if (h.tracked) {
      a.subVectors(head.pos, h.pos).setY(0); if (a.lengthSq() > .01) { const want = Math.atan2(a.x, a.z); let dy = want - station.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); station.rotation.y += dy * .15; }
      b.copy(station.handleLocal).applyAxisAngle(UP, station.rotation.y); a.copy(h.pos).sub(b);
      station.position.x += (a.x - station.position.x) * .5; station.position.z += (a.z - station.position.z) * .5; setStationY(station.position.y + (a.y - station.position.y) * .5);
    }
  }
  station.handleM.emissiveIntensity += (hot - station.handleM.emissiveIntensity) * .2;
}
function endDrag() {
  dragging = null; sfx.drop();
  if (mode === 'mr') { const y = planeUnder(station.position); if (y !== null) { station.position.y = y + .014; say('실제 탁자 높이에 맞췄어요.'); } }
}
// 공간 설정에서 인식한 수평면(책상 등) 중 트레이 바로 아래 것을 찾는다
function planeUnder(p) {
  const f = renderer.xr.getFrame(), ref = renderer.xr.getReferenceSpace(); if (!f?.detectedPlanes) return null;
  let best = null, bd = .15;
  for (const pl of f.detectedPlanes) {
    if (pl.orientation && pl.orientation !== 'horizontal') continue;
    const pose = f.getPose(pl.planeSpace, ref); if (!pose) continue;
    _m.fromArray(pose.transform.matrix); const y = _m.elements[13], l = a.set(p.x, y, p.z).applyMatrix4(_m.invert());
    let inside = false; const P = pl.polygon;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].z > l.z) !== (P[j].z > l.z) && l.x < (P[j].x - P[i].x) * (l.z - P[i].z) / (P[j].z - P[i].z) + P[i].x) inside = !inside;
    if (inside && y > .25 && Math.abs(y - p.y) < bd) { bd = Math.abs(y - p.y); best = y; }
  }
  return best;
}

function poseHeld(it, dt) {
  const h = it.hand; if (!h.tracked) return; // 트래킹이 끊긴 동안은 마지막 자세 유지
  if (it instanceof Stick || it.type === 'match') basis(q, h.stickDir(a, it.type === 'match')); else q.multiplyQuaternions(h.quat, it.relQ);
  const gz = it instanceof Stick ? Math.min(it.grip.z, it.burnZ - .012) : it.grip.z;
  c.set(it.grip.x, it.grip.y, gz);
  if (it.type === 'smoke') {
    // 입에 가까워질수록 무는 끝이 입을 향하도록 돕는다
    const dist = h.pos.distanceTo(head.mouth), w = 1 - smooth(dist, gz + .06, gz + .2);
    if (w > 0) { a.subVectors(h.pos, head.mouth).addScaledVector(head.fwd, .05); basis(q2, a, b.set(0, 1, 0).applyQuaternion(head.quat)); q.slerp(q2, w); }
    b.copy(c).sub(it.mouth).applyQuaternion(q).negate().add(h.pos); // 무는 끝 위치
    it.mouthD = b.distanceTo(head.mouth);
    b.copy(c).applyQuaternion(q).negate().add(h.pos);
    if (it.mouthD < .08) b.addScaledVector(a.copy(it.mouth).applyQuaternion(q).add(b).sub(head.mouth), -(1 - smooth(it.mouthD, .035, .08)));
  } else b.copy(c).applyQuaternion(q).negate().add(h.pos);
  it.blend = Math.min(1, it.blend + dt * 7);
  if (it.blend < 1) { it.group.position.lerpVectors(it.fromP, b, it.blend); it.group.quaternion.slerpQuaternions(it.fromQ, q, it.blend); }
  else { it.group.position.copy(b); it.group.quaternion.slerp(q, 1 - Math.exp(-dt * 40)); }
}

function moveItems(dt) {
  for (const it of [...items]) {
    it.age += dt;
    if (it.state === 'held') poseHeld(it, dt);
    else if (it.state === 'lips') {
      a.copy(head.fwd).add(b.set(0, -.22, 0).applyQuaternion(head.quat)); basis(q, a, b.set(0, 1, 0).applyQuaternion(head.quat));
      it.group.quaternion.copy(q); it.group.position.copy(head.mouth).sub(b.copy(it.mouth).applyQuaternion(q)); it.mouthD = 0;
    } else if (it.state === 'fly') {
      it.blend = Math.min(1, it.blend + dt * 3.2); const e = smooth(it.blend, 0, 1);
      it.group.position.lerpVectors(it.fromP, it.home.pos, e); it.group.position.y += Math.sin(e * Math.PI) * .04; it.group.quaternion.slerpQuaternions(it.fromQ, it.home.quat, e);
      if (it.blend >= 1) { it.state = 'rest'; it.onHome?.(); sfx.tap(); }
    } else if (it.state === 'fall') {
      it.vel.y -= 9.8 * dt; it.group.position.addScaledVector(it.vel, dt);
      station.worldToLocal(a.copy(it.group.position)); const over = Math.abs(a.x) < TRAY.w / 2 && Math.abs(a.z) < TRAY.d / 2, y = over && a.y > -.12 ? station.position.y : 0;
      if (it.group.position.y <= y + it.lying && it.vel.y < 0) {
        it.group.position.y = y + it.lying; a.set(0, 0, 1).applyQuaternion(it.group.quaternion).setY(0); if (a.lengthSq() < .01) a.set(1, 0, 0);
        basis(it.group.quaternion, a); it.state = 'rest'; it.rest = 0; it.floor = y === 0; sfx.drop();
        if (y !== 0) attach(it, station); if (it.type === 'match') it.on = false;
      }
    } else if (it.state === 'rest' && !it.unique) {
      it.rest += dt; if ((it.floor && it.rest > 8) || (it.type === 'match' && it.rest > 5)) { remove(it); continue; }
    }
    if (it.state !== 'held' && it.state !== 'lips') it.mouthD = 9;
    it.group.updateWorldMatrix(true, true);
    const end = it.tip || it.wick;
    if (end) { it.world(end, a); it.tipVel ??= V(); it.tipVel.subVectors(a, it.lastTip).divideScalar(Math.max(dt, .004)); it.tipSpeed += (it.tipVel.length() - it.tipSpeed) * .5; it.lastTip.copy(a); }
  }
}

function light(it) {
  it.lit = true; it.spent = false; it.heat = 0; sfx.lit(); it.hand?.buzz(.6, 60);
  say(it.kind === 'cigar' ? '고르게 붙었어요. 천천히 즐기세요.' : '불이 붙었어요. 입에 대고 한 모금.', 3);
}

const heatSrc = [];
function updateFire(dt) {
  heatSrc.length = 0; let L = 0; const li = tools.lighter;
  if (li.state === 'held') { if (li.onT > 0) { li.onT -= dt; if (li.onT <= 0) li.on = true; } }
  li.world(li.wick, a); flames.lighter.tick(dt, li.on, a, li.tipVel); if (li.on) { heatSrc.push({ p: a.clone(), k: 1 }); flameLight.position.copy(a).y += .03; L = 1; }
  for (const m of items) if (m.type === 'match') {
    if (!m.used && m.state === 'held') {
      station.worldToLocal(m.world(m.wick, a)); const x = boxDist(a, station.matchbox);
      if (x > .025 || m.age > .7) m.armed = true;
      if (m.armed && x < .016 && m.tipSpeed > .28) { m.used = m.on = true; sfx.strike(); m.hand.buzz(.8, 90); say('불이 붙었어요. 담배 끝에 대세요. 세게 흔들면 꺼져요.'); }
    }
    if (m.on && m.tipSpeed > 2.4 && m.fuel < 13) { m.on = false; for (let i = 0; i < 6; i++) smoke.wisp(m.world(m.wick, a), 1.3); }
    m.world(m.wick, a); m.flame.tick(dt, m.on, a, m.tipVel); if (m.on) { heatSrc.push({ p: a.clone(), k: .9 }); if (!L) { flameLight.position.copy(a).y += .03; L = .8; } }
  }
  for (const it of items) if (it instanceof Stick && it.lit) heatSrc.push({ p: it.world(it.tip, V()), k: .7, src: it }); // 담뱃불 나눠 붙이기
  flameLight.intensity += (L * (.17 + Math.sin(T * 23) * .012 + Math.sin(T * 41) * .01) - flameLight.intensity) * .4;
  setLoop('flame', L ? .16 : 0);

  for (const it of items) {
    if (it.type === 'smoke' && it.k.light && !it.lit && !it.spent && it.state !== 'trash') {
      it.world(it.tip, a); let k = 0;
      for (const s of heatSrc) if (s.src !== it) {
        const y = clamp(a.y - s.p.y, 0, s.src ? 0 : .03), r = s.src ? .012 : it.kind === 'pipe' ? .036 : .024;
        if (Math.hypot(a.x - s.p.x, a.y - s.p.y - y, a.z - s.p.z) < r) k = Math.max(k, s.k);
      }
      it.heat = Math.max(0, it.heat + (k ? dt * k * (it === breath.active || it.state === 'lips' ? 1.8 : 1) / it.k.light : -dt * .5));
      if (k && Math.random() < dt * 14) smoke.wisp(a);
      if (it.heat >= 1) light(it);
    }
    const ashFull = it.burn?.(dt, T);
    if (it instanceof Stick) ashRules(it, dt, ashFull);
    if (it.smolder && it.state !== 'trash') { it.smokeAcc += it.smolder * dt * (it.draw > .3 ? .5 : 1); while (it.smokeAcc > 1) { it.smokeAcc--; smoke.wisp(it.world(it.kind === 'pipe' ? it.tip : a.set(0, 0, it.burnZ), b), it.kind === 'cigar' ? 1.4 : 1); } }
  }
  if (Math.random() < dt * 2.5) smoke.wisp(station.localToWorld(a.copy(station.coalPos)), .8);
}

function ashRules(it, dt, full) {
  if (it.state !== 'held' && it.state !== 'lips') { if (full) fallAsh(it); return; }
  station.worldToLocal(it.world(it.tip, a)); const r = Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z), over = r < .068 && a.y > -.01;
  if (it.ash > .0015 && (full || (over && a.y < .05) || it.tipSpeed > (over ? .7 : 2.6))) { fallAsh(it); if (over) { sfx.tap(); it.hand?.buzz(.25, 20); } }
  if (it.lit && it.state === 'held' && r < .05 && a.y < .017 && a.y > -.03) {
    it.press += dt;
    if (it.press > .4) { it.press = 0; it.stub(); station.setAsh(station.ashAmount + .03); sfx.hiss(); it.hand.buzz(.7, 120); for (let i = 0; i < 14; i++) smoke.wisp(it.world(it.tip, a), 1.5); say('비벼 껐어요. 재떨이에 놓으면 버려져요.'); }
  } else it.press = 0;
}
const bitGeo = new THREE.DodecahedronGeometry(1, 0);
function fallAsh(it) {
  it.world(it.tip, a); const n = clamp(Math.round(it.ash / .004), 1, 7), r = it.k.r; it.dropAsh();
  for (let i = 0; i < n; i++) { const mesh = new THREE.Mesh(bitGeo, M.ash); mesh.scale.set(r * (.4 + Math.random() * .4), r * (.3 + Math.random() * .3), r * (.4 + Math.random() * .5)); mesh.position.copy(a).add(b.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.008)); scene.add(mesh); ashBits.push({ mesh, vel: V((Math.random() - .5) * .1, 0, (Math.random() - .5) * .1), t: 0, down: false }); }
}
function updateAsh(dt) {
  ashBits = ashBits.filter((s) => {
    s.t += dt; if (s.down) { if (s.t > 25) { s.mesh.removeFromParent(); return false; } return true; }
    s.vel.y -= 5 * dt; s.mesh.position.addScaledVector(s.vel, dt); s.mesh.rotation.x += dt * 5; station.worldToLocal(a.copy(s.mesh.position));
    const r = Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z);
    if (r < .05 && a.y < ASH.floor + .004 && a.y > -.1) { station.setAsh(station.ashAmount + .008); s.mesh.removeFromParent(); return false; }
    const over = Math.abs(a.x) < TRAY.w / 2 && Math.abs(a.z) < TRAY.d / 2 && a.y > -.1;
    if (over ? a.y < .001 : s.mesh.position.y < .001) { s.down = true; s.t = 0; if (over) station.attach(s.mesh); }
    return true;
  });
}

function startExhale(cough) {
  const amt = breath.lung, k = KINDS[breath.kind].smoke;
  breath.lung = 0; if (amt < .05) { breath.puffT = 0; return; }
  stats.puffs++;
  if (!stats.tried.includes(breath.kind)) { stats.tried.push(breath.kind); sfx.award(); say(stats.tried.length === KIND_IDS.length ? '아홉 가지를 모두 맛봤어요. 진정한 애연가!' : `새로운 맛 발견: ${KINDS[breath.kind].name} (${stats.tried.length}/${KIND_IDS.length})`, 4); }
  if (breath.puffT < .8 && !cough) breath.ring = .22;
  else { breath.outT = 0; breath.outDur = cough ? .6 : .5 + amt * 1.7; breath.out = (24 + 110 * amt) * k.vol; breath.wait = cough ? 0 : .22; }
  if (cough) { sfx.cough(); say('콜록! 너무 오래 빨았어요. 입에서 떼고 숨을 돌리세요.'); }
  breath.puffT = 0; save();
}

function updateBreath(dt) {
  // 입에 가장 가까운 것 하나만 빤다
  let it = null; for (const i of items) if (i.type === 'smoke' && i.mouthD < (i === breath.active ? .085 : .06) && (!it || i.mouthD < it.mouthD)) it = i;
  const lips = it?.state === 'lips';
  if (!it) breath.must = false;
  if (lips) { breath.lipsT += dt; if (breath.lipsT > 5.6) breath.lipsT = 0; }
  breath.active = it;
  const can = it && it.ready && it.cut !== false && !breath.must && breath.out <= 0;
  const drawing = can && (!lips || (breath.lipsT > .4 && breath.lipsT < 2));
  if (it && it.cut === false) { focus = it; }
  for (const i of items) if (i.type === 'smoke') i.draw += ((drawing && i === it ? 1 : 0) - i.draw) * Math.min(1, dt * 7);
  if (drawing) {
    breath.kind = it.kind; focus = it; breath.puffT += dt; breath.lung = Math.min(1, breath.lung + dt / 2.6);
    if (it.kind === 'hookah' && Math.random() < dt * 17) sfx.bubble();
    if (Math.random() < dt * 9) it.hand?.buzz(.12, 12);
    breath.pop = !!it.popped;
    if (breath.puffT > 3.6) { breath.must = true; startExhale(true); }
  } else if (breath.lung > 0) startExhale(false);
  const fire = drawing && it.k.light;
  setLoop('draw', drawing ? .05 : 0); setLoop('crackle', fire ? .5 : 0);
  station.updateHookah(dt, tools.hookah.draw);

  // 날숨
  const k = KINDS[breath.kind].smoke, boost = breath.pop && breath.kind === 'menthol' ? { ...k, alpha: 1.25, speed: 1.35, size: 1.15 } : k;
  a.copy(head.fwd).add(b.set(0, -.1, 0)).normalize(); c.copy(head.mouth).addScaledVector(head.fwd, .02);
  if (breath.ring > 0) { breath.ring -= dt; if (breath.ring <= 0) { smoke.ring(c, a, boost); stats.rings++; save(); setLoop('exhale', 0); sfx.tap(); } }
  let blowing = false;
  if (breath.out > 0) {
    if (breath.wait > 0) breath.wait -= dt;
    else {
      blowing = true; breath.outT += dt; const f = breath.outT / breath.outDur;
      if (breath.total === undefined) breath.total = breath.out;
      breath.acc += breath.total / breath.outDur * dt * (1.35 - .7 * f);
      while (breath.acc >= 1 && breath.out > 0) { breath.acc--; breath.out--; smoke.exhale(d.copy(c).addScaledVector(a, Math.random() * .02), a, boost); }
      if (f >= 1.2) breath.out = 0;
      if (breath.out <= 0) { breath.out = 0; breath.acc = 0; breath.total = undefined; }
    }
  }
  setLoop('exhale', blowing ? .16 : 0);
}

function updateTools() {
  const cut = tools.cutter; cut.world(cut.hole, a);
  for (const it of items) if (it.cut === false && it.state === 'held' && it.world(it.mouth, b).distanceTo(a) < .03) {
    it.snip(); cut.snap = 1; sfx.snip(); it.hand.buzz(.9, 40); cut.hand?.buzz(.9, 40); say('싹둑! 이제 불을 끝에 2~3초 쬐어 주세요.');
  }
  // 호스가 닿지 않는 거리면 손에서 빠진다
  const hs = tools.hookah; station.worldToLocal(hs.world(a.set(0, 0, .168), b)); hs.world(a.set(0, 0, 1.168), c); station.worldToLocal(c).sub(b).normalize(); station.updateHose(b, c);
  if (hs.hand && b.distanceTo(station.port) > 1.15) { say('호스가 거기까지는 안 닿아요.'); const h = hs.hand; h.item = null; hs.hand = null; drop(hs, V()); }
  for (const btn of station.buttons) {
    let on = false; for (const h of hands) if (h.tracked && !h.item) { station.worldToLocal(a.copy(h.poke)); if (Math.abs(a.x - btn.c.x) < .03 && Math.abs(a.z - btn.c.z) < .022 && a.y < .022 && a.y > -.03) on = true; }
    btn.mesh.position.y = on ? .003 : .008;
    if (on && !btn.down) { sfx.ui(); if (btn.id === 'reset') reset(); else say(toggleMute() ? '소리를 껐어요.' : '소리를 켰어요.'); }
    btn.down = on;
  }
}

function updateBoard(dt) {
  noticeT -= dt;
  const held = hands.map((h) => h.item).find((i) => i?.type === 'smoke') || items.find((i) => i.state === 'lips') || (focus && ['held', 'lips'].includes(focus.state) ? focus : null);
  let title = '한 대 피우실래요?', sub = '', hint = '마음에 드는 담배를 엄지와 검지로 집어 보세요. 컨트롤러는 그립이나 트리거로 집어요.\n트레이는 앞쪽 금색 손잡이로 옮겨요.';
  if (hover && !held) { const k = KINDS[hover]; title = k.name; sub = k.sub; hint = k.desc; }
  else if (held) {
    const k = held.k; title = k.name; sub = k.sub;
    if (held.cut === false) hint = '먼저 시가 머리(무는 쪽)를 커터 구멍에 대서 자르세요.';
    else if (held.spent) hint = held.kind === 'pipe' ? '다 탔어요. 제자리에 두면 새 잎이 채워져요.' : '다 피웠어요. 재떨이 위에서 놓으면 버려져요.';
    else if (held.kind === 'vape' || held.kind === 'hookah') hint = '입에 대면 바로 빨려요. 떼면 연기를 내뿜어요. 짧게 뻐끔하면 도넛!';
    else if (!held.lit) hint = held.heat > .05 ? `불이 붙는 중… ${Math.round(held.heat * 100)}%` : held.kind === 'pipe' ? '라이터나 성냥불을 파이프 볼 위에 대세요.' : k.capsule && !held.popped ? '반대 손으로 필터를 꼬집으면 캡슐이 터져요. 라이터나 성냥으로 끝에 불을 붙이세요.' : '라이터나 성냥을 집어 담배 끝에 대세요. 입에 물려 두면 두 손이 자유로워요.';
    else if (held.ash > held.k.maxAsh * .6) hint = '재가 길어졌어요. 재떨이에 톡 대서 털어 주세요.';
    else hint = '입에 대면 흡입, 떼면 날숨. 짧게 뻐끔하면 도넛!\n끄려면 재떨이 바닥에 끝을 꾹 누르세요.';
  }
  if (noticeT > 0) hint = notice;
  station.drawBoard({ title, sub, hint, tried: stats.tried, stats: `모금 ${stats.puffs}회   도넛 ${stats.rings}개   맛본 종류 ${stats.tried.length}/${KIND_IDS.length}` });
}

function placeStation() {
  a.copy(head.fwd).setY(0).normalize(); if (!isFinite(a.x) || a.lengthSq() < .5) a.set(0, 0, -1);
  station.position.copy(head.pos).addScaledVector(a, .56); setStationY(clamp(head.pos.y - .5, .5, 1.12));
  station.rotation.y = Math.atan2(-a.x, -a.z); station.updateMatrixWorld(true);
  world.position.set(head.pos.x, 0, head.pos.z); world.rotation.y = station.rotation.y;
  placed = true;
}

const clock = { last: 0 };
function frame(time, xrFrame) {
  const dt = clamp((time - clock.last) / 1000, .001, .05); clock.last = time; T += dt;
  if (renderer.xr.isPresenting) {
    const pose = xrFrame?.getViewerPose(renderer.xr.getReferenceSpace());
    if (pose) {
      const p = pose.transform.position, o = pose.transform.orientation; head.pos.set(p.x, p.y, p.z); head.quat.set(o.x, o.y, o.z, o.w);
      head.fwd.set(0, 0, -1).applyQuaternion(head.quat); head.mouth.set(0, -.075, -.03).applyQuaternion(head.quat).add(head.pos);
      if (!placed && ++frames > 8) placeStation();
    }
    if (placed) { updateHands(dt); }
  } else previewCamera();
  dragStation(); station.setHeight(station.position.y); station.updateMatrixWorld();
  moveItems(dt); updateTools(); updateBreath(dt); updateFire(dt); updateAsh(dt);
  smoke.update(dt, hands.filter((h) => h.tracked));
  updateBoard(dt);
  renderer.render(scene, camera);
}

/* ---------- 첫 화면 미리보기 ---------- */
function previewCamera() {
  const s = Math.sin(T * .13) * .16, wide = innerWidth > 820;
  camera.position.set(s + .12, 1.2, .74); camera.lookAt(wide ? -.16 + s * .3 : 0, wide ? .93 : 1.02, -.05);
  head.pos.set(0, 1.4, 3); head.mouth.set(0, 1.3, 3);
}
function preview() {
  mode = null; look(); station.position.set(0, .82, 0); station.rotation.y = 0; world.position.set(0, 0, .5); world.rotation.y = 0; station.updateMatrixWorld(true);
  for (const [kind, n] of [['king', 0], ['cigar', 2]]) { const it = new Stick(kind); if (kind === 'cigar') it.snip(); it.burnZ -= .012; it.lit = true; it.ash = .008; it.refresh(); scene.add(it.group); items.push(it); restOn(it, station.notches[n]); }
}

function look() {
  const mr = mode === 'mr';
  world.visible = !mr; station.table.visible = !mr;
  scene.environmentIntensity = mr ? .75 : .32; hemi.intensity = mr ? 1.3 : .35; key.intensity = mr ? 1.5 : .7;
  smoke.material.uniforms.tint.value.set(mr ? 0xe6e8ec : 0xb4b9c6);
  handMeshes.forEach(styleHand); setLoop('city', mode === 'vr' ? .5 : 0);
}

/* ---------- 세션 ---------- */
const $ = (id) => document.getElementById(id), status = $('status');
async function start(m) {
  try {
    initAudio();
    const session = await navigator.xr.requestSession(m === 'mr' ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', ...(m === 'mr' ? ['plane-detection'] : [])] });
    mode = m; placed = false; frames = 0; reset(); noticeT = 0; look();
    session.addEventListener('end', () => { for (const h of hands) { h.src = null; if (h.item) release(h); } dragging = null; reset(); for (const l of ['draw', 'crackle', 'flame', 'exhale']) setLoop(l, 0); preview(); });
    await renderer.xr.setSession(session);
    renderer.xr.getReferenceSpace()?.addEventListener('reset', () => { placed = false; frames = 0; });
  } catch (e) { console.error(e); mode = null; look(); status.textContent = `시작하지 못했어요: ${e.message}`; }
}
$('mr').onclick = () => start('mr'); $('vr').onclick = () => start('vr');

(async () => {
  if (!navigator.xr) { status.textContent = window.isSecureContext ? '이 브라우저는 WebXR을 지원하지 않아요. Meta Quest 3의 브라우저에서 이 주소를 열어 주세요.' : 'WebXR은 HTTPS 주소에서만 동작해요. https:// 로 열어 주세요.'; return; }
  const [ar, vr] = await Promise.all(['immersive-ar', 'immersive-vr'].map((m) => navigator.xr.isSessionSupported(m).catch(() => false)));
  $('mr').disabled = !ar; $('vr').disabled = !vr;
  status.textContent = ar && vr ? '준비됐어요. 앉아서도 서서도 할 수 있어요.' : ar || vr ? `이 기기에서는 ${ar ? 'MR' : 'VR'}만 쓸 수 있어요.` : 'VR 헤드셋이 없어요. Meta Quest 3의 브라우저에서 이 주소를 열어 주세요.';
})();

addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
preview();
renderer.setAnimationLoop(frame);

window.__ciga = { station, hands, head, breath, stats, smoke, tools, get items() { return items; }, get mode() { return mode; }, info: renderer.info };
