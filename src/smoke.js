// 인스턴스드 빌보드 연기. 입자는 자유롭게 떠다니거나 고리, 덩어리, 소용돌이에 속한다.
import * as THREE from '../vendor/three.js';
import { tex } from './textures.js';

export const MAX = 640;
const rnd = (a, b) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3();
const TAU = Math.PI * 2;
const _v = V(), _u = V(), _q = V(), _r = V();
// 하트 곡선(반지름 1에 맞춤). a=0이 오른쪽, a=π/2가 위
function shape(a, heart, out) {
  const c = Math.cos(a), s = Math.sin(a); out[0] = c; out[1] = s;
  if (heart > 0) { const t = Math.PI / 2 - a, st = Math.sin(t); out[0] += (st * st * st * 1.12 - c) * heart; out[1] += ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 14.5 + .12 - s) * heart; }
  return out;
}
const _s = [0, 0];

export class Smoke {
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPosSize', this.a); g.setAttribute('aLook', this.b); g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: tex.puff() }, tint: { value: new THREE.Color(.8, .82, .86) } },
      vertexShader: `
        attribute vec4 aPosSize; attribute vec3 aLook; // 투명도, 회전, 눈앞 허용
        varying vec2 vUv; varying float vA;
        void main(){
          vUv = position.xy*.5+.5;
          vec4 mv = modelViewMatrix*vec4(aPosSize.xyz,1.);
          float c=cos(aLook.y), s=sin(aLook.y);
          // 눈앞에 붙은 연기는 흐리게 (입체시 불편함과 과도한 겹침 방지)
          vA = aLook.x*smoothstep(mix(.07,.03,aLook.z),mix(.38,.1,aLook.z),-mv.z);
          mv.xy += mat2(c,s,-s,c)*position.xy*aPosSize.w*step(.002,vA);
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying float vA;
        void main(){
          vec4 t = texture2D(map,vUv);
          gl_FragColor = vec4(tint*t.r, t.a*vA);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.p = []; this.rings = []; this.balls = []; this.vortices = []; this.tray = null; this.time = 0;
  }

  spawn(pos, vel, o) {
    if (this.p.length >= MAX) this.p.shift();
    const p = { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, t: 0, rot: rnd(0, TAU), spin: rnd(-.5, .5), near: 0, ...o };
    this.p.push(p); return p;
  }

  // 담배 끝에서 피어오르는 가는 연기
  wisp(pos, k = 1) { this.spawn(pos, _v.set(rnd(-.006, .006), rnd(.09, .12), rnd(-.006, .006)), { life: rnd(2, 3), s0: .0035, s1: .05 * k, alpha: .3, rise: .09, drag: .5, turb: .16 }); }

  // 내뿜는 연기 한 덩이. force: 0~1, spread: 퍼지는 정도
  exhale(pos, dir, k, force, spread = 1) {
    const sp = rnd(.8, 1.2) * k.speed * (.35 + 1.05 * force), w = .1 * sp * spread;
    _v.copy(dir).multiplyScalar(sp); _v.x += rnd(-w, w); _v.y += rnd(-w, w); _v.z += rnd(-w, w);
    this.spawn(pos, _v, { life: rnd(2.6, 4.6), s0: .014 * spread, s1: rnd(.13, .24) * k.size * (.6 + .4 * spread), alpha: .24 * k.alpha, rise: .035, drag: 1.9, turb: .2 });
  }

  // 무거운 연기: 아래로 흘러 트레이에 깔린다
  pour(pos, dir, k, to = null) { // to: 떨어질 곳
    _v.copy(dir).multiplyScalar(rnd(.28, .42)); if (to) { _v.x = (to.x - pos.x) * 1.5; _v.z = (to.z - pos.z) * 1.5; _v.y = Math.min(_v.y, -.15); } _v.x += rnd(-.04, .04); _v.z += rnd(-.04, .04);
    this.spawn(pos, _v, { life: rnd(5, 7), s0: .012, s1: rnd(.06, .1) * k.size, alpha: .26 * k.alpha, rise: -.5, drag: 1.1, turb: .03, heavy: true });
  }

  // 입에서 코로 흘러 올라가는 연기 (머리에 붙어 움직인다)
  french(head, k) { this.spawn(head.mouth, _v.set(0, 0, 0), { life: rnd(.7, .9), s0: .006, s1: .015, alpha: .5 * k.alpha, head, side: Math.random() < .5 ? -1 : 1, jx: rnd(-.004, .004), jz: rnd(-.004, .004), near: 1 }); }

  addRing(pos, dir, { k, small = false }) {
    const d = dir.clone().normalize(), right = V().crossVectors(d, _u.set(0, 1, 0)); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize();
    const ring = { pos: pos.clone(), dir: d, right, up: V().crossVectors(right, d).normalize(), radius: small ? .011 : .017, speed: small ? 1.1 : .6, grow: small ? .022 : .055, small, age: 0, life: small ? 3 : 3.8, heart: false, heartK: 0, press: 0 };
    this.rings.push(ring);
    for (let i = 0, N = small ? 26 : 36; i < N; i++) this.spawn(pos, _v.set(0, 0, 0), { ring, a: i / N * TAU, roll: rnd(0, TAU), life: ring.life, s0: small ? .008 : .011, s1: (small ? .02 : .034) * Math.sqrt(k.size), alpha: .5 * k.alpha });
    return ring;
  }
  breakRing(ring) {
    this.rings = this.rings.filter((r) => r !== ring);
    for (const p of this.p) if (p.ring === ring) { p.ring = null; p.vx = ring.dir.x * ring.speed * .5 + rnd(-.05, .05); p.vy = ring.dir.y * ring.speed * .5 + rnd(-.04, .06); p.vz = ring.dir.z * ring.speed * .5 + rnd(-.05, .05); p.rise = .02; p.drag = 1.2; p.turb = .15; p.life = Math.min(p.life, p.t + 1.6); }
  }

  addBall(pos, dir, k) {
    const ball = { pos: pos.clone(), vel: dir.clone().multiplyScalar(.34), age: 0, life: 2.6, to: null };
    this.balls.push(ball);
    for (let i = 0; i < 28; i++) this.spawn(pos, _v.set(0, 0, 0), { ball, ox: rnd(-1, 1), oy: rnd(-1, 1), oz: rnd(-1, 1), life: 2.6, s0: .014, s1: .045 * Math.sqrt(k.size), alpha: .3 * k.alpha });
    return ball;
  }
  swallow(ball, mouth) { if (!ball.to) { ball.to = mouth; ball.pull = 0; ball.from = ball.pos.clone(); } }

  update(dt, movers) {
    this.time += dt;
    this.moveRings(dt, movers); this.moveBalls(dt);
    if (this.tray) { this.tray.object.updateMatrixWorld(); this.findVortex(movers); }
    this.vortices = this.vortices.filter((v) => (v.age += dt) < 3.6);
    const T = this.time, A = this.a.array, B = this.b.array; let n = 0;
    for (const p of this.p) {
      p.t += dt; const f = p.t / p.life;
      if (f >= 1 || p.dead) continue;
      if (p.ring) this.onRing(p, dt); else if (p.ball) this.inBall(p); else if (p.head) this.onFace(p, f); else if (p.vortex) this.inVortex(p, dt); else this.drift(p, dt, T, movers);
      p.rot += p.spin * dt;
      const i = n * 4, j = n * 3, e = 1 - (1 - f) * (1 - f);
      A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = p.s0 + (p.s1 - p.s0) * e;
      B[j] = p.alpha * Math.min(1, p.t * 14) * (1 - f) ** (p.ring ? .8 : 1.4); B[j + 1] = p.rot; B[j + 2] = p.near;
      this.p[n++] = p;
    }
    this.p.length = n; this.mesh.geometry.instanceCount = n;
    this.a.clearUpdateRanges(); this.b.clearUpdateRanges();
    if (n) { this.a.addUpdateRange(0, n * 4); this.b.addUpdateRange(0, n * 3); this.a.needsUpdate = this.b.needsUpdate = true; }
  }

  drift(p, dt, T, movers) {
    const d = Math.exp(-p.drag * dt), tb = p.turb * Math.min(1, p.t * 1.3) * dt, X = p.x * 9, Y = p.y * 9 - T * .5, Z = p.z * 9;
    p.vx = p.vx * d + tb * (Math.sin(Y * 1.3 + Z) + .5 * Math.sin(Y * 2.9 + X * 1.7 + T));
    p.vy = p.vy * d + (p.rise + p.turb * .35 * Math.sin(X * 1.1 + Z * 1.4 + T * .6)) * dt;
    p.vz = p.vz * d + tb * (Math.cos(Y * 1.2 + X) + .5 * Math.sin(Y * 2.3 + Z * 1.9 - T));
    for (const m of movers) { // 손으로 휘저을 수 있다. 바닥에 깔린 연기는 덜 밀린다
      if (m.speed < .25) continue;
      const dx = p.x - m.pos.x, dy = p.y - m.pos.y, dz = p.z - m.pos.z, r2 = dx * dx + dy * dy + dz * dz;
      if (r2 < .022) { const q = (1 - r2 / .022) * Math.min(.3, dt * 7) * (p.floor ? .12 : 1); p.vx += m.vel.x * q; p.vz += m.vel.z * q; if (!p.floor) p.vy += m.vel.y * q; }
    }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.heavy && this.tray) this.settle(p);
  }
  settle(p) {
    const { object: o, w, d } = this.tray; o.worldToLocal(_q.set(p.x, p.y, p.z));
    const over = Math.abs(_q.x) < w / 2 && Math.abs(_q.z) < d / 2; p.floor = false;
    if (!over || _q.y > .012 || _q.y < -.08) return;
    if (!p.landed) { p.landed = true; const a = rnd(0, TAU), s = rnd(.02, .08); p.vx = p.vx * .25 + Math.cos(a) * s; p.vz = p.vz * .25 + Math.sin(a) * s; p.drag = .8; }
    p.floor = true; p.vy = 0; p.y = o.matrixWorld.elements[13] + .012;
  }

  moveRings(dt, movers) {
    for (const r of [...this.rings]) {
      r.age += dt; r.speed *= Math.exp(-(r.small ? .35 : .45) * dt); r.radius += r.grow * dt * Math.exp(-r.age * .35);
      if (r.small) for (const big of this.rings) { // 큰 고리 뒤를 따라가면 가운데로 이끌린다
        if (big.small || big.dir.dot(r.dir) < .9) continue; _v.subVectors(big.pos, r.pos); const ahead = _v.dot(r.dir);
        if (ahead > -.02 && ahead < .5) { _v.addScaledVector(r.dir, -ahead); if (_v.length() < .1) r.pos.addScaledVector(_v, Math.min(1, dt * 5)); }
      }
      r.pos.addScaledVector(r.dir, r.speed * dt);
      let touching = false, broken = r.age > r.life * .82;
      for (const m of movers) {
        _v.subVectors(m.pos, r.pos); const along = _v.dot(r.dir), side = _r.copy(_v).addScaledVector(r.dir, -along).length(), push = m.vel.dot(r.dir);
        if (Math.abs(along) < .06 && side < r.radius + .04 && m.speed > .9) broken = true;
        else if (along < 0 && along > -.2 && side < .12 && push >= .1) r.speed = Math.min(.9, Math.max(r.speed, r.speed + push * dt * 2.2));
        if (m.tip && m.speed < .3) { _u.copy(r.pos).addScaledVector(r.up, r.radius); if (_u.distanceTo(m.tip) <= .025) touching = true; }
      }
      r.press = touching ? r.press + dt : 0; if (r.press >= .08) r.heart = true;
      if (r.heart) r.heartK = Math.min(1, r.heartK + dt / .4);
      if (broken) this.breakRing(r);
    }
  }
  onRing(p, dt) {
    const r = p.ring; p.roll += dt * 7 / (1 + r.age); shape(p.a, r.heartK, _s);
    const tube = .0035 + r.radius * .05, out = r.radius + Math.cos(p.roll) * tube, fwd = Math.sin(p.roll) * tube;
    p.x = r.pos.x + (r.right.x * _s[0] + r.up.x * _s[1]) * out + r.dir.x * fwd; p.y = r.pos.y + (r.right.y * _s[0] + r.up.y * _s[1]) * out + r.dir.y * fwd; p.z = r.pos.z + (r.right.z * _s[0] + r.up.z * _s[1]) * out + r.dir.z * fwd;
  }

  moveBalls(dt) {
    this.balls = this.balls.filter((b) => {
      b.age += dt;
      if (b.to) { b.pull += dt / .35; b.pos.lerpVectors(b.from, b.to, Math.min(1, b.pull * b.pull)); if (b.pull >= 1) { for (const p of this.p) if (p.ball === b) p.dead = true; return false; } return true; }
      b.vel.multiplyScalar(Math.exp(-1.6 * dt)); b.pos.addScaledVector(b.vel, dt); b.pos.y += .012 * dt;
      if (b.age < b.life) return true;
      return false;
    });
  }
  inBall(p) { const b = p.ball, r = (.018 + .02 * Math.min(1, b.age)) * (b.to ? Math.max(.1, 1 - b.pull) : 1); p.x = b.pos.x + p.ox * r; p.y = b.pos.y + p.oy * r; p.z = b.pos.z + p.oz * r; }
  onFace(p, f) { const h = p.head; _q.set(p.side * .007 * f + p.jx, .036 * f, -.022 - Math.sin(f * Math.PI) * .028 + p.jz).applyQuaternion(h.quat).add(h.mouth); p.x = _q.x; p.y = _q.y; p.z = _q.z; }

  findVortex(movers) {
    if (this.vortices.length) return;
    for (const m of movers) {
      if (m.vel.y < .5) continue; this.tray.object.worldToLocal(_q.copy(m.pos)); if (_q.y > .14 || _q.y < -.03) continue;
      const near = this.p.filter((p) => p.floor && Math.hypot(p.x - m.pos.x, p.z - m.pos.z) < .26); if (near.length < 20) continue;
      const v = { x: m.pos.x, z: m.pos.z, y: this.tray.object.matrixWorld.elements[13], age: 0 }; this.vortices.push(v);
      near.forEach((p, i) => { p.vortex = v; p.floor = false; p.ang = Math.atan2(p.z - v.z, p.x - v.x); p.h = -i / near.length * .3; p.dist = Math.hypot(p.x - v.x, p.z - v.z); p.t = Math.min(p.t, 1.4); p.life = 5; p.s1 = Math.min(p.s1, .05); });
      return;
    }
  }
  inVortex(p, dt) {
    const v = p.vortex; if (v.age > 3.4) { p.vortex = null; p.heavy = false; p.rise = .03; p.vx = p.vy = p.vz = 0; return; }
    p.h += dt * .2; const h = Math.max(0, p.h), want = .008 + h * .16; p.dist += (want - p.dist) * Math.min(1, dt * 4); p.ang += dt * (11 - h * 14);
    const sway = Math.sin(v.age * 2 + h * 9) * h * .06; p.x = v.x + Math.cos(p.ang) * p.dist + sway; p.z = v.z + Math.sin(p.ang) * p.dist; p.y = v.y + .012 + h;
  }
}
