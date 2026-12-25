// 마이크 소리의 세기만 읽는다. 녹음, 저장, 전송하지 않는다.
export async function openMic(ctx) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-mic');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const source = ctx.createMediaStreamSource(stream), filter = ctx.createBiquadFilter(), analyser = ctx.createAnalyser();
  filter.type = 'highpass'; filter.frequency.value = 100; analyser.fftSize = 1024;
  source.connect(filter).connect(analyser); // 출력에는 연결하지 않는다
  const buf = new Float32Array(analyser.fftSize), track = stream.getAudioTracks()[0];
  let lost = false;
  const mic = {
    onlost: null,
    level() { analyser.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.sqrt(s / buf.length); },
    close() { lost = true; source.disconnect(); filter.disconnect(); stream.getTracks().forEach((t) => t.stop()); },
  };
  const lose = () => { if (lost) return; lost = true; mic.onlost?.(); };
  track.addEventListener('ended', lose); track.addEventListener('mute', lose);
  return mic;
}
