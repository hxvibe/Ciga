// 손(핸드트래킹)과 컨트롤러를 같은 형태의 상태로 통일한다.
import * as THREE from '../vendor/three.js';
import { SpreadMeter, along, spreadOf } from './fingergrip.js';
import { FingerCaps, fitBones, RADII } from './handfit.js';

const V = () => new THREE.Vector3();
const PINCH_ON = .021, PINCH_OFF = .045;      // 엄지-검지 끝 거리(m)
const SCISSOR_OFF = .042, SCISSOR_IDLE = .036; // 검지-중지 벌어진 정도(m). 쥐고 있을 때, 빈손일 때
const SCISSOR_DELAY = .16;                    // 두 손가락은 서로 가려 인식이 자주 튄다
const RELEASE_DELAY = .1;                     // 트래킹 떨림으로 놓치는 것 방지
const FIST = .115;                            // 손목-중지 끝 거리. 이보다 가까우면 주먹 쥔 손
const FINGERS = Object.keys(RADII);
const _a = V(), _b = V(), _q = new THREE.Quaternion();

export class Hand {
  constructor(renderer, scene, i, handFactory, ctrlFactory) {
    this.src = null; this.side = null; this.joined = false; this.tracked = false; this.isHand = false; this.lost = 0;
    this.pos = V(); this.quat = new THREE.Quaternion(); this.vel = V(); this.speed = 0; this.prev = V(); this.fresh = true;
    this.dorsal = V(); this.fwd = V(); this.poke = V(); this.pinchPos = V(); this.scissorPos = V();
    this.pinch = false; this.pinchStart = false; this.pinchEnd = false; this.pinchOff = 0;
    this.scissor = false; this.scissorStart = false; this.scissorEnd = false; this.scissorOff = 0; this.meter = new SpreadMeter(); this.gap = 1; this.depth = .5; // gap: 검지와 중지 사이, depth: 담배를 끼운 깊이(fingergrip.js)
    this.index = [V(), V(), V()]; this.middle = [V(), V(), V()];
    this.item = null; this.grip = 'pinch'; this.stickY = 0;
    this.wrist = V(); this.prevQ = new THREE.Quaternion(); this.angVel = V(); this.wristSpeed = 0; this.palm = V(); this.fist = false;
    this.thumb = V(); this.thumbLocal = V(); this.prevThumb = V(); this.thumbSpeed = 0; this.rollStep = 0; // rollStep: 이번 장면에서 손목이 비틀린 각도

    this.fingers = new FingerCaps(); this.caps = null; // 손가락 마디 (연기가 부딪힌다). 컨트롤러면 null

    this.ctrl = renderer.xr.getController(i);
    this.gripSpace = renderer.xr.getControllerGrip(i);
    this.hand = renderer.xr.getHand(i);
    this.handModel = handFactory.createHandModel(this.hand, 'mesh');
    this.ctrlModel = ctrlFactory.createControllerModel(this.gripSpace);
    this.hand.add(this.handModel); this.gripSpace.add(this.ctrlModel);
    scene.add(this.ctrl, this.gripSpace, this.hand);
    this.ctrl.addEventListener('connected', (e) => { this.src = e.data; this.fresh = true; this.joined = true; });
    this.ctrl.addEventListener('disconnected', () => { this.src = null; });
  }

  update(dt) {
    this.pinchStart = this.pinchEnd = this.scissorStart = this.scissorEnd = false;
    this.stickY = 0;
    const src = this.src, j = this.hand.joints;
    this.isHand = !!src?.hand;
    let ok = false;
    if (this.isHand) {
      ok = !!(j['wrist']?.visible && j['index-finger-tip']?.visible && j['thumb-tip']?.visible && j['middle-finger-tip']?.visible);
      if (ok) this.readHand(j, dt);
    } else if (src) {
      ok = this.gripSpace.visible;
      if (ok) this.readController(src);
    }
    this.handModel.visible = this.isHand && ok;
    this.tracked = ok; this.shape(ok && this.isHand && FINGERS.every((n) => j[n]?.visible), j, dt);
    if (!ok) { this.lost += dt; this.fresh = true; this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0); this.speed = this.wristSpeed = this.thumbSpeed = 0; return; }
    this.lost = 0;
    this.thumbLocal.copy(this.thumb).sub(this.wrist).applyQuaternion(_q.copy(this.quat).invert()); // 손목이 움직여도 변하지 않는 엄지 위치
    if (this.fresh) { this.prev.copy(this.pos); this.prevQ.copy(this.quat); this.prevThumb.copy(this.thumbLocal); this.fresh = false; }
    _a.subVectors(this.pos, this.prev).divideScalar(Math.max(dt, .004));
    this.vel.lerp(_a, .5); this.speed = this.vel.length(); this.prev.copy(this.pos);
    const inv = 1 / Math.max(dt, .004); this.thumbSpeed += (this.thumbLocal.distanceTo(this.prevThumb) * inv - this.thumbSpeed) * .6; this.prevThumb.copy(this.thumbLocal);
    _q.copy(this.prevQ).invert().premultiply(this.quat); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
    const w = Math.min(1, _q.w), ang = 2 * Math.acos(w), n = Math.sqrt(1 - w * w); _b.set(_q.x, _q.y, _q.z).multiplyScalar(n > 1e-5 ? ang / n * inv : 0);
    this.rollStep = _b.dot(this.fwd) * Math.max(dt, .004); this.angVel.lerp(_b, .5); this.wristSpeed = this.angVel.length(); this.prevQ.copy(this.quat);
  }

  // 손 모델의 굵기를 실제 손에 맞추고 손가락 마디 위치를 읽는다
  shape(ok, j, dt) {
    if (!ok) { this.fingers.reset(); this.caps = null; return; }
    if (!this.bones?.length) this.handModel.traverse((m) => { if (m.isSkinnedMesh) this.bones = m.skeleton.bones; });
    if (this.bones) fitBones(this.bones, j); this.caps = this.fingers.update(j, dt);
  }

  readHand(j, dt) {
    const thumb = j['thumb-tip'].position, index = j['index-finger-tip'].position, middle = j['middle-finger-tip'].position;
    this.quat.copy(j['wrist'].quaternion); this.wrist.copy(j['wrist'].position); this.thumb.copy(thumb);
    this.palm.copy(j['middle-finger-phalanx-proximal'].position); this.fist = middle.distanceTo(this.wrist) < FIST;
    this.dorsal.set(0, 1, 0).applyQuaternion(this.quat); // WebXR 관절: +Y=손등, -Z=손가락 방향
    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.pinchPos.addVectors(thumb, index).multiplyScalar(.5);
    ['tip', 'phalanx-distal', 'phalanx-intermediate'].forEach((n, i) => { this.index[i].copy(j[`index-finger-${n}`].position); this.middle[i].copy(j[`middle-finger-${n}`].position); });
    this.scissorPos.copy(along(this.index, this.depth)).add(along(this.middle, this.depth)).multiplyScalar(.5);
    this.poke.copy(index);

    const d = thumb.distanceTo(index);
    if (!this.pinch && d < PINCH_ON) { this.pinch = this.pinchStart = true; this.pinchOff = 0; }
    else if (this.pinch) {
      this.pinchOff = d > PINCH_OFF ? this.pinchOff + dt : 0;
      if (this.pinchOff > RELEASE_DELAY) { this.pinch = false; this.pinchEnd = true; }
    }
    const s = this.gap = spreadOf(index, middle, _a.set(1, 0, 0).applyQuaternion(this.quat)), using = this.item && this.grip === 'scissor', closed = this.meter.push(s, dt);
    if (closed && !using) { this.scissor = this.scissorStart = true; this.scissorOff = 0; }
    else if (this.scissor) {
      this.scissorOff = s > (using ? SCISSOR_OFF : SCISSOR_IDLE) ? this.scissorOff + dt : 0;
      if (this.scissorOff > SCISSOR_DELAY) { this.scissor = false; this.scissorEnd = true; }
    }
    this.pos.copy(this.item && this.grip === 'scissor' ? this.scissorPos : this.pinchPos);
  }

  // 끼운 것으로 친다. depth: 끼운 깊이
  hook(depth = .5) { this.grip = 'scissor'; this.scissor = true; this.scissorOff = 0; this.depth = Math.min(1.6, Math.max(.3, depth)); }

  readController(src) {
    const g = this.gripSpace, s = src.handedness === 'left' ? -1 : 1, gp = src.gamepad;
    this.quat.copy(g.quaternion); this.wrist.copy(g.position);
    this.dorsal.set(s, 0, 0).applyQuaternion(this.quat);
    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.pos.set(-s * .008, .012, -.055).applyQuaternion(this.quat).add(g.position);
    this.pinchPos.copy(this.pos); this.poke.copy(this.pos); this.palm.copy(this.pos); this.thumb.copy(this.pos); this.fist = false;
    const v = Math.max(gp?.buttons[0]?.value || 0, gp?.buttons[1]?.value || 0);
    if (!this.pinch && v > .55) this.pinch = this.pinchStart = true;
    else if (this.pinch && v < .3) { this.pinch = false; this.pinchEnd = true; }
    const y = gp?.axes[3] || 0; this.stickY = Math.abs(y) > .2 ? y : 0;
  }

  // 막대형을 쥐었을 때 불 붙는 끝이 향하는 방향
  stickDir(out, forward) {
    if (forward) return out.copy(this.fwd).multiplyScalar(.9).addScaledVector(this.dorsal, .3).normalize();
    return this.isHand
      ? out.copy(this.dorsal).addScaledVector(this.fwd, this.grip === 'scissor' ? .1 : .4).normalize()
      : out.copy(this.fwd).addScaledVector(this.dorsal, .25).normalize();
  }

  // 인식이 끊겼다 돌아오면 브라우저가 좌우 번호를 바꿔 줄 수 있다. 쥔 것을 원래 손으로 넘긴다
  takeOver(from) {
    for (const k of ['item', 'grip', 'pinch', 'scissor', 'depth', 'wasHolding', 'anchor', 'side']) { const mine = this[k]; this[k] = from[k]; from[k] = mine; }
    for (const h of [this, from]) if (h.item) h.item.hand = h;
  }

  buzz(power, ms) { this.src?.gamepad?.hapticActuators?.[0]?.pulse?.(power, ms); }
}
