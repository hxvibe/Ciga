// 언제 놓는지 정한다. 손마다, 물건마다 쥔 폭이 달라서 "쥐었을 때보다 얼마나 벌렸는지"로 본다. 길이는 m, 시간은 초.
const PINCH_ON = .021;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// kind별: 이만큼 더 벌리면 놓은 것(open), 그 기준의 범위(lo~hi), 벌린 채 버티는 시간(hold)
const KIND = { pinch: { open: .015, lo: .027, hi: .045, hold: .035 }, scissor: { open: .01, lo: .027, hi: .042, hold: .05 } };
const NEAR_LIPS = { pinch: .1, scissor: .16 }; // 입가에서는 손가락이 얼굴에 가려 인식이 튀므로 넉넉히 기다린다

export class Grip {
  constructor(kind) { Object.assign(this, KIND[kind]); this.kind = kind; this.on = false; this.t = 0; this.rest = 1; this.slow = 0; }
  start(gap) { this.on = true; this.t = this.slow = 0; this.rest = this.soft = gap; }
  // 놓았으면 true. lips: 입가에 있다
  push(gap, dt, lips = false) {
    if (!this.on) return false; this.soft += (gap - this.soft) * Math.min(1, dt * 40); this.rest = Math.min(this.rest, this.soft);
    this.slow = gap > this.rest + .004 ? this.slow + dt : 0; // 벌리기 시작한 뒤 지난 시간
    const wide = lips ? this.hi : clamp(this.rest + this.open, this.lo, this.hi); this.t = gap > wide ? this.t + dt : 0;
    if (this.t <= (lips ? NEAR_LIPS[this.kind] : this.hold)) return false; this.on = false; return true;
  }
}
export const pinches = (d) => d < PINCH_ON;

// 놓는 것이 아니라 검지와 중지 사이로 옮겨 쥐는 것인가: 검지는 그대로 두고 엄지만 천천히 뗐다
export const isTuck = ({ thumb, index, slow, gap, beside }) => beside && gap < .034 && slow >= .11 && index < thumb * .4;
