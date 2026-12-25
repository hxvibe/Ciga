// 연기 전체. 속이 찬 덩어리(내쉰 연기, 폭포, 소용돌이), 가는 가닥(sheet.js), 책상에 깔린 층(pool.js)이 같은 공기 흐름(air.js)을 타고, 손가락(handfit.js)에 부딪힌다.
import * as THREE from '../vendor/three.js';
import { tex } from './textures.js';
import { Air, ripple } from './air.js';
import { Sheets } from './sheet.js';
import { Pool } from './pool.js';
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
const DROP = 2.4e-5, SPLASH = 7e-6; // 책상에 닿은 덩이 하나가 남기는 연기(m³): 흘린 것, 세게 분 것
const STRETCH = .03; // 빠른 연기는 이만큼(초) 움직일 거리만큼 늘어나 보인다
const SWIRL = 2.2e-4; // 손 둘레에 연기가 이만큼(m³) 깔려 있어야 소용돌이가 선다
const SHARE = .09; // 입자 하나가 제 칸의 공기를 끌고 가는 몫

export class Smoke {
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPosSize', this.a); g.setAttribute('aLook', this.b); g.setAttribute('aMore', this.c); this.d = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aFlow', this.d); g.instanceCount = 0;
    this.capA = Array.from({ length: SOFT }, () => new THREE.Vector4()); this.capB = Array.from({ length: SOFT }, () => new THREE.Vector4());
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { fog: { value: tex.noise3() }, time: { value: 0 }, tint: { value: new THREE.Color(.8, .82, .86) }, capA: { value: this.capA }, capB: { value: this.capB }, tray: { value: new THREE.Matrix4() }, halfSize: { value: new THREE.Vector2() } },
      vertexShader: `
        attribute vec4 aPosSize; attribute vec4 aLook; attribute vec3 aFlow; attribute vec3 aMore; // aLook: 투명도, 빈칸, 눈앞 허용, 받는 빛 / aMore: 나이, 결 위치, 가까운 손가락 마디 / aFlow: 움직이는 쪽으로 늘어나는 길이(m)
        uniform vec4 capA[${SOFT}]; uniform vec4 capB[${SOFT}];
        varying vec2 vUv; varying vec4 vLook; varying vec3 vP; varying vec3 vW; varying vec4 vCa; varying vec4 vCb;
        void main(){
          vUv = position.xy;
          vec4 mv = modelViewMatrix*vec4(aPosSize.xyz,1.);
          // 눈앞에 붙은 연기는 흐리게 (입체시 불편함과 과도한 겹침 방지)
          float a = aLook.x*smoothstep(mix(.07,.03,aLook.z),mix(.38,.1,aLook.z),-mv.z);
          vec2 e=(viewMatrix*vec4(aFlow,0.)).xy; float l=length(e); e=l>1e-5?e/l:vec2(1.,0.); mv.xy += (e*position.x*(aPosSize.w+l)+vec2(-e.y,e.x)*position.y*aPosSize.w)*step(.002,a);
          vLook = vec4(a,aLook.w,aMore.xy); vP = mv.xyz; vW = (inverse(viewMatrix)*mv).xyz; vCa = vec4(0.); vCb = vec4(0.);
          if(aMore.z>=0.){ int i=int(aMore.z+.5); vCa=vec4((modelViewMatrix*vec4(capA[i].xyz,1.)).xyz,capA[i].w); vCb=vec4((modelViewMatrix*vec4(capB[i].xyz,1.)).xyz,capB[i].w); }
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform highp sampler3D fog; uniform vec3 tint; uniform float time; uniform mat4 tray; uniform vec2 halfSize;
        varying vec2 vUv; varying vec4 vLook; varying vec3 vP; varying vec3 vW; varying vec4 vCa; varying vec4 vCb;
        void main(){
          float q2 = dot(vUv,vUv); if(q2>1.) discard;
          float ball = (1.-q2)*(1.-q2), age = vLook.z;                                    // 가운데가 두껍고 가장자리로 갈수록 없어지는 덩어리
          vec3 at = vW*4.6-vec3(0.,time*.035,time*.02); // 결은 방에 붙어 있어 이웃한 덩어리끼리 이어진다
          vec2 n = texture(fog,at).rg; float up = texture(fog,at+vec3(.03,.075,.02)).r;    // up: 빛이 오는 쪽의 짙기. 그쪽이 짙으면 그늘진다
          float m = clamp((n.r-.27)*2.1,0.,1.)*.75+smoothstep(.3,.85,n.g)*.35, e = mix(.3,.78,age);
          float d = ball*smoothstep(e-.22,e+.4,m+ball*.3*(1.-age))*2.4;
          float lit = vLook.y*clamp(.82+(n.r-up)*3.6,.32,1.22);
          float a = 1.-exp(-d*vLook.x);
          if(vCa.w>0.){                                                                 // 손 겉면에 닿는 곳에서 칼로 자른 듯 끊기지 않게
            vec2 q=vCb.xy-vCa.xy; float h=clamp(dot(vP.xy-vCa.xy,q)/max(dot(q,q),1e-7),0.,1.), r=mix(vCa.w,vCb.w,h); vec2 e=vP.xy-vCa.xy-q*h; float l2=dot(e,e);
            if(l2<r*r) a*=smoothstep(0.,.014,vP.z-(mix(vCa.z,vCb.z,h)+sqrt(r*r-l2)));
          }
          vec3 desk=(tray*vec4(vW,1.)).xyz; vec2 over=smoothstep(vec2(0.),vec2(.02),halfSize-abs(desk.xz)); a*=1.-over.x*over.y*(1.-smoothstep(0.,.03,desk.y)); // 책상과 만나는 곳이 선으로 잘리지 않게
          if(a<.003) discard;
          gl_FragColor = vec4(tint*lit,a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.air = new Air(); this.air.centerAt(0, 1.2, -.35); this.airT = 0; this.tick = 0; this.sheets = new Sheets(); this.pool = new Pool(); this.pool.mesh.matrixAutoUpdate = false; this.mesh.add(this.sheets.mesh, this.pool.mesh); this.caps = [];
    this.p = []; this.rings = []; this.balls = []; this.vortices = []; this.tray = null; this.time = 0; this.ease = 1;
  }

  // 화면이 밀리면 덩이 수를 줄이고 하나하나를 진하게 한다. ease: 1(그대로)~.55
  pace(dt) { const want = dt > 1 / 55 ? .55 : 1; this.ease += (want - this.ease) * Math.min(1, dt * (want < this.ease ? .8 : .15)); }

  // 공기 상자를 머리 앞에 둔다
  follow(head) { const l = Math.hypot(head.fwd.x, head.fwd.z) || 1; this.air.centerAt(head.pos.x + head.fwd.x / l * .36, head.pos.y - .12, head.pos.z + head.fwd.z / l * .36); }

  spawn(pos, vel, o) {
    if (this.p.length >= MAX) this.p.shift();
    const p = { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, t: 0, near: 0, shade: 1, seed: Math.random(), cap: -1, ...o };
    this.p.push(p); return p;
  }

  // 담배 끝에서 피어오르는 가는 연기
  wisp(pos, k = 1) { this.spawn(pos, _v.set(rnd(-.006, .006), rnd(.05, .07), rnd(-.006, .006)), { life: rnd(2.5, 3.5), s0: .0035, s1: .05 * k, alpha: .3, rise: .035, drag: .5, turb: .1 }); }

  // 내뿜는 연기 한 덩이. force: 0~1, spread: 퍼지는 정도
  exhale(pos, dir, k, force, spread = 1) {
    const sp = rnd(.78, 1.22) * k.speed * (.35 + 1.05 * force), w = .1 * sp * spread;
    _v.copy(dir).multiplyScalar(sp); _v.x += rnd(-w, w); _v.y += rnd(-w, w); _v.z += rnd(-w, w); _u.copy(pos).addScaledVector(_v, rnd(0, .014)); // 덩이가 줄지어 나오지 않고 이어지게
    this.spawn(_u, _v, { life: rnd(3.4, 5.6), s0: .014 * spread, s1: rnd(.04, .105) * k.size * (.6 + .4 * spread), alpha: .27 * k.alpha / this.ease ** .7, rise: .045, drag: 1.9, turb: .24 });
  }

  // 무거운 연기: 힘없이 흘러나와 한 줄기로 떨어지고, 책상에 닿으면 깔린다
  pour(pos, dir, k, to = null) { // to: 떨어질 곳
    _v.copy(dir).multiplyScalar(rnd(.26, .34)); if (to) { _v.x = (to.x - pos.x) * 1.35; _v.z = (to.z - pos.z) * 1.35; _v.y = Math.min(_v.y, -.12); } _v.x += rnd(-.022, .022); _v.z += rnd(-.022, .022);
    this.spawn(pos, _v, { life: rnd(4.5, 6), s0: .013, s1: rnd(.045, .07) * k.size, alpha: .32 * k.alpha / this.ease, rise: -.75, drag: 1.1, turb: .035, heavy: true });
  }

  // 입에서 코로 흘러 올라가는 연기 (머리에 붙어 움직인다)
  french(head, k) { this.spawn(head.mouth, _v.set(0, 0, 0), { life: rnd(.7, .9), s0: .006, s1: .015, alpha: .2 * k.alpha, head, side: Math.random() < .5 ? -1 : 1, jx: rnd(-.004, .004), jz: rnd(-.004, .004), near: 1 }); }

  addRing(pos, dir, { k, small = false }) {
    const d = dir.clone().normalize(), right = V().crossVectors(d, _u.set(0, 1, 0)); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize();
    const ring = { pos: pos.clone(), dir: d, right, up: V().crossVectors(right, d).normalize(), radius: small ? .011 : .017, speed: small ? .85 : .42, grow: small ? .016 : .036, small, age: 0, life: small ? 4 : 6.5, heart: false, heartK: 0, press: 0, dense: k.alpha, seed: rnd(0, 9) };
    this.rings.push(ring);
    for (let i = 0, N = small ? 26 : 36; i < N; i++) this.spawn(pos, _v.set(0, 0, 0), { ring, a: i / N * TAU, roll: rnd(0, TAU), life: ring.life, s0: small ? .008 : .011, s1: (small ? .02 : .034) * Math.sqrt(k.size), alpha: .13 * k.alpha });
    return ring;
  }
  breakRing(ring) {
    this.rings = this.rings.filter((r) => r !== ring); this.sheets.release(ring, ring.dir.x * ring.speed * .5, ring.dir.y * ring.speed * .5 + .01, ring.dir.z * ring.speed * .5, 1.7);
    for (const p of this.p) if (p.ring === ring) { p.ring = null; p.vx = ring.dir.x * ring.speed * .5 + rnd(-.05, .05); p.vy = ring.dir.y * ring.speed * .5 + rnd(-.04, .06); p.vz = ring.dir.z * ring.speed * .5 + rnd(-.05, .05); p.rise = .02; p.drag = 1.2; p.turb = .15; p.life = Math.min(p.life, p.t + 1.6); }
  }

  addBall(pos, dir, k) {
    const ball = { pos: pos.clone(), vel: dir.clone().multiplyScalar(.3), age: 0, life: 4, to: null, dense: k.alpha };
    this.balls.push(ball);
    for (let i = 0; i < 40; i++) { _u.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); if (_u.length() > 1) _u.normalize(); this.spawn(pos, _v.set(0, 0, 0), { ball, ox: _u.x, oy: _u.y, oz: _u.z, life: 4, s0: .02, s1: .042 * Math.sqrt(k.size), alpha: .24 * k.alpha }); }
    return ball;
  }
  swallow(ball, mouth) { if (!ball.to) { ball.to = mouth; ball.pull = 0; ball.from = ball.pos.clone(); } }

  update(dt, movers) {
    this.time += dt; this.material.uniforms.time.value = this.time; const caps = this.caps = this.solids(movers), real = movers.some((m) => m.caps);
    this.moveRings(dt, movers); this.moveBalls(dt);
    if (this.tray) { this.tray.object.updateMatrixWorld(); this.findVortex(movers); const m = this.tray.object.matrixWorld; this.onDesk(dt, m); }
    this.vortices = this.vortices.filter((v) => (v.age += dt) < 3.6);
    const T = this.time, A = this.a.array, B = this.b.array, C = this.c.array, F = this.d.array, air = this.air, busy = this.p.length > 0 || this.sheets.strands.length > 0; let n = 0, relight = false;
    this.tick++; this.airT += dt; if (busy) { if (this.tick & 1) air.press(caps); else { air.flow(Math.min(.05, this.airT)); this.airT = 0; relight = true; air.clearDensity(); } } // 무거운 계산은 두 장면에 나눠 한다
    for (const r of this.rings) r.hits = r.parts = 0;
    for (const p of this.p) {
      p.t += dt; const f = p.t / p.life;
      if (f >= 1 || p.dead) continue;
      if (p.ring) this.onRing(p, dt); else if (p.ball) this.inBall(p); else if (p.head) this.onFace(p, f); else if (p.vortex) this.inVortex(p, dt); else this.drift(p, dt, T);
      const e = 1 - (1 - f) * (1 - f), size = p.s0 + (p.s1 - p.s0) * e;
      p.cap = -1; if (real && !p.head) this.touch(p, size, caps);
      if (relight) { air.addDensity(p.x, p.y, p.z, p.alpha * (1 - f) * (p.ring ? .4 : 1) * 1.1); p.shade += (.42 + .58 * air.lightAt(p.x, p.y, p.z) - p.shade) * .3; }
      const i = n * 4, j = n * 3;
      A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = size;
      B[i] = p.alpha * Math.min(1, p.t * 14) * (1 - f) ** (p.ring ? .8 : 1.4); B[i + 1] = 0; B[i + 2] = p.near; B[i + 3] = p.shade; C[j] = f; C[j + 1] = p.seed; C[j + 2] = p.cap; F[j] = p.vx * STRETCH; F[j + 1] = p.vy * STRETCH; F[j + 2] = p.vz * STRETCH;
      this.p[n++] = p;
    }
    if (relight) air.shade(); for (const r of [...this.rings]) if (r.parts && r.hits > r.parts * .33) this.breakRing(r);
    this.forms(dt); this.p.length = n; this.mesh.geometry.instanceCount = n; this.sheets.update(dt, air, caps, this.groups);
    for (const [at, k] of [[this.a, 4], [this.b, 4], [this.c, 3], [this.d, 3]]) { at.clearUpdateRanges(); if (n) { at.addUpdateRange(0, n * k); at.needsUpdate = true; } }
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
    const air = this.air, w = air.sample(p.x, p.y, p.z, _w), amp = p.turb * .55 * Math.min(1, p.t * 1.3), q = 1 - Math.exp(-p.drag * dt); ripple(p.x, p.y - T * .1, p.z + T * .02, _n);
    const dx = (w[0] + _n[0] * amp - p.vx) * q, dy = (w[1] + _n[1] * amp - p.vy) * q, dz = (w[2] + _n[2] * amp - p.vz) * q, k = -SHARE; air.push(p.x, p.y, p.z, dx * k, dy * k, dz * k);
    p.vx += dx; p.vy += dy + p.rise * dt; p.vz += dz; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (this.tray && p.vy < 0 && !p.spilled) this.settle(p);
  }
  // 책상에 닿은 덩이는 깔린 연기에 보태고 스러진다
  settle(p) {
    const e = this.inv.elements, x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12], y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13], z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]; if (y > .014 || y < -.08) return;
    const vx = e[0] * p.vx + e[8] * p.vz, vz = e[2] * p.vx + e[10] * p.vz, k = p.heavy ? .3 : .5; if (!p.landed && !this.pool.add(x, z, (p.heavy ? DROP : SPLASH) * Math.min(1.5, p.alpha * 3), vx * k, vz * k)) return;
    if (!p.landed) { p.landed = true; p.life = Math.min(p.life, p.t + (p.heavy ? .45 : 1.1)); p.rise = 0; const a = rnd(0, TAU), s = p.heavy ? .06 : -p.vy * .5; p.vx = p.vx * .6 + Math.cos(a) * s; p.vz = p.vz * .6 + Math.sin(a) * s; } p.vy = 0; p.y += .014 - y;
  }
  // 깔린 연기: 공기와 손에 밀리고, 가장자리에서 넘친 것은 아래로 흘러내린다
  onDesk(dt, m) {
    this.inv = _m.copy(m).invert(); const e = m.elements, i = this.inv.elements, U = this.material.uniforms, pool = this.pool, { w, d } = this.tray; U.tray.value.copy(this.inv); U.halfSize.value.set(w / 2, d / 2); pool.mesh.matrix.copy(m); pool.mesh.matrixWorldNeedsUpdate = true;
    if (this.laid !== this.tray) { this.laid = this.tray; pool.shape((x, z) => Math.abs(x) < w / 2 && Math.abs(z) < d / 2); }
    const wind = (x, z, o) => { this.air.sample(e[0] * x + e[8] * z + e[12], e[13] + .03, e[2] * x + e[10] * z + e[14], _w); o[0] = i[0] * _w[0] + i[8] * _w[2]; o[1] = i[2] * _w[0] + i[10] * _w[2]; };
    const hands = pool.total > 1e-6 ? this.caps.map((c) => { _q.set((c.ax + c.bx) / 2, Math.min(c.ay, c.by), (c.az + c.bz) / 2).applyMatrix4(this.inv); return { x: _q.x, y: _q.y, z: _q.z, r: Math.max(c.ra, .012) + .012, vx: i[0] * c.vx + i[8] * c.vz, vz: i[2] * c.vx + i[10] * c.vz }; }) : []; pool.update(dt, wind, hands);
    this.over = (this.over ?? 0) + pool.spill.reduce((s, q) => s + q.vol, 0); const best = pool.spill.reduce((a, q) => (!a || q.vol * rnd(.3, 1) > a.vol * .6 ? q : a), null);
    if (best && this.over > DROP * .7) { this.over = Math.min(DROP * 3, this.over - DROP * .7); const L = Math.hypot(best.vx, best.vz) || 1; _u.set(best.x + best.vx / L * .025 + rnd(-.02, .02), .004, best.z + best.vz / L * .025 + rnd(-.02, .02)).applyMatrix4(m); const vx = best.vx * .8, vz = best.vz * .8; _v.set(e[0] * vx + e[8] * vz, -.03, e[2] * vx + e[10] * vz); this.spawn(_u, _v, { life: rnd(1.6, 2.4), s0: .018, s1: rnd(.05, .08), alpha: .3, rise: -.6, drag: 1.4, turb: .05, spilled: true, landed: true }); }
  }

  moveRings(dt, movers) {
    for (const r of [...this.rings]) {
      r.age += dt; r.speed *= Math.exp(-(r.small ? .6 : .75) * dt); r.radius += r.grow * dt * Math.exp(-r.age * .35);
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
        if (m.tip && m.speed < .5) { _u.copy(r.pos).addScaledVector(r.up, r.radius); if (_u.distanceTo(m.tip) <= .04) touching = true; }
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

  // 고리와 입에서 코로 흐르는 연기의 막
  forms(dt) {
    const sh = this.sheets, T = this.time;
    for (const r of this.rings) { // 안쪽 관과, 그 둘레를 말고 도는 옅은 겉막
      const N = r.small ? 18 : 26, fade = Math.min(1, r.age * 9) * (1 - r.age / r.life) ** .7 * r.dense * (.6 + 9 * r.radius);
      [[1, 2.6e-5], [2.1, 1.3e-5]].forEach(([w, mass], part) => { const tube = (.003 + r.radius * .055) * w; sh.shape(r, part, N, part ? 8 : 6, mass * fade, (i, l, p) => {
        const a = i / N * TAU, b = l / (part ? 8 : 6) * TAU + r.age * 2 + part * a, wob = 1 + r.age * .028 * Math.sin(a * 3 + r.seed + r.age) + r.age * .02 * Math.sin(a * 5 - r.age * 1.7), q = tube * (1 + (part ? .35 : .2) * Math.sin(a * 4 + b + r.seed)); shape(a, r.heartK, _s);
        const o = r.radius * wob + Math.cos(b) * q, f = Math.sin(b) * q - (part ? tube * .4 : 0) + r.age * .003 * Math.sin(a * 2 + r.seed); p.x = r.pos.x + (r.right.x * _s[0] + r.up.x * _s[1]) * o + r.dir.x * f; p.y = r.pos.y + (r.right.y * _s[0] + r.up.y * _s[1]) * o + r.dir.y * f; p.z = r.pos.z + (r.right.z * _s[0] + r.up.z * _s[1]) * o + r.dir.z * f; }, { closed: true }); });
    }
    let face = null, n = 0; for (const p of this.p) if (p.head) { face = p.head; n++; } if (face && n > 4) for (const side of [-1, 1]) sh.shape(face, side, 9, 6, 1.1e-5 * Math.min(1, n / 20), (i, l, p) => { const f = i / 8, a = l / 6 * TAU, w = .0045 * (1 + .3 * Math.sin(f * 7 - T * 9 + side)); _q.set(side * .007 * f + Math.cos(a) * w * 1.3, .036 * f, -.022 - Math.sin(f * Math.PI) * .028 + Math.sin(a) * w * .6).applyQuaternion(face.quat).add(face.mouth); p.x = _q.x; p.y = _q.y; p.z = _q.z; }, { scroll: -T * .5 });
  }

  findVortex(movers) {
    if (this.vortices.length) return;
    for (const m of movers) {
      if (m.vel.y < .35) continue; this.tray.object.worldToLocal(_q.copy(m.pos)); if (_q.y > .22 || _q.y < -.03) continue;
      const { x, z } = _q; if (this.pool.around(x, z, .26) < SWIRL) continue; this.pool.take(x, z, .26, .75);
      const v = { x: m.pos.x, z: m.pos.z, y: this.tray.object.matrixWorld.elements[13], age: 0 }; this.vortices.push(v);
      for (let i = 0; i < 90; i++) this.spawn(m.pos, _v.set(0, 0, 0), { vortex: v, ang: rnd(0, TAU), dist: rnd(.03, .2), h: -i / 90 * .34, life: 4.4, s0: .02, s1: .042, alpha: .34, rise: .03, drag: 1.1, turb: .06 });
      return;
    }
  }
  inVortex(p, dt) {
    const v = p.vortex; if (v.age > 3.4) { p.vortex = null; p.vx = p.vy = p.vz = 0; return; }
    p.h += dt * .2; const h = Math.max(0, p.h), want = .008 + h * .16; p.dist += (want - p.dist) * Math.min(1, dt * 4); p.ang += dt * (11 - h * 14);
    const sway = Math.sin(v.age * 2 + h * 9) * h * .06; p.x = v.x + Math.cos(p.ang) * p.dist + sway; p.z = v.z + Math.sin(p.ang) * p.dist; p.y = v.y + .012 + h;
  }
}
