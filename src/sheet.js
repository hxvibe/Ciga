// 얇은 막으로 된 연기. 담배 끝이나 입에서 고리 모양 단면을 계속 내보내고 그 점들을 공기에 실어 나른다.
// 막은 비스듬히 볼수록 진해서 접힌 곳과 가장자리가 밝은 선으로 보이고, 늘어난 만큼 옅어진다.
import * as THREE from '../vendor/three.js';
import { ripple } from './air.js';
import { clearAll, clearOf } from './handfit.js';
import { tex } from './textures.js';

export const MAX_POINTS = 3000;
const TAU = Math.PI * 2, W = 64, ROWS = Math.ceil(MAX_POINTS / W), CUT = 3; // 점은 텍스처 한 칸(위치, 연기 양)에 담고, 네 점 사이를 CUT×CUT로 잘게 나눈다
// 끝에서 저절로 피는 연기와 내쉬는 연기
const TIP = { lanes: 6, rate: 22, life: 5, mass: 1e-5 }, BREATH = { jets: 8, lanes: 5, rate: 24, life: 3.2, mass: 3.8e-5 };
const _a = [0, 0, 0], _n = [0, 0, 0], rnd = (a, b) => a + Math.random() * (b - a);

export class Sheets {
  constructor() {
    this.strands = []; this.jets = new Map(); this.serial = 0; this.time = 0; this.tick = 0; this.floor = null; this.count = 0; this.data = new Float32Array(W * ROWS * 4); this.points = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.FloatType);
    const g = new THREE.InstancedBufferGeometry(), uv = [], idx = [], n = CUT + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) uv.push(i / CUT, j / CUT, 0);
    for (let j = 0; j < CUT; j++) for (let i = 0; i < CUT; i++) { const q = j * n + i; idx.push(q, q + 1, q + n + 1, q, q + n + 1, q + n); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv), 3)); g.setIndex(idx); g.instanceCount = 0;
    this.patch = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage); this.film = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('patch_', this.patch); g.setAttribute('film', this.film);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { points: { value: this.points }, grainMap: { value: tex.grain() }, tint: { value: new THREE.Color(.85, .87, .91) } },
      vertexShader: `
        attribute vec4 patch_; attribute vec4 film; // patch_: 가닥의 첫 점, 줄 번호, 줄 수, 가닥 안 위치 / film: 한 줄의 점 수, 결 좌표 두 개, 결 간격
        uniform highp sampler2D points; varying vec3 vN; varying vec3 vP; varying float vT; varying vec2 vG;
        vec4 at(float r,float l){ int i=int(patch_.x+clamp(r,0.,patch_.z-1.)*film.x+mod(l,film.x)+.5); return texelFetch(points,ivec2(i%${W},i/${W}),0); }
        vec4 basis(float t){ float s=1.-t; return vec4(s*s*s,3.*t*t*t-6.*t*t+4.,3.*s*s*s-6.*s*s+4.,t*t*t)/6.; }
        vec4 slope(float t){ float s=1.-t; return vec4(-s*s,3.*t*t-4.*t,-3.*s*s+4.*s,t*t)*.5; }
        void main(){
          vec4 bu=basis(position.x), bv=basis(position.y), du=slope(position.x), dv=slope(position.y), P=vec4(0.); vec3 U=vec3(0.), V=vec3(0.);
          for(int j=0;j<4;j++){ vec4 A=vec4(0.); vec3 D=vec3(0.); for(int i=0;i<4;i++){ vec4 q=at(patch_.y+float(j)-1.,patch_.w+float(i)-1.+film.x); A+=q*bu[i]; D+=q.xyz*du[i]; } P+=A*bv[j]; U+=D*bv[j]; V+=A.xyz*dv[j]; }
          vec3 N=cross(U,V); float area=length(N), wide=max(length(U),length(V));
          float t=min(1.5,P.w/(area+2.5e-6))*(1.-smoothstep(.045,.1,wide)); // 늘어난 만큼 옅어지고, 너무 벌어진 곳은 끊어진다
          vec4 mv=modelViewMatrix*vec4(P.xyz,1.); vP=mv.xyz; vN=(modelViewMatrix*vec4(N/max(area,1e-9),0.)).xyz; vT=t*smoothstep(.04,.2,-mv.z);
          float l=patch_.w+position.x, L=film.x; vG=vec2(film.y+(l<L*.5?l:L-l)/L*abs(film.w),film.z+(patch_.y+position.y)*(film.w<0.?1./(patch_.z-3.):.012)); // 닫힌 고리는 결도 이어지게
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform sampler2D grainMap; uniform vec3 tint; varying vec3 vN; varying vec3 vP; varying float vT; varying vec2 vG;
        void main(){
          float c=abs(dot(normalize(vN+vec3(1e-6)),normalize(vP))); c=max(c,min(.5,fwidth(c)*.6)); // 화면 점보다 가는 접힘이 깜박이지 않게
          float g=texture2D(grainMap,vG).r;                        // 흐름을 따라 난 가는 결
          float a=1.-exp(-vT*(.25+1.6*g*g)/(c*.86+.14));           // 비스듬할수록 막을 길게 지난다
          if(a<.003) discard;
          gl_FragColor=vec4(tint*(.86+.2*a),a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11;
  }

  open(key, o) { let s = this.strands.find((q) => q.key === key && !q.cut && q.part === o.part); if (s && s.seen < this.time - .12) { s.cut = true; s = null; } if (!s) { s = { key, cut: false, acc: 1, row: 0, seed: Math.random() * 8, rows: [], ...o }; this.strands.push(s); } return s; }

  // 담배 끝: 불이 붙은 동안 매 장면 부른다. key: 담배
  emit(key, x, y, z, k, dt) {
    const s = this.open(key, { part: 0, lanes: TIP.lanes, life: TIP.life, kind: 'tip' }), px = s.px ?? x, py = s.py ?? y, pz = s.pz ?? z; s.seen = this.time; s.acc += TIP.rate * dt; const n = Math.floor(s.acc);
    const an0 = this.time * .5 + s.seed, ring = (cx, cy, cz) => Array.from({ length: s.lanes }, (_, l) => { const an = l / s.lanes * TAU, c = Math.cos(an) * 1.5, q = Math.sin(an) * .6, ox = Math.cos(an0) * c - Math.sin(an0) * q, oz = Math.sin(an0) * c + Math.cos(an0) * q; return { x: cx + ox * .0014 * k, y: cy, z: cz + oz * .0014 * k, vx: ox * .003, vy: .085, vz: oz * .003, ox: ox * .0025, oz: oz * .0025 }; }); // 납작한 띠로 나와 서서히 넓어진다
    for (let i = 1; i <= n; i++) { const f = i / n; s.rows.push({ pts: ring(px + (x - px) * f, py + (y - py) * f, pz + (z - pz) * f), t: (1 - f) * dt, v: s.row++, mass: TIP.mass * k }); }
    s.live = ring(x, y, z);
    if (n) { s.px = x; s.py = y; s.pz = z; } s.acc -= n;
  }

  // 입이나 코: 숨이 나오는 동안 매 장면 부른다. spread: 퍼지는 정도(코는 좁다)
  // 관 하나가 아니라 입 안 여기저기에서 나오는 납작한 가닥 여러 개다. 가닥은 잠깐 나오다 끊기고 다른 자리에서 새로 나와, 속이 차고 겉이 고르지 않다
  blow(key, pos, dir, k, force, spread, dt, { to = null } = {}) { // to: 폭포처럼 흘러내릴 곳
    const h = Math.abs(dir.y) > .95 ? [1, 0, 0] : [0, 1, 0], sx = dir.y * h[2] - dir.z * h[1], sy = dir.z * h[0] - dir.x * h[2], sz = dir.x * h[1] - dir.y * h[0], L = Math.hypot(sx, sy, sz), rx = sx / L, ry = sy / L, rz = sz / L, ux = ry * dir.z - rz * dir.y, uy = rz * dir.x - rx * dir.z, uz = rx * dir.y - ry * dir.x;
    const T = this.time, J = this.jets.get(key) ?? [], N = spread < .8 ? 3 : BREATH.jets, f = Math.hypot(dir.x, dir.z) || 1; this.jets.set(key, J);
    for (let i = 0; i < N; i++) {
      let j = J[i]; if (!j || T > j.until || T - j.last > .1) { const r = i % 3 ? Math.sqrt(rnd(.12, 1)) : rnd(0, .35), an = (i + rnd(-.45, .45)) / N * TAU + (j?.turn ?? 0) + .9; j = J[i] = { key: `${key}/${i}/${this.serial++}`, until: T + rnd(.25, .8), x: Math.cos(an) * r, y: Math.sin(an) * r, r, lean: rnd(0, TAU), roll: rnd(-3, 3), wide: rnd(.75, 1.5), fast: rnd(.86, 1.14), ph: rnd(0, TAU), turn: rnd(0, TAU) }; }
      j.last = T; const s = this.open(j.key, { part: i % 2, lanes: BREATH.lanes, life: BREATH.life * rnd(.75, 1.1), kind: to ? 'pour' : 'breath' }); s.seen = T; s.acc += BREATH.rate * dt; const n = Math.floor(s.acc); s.acc -= n;
      for (let q = 1; q <= n; q++) {
        const sp = (to ? .3 : k.speed * (.35 + 1.05 * force)) * j.fast * (1.12 - .42 * j.r * j.r) * (1 + rnd(-.07, .07)), ap = .0075 * spread, end = Math.min(1, (s.row + 1) / 5, Math.max(.05, (j.until - T) / .14)), w = .0062 * j.wide * spread * (.15 + .85 * end), cone = .17 * sp * spread, sway = .05 * sp * spread, cx = j.x + .25 * Math.sin(T * 11 + j.ph), cy = j.y + .25 * Math.cos(T * 9 + j.ph * 2), an0 = j.lean + j.roll * T, pts = [];
        for (let l = 0; l < BREATH.lanes; l++) {
          const an = l / BREATH.lanes * TAU, c = Math.cos(an), e = Math.sin(an) * .05, ex = Math.cos(an0) * c - Math.sin(an0) * e, ey = Math.sin(an0) * c + Math.cos(an0) * e, x = cx * ap * 1.3 + ex * w, y = cy * ap * .8 + ey * w, vx = j.x * cone + ex * cone * .6 * end + sway * Math.sin(T * 13 + j.ph), vy = j.y * cone + ey * cone * .6 * end + sway * Math.cos(T * 15 + j.ph);
          const p = { x: pos.x + rx * x + ux * y, y: pos.y + ry * x + uy * y, z: pos.z + rz * x + uz * y, vx: dir.x * sp + rx * vx + ux * vy, vy: dir.y * sp + ry * vx + uy * vy, vz: dir.z * sp + rz * vx + uz * vy }; pts.push(p);
          if (to) { p.vx = (to.x - pos.x) * 2.3 + rx * (j.x + ex * .5) * .06; p.vz = (to.z - pos.z) * 2.3 + rz * (j.x + ex * .5) * .06; p.vy = Math.min(-.15, p.vy); const b = (i + .5 + ex * .5) / N * TAU; p.ex = rx * Math.cos(b) + dir.x / f * Math.sin(b); p.ez = rz * Math.cos(b) + dir.z / f * Math.sin(b); } // e: 트레이에 닿은 뒤 퍼질 방향
        }
        s.rows.push({ pts, t: (1 - q / n) * dt, v: s.row++, mass: (to ? .6 : 1) * BREATH.mass * k.alpha * spread * end * rnd(.6, 1.3) });
      }
    }
  }

  // 모양이 정해진 연기(고리, 덩어리, 소용돌이). 매 장면 at(줄, 점, out)으로 자리를 알려 준다. closed: 첫 줄과 끝 줄을 잇는다
  shape(key, part, rows, lanes, mass, at, { closed = false, scroll = 0 } = {}) {
    let s = this.strands.find((q) => q.key === key && q.part === part); if (!s) { s = { key, part, lanes, kind: 'shape', closed, cut: false, life: 9, seed: Math.random() * 8, rows: Array.from({ length: rows }, (_, v) => ({ v, t: 0, mass: 0, pts: Array.from({ length: lanes }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })) })) }; this.strands.push(s); }
    s.seen = this.time; s.scroll = scroll; s.rows.forEach((r, i) => { r.mass = typeof mass === 'function' ? mass(i) : mass; r.pts.forEach((p, l) => at(i, l, p)); });
  }
  // 정해진 모양에서 풀려나 공기에 흩어진다
  release(key, vx, vy, vz, sec) { for (const s of this.strands) if (s.key === key && s.kind === 'shape') { s.kind = 'breath'; s.life = sec; s.free = true; for (const r of s.rows) { r.t = 0; for (const p of r.pts) { p.vx = vx + rnd(-.03, .03); p.vy = vy + rnd(-.03, .03); p.vz = vz + rnd(-.03, .03); } } } }
  // 트레이 윗면에서 멈추고 옆으로 퍼진다
  land(p, r, dt) {
    const { m, inv, w, d } = this.floor, x = inv[0] * p.x + inv[4] * p.y + inv[8] * p.z + inv[12], y = inv[1] * p.x + inv[5] * p.y + inv[9] * p.z + inv[13], z = inv[2] * p.x + inv[6] * p.y + inv[10] * p.z + inv[14]; if (Math.abs(x) > w / 2 || Math.abs(z) > d / 2 || y > .006 || y < -.08) return;
    if (!p.down) { p.down = true; const q = .15 + .07 * Math.sin(Math.atan2(p.ez, p.ex) * 3 + r.v * .13); p.sx = p.ex * q; p.sz = p.ez * q; } const k = Math.exp(-1.1 * dt); p.sx *= k; p.sz *= k; p.vx = p.vx * .15 + p.sx; p.vz = p.vz * .15 + p.sz; p.vy = 0; p.y = m[13] + .006 + .004 * ((r.v * 7) % 5) / 5;
  }

  update(dt, air, caps, groups = null) {
    this.time += dt; this.tick++; const T = this.time; let total = 0; for (const s of this.strands) total += s.rows.length * s.lanes; this.squeeze = Math.min(1, MAX_POINTS * .9 / Math.max(1, total)); // 많이 쌓이면 조금 일찍 옅어진다
    for (const s of this.strands) {
      if (s.kind === 'shape') { if (groups || caps.length) for (const r of s.rows) for (const p of r.pts) groups ? clearAll(p, groups, .0015) : clearOf(p, caps, .0015); continue; }
      const life = s.life * (s.free ? 1 : this.squeeze), tip = s.kind === 'tip', pour = s.kind === 'pour'; let dead = 0;
      for (const r of s.rows) {
        r.t += dt; if (r.t > life) { dead++; continue; } const t = r.t, loose = tip ? Math.min(1, Math.max(0, (t - .5) / 2)) ** 1.6 : Math.min(1, t * 1.6), amp = tip ? .002 + .06 * loose : pour ? .05 + .16 * loose : .04 + .2 * loose;
        const up = pour ? -.42 : tip ? .1 + .04 * Math.min(1, t * 1.3) - .06 * Math.min(1, t / 4.5) : .045 * loose, calm = tip ? .35 + .65 * loose : pour ? .35 : 1; // 끝 연기는 데워진 동안 빨라졌다가 식으며 느려진다
        const heavy = (r.v + this.tick) & 1, q = 1 - Math.exp(-dt * 2 * (tip ? 9 : 2.1)); // 흐름은 한 줄씩 걸러 가며 읽고, 움직임은 매번 한다
        for (const p of r.pts) {
          if (heavy) {
            air.sample(p.x, p.y, p.z, _a); if (tip) ripple(p.x * 1.7, (p.y - T * .08) * 1.7, p.z * 1.7 + T * .03, _n); else ripple(p.x, p.y - T * .1, p.z + T * .02, _n);
            p.vx += (_a[0] * calm + _n[0] * amp + (p.ox ?? 0) - p.vx) * q; p.vy += (_a[1] * calm + up + _n[1] * amp * (tip ? .6 : 1) - p.vy) * q; p.vz += (_a[2] * calm + _n[2] * amp + (p.oz ?? 0) - p.vz) * q;
          }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (pour && this.floor) this.land(p, r, dt); if (groups) clearAll(p, groups, .0015); else if (caps.length) clearOf(p, caps, .0015);
        }
      }
      if (dead) s.rows.splice(0, dead); if (tip && s.rows.length) { const p = s.rows[s.rows.length >> 1].pts[0]; air.push(p.x, p.y, p.z, 0, .06 * dt, 0); }
    }
    this.strands = this.strands.filter((s) => s.kind === 'shape' ? s.seen > T - dt * 1.5 : s.rows.length || (!s.cut && s.seen > T - .12)); let n = this.strands.reduce((a, s) => a + s.rows.length * s.lanes, 0);
    while (n > MAX_POINTS) { const s = this.strands.filter((q) => !q.closed).reduce((a, b) => (b.rows.length > a.rows.length ? b : a)); s.rows.shift(); n -= s.lanes; }
    this.write();
  }

  write() {
    const D = this.data, A = this.patch.array, B = this.film.array; let n = 0, m = 0;
    for (const s of this.strands) {
      const L = s.lanes, tip = s.kind === 'tip', live = s.live && !s.cut && s.seen > this.time - .04, N = s.rows.length + (live ? 1 : 0), fixed = s.kind === 'shape', life = s.life * (s.free ? 1 : this.squeeze), start = n, C = s.closed ? 3 : 0; if (N < 2 || n + (N + C) * L > MAX_POINTS) continue;
      const row = (pts, mass) => { for (const p of pts) { const o = n++ * 4; D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = mass; } };
      // 숨을 뚝 끊어도 막의 끝이 잘려 보이지 않게 한다
      const ends = !fixed && !tip && !s.free && s.seen < this.time - .03; s.rows.forEach((r, i) => row(r.pts, fixed ? r.mass : r.mass * Math.min(1, s.free ? 1 : tip ? .35 + r.t * 4 : r.t * 5) * (ends ? Math.min(1, (N - 1 - i) / 4) : 1) * (1 - r.t / life) ** 1.25)); if (live) row(s.live, s.rows.at(-1).mass * .35); // 담배 끝까지 잇는다
      for (let i = 0; i < C; i++) row(s.rows[i].pts, D[(start + i * L) * 4 + 3]);
      for (let i = C ? 1 : 0; i < (C ? N + 1 : N - 1); i++) for (let l = 0; l < L; l++) { const o = m++ * 4; A[o] = start; A[o + 1] = i; A[o + 2] = N + C; A[o + 3] = l; B[o] = L; B[o + 1] = s.seed; B[o + 2] = s.rows[0].v * .012 + s.part * .37 + (s.scroll ?? 0); B[o + 3] = C ? -1.2 : tip ? .5 : 1.7; }
    }
    this.count = n; this.mesh.geometry.instanceCount = m; this.mesh.visible = m > 0; if (!m) return; this.points.needsUpdate = true;
    for (const at of [this.patch, this.film]) { at.clearUpdateRanges(); at.addUpdateRange(0, m * 4); at.needsUpdate = true; }
  }
}
