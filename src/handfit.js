// 손 모양을 실제 손에 맞춘다. 관절마다 헤드셋이 잰 두께가 있어, 기준 손과의 비율만큼 뼈를 굵거나 가늘게 한다.
// RADII: assets/generic-hand 모델의 관절 두께(m)
export const RADII = {
  'wrist': .02146, 'thumb-metacarpal': .01938, 'thumb-phalanx-proximal': .01228, 'thumb-phalanx-distal': .00977, 'thumb-tip': .00877,
  'index-finger-metacarpal': .02123, 'index-finger-phalanx-proximal': .0103, 'index-finger-phalanx-intermediate': .00854, 'index-finger-phalanx-distal': .00764, 'index-finger-tip': .00664,
  'middle-finger-metacarpal': .02123, 'middle-finger-phalanx-proximal': .01117, 'middle-finger-phalanx-intermediate': .00803, 'middle-finger-phalanx-distal': .00763, 'middle-finger-tip': .00663,
  'ring-finger-metacarpal': .01909, 'ring-finger-phalanx-proximal': .00992, 'ring-finger-phalanx-intermediate': .00761, 'ring-finger-phalanx-distal': .00723, 'ring-finger-tip': .00623,
  'pinky-finger-metacarpal': .01809, 'pinky-finger-phalanx-proximal': .00848, 'pinky-finger-phalanx-intermediate': .00676, 'pinky-finger-phalanx-distal': .00643, 'pinky-finger-tip': .00543,
};
const ratio = (j, name) => { const r = j?.jointRadius / RADII[name]; return r > .6 && r < 1.6 ? r : 1; }; // 말이 안 되는 값은 기준 두께로

export function fitBones(bones, joints) {
  for (const b of bones) { const j = joints[b.jointName]; if (!j || !(b.jointName in RADII)) continue; b.scale.setScalar(ratio(j, b.jointName)); }
}

const CHAINS = ['thumb', 'index', 'middle', 'ring', 'pinky'].map((f) => (f === 'thumb' ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'] : ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']).map((s) => (f === 'thumb' ? `thumb-${s}` : `${f}-finger-${s}`)));

// 손가락 마디 = 양 끝이 둥근 막대 19개. 연기와 공기가 여기에 부딪힌다
export class FingerCaps {
  constructor() { this.list = CHAINS.flatMap((c) => c.slice(1).map((name, i) => ({ name, from: c[i], ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, ra: .008, rb: .008, vx: 0, vy: 0, vz: 0 }))); this.fresh = true; }
  reset() { this.fresh = true; }
  update(joints, dt) {
    for (const c of this.list) {
      const A = joints[c.from], B = joints[c.name], a = A.position, b = B.position, s = 1 / Math.max(dt, .004) / 2, k = .6;
      const vx = this.fresh ? 0 : (a.x - c.ax + b.x - c.bx) * s, vy = this.fresh ? 0 : (a.y - c.ay + b.y - c.by) * s, vz = this.fresh ? 0 : (a.z - c.az + b.z - c.bz) * s;
      c.vx = this.fresh ? 0 : c.vx + (vx - c.vx) * k; c.vy = this.fresh ? 0 : c.vy + (vy - c.vy) * k; c.vz = this.fresh ? 0 : c.vz + (vz - c.vz) * k;
      c.ax = a.x; c.ay = a.y; c.az = a.z; c.bx = b.x; c.by = b.y; c.bz = b.z; c.ra = RADII[c.from] * ratio(A, c.from); c.rb = RADII[c.name] * ratio(B, c.name);
    }
    this.fresh = false; return this.list;
  }
}

// 점 p가 막대 속이면 겉으로 밀어내고 비껴 흐르게 한다. 닿은 막대 번호, 없으면 -1
export function clearOf(p, caps, gap) {
  let hit = -1; const b = caps.box; if (b && (p.x < b[0] || p.x > b[3] || p.y < b[1] || p.y > b[4] || p.z < b[2] || p.z > b[5])) return -1;
  for (let i = 0; i < caps.length; i++) {
    const c = caps[i], dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, x = p.x - c.ax, y = p.y - c.ay, z = p.z - c.az;
    let t = (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
    let nx = x - dx * t, ny = y - dy * t, nz = z - dz * t; const R = c.ra + (c.rb - c.ra) * t + gap, d2 = nx * nx + ny * ny + nz * nz; if (d2 >= R * R) continue;
    let d = Math.sqrt(d2); if (d < 1e-6) { nx = 0; ny = 1; nz = 0; d = 0; } else { nx /= d; ny /= d; nz /= d; }
    p.x += nx * (R - d); p.y += ny * (R - d); p.z += nz * (R - d); const into = (p.vx - c.vx) * nx + (p.vy - c.vy) * ny + (p.vz - c.vz) * nz;
    if (into < 0) { p.vx -= into * nx; p.vy -= into * ny; p.vz -= into * nz; } hit = i;
  }
  return hit;
}

// 손 전체를 감싼 상자. 멀리 있는 연기는 이것만 보고 넘어간다
export function boxed(caps, pad = .03) {
  const b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]; for (const c of caps) { b[0] = Math.min(b[0], c.ax, c.bx); b[1] = Math.min(b[1], c.ay, c.by); b[2] = Math.min(b[2], c.az, c.bz); b[3] = Math.max(b[3], c.ax, c.bx); b[4] = Math.max(b[4], c.ay, c.by); b[5] = Math.max(b[5], c.az, c.bz); }
  const r = pad + caps.reduce((m, c) => Math.max(m, c.ra, c.rb), 0); for (let i = 0; i < 3; i++) { b[i] -= r; b[i + 3] += r; } caps.box = b; return caps;
}
// 두 손이 멀리 떨어져 있으면 따로 걸러야 빠르다. 닿은 막대는 전체 번호로 돌려준다
export function clearAll(p, groups, gap) { let hit = -1; for (const g of groups) { const h = clearOf(p, g, gap); if (h >= 0) hit = g.base + h; } return hit; }
