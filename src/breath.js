// 마이크 소리의 세기(RMS)만으로 날숨을 판정한다. DOM과 오디오에 의존하지 않는다.
const ON = .22, OFF = .12;         // noise~soft 사이에서 켜짐/꺼짐 문턱의 위치
const ON_OVER = 1.6, OFF_OVER = 1.35; // 문턱은 적어도 소음의 이만큼 위에 둔다
const ON_HOLD = .04, OFF_HOLD = .06; // 상태가 바뀌기까지 이어져야 하는 시간(초)
const DROP = .3, FORGET = .5;      // 방금까지의 세기에서 이 비율 아래로 뚝 떨어지면 숨이 끝난 것. 세기는 이 시간 상수로 잊는다
const AGAIN = 1.8, TAIL = .35;     // 끝난 숨의 꼬리보다 이만큼 커야 새 숨으로 본다. 꼬리는 이 시간 상수로 잊는다
const MAX_BLOW = 8;                // 이보다 길면 숨이 아니라 주변 소음
const RISE = 3, RECOVER = 1;       // 주변 소음이 커질 때와 잦아들 때 따라가는 시간 상수(초)
const EPS = 1e-9;

export const STEP = .01;           // 마이크 세기를 읽는 간격(초)
export const PULSE_MAX = .48;      // 이보다 짧은 숨은 "훅". 감도를 맞출 때 실제로 잰 길이로 바꾼다

const quantile = (list, q) => { const a = [...list].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// huffs: "훅"을 몇 번 하는 동안의 세기 (STEP 간격)
export function calibrate(quiet, blow, huffs = []) {
  const noise = quantile(quiet, .5), soft = quantile(blow, .8), cal = { noise, soft, ok: soft > 0 && soft > noise * 2.5, huff: soft * 1.3, pulseMax: PULSE_MAX };
  if (!cal.ok) return cal;
  const d = new BreathDetector(cal), seen = []; for (const lv of [...huffs, ...Array(20).fill(noise)]) { const { ended } = d.push(lv, STEP); if (ended && ended.duration < .9) seen.push(ended); }
  if (seen.length) { cal.huff = quantile(seen.map((e) => e.level), .5); cal.pulseMax = clamp(quantile(seen.map((e) => e.duration), .5) * 1.4, PULSE_MAX, .65); }
  return cal;
}

export class BreathDetector {
  constructor({ noise, soft, huff = soft * 1.3, pulseMax = PULSE_MAX }) {
    this.noise = noise; this.base = noise; this.wanted = soft; this.huff = huff; this.pulseMax = pulseMax;
    this.blowing = false; this.held = 0; this.duration = 0; this.top = 0; this.near = 0; this.tail = 0;
  }

  get soft() { return Math.max(this.wanted, this.noise * 2.1); }
  threshold(k, over) { return Math.max(this.noise + k * (this.soft - this.noise), this.noise * over); }

  get mark() { return this.threshold(ON, ON_OVER); }

  // 맞출 때의 세기면 0.5, 몇 배 세면 1, 몇 분의 일이면 0
  strengthOf(level, ref = this.soft) {
    const hi = Math.max(ref * 1.5, Math.min(ref * 4, .7)); if (level <= 0) return 0;
    return clamp(level > ref ? .5 + .5 * Math.log(level / ref) / Math.log(hi / ref) : .5 + .5 * Math.log(level / ref) / Math.log(4), 0, 1);
  }

  // 들숨처럼 날숨이 아닌 소리를 버린다. 이어지는 같은 소리는 곧바로 숨이 되지 않는다
  cut() { this.blowing = false; this.held = 0; this.tail = Math.max(this.tail, this.near); }

  push(level, dt) {
    let ended = null, started = false; const on = this.threshold(ON, ON_OVER), off = this.threshold(OFF, OFF_OVER);
    if (!this.blowing) {
      if (level < on) { const to = Math.max(level, this.base); this.noise += (to - this.noise) * (1 - Math.exp(-dt / (to < this.noise ? RECOVER : RISE))); }
      this.tail = Math.min(this.tail * Math.exp(-dt / TAIL), level); this.near = level;
      this.held = level > Math.max(on, this.tail * AGAIN) ? this.held + dt : 0;
      if (this.held >= ON_HOLD - EPS) { this.blowing = true; started = true; this.duration = this.held; this.held = 0; this.top = 0; this.tail = 0; }
    }
    if (this.blowing) {
      if (!started) this.duration += dt;
      this.top = Math.max(this.top, level); this.near = Math.max(level, this.near * Math.exp(-dt / FORGET));
      this.held = level < Math.max(off, this.near * DROP) ? this.held + dt : 0;
      if (this.held >= OFF_HOLD - EPS) {
        const duration = this.duration - this.held, short = duration <= this.pulseMax;
        ended = { duration, short, level: this.top, peak: this.strengthOf(this.top, short ? this.huff : this.soft) };
        this.blowing = false; this.held = 0; this.tail = this.near * DROP;
      } else if (this.duration > MAX_BLOW) { this.noise = level; this.blowing = false; this.held = 0; }
    }
    return { blowing: this.blowing, loud: this.blowing && this.held === 0, duration: this.blowing ? this.duration : 0, strength: this.blowing ? this.strengthOf(level) : 0, ended };
  }
}
