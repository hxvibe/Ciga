// Quest의 공간 설정(책상, 벽, 바닥, 방 전체 모양)을 읽어 물건이 부딪히고 놓이게 한다. MR에서만 쓴다.
import * as THREE from '../vendor/three.js';

const SCAN = .5, ASK_AFTER = 4;   // 이만큼마다 다시 읽는다. 이만큼 기다려도 없으면 공간 설정을 띄운다(초)
const FLAT = .05;                 // 훑은 그물이 평평한 면에서 이만큼 안쪽이면 그물 대신 면을 쓴다
const EDGE = .045;                // 트레이 손잡이가 책상 밖으로 나가지 않게 띄우는 거리
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3();

export function inside(poly, x, z, pad = 0) { // pad: 이만큼 바깥까지 안으로 친다
  let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.z > z !== b.z > z && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) hit = !hit; }
  return hit || (pad > 0 && poly.some((a, i) => { const b = poly[(i + 1) % poly.length], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < pad; }));
}
const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.z - b.x * a.z; }, 0)) / 2;

// 앉거나 선 자리 바로 앞의 책상에서 트레이를 놓을 자리. desks: [{ y, poly(세계 좌표) }]
export function trayOn(desks, head, fwd, { w, d }) {
  let best = null;
  for (const k of desks) {
    if (k.y < .35 || k.y > head.y - .12 || area(k.poly) < .12) continue; const mid = k.poly.reduce((s, p) => ({ x: s.x + p.x / k.poly.length, z: s.z + p.z / k.poly.length }), { x: 0, z: 0 });
    k.poly.forEach((a, i) => { // 사용자와 마주한 가장자리
      const b = k.poly[(i + 1) % k.poly.length], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < .3) return; const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L; let nx = uz, nz = -ux; if ((mid.x - a.x) * nx + (mid.z - a.z) * nz < 0) { nx = -nx; nz = -nz; } // n: 책상 안쪽
      const along = (head.x + fwd.x * .3 - a.x) * ux + (head.z + fwd.z * .3 - a.z) * uz, t = L <= w ? L / 2 : Math.min(L - w / 2, Math.max(w / 2, along)), px = a.x + ux * t, pz = a.z + uz * t, dx = px - head.x, dz = pz - head.z, dist = Math.hypot(dx, dz), face = fwd.x * nx + fwd.z * nz;
      if (dist > .95 || face < .35 || dx * fwd.x + dz * fwd.z < -.2) return; // 등 뒤의 가장자리는 아니다
      const deep = Math.max(...k.poly.map((p) => (p.x - a.x) * nx + (p.z - a.z) * nz)), into = deep < d + EDGE ? deep / 2 : d / 2 + EDGE, score = dist + (1 - face) * .5;
      if (!best || score < best.score) best = { score, x: px + nx * into, y: k.y, z: pz + nz * into, yaw: Math.atan2(-nx, -nz) };
    });
  }
  return best;
}

// 훑은 방 그물에서 책상과 바닥 바로 위의 울퉁불퉁한 삼각형을 뺀다. 물건이 반듯한 면에 놓인다
export function trim(vertices, indices, flats) {
  const n = vertices.length / 3, on = new Uint8Array(n); for (let i = 0; i < n; i++) { const x = vertices[i * 3], y = vertices[i * 3 + 1], z = vertices[i * 3 + 2]; if (flats.some((f) => Math.abs(y - f.y) < FLAT && inside(f.poly, x, z, .06))) on[i] = 1; }
  const out = []; for (let i = 0; i < indices.length; i += 3) if (!(on[indices[i]] && on[indices[i + 1]] && on[indices[i + 2]])) out.push(indices[i], indices[i + 1], indices[i + 2]); return new Uint32Array(out);
}

export class Room {
  constructor(scene, physics) {
    this.physics = physics; this.group = new THREE.Group(); scene.add(this.group); this.flats = []; this.t = 0; this.age = 0; this.key = ''; this.asked = false; this.found = false; this.changed = false;
    // 진짜 가구가 가상 물건을 가리게 한다. 훑은 값의 오차로 책상 위 물건까지 가리지 않게 4cm 뒤로 물린다
    this.mask = new THREE.ShaderMaterial({ colorWrite: false, side: THREE.DoubleSide, vertexShader: 'void main(){ vec4 p=modelViewMatrix*vec4(position,1.); p.xyz*=1.+.04/max(length(p.xyz),.1); gl_Position=projectionMatrix*p; }', fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }' });
  }
  get desks() { return this.flats.filter((f) => !f.floor); }
  reset() { this.key = ''; this.age = this.t = 0; this.asked = this.found = this.changed = false; this.flats = []; this.clear(); this.physics.setRoom({}); }
  clear() { for (const m of [...this.group.children]) { m.geometry.dispose(); m.removeFromParent(); } }

  // 매 장면. 공간 설정이 아예 없으면 'ask'를 한 번 돌려준다
  update(frame, ref, dt) {
    this.age += dt; this.t -= dt; if (this.t > 0) return null; this.t = SCAN; const planes = [...(frame?.detectedPlanes ?? [])], meshes = [...(frame?.detectedMeshes ?? [])];
    if (!planes.length && !meshes.length) { if (this.found || this.asked || this.age < ASK_AFTER) return null; this.asked = true; return 'ask'; }
    this.read(frame, ref, planes, meshes); return null;
  }
  read(frame, ref, planes, meshes) {
    const P = [], M = []; for (const [list, space, out] of [[planes, 'planeSpace', P], [meshes, 'meshSpace', M]]) for (const o of list) { const pose = frame.getPose(o[space], ref); if (pose) out.push({ o, m: pose.transform.matrix }); }
    const key = [...P, ...M].map(({ o, m }) => `${o.lastChangedTime ?? 0}:${m[12].toFixed(2)},${m[13].toFixed(2)},${m[14].toFixed(2)},${m[0].toFixed(2)}`).join('|'); if (key === this.key) return; this.key = key; this.found = this.changed = true;
    this.flats = []; const boxes = [], shapes = [];
    for (const { o, m } of P) {
      m4.fromArray(m); const poly = [...o.polygon].map((p) => { v.set(p.x, 0, p.z).applyMatrix4(m4); return { x: v.x, y: v.y, z: v.z }; }), up = Math.abs(m4.elements[5]) > .9, y = m4.elements[13], label = o.semanticLabel ?? '';
      if (up && label !== 'ceiling' && (y < 1.5 || label === 'floor')) this.flats.push({ y, poly, label, floor: label === 'floor' || y < .12 });
      if (label === 'floor') continue; let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const p of o.polygon) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
      if (x1 - x0 < .02 || z1 - z0 < .02) continue; m4.decompose(v, q4, s3); const down = m4.elements[5] >= 0 ? -.01 : .01, c = new THREE.Vector3((x0 + x1) / 2, up ? down : 0, (z0 + z1) / 2).applyMatrix4(m4); boxes.push({ h: [(x1 - x0) / 2, .01, (z1 - z0) / 2], p: { x: c.x, y: c.y, z: c.z }, q: { x: q4.x, y: q4.y, z: q4.z, w: q4.w } });
    }
    this.clear();
    for (const { o, m } of M) {
      m4.fromArray(m); const a = new Float32Array(o.vertices.length); for (let i = 0; i < a.length; i += 3) { v.fromArray(o.vertices, i).applyMatrix4(m4); a[i] = v.x; a[i + 1] = v.y; a[i + 2] = v.z; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(o.indices), 1)); const mask = new THREE.Mesh(g, this.mask); mask.renderOrder = -6; mask.frustumCulled = false; this.group.add(mask);
      shapes.push({ vertices: a, indices: trim(a, o.indices, this.flats) });
    }
    const ground = this.flats.filter((f) => f.floor).sort((a, b) => area(b.poly) - area(a.poly))[0]; this.floorY = ground?.y ?? 0; this.physics.setRoom({ meshes: shapes, boxes, floorY: this.floorY });
  }
  // p 바로 아래 책상의 높이
  heightAt(p, reach = .15) { let best = null, bd = reach; for (const f of this.desks) if (f.y > .25 && inside(f.poly, p.x, p.z) && Math.abs(f.y - p.y) < bd) { bd = Math.abs(f.y - p.y); best = f; } return best; }
}
