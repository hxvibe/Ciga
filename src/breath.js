// 마이크 소리의 세기(RMS)만으로 날숨을 판정한다. DOM과 오디오에 의존하지 않는다.
const ON = .35, OFF = .2;          // noise~soft 사이에서 켜짐/꺼짐 문턱의 위치
const ON_HOLD = .04, OFF_HOLD = .09; // 상태가 바뀌기까지 이어져야 하는 시간(초)
const MAX_BLOW = 8;                // 이보다 길면 숨이 아니라 주변 소음
const RECOVER = 1;                 // 소음이 멈춘 뒤 원래 감도로 돌아오는 시간 상수(초)
const EPS = 1e-9;

export const PULSE_MAX = .18;       // 이보다 짧은 숨은 "훅". 실기기에서 잰 값으로 정한다

const quantile = (list, q) => { const a = [...list].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0; };

export function calibrate(quiet, blow) {
  const noise = quantile(quiet, .5), soft = quantile(blow, .8);
  return { noise, soft, ok: soft > 0 && soft > noise * 2.5 };
}

export class BreathDetector {
  constructor({ noise, soft }) {
    this.noise = noise; this.soft = soft; this.base = noise;
    this.blowing = false; this.held = 0; this.duration = 0; this.peak = 0;
  }

  threshold(k) { return this.noise + k * (this.soft - this.noise); }

  strengthOf(level) {
    const on = this.threshold(ON);
    return Math.min(1, Math.max(0, (level - on) / (this.soft * 2 - on)));
  }

  push(level, dt) {
    let ended = null;
    if (!this.blowing) {
      const floor = Math.max(level, this.base);
      if (floor < this.noise) { const d = (this.noise - floor) * (1 - Math.exp(-dt / RECOVER)); this.noise -= d; this.soft -= d; }
      this.held = level > this.threshold(ON) ? this.held + dt : 0;
      if (this.held >= ON_HOLD - EPS) { this.blowing = true; this.duration = this.held; this.held = 0; this.peak = 0; }
    } else {
      this.duration += dt;
      this.held = level < this.threshold(OFF) ? this.held + dt : 0;
      if (this.held >= OFF_HOLD - EPS) {
        ended = { duration: this.duration - this.held, peak: this.peak };
        this.blowing = false; this.held = 0;
      } else if (this.duration > MAX_BLOW) {
        this.soft += level - this.noise; this.noise = level;
        this.blowing = false; this.held = 0;
      }
    }
    const strength = this.blowing ? this.strengthOf(level) : 0;
    this.peak = Math.max(this.peak, strength);
    return { blowing: this.blowing, loud: this.blowing && this.held === 0, duration: this.blowing ? this.duration : 0, strength, ended };
  }
}
