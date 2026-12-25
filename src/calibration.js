// 감도 맞추기: 조용함 → 준비 → "후-" → 멈춤 → "훅" 몇 번. 약 10초.
import { calibrate } from './breath.js';

const STEPS = [
  { phase: 'quiet', sec: 2, text: '조용히 계세요. 주변 소리를 재고 있어요.' },
  { phase: 'ready', sec: 1.2, text: '곧 "후-" 하고 부세요.' },
  { phase: 'blow', sec: 2, text: '지금! 담배 연기를 내뿜듯 "후-"' },
  { phase: 'rest', sec: 1, text: '좋아요. 멈추고, 다음은 짧게 "훅" 세 번이에요.' },
  { phase: 'huff', sec: 3.2, text: '지금! 촛불을 끄듯 짧게 "훅!" "훅!" "훅!"' },
  { phase: 'settle', sec: .6, text: '좋아요. 다 됐어요.' },
];

export class Calibrator {
  constructor() { this.i = 0; this.t = 0; this.quiet = []; this.blow = []; this.huff = []; }
  get phase() { return STEPS[this.i]?.phase ?? 'done'; }
  get text() { return STEPS[this.i]?.text ?? ''; }
  // 끝나면 calibrate() 결과를, 그 전에는 null을 돌려준다
  push(level, dt) {
    this.t += dt;
    if (this.phase === 'quiet' && this.t > .3) this.quiet.push(level);
    if (this.phase === 'blow' && this.t > .4) this.blow.push(level);
    if (this.phase === 'huff' || this.phase === 'settle') this.huff.push(level);
    if (this.t < STEPS[this.i].sec) return null;
    this.t = 0; this.i++;
    return this.i < STEPS.length ? null : calibrate(this.quiet, this.blow, this.huff);
  }
}
