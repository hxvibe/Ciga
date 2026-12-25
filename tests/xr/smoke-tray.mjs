import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
import { breathTools } from './_breath.mjs';
const { run, errors, shot } = await start({ mode: 'vr', shelf: false }); await breathTools(run);
check('트레이를 향해 천천히 불면 폭포', await run(async () => { await G.head({ pitch: -42, pos: [0, 1.5, 0] }); await G.fill(); await G.breath(3, .3); return __ciga.smoking.style; }) === 'waterfall', await run(() => __ciga.smoking.style));
check('연기가 트레이에 깔린다', await run(() => G.until(() => __ciga.smoke.pool.total > 6e-4, 4)), await run(() => __ciga.smoke.pool.total)); await shot('waterfall');
check('손으로 훑어 올리면 토네이도', await run(async () => { const P = __ciga.smoke.pool, m = P.h.reduce((a, h, n) => { const q = P.at(n); return [a[0] + h * q.x, a[1] + h * q.z, a[2] + h]; }, [0, 0, 0]), { x, z } = G.local(m[0] / m[2], 0, m[1] / m[2]), y = __ciga.station.position.y, h = G.h('right'), read = () => h.palm; await G.move('right', new __ciga.V3(x, y, z), { read, tol: .012, speed: 3 }); for (let i = 0; i < 20 && !__ciga.smoke.vortices.length; i++) { const d = G.dev('right'); d.position.set(d.position.x, d.position.y + .8 * __ciga.dt, d.position.z); await G.frame(); } await G.frame(16); return __ciga.smoke.p.filter((p) => p.vortex).length; }) >= 15); await shot('tornado');
check('머금고 턱을 들면 프렌치 인헤일', await run(async () => { await G.head({ pitch: 20 }); await G.fill(.8); return G.until(() => __ciga.smoke.p.filter((p) => p.head).length > 8, 4); }));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
