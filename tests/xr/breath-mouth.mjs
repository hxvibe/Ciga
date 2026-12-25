import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { run, errors } = await start({ mode: 'vr', shelf: false });
await run(async () => { window.it = await G.give('right', 'marlboro'); await G.toMouth('right', it); });
check('입에 댄 채 나는 들숨 소리로는 연기가 나오지 않는다', await run(async () => { __blow(.06); const s = __ciga.smoking, n = __ciga.smoke.p.filter((p) => p.drag === 1.9).length; await G.until(() => __ciga.lungs.amount > .3, 8); return __ciga.lungs.amount > .3 && __ciga.smoke.p.filter((p) => p.drag === 1.9).length === n && !__ciga.smoke.rings.length && s.active === it; }));
const R = await run(async () => { __blow(.008); await G.until(() => __ciga.lungs.amount > .5, 6); const h = G.h('right'), p0 = it.mouthD; await G.move('right', G.v(h.pinchPos).add(new __ciga.V3(.015, -.015, -.02)), { speed: .6 }); const d = it.mouthD, a = __ciga.lungs.amount; __blow(.25); await G.until(() => __ciga.lungs.amount < a - .1, 4); __blow(.008); return { p0, d, a, left: __ciga.lungs.amount }; });
check('담배를 입에서 몇 cm만 떼도 바로 불 수 있다', R.d < .085 && R.left < R.a - .1, JSON.stringify(R));
check('숨이 세 번 안 잡혀 자동이 되어도 불면 마이크로 돌아온다', await run(async () => { const l = __ciga.lungs; await G.away('right'); await G.until(() => !__ciga.ctx.detector.blowing, 3); l.amount = 0; l.mode = 'auto'; l.missed = true; __blow(.25); const ok = await G.until(() => l.mode === 'mic', 3); __blow(.008); return ok; }));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
