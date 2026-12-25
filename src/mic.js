// 마이크 소리의 세기만 읽는다. 녹음, 저장, 전송하지 않는다.
import { STEP } from './breath.js';
const WINDOW = .025; // 세기 하나를 재는 길이(초)

// 가장 최근 소리에서 STEP 간격으로 n개의 세기를 뽑는다. 화면이 느려도 짧은 "훅"의 길이를 정확히 재려는 것
export function levels(samples, rate, n) {
  const hop = Math.round(rate * STEP), win = Math.min(samples.length, Math.round(rate * WINDOW)), out = [];
  for (let i = n - 1; i >= 0; i--) { const to = Math.max(win, samples.length - i * hop); let s = 0; for (let k = to - win; k < to; k++) s += samples[k] * samples[k]; out.push(Math.sqrt(s / win)); }
  return out;
}

export async function openMic(ctx) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-mic');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const source = ctx.createMediaStreamSource(stream), filter = ctx.createBiquadFilter(), analyser = ctx.createAnalyser();
  filter.type = 'highpass'; filter.frequency.value = 100; analyser.fftSize = 8192; // 0.17초까지 담아 둔다
  source.connect(filter).connect(analyser); // 스피커 출력에는 연결하지 않는다
  const buf = new Float32Array(analyser.fftSize), track = stream.getAudioTracks()[0];
  let lost = false, read = ctx.currentTime;
  const mic = {
    onlost: null,
    // 지난번에 읽은 뒤의 세기들 (STEP 간격, 오래된 것부터)
    read() { const n = Math.min(50, Math.floor((ctx.currentTime - read) / STEP + 1e-6)); if (n <= 0) return []; read = n === 50 ? ctx.currentTime : read + n * STEP; analyser.getFloatTimeDomainData(buf); return levels(buf, ctx.sampleRate, n); },
    close() { lost = true; source.disconnect(); filter.disconnect(); stream.getTracks().forEach((t) => t.stop()); },
  };
  const lose = () => { if (lost) return; lost = true; mic.onlost?.(); };
  track.addEventListener('ended', lose); track.addEventListener('mute', lose);
  return mic;
}
