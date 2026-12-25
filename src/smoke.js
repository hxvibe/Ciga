// 연기 전체. 입자(옅은 안개, 고리, 덩어리, 소용돌이)와 얇은 막(sheet.js)이 같은 공기 흐름(air.js)을 타고, 손가락(handfit.js)에 부딪힌다.
import * as THREE from '../vendor/three.js';
import { tex } from './textures.js';
import { Air, ripple } from './air.js';
import { Sheets } from './sheet.js';
import { boxed, clearAll } from './handfit.js';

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
const _s = [0, 0], _w = [0, 0, 0], _n = [0, 0, 0];
const _m = new THREE.Matrix4();
const SOFT = 40; // 화면에 넘기는 손가락 마디 수(두 손 38개)
const SHARE = .09; // 입자 하나가 제 칸의 공기를 끌고 가는 몫

export class Smoke {
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPosSize', this.a); g.setAttribute('aLook', this.b); g.setAttribute('aMore', this.c); g.instanceCount = 0;
    this.capA = Array.from({ length: SOFT }, () => new THREE.Vector4()); this.capB = Array.from({ length: SOFT }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: tex.puff() }, tint: { value: new THREE.Color(.8, .82, .86) }, capA: { value: this.capA }, capB: { value: this.capB } },
      vertexShader: `
        attribute vec4 aPosSize; attribute vec4 aLook; attribute vec3 aMore; // aLook: 투명도, 회전, 눈앞 허용, 받는 빛 / aMore: 나이, 결 위치, 가까운 손가락 마디
        uniform vec4 capA[${SOFT}]; uniform vec4 capB[${SOFT}];
        varying vec2 vUv; varying vec2 vRot; varying vec4 vLook; varying vec3 vP; varying vec4 vCa; varying vec4 vCb;
        void main(){
          vUv = position.xy*.5+.5;
          vec4 mv = modelViewMatrix*vec4(aPosSize.xyz,1.);
          float c=cos(aLook.y), s=sin(aLook.y);
          // 눈앞에 붙은 연기는 흐리게 (입체시 불편함과 과도한 겹침 방지)
          float a = aLook.x*smoothstep(mix(.07,.03,aLook.z),mix(.38,.1,aLook.z),-mv.z);
          mv.xy += mat2(c,s,-s,c)*position.xy*aPosSize.w*step(.002,a);
          vRot = vec2(c,s); vLook = vec4(a,aLook.w,aMore.xy); vP = mv.xyz; vCa = vec4(0.); vCb = vec4(0.);
          if(aMore.z>=0.){ int i=int(aMore.z+.5); vCa=vec4((modelViewMatrix*vec4(capA[i].xyz,1.)).xyz,capA[i].w); vCb=vec4((modelViewMatrix*vec4(capB[i].xyz,1.)).xyz,capB[i].w); }
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 tint;
        varying vec2 vUv; varying vec2 vRot; varying vec4 vLook; varying vec3 vP; varying vec4 vCa; varying vec4 vCb;
        void main(){
          vec4 t = texture2D(map,vUv); float wisp = texture2D(map,vUv*.55+vec2(vLook.w,vLook.w*1.7+vLook.z*.12)).b;
          float d = t.a*mix(1.,smoothstep(.3,.72,wisp)*1.35,.35+.6*vLook.z);           // 나이 들수록 결이 찢어진다
          vec2 n = t.rg*2.-1.; n = mat2(vRot.x,vRot.y,-vRot.y,vRot.x)*n;                  // 화면 기준 겉면 방향
          float lit = vLook.y*(.74+.26*clamp(n.y*.9+n.x*.25+.35,0.,1.));
          float a = d*vLook.x;
          if(vCa.w>0.){                                                                 // 손 겉면에 닿는 곳에서 칼로 자른 듯 끊기지 않게
            vec2 q=vCb.xy-vCa.xy; float h=clamp(dot(vP.xy-vCa.xy,q)/max(dot(q,q),1e-7),0.,1.), r=mix(vCa.w,vCb.w,h); vec2 e=vP.xy-vCa.xy-q*h; float l2=dot(e,e);
            if(l2<r*r) a*=smoothstep(0.,.014,vP.z-(mix(vCa.z,vCb.z,h)+sqrt(r*r-l2)));
          }
          if(a<.003) discard;
          gl_FragColor = vec4(tint*lit,a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.air = new Air(); this.air.centerAt(0, 1.2, -.35); this.airT = 0; this.tick = 0; this.sheets = new Sheets(); this.mesh.add(this.sheets.mesh); this.caps = [];
    this.p = []; this.rings = []; this.balls = []; this.vortices = []; this.tray = null; this.time = 0;
  }

  // 공기 상자를 머리 앞에 둔다
  follow(head) { const l = Math.hypot(head.fwd.x, head.fwd.z) || 1; this.air.centerAt(head.pos.x + head.fwd.x / l * .36, head.pos.y - .12, head.pos.z + head.fwd.z / l * .36); }

  spawn(pos, vel, o) {
    if (this.p.length >= MAX) this.p.shift();
    const p = { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, t: 0, rot: rnd(0, TAU), spin: rnd(-.5, .5), near: 0, shade: 1, seed: Math.random(), cap: -1, ...o };
    this.p.push(p); return p;
  }

  // 담배 끝에서 피어오르는 가는 연기
  wisp(pos, k = 1) { this.spawn(pos, _v.set(rnd(-.006, .006), rnd(.09, .12), rnd(-.006, .006)), { life: rnd(2, 3), s0: .0035, s1: .05 * k, alpha: .3, rise: .09, drag: .5, turb: .16 }); }

  // 내뿜는 연기 한 덩이. force: 0~1, spread: 퍼지는 정도
  exhale(pos, dir, k, force, spread = 1) {
    const sp = rnd(.8, 1.2) * k.speed * (.35 + 1.05 * force), w = .1 * sp * spread;
    _v.copy(dir).multiplyScalar(sp); _v.x += rnd(-w, w); _v.y += rnd(-w, w); _v.z += rnd(-w, w);
    this.spawn(pos, _v, { life: rnd(2.6, 4.6), s0: .014 * spread, s1: rnd(.09, .17) * k.size * (.6 + .4 * spread), alpha: .14 * k.alpha, rise: .035, drag: 1.9, turb: .2 });
  }

  // 무거운 연기: 아래로 흘러 트레이에 깔린다
  pour(pos, dir, k, to = null) { // to: 떨어질 곳
    _v.copy(dir).multiplyScalar(rnd(.28, .42)); if (to) { _v.x = (to.x - pos.x) * 1.5; _v.z = (to.z - pos.z) * 1.5; _v.y = Math.min(_v.y, -.15); } _v.x += rnd(-.04, .04); _v.z += rnd(-.04, .04);
    this.spawn(pos, _v, { life: rnd(5, 7), s0: .012, s1: rnd(.06, .1) * k.size, alpha: .11 * k.alpha, rise: -.5, drag: 1.1, turb: .03, heavy: true });
  }

  // 입에서 코로 흘러 올라가는 연기 (머리에 붙어 움직인다)
  french(head, k) { this.spawn(head.mouth, _v.set(0, 0, 0), { life: rnd(.7, .9), s0: .006, s1: .015, alpha: .2 * k.alpha, head, side: Math.random() < .5 ? -1 : 1, jx: rnd(-.004, .004), jz: rnd(-.004, .004), near: 1 }); }

  addRing(pos, dir, { k, small = false }) {
    const d = dir.clone().normalize(), right = V().crossVectors(d, _u.set(0, 1, 0)); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize();
    const ring = { pos: pos.clone(), dir: d, right, up: V().crossVectors(right, d).normalize(), radius: small ? .011 : .017, speed: small ? 1.1 : .6, grow: small ? .022 : .055, small, age: 0, life: small ? 3 : 3.8, heart: false, heartK: 0, press: 0, dense: k.alpha, seed: rnd(0, 9) };
    this.rings.push(ring);
    for (let i = 0, N = small ? 26 : 36; i < N; i++) this.spawn(pos, _v.set(0, 0, 0), { ring, a: i / N * TAU, roll: rnd(0, TAU), life: ring.life, s0: small ? .008 : .011, s1: (small ? .02 : .034) * Math.sqrt(k.size), alpha: .13 * k.alpha });
    return ring;
  }
  breakRing(ring) {
    this.rings = this.rings.filter((r) => r !== ring); this.sheets.release(ring, ring.dir.x * ring.speed * .5, ring.dir.y * ring.speed * .5 + .01, ring.dir.z * ring.speed * .5, 1.7);
    for (const p of this.p) if (p.ring === ring) { p.ring = null; p.vx = ring.dir.x * ring.speed * .5 + rnd(-.05, .05); p.vy = ring.dir.y * ring.speed * .5 + rnd(-.04, .06); p.vz = ring.dir.z * ring.speed * .5 + rnd(-.05, .05); p.rise = .02; p.drag = 1.2; p.turb = .15; p.life = Math.min(p.life, p.t + 1.6); }
  }

  addBall(pos, dir, k) {
    const ball = { pos: pos.clone(), vel: dir.clone().multiplyScalar(.34), age: 0, life: 2.6, to: null, dense: k.alpha };
    this.balls.push(ball);
    for (let i = 0; i < 28; i++) this.spawn(pos, _v.set(0, 0, 0), { ball, ox: rnd(-1, 1), oy: rnd(-1, 1), oz: rnd(-1, 1), life: 2.6, s0: .014, s1: .045 * Math.sqrt(k.size), alpha: .16 * k.alpha });
    return ball;
  }
  swallow(ball, mouth) { if (!ball.to) { ball.to = mouth; ball.pull = 0; ball.from = ball.pos.clone(); } }

  update(dt, movers) {
    this.time += dt; const caps = this.caps = this.solids(movers), real = movers.some((m) => m.caps);
    this.moveRings(dt, movers); this.moveBalls(dt);
    if (this.tray) { this.tray.object.updateMatrixWorld(); this.findVortex(movers); const m = this.tray.object.matrixWorld; this.sheets.floor = { m: m.elements, inv: _m.copy(m).invert().elements, w: this.tray.w, d: this.tray.d }; }
    this.vortices = this.vortices.filter((v) => (v.age += dt) < 3.6);
    const T = this.time, A = this.a.array, B = this.b.array, C = this.c.array, air = this.air, busy = this.p.length > 0 || this.sheets.strands.length > 0; let n = 0, relight = false;
    this.tick++; this.airT += dt; if (busy) { if (this.tick & 1) air.press(caps); else { air.flow(Math.min(.05, this.airT)); this.airT = 0; relight = true; air.clearDensity(); } } // 무거운 계산은 두 장면에 나눠 한다
    for (const r of this.rings) r.hits = r.parts = 0;
    for (const p of this.p) {
      p.t += dt; const f = p.t / p.life;
      if (f >= 1 || p.dead) continue;
      if (p.ring) this.onRing(p, dt); else if (p.ball) this.inBall(p); else if (p.head) this.onFace(p, f); else if (p.vortex) this.inVortex(p, dt); else this.drift(p, dt, T);
      p.rot += p.spin * dt; const e = 1 - (1 - f) * (1 - f), size = p.s0 + (p.s1 - p.s0) * e;
      p.cap = -1; if (real && !p.head) this.touch(p, size, caps);
      if (relight) { air.addDensity(p.x, p.y, p.z, p.alpha * (1 - f) * (p.ring || p.floor ? .4 : 1) * 1.1); p.shade += (.42 + .58 * air.lightAt(p.x, p.y, p.z) - p.shade) * .3; }
      const i = n * 4, j = n * 3;
      A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = size;
      B[i] = p.alpha * Math.min(1, p.t * 14) * (1 - f) ** (p.ring ? .8 : 1.4); B[i + 1] = p.rot; B[i + 2] = p.near; B[i + 3] = p.shade; C[j] = f; C[j + 1] = p.seed; C[j + 2] = p.cap;
      this.p[n++] = p;
    }
    if (relight) air.shade(); for (const r of [...this.rings]) if (r.parts && r.hits > r.parts * .33) this.breakRing(r);
    this.forms(dt); this.p.length = n; this.mesh.geometry.instanceCount = n; this.sheets.update(dt, air, caps, this.groups);
    for (const [at, k] of [[this.a, 4], [this.b, 4], [this.c, 3]]) { at.clearUpdateRanges(); if (n) { at.addUpdateRange(0, n * k); at.needsUpdate = true; } }
  }

  // 손가락 마디들. 컨트롤러처럼 손 모양을 모르면 주먹만 한 공 하나로 본다
  solids(movers) {
    const L = []; this.groups = []; for (const m of movers) { const g = m.caps ? [...m.caps] : [{ ax: m.pos.x, ay: m.pos.y, az: m.pos.z, bx: m.pos.x, by: m.pos.y + .001, bz: m.pos.z, ra: .045, rb: .045, vx: m.vel.x, vy: m.vel.y, vz: m.vel.z }]; if (L.length + g.length > SOFT) break; g.base = L.length; this.groups.push(boxed(g)); L.push(...g); }
    L.forEach((c, i) => { this.capA[i].set(c.ax, c.ay, c.az, c.ra); this.capB[i].set(c.bx, c.by, c.bz, c.rb); }); return L;
  }
  // 손가락 속으로 들어가지 않게 밀어내고, 겹쳐 보일 마디를 기억한다
  touch(p, size, caps) {
    const hit = clearAll(p, this.groups, .003); if (p.ring) { p.ring.parts++; if (hit >= 0) p.ring.hits++; } if (hit >= 0) { p.cap = hit; return; }
    let best = size * .8; for (const g of this.groups) { const o = g.box, m = size; if (p.x < o[0] - m || p.x > o[3] + m || p.y < o[1] - m || p.y > o[4] + m || p.z < o[2] - m || p.z > o[5] + m) continue; for (let i = 0; i < g.length; i++) { const c = g[i], d = Math.hypot(p.x - (c.ax + c.bx) / 2, p.y - (c.ay + c.by) / 2, p.z - (c.az + c.bz) / 2) - .015; if (d < best) { best = d; p.cap = g.base + i; } } }
  }

  // 공기에 실려 간다. 입자가 밀고 간 만큼 공기도 끌려가 뒤엉키고 말린다
  drift(p, dt, T) {
    const air = this.air, w = air.sample(p.x, p.y, p.z, _w), hold = p.floor ? .12 : 1, amp = p.turb * .55 * Math.min(1, p.t * 1.3), q = 1 - Math.exp(-p.drag * dt); ripple(p.x, p.y - T * .1, p.z + T * .02, _n);
    const dx = (w[0] * hold + _n[0] * amp - p.vx) * q, dy = (w[1] * hold + _n[1] * amp - p.vy) * q, dz = (w[2] * hold + _n[2] * amp - p.vz) * q, k = -SHARE * hold; air.push(p.x, p.y, p.z, dx * k, dy * k, dz * k);
    p.vx += dx; p.vy += dy + p.rise * dt; p.vz += dz; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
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

  // 고리, 덩어리, 소용돌이, 입에서 코로 흐르는 연기의 막
  forms(dt) {
    const sh = this.sheets, T = this.time;
    for (const r of this.rings) { // 안쪽 관과, 그 둘레를 말고 도는 옅은 겉막
      const N = r.small ? 18 : 26, fade = Math.min(1, r.age * 9) * (1 - r.age / r.life) ** .7 * r.dense * (.6 + 9 * r.radius);
      [[1, 2.6e-5], [2.1, 1.3e-5]].forEach(([w, mass], part) => { const tube = (.003 + r.radius * .055) * w; sh.shape(r, part, N, part ? 8 : 6, mass * fade, (i, l, p) => {
        const a = i / N * TAU, b = l / (part ? 8 : 6) * TAU + r.age * 2 + part * a, wob = 1 + r.age * .028 * Math.sin(a * 3 + r.seed + r.age) + r.age * .02 * Math.sin(a * 5 - r.age * 1.7), q = tube * (1 + (part ? .35 : .2) * Math.sin(a * 4 + b + r.seed)); shape(a, r.heartK, _s);
        const o = r.radius * wob + Math.cos(b) * q, f = Math.sin(b) * q - (part ? tube * .4 : 0) + r.age * .003 * Math.sin(a * 2 + r.seed); p.x = r.pos.x + (r.right.x * _s[0] + r.up.x * _s[1]) * o + r.dir.x * f; p.y = r.pos.y + (r.right.y * _s[0] + r.up.y * _s[1]) * o + r.dir.y * f; p.z = r.pos.z + (r.right.z * _s[0] + r.up.z * _s[1]) * o + r.dir.z * f; }, { closed: true }); });
    }
    for (const b of this.balls) for (let part = 0; part < 3; part++) { const R = (.014 + .02 * Math.min(1, b.age)) * (b.to ? Math.max(.08, 1 - b.pull) : 1) * (1 - part * .22), fade = Math.min(1, b.age * 9) * (b.to ? 1 : (1 - b.age / b.life) ** .8) * b.dense; sh.shape(b, part, 11, 12, (i) => 2.4e-5 * fade * (.25 + Math.sin(i / 10 * Math.PI)), (i, l, p) => { const u = i / 10 * Math.PI, a = l / 12 * TAU + u * 1.3 + T * (part ? -.5 : .3), su = Math.sin(u), w = R * (1 + su * (.2 * Math.sin(a * 2 + u * 3 + T * 1.3) + .1 * Math.sin(a * 3 - T + part * 2))); _q.set(su * Math.cos(a) * w, Math.cos(u) * w * .85, su * Math.sin(a) * w); ripple((_q.x + (p.dx ?? 0)) * 1.8 + part * .035, (_q.y + (p.dy ?? 0)) * 1.8 - T * .05, (_q.z + (p.dz ?? 0)) * 1.8, _n); const g = .02 * dt, z = b.to ? Math.max(0, 1 - b.pull) : 1; p.dx = (p.dx ?? 0) + _n[0] * g; p.dy = (p.dy ?? 0) + _n[1] * g; p.dz = (p.dz ?? 0) + _n[2] * g; p.x = b.pos.x + _q.x + p.dx * z; p.y = b.pos.y + _q.y + p.dy * z; p.z = b.pos.z + _q.z + p.dz * z; }, { scroll: T * .03 }); }
    for (const v of this.vortices) for (let part = 0; part < 2; part++) { const H = .34 * (1 - Math.exp(-v.age * 1.8)), fade = Math.min(1, v.age * 3) * Math.min(1, Math.max(0, 3.6 - v.age)); sh.shape(v, part, 16, 10, (i) => 6e-5 * fade * (1 - i / 17), (i, l, p) => { const h = i / 15 * H, a = l / 10 * TAU + h * 26 + v.age * (part ? 8 : 6), w = (.007 + h * .17) * (part ? .5 : 1) * (1 + .28 * Math.sin(a * 2 - v.age * 11) + .1 * Math.sin(a * 3 + h * 30)), sway = Math.sin(v.age * 2 + h * 9) * h * .06; ripple(v.x + h * .2, h * 1.2 - v.age * .22, part * .2, _n); const g = h * .16; p.x = v.x + Math.cos(a) * w + sway + _n[0] * g; p.z = v.z + Math.sin(a) * w + _n[2] * g; p.y = v.y + .008 + h; }, { scroll: -v.age * .35 }); }
    let face = null, n = 0; for (const p of this.p) if (p.head) { face = p.head; n++; } if (face && n > 4) for (const side of [-1, 1]) sh.shape(face, side, 9, 6, 1.1e-5 * Math.min(1, n / 20), (i, l, p) => { const f = i / 8, a = l / 6 * TAU, w = .0045 * (1 + .3 * Math.sin(f * 7 - T * 9 + side)); _q.set(side * .007 * f + Math.cos(a) * w * 1.3, .036 * f, -.022 - Math.sin(f * Math.PI) * .028 + Math.sin(a) * w * .6).applyQuaternion(face.quat).add(face.mouth); p.x = _q.x; p.y = _q.y; p.z = _q.z; }, { scroll: -T * .5 });
  }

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
