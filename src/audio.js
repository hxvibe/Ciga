// 효과음은 전부 WebAudio로 합성한다.
let ctx, master, noiseBuf, muted = false;
const loops = {};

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

export function setLoop(name, v) {
  const g = loops[name];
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
  lidOpen: () => { tone(3400, 2500, .09, .16, 'triangle'); burst(5200, .03, .3); },
  spark: () => { burst(4200, .07, .5, 'highpass', 1, .07); burst(700, .22, .3, 'lowpass', 1, .11); },
  lidClose: () => { tone(1900, 1300, .07, .22, 'triangle'); burst(2400, .03, .3); },
  strike: () => { burst(3000, .3, .5, 'highpass'); burst(900, .55, .35, 'bandpass', .6, .1); },
  lit: () => burst(1800, .25, .14),
  hiss: () => burst(5200, .5, .22, 'highpass'),
  snip: () => { burst(4600, .03, .5); tone(2600, 1800, .05, .2, 'square', .03); },
  pop: () => { tone(900, 220, .06, .5); burst(2500, .02, .3); },
  bubble: () => tone(170 + Math.random() * 160, 420 + Math.random() * 260, .07 + Math.random() * .05, .13),
  cough: () => { for (const d of [0, .24]) { burst(620, .16, .8, 'bandpass', 1.4, d); tone(190, 95, .13, .22, 'sawtooth', d); } },
  tap: () => burst(1500, .04, .2),
  ui: () => tone(660, 880, .08, .15),
  award: () => [523, 659, 784].forEach((f, i) => tone(f, f, .3, .12, 'triangle', i * .09)),
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : .8, ctx.currentTime, .03);
  return muted;
}
