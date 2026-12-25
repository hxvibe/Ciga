// 효과음은 전부 WebAudio로 합성한다.
let ctx, master, noiseBuf, muted = false;
const loops = {};
const want = {}; let duck = 1; // 날숨을 듣는 동안 배경음을 낮춘다
const DUCKED = ['city', 'flame'];
export const audioContext = () => ctx;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = muted ? 0 : .8; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // 탁탁 타는 소리: 드문드문한 임펄스
  const crack = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), c = crack.getChannelData(0);
  for (let k = 0; k < 130; k++) {
    const s = (Math.random() * (c.length - 400)) | 0, a = Math.random() ** 3;
    for (let i = 0; i < 160; i++) c[s + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 28);
  }
  loop('draw', noiseBuf, 'bandpass', 2600, .7);
  loop('crackle', crack, 'highpass', 1500, .5);
  loop('flame', noiseBuf, 'lowpass', 520, .4);
  loop('exhale', noiseBuf, 'bandpass', 900, .5);
  loop('city', noiseBuf, 'lowpass', 170, .3);
}

function loop(name, buffer, type, freq, q) {
  const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(f).connect(g).connect(master); s.start();
  loops[name] = g;
}

export function setLoop(name, v) { want[name] = v; apply(name); }
export function setDuck(on) { const d = on ? .3 : 1; if (d === duck) return; duck = d; DUCKED.forEach(apply); }
function apply(name) {
  const g = loops[name], v = (want[name] || 0) * (DUCKED.includes(name) ? duck : 1);
  if (g && g._v !== v) { g._v = v; g.gain.setTargetAtTime(v, ctx.currentTime, .06); }
}

function burst(freq, dur, vol, type = 'bandpass', q = 1, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}

export const sfx = {
  pick: () => burst(3200, .05, .12),
  drop: () => burst(700, .07, .22),
  // 물건이 부딪히는 소리. 세게 부딪힐수록 크고 맑다. kind: 'metal' | 'box' | 'light'
  hit: (kind, v) => { const k = Math.min(1, v / 2.5); if (kind === 'metal') { tone(2600 + 900 * k, 1700, .05 + .06 * k, .04 + .16 * k, 'triangle'); burst(1500, .05, .08 + .3 * k); } else if (kind === 'box') burst(520 + 300 * k, .07, .06 + .3 * k); else burst(1700 + 700 * k, .03, .02 + .1 * k); },
  lidOpen: () => { tone(3400, 2500, .09, .16, 'triangle'); burst(5200, .03, .3); },
  spark: () => { burst(4200, .07, .5, 'highpass', 1, .07); burst(700, .22, .3, 'lowpass', 1, .11); },
  lidClose: () => { tone(1900, 1300, .07, .22, 'triangle'); burst(2400, .03, .3); },
  strike: () => { burst(3000, .3, .5, 'highpass'); burst(900, .55, .35, 'bandpass', .6, .1); },
  lit: () => burst(1800, .25, .14),
  hiss: () => burst(5200, .5, .22, 'highpass'),
  snip: () => { burst(4600, .03, .5); tone(2600, 1800, .05, .2, 'square', .03); },
  pull: () => burst(2100, .09, .1, 'bandpass', 2),
  slip: () => { burst(3000, .05, .22); tone(520, 900, .04, .08); },
  flip: () => { burst(1700, .05, .25); burst(900, .06, .18, 'bandpass', 1, .03); },
  flick: () => { burst(2400, .025, .3); burst(1100, .05, .12, 'bandpass', 1, .02); },
  insert: () => { burst(1300, .07, .2); burst(2600, .03, .3, 'bandpass', 2, .07); },
  ready: () => { for (const d of [0, .16]) tone(150, 150, .09, .3, 'square', d); },
  tap: () => burst(1500, .04, .2),
  ui: () => tone(660, 880, .08, .15),
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : .8, ctx.currentTime, .03);
  return muted;
}
