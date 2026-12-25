// 감도 맞추기: 조용함 → 준비 → "후-" → 멈춤. 약 6초.
import { calibrate } from './breath.js';

const STEPS = [
  { phase: 'quiet', sec: 2, text: '조용히 계세요. 주변 소리를 재고 있어요.' },
  { phase: 'ready', sec: 1.2, text: '곧 "후-" 하고 부세요.' },
  { phase: 'blow', sec: 2, text: '지금! 담배 연기를 내뿜듯 "후-"' },
  { phase: 'rest', sec: .8, text: '좋아요. 잠깐 멈추세요.' },
];

export class Calibrator {
  constructor() { this.i = 0; this.t = 0; this.quiet = []; this.blow = []; }
  get phase() { return STEPS[this.i]?.phase ?? 'done'; }
  get text() { return STEPS[this.i]?.text ?? ''; }
  // 끝나면 calibrate() 결과를, 그 전에는 null을 돌려준다
  push(level, dt) {
    this.t += dt;
    if (this.phase === 'quiet' && this.t > .3) this.quiet.push(level);
    if (this.phase === 'blow' && this.t > .4) this.blow.push(level);
    if (this.t < STEPS[this.i].sec) return null;
    this.t = 0; this.i++;
    return this.i < STEPS.length ? null : calibrate(this.quiet, this.blow);
  }
}
