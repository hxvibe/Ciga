// 손에 닿는 느낌을 만드는 작은 기계들. 길이는 m, 시간은 초.
import { isLighterSnap } from './tricks.js';

const TRY = 2, TRIES = 2, AUTO_DELAY = .28;
export class LighterMech {
  constructor() { this.state = 'closed'; this.fails = 0; this.reset(); }
  reset() { this.t = 0; this.low = Infinity; this.high = -Infinity; }
  // thumbH: 라이터 위 방향으로 잰 엄지 높이
  update(dt, { held, controller, thumbH, wristSpeed }) {
    if (!held) { this.state = 'closed'; this.reset(); return; }
    if (this.state === 'lit') return;
    this.t += dt;
    if (controller || this.fails >= TRIES) { if (this.t >= AUTO_DELAY) this.state = 'lit'; return; }
    if (this.state === 'closed') {
      this.low = Math.min(this.low, thumbH);
      if (thumbH - this.low >= .015 || isLighterSnap({ wristSpeed, state: this.state })) { this.state = 'open'; this.high = thumbH; }
    } else {
      this.high = Math.max(this.high, thumbH);
      if (this.high - thumbH >= .01) { this.state = 'lit'; this.fails = 0; return; }
    }
    if (this.t >= TRY) { this.fails++; this.t = 0; }
  }
}

const STIFF = .6, FREE_AT = .015;
export class PullOut { // 갑에서 뽑히는 개비. travel: 손이 갑 바깥쪽으로 움직인 거리
  constructor() { this.offset = 0; }
  update(travel) { this.offset = Math.max(0, travel * STIFF); return { offset: this.offset, free: this.offset >= FREE_AT }; }
}

export const isFilterFlick = ({ grip, dist, speed }) => grip === 'scissor' && dist <= .02 && speed >= .4;
