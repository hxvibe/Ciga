import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
import { breathTools } from './_breath.mjs';
const { run, errors, shot } = await start({ mode: 'vr', shelf: false }); await breathTools(run);
check('평범하게 열 번 내쉬면 기술이 나오지 않는다', await run(async () => { await G.head({ pitch: -5 }, 20); const s = __ciga.smoke; await G.until(() => !s.balls.length && !s.vortices.length, 6); s.rings.length = 0; const styles = new Set(); for (let i = 0; i < 10; i++) { await G.fill(.35); await G.breath(.8, .4 + (i % 3) * .2); styles.add(__ciga.smoking.style); } return [...styles].join() + s.rings.length + s.balls.length + s.vortices.length; }) === 'plain000');
check('입자는 640개를 넘지 않는다', await run(() => __ciga.smoke.p.length <= 640));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
