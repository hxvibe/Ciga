// 숨을 원하는 길이와 세기로 넣는 도구
export const breathTools = (run) => run(() => {
  const l = __ciga.lungs; G.fill = async (a = 1) => { await G.frame(2); __ciga.smoking.kind('marlboro'); l.amount = a; l.hold = 0; };
  G.blow = async (sec, v) => { __blow(v); const t = performance.now(); while (performance.now() - t < sec * 1000) await new Promise((r) => setTimeout(r, 10)); __blow(.008); await new Promise((r) => setTimeout(r, 260)); await G.frame(2); };
  // 판정기에 정확한 길이와 세기의 숨을 넣는다 (느린 가상 화면에서도 같은 결과가 나오게)
  G.breath = async (sec, strength) => { const d = __ciga.ctx.detector, push = d.push; let t = 0, on = true; d.push = (lv, dt) => { if (!on) return { blowing: false, loud: false, duration: 0, strength: 0, ended: null }; t += dt; if (t >= sec) { on = false; return { blowing: false, loud: false, duration: 0, strength: 0, ended: { duration: sec, peak: strength } }; } return { blowing: true, loud: true, duration: t, strength, ended: null }; }; await G.until(() => !on, 8); await G.frame(2); delete d.push; if (d.push !== push) d.push = push; };
});
