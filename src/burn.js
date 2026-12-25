// 타는 속도와 가열 상태. 길이는 mm, 시간은 초.
const DT_MAX = .05;       // 헤드셋을 벗어 시간이 튀어도 한 번에 타지 않게
const STOP = 4;           // 필터 앞 이만큼에서 꺼진다
const BUTT = 28;          // 필터가 없으면 이만큼 남긴다
const ASH_FULL = 20, ASH_RATIO = .85;

export class Combustion {
  constructor({ size, minutes }) {
    this.len = size.len; this.min = size.filter ? size.filter + STOP : Math.min(BUTT, size.len * .35);
    // 30초마다 2초씩 빨면 minutes분에 끝나고, 빨 때 14배 빨리 탄다
    this.idle = (this.len - this.min) / (minutes * 112); this.pull = this.idle * 13;
    this.left = this.len; this.lit = false; this.spent = false; this.ash = 0;
  }
  get burnt() { return 1 - (this.left - this.min) / (this.len - this.min); }
  light() { if (!this.spent) this.lit = true; }
  stub() { this.lit = false; this.spent = true; this.ash = 0; }
  dropAsh() { const a = this.ash; this.ash = 0; return a; }
  step(dt, draw) {
    if (this.lit) {
      const d = Math.min(this.left - this.min, (this.idle + this.pull * draw) * Math.min(dt, DT_MAX));
      this.left -= d; this.ash += d * ASH_RATIO;
      if (this.left - this.min < 1e-6) { this.left = this.min; this.lit = false; this.spent = true; }
    }
    return { ashFull: this.ash >= ASH_FULL };
  }
}

const START = .5, WARM = 20, LAST = 360, PUFFS = 14;
export class Heater {
  constructor() { this.eject(); }
  insert() { this.state = 'loaded'; this.t = 0; this.puffs = 0; this.drawing = false; this.left = 1; }
  eject() { this.state = 'empty'; this.t = 0; this.puffs = 0; this.drawing = false; this.left = 0; }
  step(dt, draw) {
    this.t += Math.min(dt, DT_MAX);
    if (this.state === 'loaded' && this.t >= START) { this.state = 'heating'; this.t = 0; }
    else if (this.state === 'heating' && this.t >= WARM) { this.state = 'ready'; this.t = 0; }
    else if (this.state === 'ready') {
      const on = draw > .5; if (this.drawing && !on) this.puffs++; this.drawing = on;
      this.left = Math.max(0, Math.min(1 - this.t / LAST, 1 - this.puffs / PUFFS));
      if (this.left <= 0) this.state = 'done';
    }
  }
}
