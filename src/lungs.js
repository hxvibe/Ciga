// 머금은 연기의 양과 내쉬는 시점. 화면과 소리에 의존하지 않는다.
import { PULSE_MAX } from './breath.js';
export { PULSE_MAX };

const PLUME_AT = .18;      // 이때부터 조금씩 나온다. "훅"일 수 있는 동안에는 옅게

const FILL = 2.6;          // 가득 찰 때까지 빠는 시간(초)
const HOLD = 10;           // 이만큼 숨이 안 잡히면 저절로 샌다
const LEAK_RATE = .5;      // 새는 속도(양/초)
const MISSES = 3;          // 연속으로 이만큼 놓치면 자동 날숨으로 바꾼다
const PULSE_COST = .12;    // 도넛 하나에 쓰는 양
const AUTO_WAIT = .22, AUTO_SHORT = .8, AUTO_HOLD = 3;
const EMPTY = .02;

export class Lungs {
  constructor({ mode }) {
    this.mode = mode; this.amount = 0;
    this.puffT = 0; this.hold = 0; this.misses = 0; this.leaking = false; this.plume = false; this.pulseMax = PULSE_MAX; this.missed = false; // missed: 숨이 안 잡혀 자동으로 바뀐 상태
    this.auto = null; // { wait, pulse } | { left, rate }
  }

  micLost() { this.mode = 'auto'; this.missed = false; this.leaking = false; this.plume = false; if (this.amount > 0) this.planAuto(false); }
  take(x) { this.amount = Math.min(1, this.amount + x); this.hold = 0; }

  planAuto(short) { this.auto = { wait: AUTO_WAIT, short, rate: this.amount / (.5 + 1.7 * this.amount) }; this.puffT = 0; }

  release(want) {
    let out = Math.min(this.amount, want);
    this.amount -= out;
    if (this.amount < EMPTY) { out += this.amount; this.amount = 0; }
    return out;
  }
  pulse(strength) { return { strength, amount: this.release(PULSE_COST) }; }

  update(dt, { drawing, breath, wait = false }) {
    const out = { emit: 0, speed: 0, leak: false, pulse: null, switched: false, back: false, drew: false };
    if (this.missed && breath?.loud && breath.duration > .1) { this.mode = 'mic'; this.missed = false; this.misses = 0; this.auto = null; out.back = true; }
    if (this.mode === 'mic') this.updateMic(dt, drawing, breath, out); else this.updateAuto(dt, drawing, wait, out);
    return out;
  }

  inhale(dt, out) {
    if (this.amount >= 1) return;
    this.amount = Math.min(1, this.amount + dt / FILL); this.puffT += dt; this.hold = 0; this.leaking = false; out.drew = true;
  }

  updateMic(dt, drawing, breath, out) {
    const b = breath ?? { blowing: false };
    if (this.amount > 0 && (b.blowing || b.ended)) {
      this.hold = 0; this.misses = 0; this.leaking = false;
      if (b.loud && b.duration > PLUME_AT) {
        const f = Math.min(1, (b.duration - PLUME_AT) / (this.pulseMax - PLUME_AT)); if (b.duration > this.pulseMax) this.plume = true;
        out.emit = this.release((.3 + .8 * b.strength) * dt * (.12 + .88 * f * f)); out.speed = b.strength;
      } else if (b.ended && !this.plume && b.ended.duration <= this.pulseMax) out.pulse = this.pulse(b.ended.peak);
      if (b.ended) this.plume = false;
      return;
    }
    if (!b.blowing) this.plume = false;
    if (drawing && !b.blowing) { this.inhale(dt, out); return; }
    if (this.amount <= 0) { this.leaking = false; return; }
    this.hold += dt;
    if (!this.leaking && this.hold >= HOLD) {
      this.leaking = true;
      if (++this.misses >= MISSES) { this.mode = 'auto'; this.missed = true; out.switched = true; this.leaking = false; this.planAuto(false); return; }
    }
    if (this.leaking) { out.leak = true; out.emit = this.release(LEAK_RATE * dt); out.speed = .1; }
  }

  updateAuto(dt, drawing, wait, out) {
    if (this.auto) {
      if (this.auto.wait > 0) { if (wait && (this.hold += dt) < AUTO_HOLD) return; this.auto.wait -= dt; return; }
      if (this.auto.short) { out.pulse = this.pulse(.5); this.auto = null; this.amount = 0; return; }
      out.emit = this.release(this.auto.rate * dt); out.speed = .5;
      if (this.amount <= 0) this.auto = null;
      return;
    }
    if (drawing && this.amount < 1) this.inhale(dt, out);
    else if (this.amount > 0) this.planAuto(!drawing && this.puffT < AUTO_SHORT);
  }
}
