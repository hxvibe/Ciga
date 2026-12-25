// 인스턴스드 빌보드 연기. 이동은 CPU, 모양은 셰이더가 처리한다.
import * as THREE from '../vendor/three.js';
import { tex } from './textures.js';

const MAX = 640;
const rnd = (a, b) => a + Math.random() * (b - a);

export class Smoke {
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPosSize', this.a); g.setAttribute('aAlphaRot', this.b);
    g.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: tex.puff() }, tint: { value: new THREE.Color(.8, .82, .86) } },
      vertexShader: `
        attribute vec4 aPosSize; attribute vec2 aAlphaRot;
        varying vec2 vUv; varying float vA;
        void main(){
          vUv = position.xy*.5+.5;
          vec4 mv = modelViewMatrix*vec4(aPosSize.xyz,1.);
          float c=cos(aAlphaRot.y), s=sin(aAlphaRot.y);
          // 눈앞에 붙은 연기는 흐리게 (입체시 불편함·오버드로 방지)
          vA = aAlphaRot.x*smoothstep(.07,.38,-mv.z);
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
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.p = []; this.time = 0;
  }

  // o: life, s0/s1(시작/끝 크기), alpha, rise(상승 가속), drag, turb
  spawn(pos, vel, o) {
    if (this.p.length >= MAX) this.p.shift();
    this.p.push({ x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, t: 0, rot: rnd(0, 6.3), spin: rnd(-.5, .5), ...o });
  }

  // 담배 끝에서 피어오르는 가는 연기
  wisp(pos, k = 1) {
    _v.set(rnd(-.006, .006), rnd(.09, .12), rnd(-.006, .006));
    this.spawn(pos, _v, { life: rnd(2, 3), s0: .0035, s1: .05 * k, alpha: .3, rise: .09, drag: .5, turb: .16 });
  }

  // 내뿜는 연기. k = { size, alpha, speed }
  exhale(pos, dir, k) {
    const sp = rnd(.65, 1.05) * k.speed, w = .11 * k.speed;
    _v.copy(dir).multiplyScalar(sp).add(_u.set(rnd(-w, w), rnd(-w, w), rnd(-w, w)));
    this.spawn(pos, _v, { life: rnd(2.6, 4.6), s0: .014, s1: rnd(.13, .24) * k.size, alpha: .24 * k.alpha, rise: .035, drag: 1.9, turb: .2 });
  }

  // 도넛: 고리를 함께 이동·확장시키고 난류는 약하게
  ring(pos, dir, k) {
    _r.crossVectors(dir, _u.set(0, 1, 0)).normalize(); _w.crossVectors(_r, dir).normalize();
    const N = 34;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const o = _o.copy(_r).multiplyScalar(c).addScaledVector(_w, s);
      _v.copy(dir).multiplyScalar(.62).addScaledVector(o, .045);
      this.spawn(_q.copy(pos).addScaledVector(o, .017), _v, { life: rnd(3, 3.6), s0: .011, s1: .034 * k.size, alpha: .5 * k.alpha, rise: 0, drag: .5, turb: .012 });
    }
  }

  update(dt, movers) {
    this.time += dt; const T = this.time, A = this.a.array, B = this.b.array;
    let n = 0;
    for (const p of this.p) {
      p.t += dt; const f = p.t / p.life;
      if (f >= 1) continue;
      const d = Math.exp(-p.drag * dt), tb = p.turb * Math.min(1, p.t * 1.3) * dt;
      const X = p.x * 9, Y = p.y * 9 - T * .5, Z = p.z * 9;
      p.vx = p.vx * d + tb * (Math.sin(Y * 1.3 + Z) + .5 * Math.sin(Y * 2.9 + X * 1.7 + T));
      p.vy = p.vy * d + (p.rise + p.turb * .35 * Math.sin(X * 1.1 + Z * 1.4 + T * .6)) * dt;
      p.vz = p.vz * d + tb * (Math.cos(Y * 1.2 + X) + .5 * Math.sin(Y * 2.3 + Z * 1.9 - T));
      for (const m of movers) { // 손으로 휘저을 수 있다
        if (m.speed < .25) continue;
        const dx = p.x - m.pos.x, dy = p.y - m.pos.y, dz = p.z - m.pos.z, r2 = dx * dx + dy * dy + dz * dz;
        if (r2 < .022) { const q = (1 - r2 / .022) * dt * 7; p.vx += m.vel.x * q; p.vy += m.vel.y * q; p.vz += m.vel.z * q; }
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const i = n * 4, j = n * 2, e = 1 - (1 - f) * (1 - f);
      A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = p.s0 + (p.s1 - p.s0) * e;
      B[j] = p.alpha * Math.min(1, p.t * 14) * (1 - f) ** 1.4; B[j + 1] = p.rot;
      this.p[n++] = p;
    }
    this.p.length = n;
    this.mesh.geometry.instanceCount = n;
    this.a.clearUpdateRanges(); this.a.addUpdateRange(0, n * 4); this.a.needsUpdate = n > 0;
    this.b.clearUpdateRanges(); this.b.addUpdateRange(0, n * 2); this.b.needsUpdate = n > 0;
  }
}
const _v = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _w = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Vector3();
