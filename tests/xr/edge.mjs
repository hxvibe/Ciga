import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { p, run, errors, shot } = await start({ shelf: false, mode: 'vr' });
check('마이크가 끊기면 안내하고 저절로 내쉰다', await run(async () => { const it = window.it = await G.give('right', 'marlboro'); await G.toMouth('right', it); await G.until(() => __ciga.lungs.amount > .3, 5); __stream.getAudioTracks()[0].stop(); __stream.getAudioTracks()[0].dispatchEvent(new Event('ended')); await G.frame(2); const said = __ciga.notice.includes('마이크가 끊겨서'); const mode = __ciga.lungs.mode; await G.away('right'); return said && mode === 'auto' && G.until(() => __ciga.lungs.amount === 0, 6); }), await run(() => __ciga.lungs.mode + __ciga.notice));
check('헤드셋을 벗은 동안 타지 않는다', await run(async () => { const n = it.comb.left; __d.updateVisibilityState('hidden'); await new Promise((r) => setTimeout(r, 1500)); const d = n - it.comb.left; __d.updateVisibilityState('visible'); await G.frame(3); return d < .15; }));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
