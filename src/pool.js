// 책상에 깔리는 연기. 얇은 층으로 된 유체로 계산한다: 두꺼운 쪽에서 얇은 쪽으로 퍼지고, 물건을 돌아 흐르고,
// 손에 밀리고, 가장자리에서 넘쳐 떨어진다. 그릴 때는 층층이 겹친 부드러운 면으로 두께를 보인다.
import * as THREE from '../vendor/three.js';
import { tex } from './textures.js';

const CELL = .025, NX = 68, NZ = 44, SIZE = NX * NZ;   // 1.7 × 1.1 m
const FALL = .42;                                       // 공기보다 무거운 만큼 퍼지려는 힘(m/s²)
const DRAG = .9, MAX_U = .7, LAYERS = 7, THIN = .00012; // THIN: 얇아진 연기가 공기에 섞여 없어지는 빠르기(m/s)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Pool {
  constructor() {
    const f = () => new Float32Array(SIZE); this.h = f(); this.h2 = f(); this.u = f(); this.w = f(); this.u2 = f(); this.w2 = f(); // u: 칸과 오른쪽 칸 사이, w: 칸과 뒤쪽 칸 사이의 빠르기
    this.open = new Uint8Array(SIZE); this.floor = new Uint8Array(SIZE); this.spill = []; this.total = 0; this.time = 0; this.shape(() => true);
    this.data = new Float32Array(SIZE * 4); this.map = new THREE.DataTexture(this.data, NX, NZ, THREE.RGBAFormat, THREE.FloatType); this.map.magFilter = this.map.minFilter = THREE.NearestFilter;
    const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) P.push(i, 0, k); for (let k = 0; k < NZ - 1; k++) for (let i = 0; i < NX - 1; i++) { const n = i + k * NX; I.push(n, n + NX, n + 1, n + 1, n + NX, n + NX + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.setAttribute('layer', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: LAYERS }, (_, i) => (i + .5) / LAYERS)), 1)); g.instanceCount = LAYERS;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: this.map }, fog: { value: tex.noise3() }, time: { value: 0 }, tint: { value: new THREE.Color(.8, .82, .86) } },
      vertexShader: `
        attribute float layer; uniform highp sampler2D map; uniform highp sampler3D fog; uniform float time; varying float vH; varying float vL; varying vec2 vU; varying vec3 vW; varying float vNear;
        void main(){
          vec4 s=texelFetch(map,ivec2(position.xz),0); vH=s.x; vU=s.yz; vL=layer; vec2 p=(position.xz-vec2(${((NX - 1) / 2).toFixed(1)},${((NZ - 1) / 2).toFixed(1)}))*${CELL};
          float bump=texture(fog,vec3(p*3.1-s.yz*.6,time*.05)).r-.5, top=s.x*(1.+1.5*bump);          // 윗면은 고르지 않고 뭉게뭉게하다
          vec4 mv=modelViewMatrix*vec4(p.x,.0015-s.w+top*layer,p.y,1.); vW=vec3(p.x,top*layer,p.y); vNear=smoothstep(.05,.2,-mv.z); gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform highp sampler3D fog; uniform vec3 tint; uniform float time; varying float vH; varying float vL; varying vec2 vU; varying vec3 vW; varying float vNear;
        float puff(float f){ vec3 a=vec3(vW.x*5.4,vW.y*9.+time*.02,vW.z*5.4)-vec3(vU.x,0.,vU.y)*(f-.5)*7.; vec2 n=texture(fog,a).rg; return clamp((n.r-.27)*2.1,0.,1.)*.75+smoothstep(.3,.85,n.g)*.35; }
        void main(){
          if(vH<.0004) discard; float t=time*.55, f=fract(t), g=fract(t+.5), k=abs(f*2.-1.);            // 결이 흐름을 따라 기어가게 하되 늘어지기 전에 새 결로 갈아 준다
          float n=mix(puff(f),puff(g),k), deep=vH/(vH+.014), rim=smoothstep(.0002,.009,vH);
          float d=smoothstep(.12+.5*vL,1.+.38*vL,n+deep*.4)*deep*rim;                                  // 위층일수록 성기다
          float a=(1.-exp(-d*.62))*vNear; if(a<.004) discard;
          gl_FragColor=vec4(tint*(.5+.34*vL+.42*(n-.55)),a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false;
  }
  cell(x, z) { const i = Math.round(x / CELL + (NX - 1) / 2), k = Math.round(z / CELL + (NZ - 1) / 2); return i >= 0 && k >= 0 && i < NX && k < NZ ? i + k * NX : -1; }
  at(n) { return { x: (n % NX - (NX - 1) / 2) * CELL, z: (Math.floor(n / NX) - (NZ - 1) / 2) * CELL }; }
  // 연기가 놓일 수 있는 바닥. has(x, z): 책상 위인가
  // drop(x, z): 트레이보다 낮은 책상 바닥이면 그 차이(m)
  shape(has, drop = null) { this.low = drop && Float32Array.from({ length: SIZE }, (_, n) => { const p = this.at(n); return drop(p.x, p.z); }); for (let n = 0; n < SIZE; n++) { const p = this.at(n), i = n % NX, k = Math.floor(n / NX); this.floor[n] = i > 0 && k > 0 && i < NX - 1 && k < NZ - 1 && has(p.x, p.z) ? 1 : 0; } this.block([]); }
  // 연기를 막는 물건. [{ x, z, r }]
  block(list) { this.open.set(this.floor); for (const b of list) for (let k = -4; k <= 4; k++) for (let i = -4; i <= 4; i++) { const n = this.cell(b.x + i * CELL, b.z + k * CELL); if (n < 0) continue; const p = this.at(n); if (Math.hypot(p.x - b.x, p.z - b.z) < b.r) { this.open[n] = 0; this.h[n] *= .5; } } }

  // 떨어진 연기를 받는다. vol: 부피(m³), vx·vz: 떨어지며 갖고 온 옆 방향 빠르기
  add(x, z, vol, vx = 0, vz = 0) {
    const c = this.cell(x, z); if (c < 0 || !this.floor[c]) return false; const m = vol / (CELL * CELL) / 9;
    for (let k = -1; k <= 1; k++) for (let i = -1; i <= 1; i++) { const n = c + i + k * NX, q = m * (i ? .7 : 1.3) * (k ? .7 : 1.3) * 1.22; if (!this.open[n]) continue; const was = this.h[n], mix = q / (was + q); this.h[n] = Math.min(.06, was + q); this.u[n] += (vx + i * .1 - this.u[n]) * mix; this.w[n] += (vz + k * .1 - this.w[n]) * mix; }
    this.total += vol; return true;
  }
  around(x, z, r) { let s = 0; const q = Math.ceil(r / CELL); for (let k = -q; k <= q; k++) for (let i = -q; i <= q; i++) { const n = this.cell(x + i * CELL, z + k * CELL); if (n >= 0 && Math.hypot(i, k) * CELL < r) s += this.h[n]; } return s * CELL * CELL; }
  take(x, z, r, part) { const q = Math.ceil(r / CELL); for (let k = -q; k <= q; k++) for (let i = -q; i <= q; i++) { const n = this.cell(x + i * CELL, z + k * CELL), d = Math.hypot(i, k) * CELL; if (n >= 0 && d < r) { this.h[n] *= 1 - part; const s = -.25 / Math.max(d, .03); this.u[n] += i * CELL * s; this.w[n] += k * CELL * s; } } } // 가운데로 빨려 든다

  // wind(x, z, out): 그 자리 바로 위 공기의 빠르기(트레이 기준). hands: [{ x, y, z, r, vx, vz }]
  update(dt, wind = null, hands = []) {
    this.time += dt; this.material.uniforms.time.value = this.time; this.spill.length = 0; if (this.total < 1e-6) { this.mesh.visible = false; return; }
    const steps = Math.ceil(dt / .02), s = dt / steps; for (let i = 0; i < steps; i++) this.step(s, i ? null : wind, hands, dt); this.write();
  }
  step(dt, wind, hands, whole) {
    const { h, h2, u, w, u2, w2, open, floor } = this, slow = Math.exp(-DRAG * dt), g = FALL * dt / CELL, o = [0, 0];
    for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
      const n = i + k * NX; let a = u[n], b = w[n];
      if (a || b) { // 흐름이 스스로를 실어 나른다
        const s = dt / CELL, x = clamp(i - a * s, 0, NX - 1.001), z = clamp(k - b * s, 0, NZ - 1.001), p = x | 0, q = z | 0, fx = x - p, fz = z - q, m = p + q * NX, l = (v) => (v[m] * (1 - fx) + v[m + 1] * fx) * (1 - fz) + (v[m + NX] * (1 - fx) + v[m + NX + 1] * fx) * fz; a = l(u); b = l(w);
      }
      const hx = floor[n + 1] ? h[n + 1] : 0, hz = floor[n + NX] ? h[n + NX] : 0; a = (a + g * (h[n] - hx)) * slow; b = (b + g * (h[n] - hz)) * slow;
      if (wind && h[n] > .0005 && ((i + k) & 1)) { const p = this.at(n); wind(p.x, p.z, o); const q = Math.min(1, whole * 5); a += (o[0] - a) * q * Math.min(1, Math.hypot(o[0], o[1]) * 3); b += (o[1] - b) * q * Math.min(1, Math.hypot(o[0], o[1]) * 3); }
      const wall = (m) => !open[m] && floor[m]; if (wall(n) || wall(n + 1)) a = 0; if (wall(n) || wall(n + NX)) b = 0; u2[n] = clamp(a, -MAX_U, MAX_U); w2[n] = clamp(b, -MAX_U, MAX_U);
    }
    for (const q of hands) { const R = Math.ceil(q.r / CELL) + 1; if (q.y > .07 || q.y < -.05) continue; for (let k = -R; k <= R; k++) for (let i = -R; i <= R; i++) { const n = this.cell(q.x + i * CELL, q.z + k * CELL); if (n < 0 || !open[n] || Math.hypot(i, k) * CELL > q.r + CELL) continue; u2[n] = clamp(q.vx, -MAX_U, MAX_U); w2[n] = clamp(q.vz, -MAX_U, MAX_U); } }
    // 흘러간 만큼 옮긴다. 바닥이 없는 쪽으로 나간 것은 떨어진다
    h2.set(h); const s = dt / CELL; let total = 0;
    for (let k = 0; k < NZ - 1; k++) for (let i = 0; i < NX - 1; i++) {
      const n = i + k * NX; for (const [v, m, ax, az] of [[u2[n], n + 1, 1, 0], [w2[n], n + NX, 0, 1]]) {
        if (!v) continue; const from = v > 0 ? n : m, to = v > 0 ? m : n; if (!floor[from]) continue; const q = Math.min(h[from] * Math.min(.24, Math.abs(v) * s), h2[from]); if (q <= 0) continue; h2[from] -= q; if (floor[to]) h2[to] += q; else this.drip(from, q * CELL * CELL, v * ax, v * az);
      }
    }
    for (let n = 0; n < SIZE; n++) { if (!h2[n]) continue; const v = Math.max(0, h2[n] * Math.exp(-dt / 9) - THIN * dt); h2[n] = v; total += v; }
    this.total = total * CELL * CELL; [this.h, this.h2, this.u, this.u2, this.w, this.w2] = [h2, h, u2, u, w2, w];
  }
  drip(n, vol, vx, vz) { let d = this.spill.find((q) => Math.abs(q.n - n) <= 2); if (!d) this.spill.push(d = { n, ...this.at(n), vol: 0, vx, vz }); d.vol += vol; }
  write() { const D = this.data, { h, u, w, low } = this; for (let n = 0, o = 0; n < SIZE; n++, o += 4) { D[o] = n < NX || n >= SIZE - NX ? 0 : (h[n] * 4 + (h[n - 1] + h[n + 1] + h[n - NX] + h[n + NX]) * 2 + h[n - NX - 1] + h[n - NX + 1] + h[n + NX - 1] + h[n + NX + 1]) / 16; D[o + 1] = u[n]; D[o + 2] = w[n]; D[o + 3] = low ? low[n] : 0; } this.map.needsUpdate = true; this.mesh.visible = this.total > 1e-6; }
}
