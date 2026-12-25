// 검지와 중지 사이에 끼우기. 손가락은 관절 위치 세 개(끝, 첫째 마디, 둘째 마디)로 받는다.
const SLIP = .012;                 // 담배 축이 두 손가락을 잇는 선에서 이만큼 벗어나도 사이에 있는 것으로 본다
const CLOSED = .034, MOVED = .006; // 이만큼 좁고, 최근보다 이만큼 오므렸으면 쥔 것
const FORGET = .03;                // 벌렸던 정도를 잊는 속도(m/s)

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len = (a) => Math.sqrt(dot(a, a));
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// 손가락 위의 점. depth 0: 끝, 1: 첫째 마디, 2: 둘째 마디
export const along = (f, depth) => (depth < 1 ? lerp(f[0], f[1], depth) : lerp(f[1], f[2], Math.min(1, depth - 1)));

// 담배(p~q)가 두 손가락 사이를 가로지르면 { depth, gap }, 아니면 null
export function between(index, middle, p, q) {
  const d = sub(q, p), L = len(d) || 1e-9; let best = null, near = SLIP;
  for (let t = 0; t <= 2.001; t += .125) {
    const i = along(index, t), m = along(middle, t), g = sub(m, i), gap = len(g), w = sub(i, p), a = dot(g, g), b = dot(g, d), c = dot(d, d), e = dot(g, w), f = dot(d, w), k = a * c - b * b; if (k < a * c * .4) continue; // 두 손가락을 잇는 쪽으로 누운 담배
    const s = (b * f - c * e) / k, u = clamp01((a * f - b * e) / k); if (s < .1 || s > .9) continue;
    const miss = len(sub(lerp(i, m, s), lerp(p, q, u))); if (miss < near) { near = miss; best = { depth: t, gap }; }
  }
  if (!best) return null; const f = sub(index[2], index[0]); return Math.abs(dot(f, d)) / (len(f) * L) > .8 ? null : best; // 손가락과 나란하면 낀 것이 아니다
}

// 두 손가락이 옆으로 벌어진 정도. 한쪽만 굽혀서 끝이 멀어진 것은 덜 센다
export function spreadOf(i, m, right) { const d = sub(i, m), side = dot(d, right); return Math.sqrt(side * side + Math.max(0, dot(d, d) - side * side) * .2); }

// 손마다 벌어지는 폭이 달라서 정해진 폭이 아니라 "최근보다 오므렸는지"를 본다
export class SpreadMeter {
  constructor() { this.wide = 0; }
  push(gap, dt) { this.wide = Math.max(gap, this.wide - FORGET * dt); if (gap > CLOSED || this.wide - gap < MOVED) return false; this.wide = gap; return true; }
}
