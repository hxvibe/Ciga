import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { p, run, errors, shot } = await start({ shelf: false, mode: 'vr' });
const heavy = await run(async () => { __ciga.smoking.kind('marlboro'); for (const id of ['esse', 'camel', 'iqos', 'rose']) __ciga.placeForTest(id); __ciga.shelf.folded = false; const it = await G.give('right', 'marlboro'), s = __ciga.smoke, m = __ciga.head.mouth, f = __ciga.head.fwd, k = it.smoke; for (let i = 0; i < 40; i++) { for (let j = 0; j < 30; j++) s.exhale(m, f, k, 1); if (i % 5 === 0) s.addRing(m, f, { k }); await G.frame(); } return { n: s.p.length, calls: __ciga.info.render.calls / 2 }; });
check('가장 무거운 장면도 드로콜 200, 입자 640 이하', heavy.n <= 640 && heavy.calls <= 200, JSON.stringify(heavy)); await shot('heavy');
check('나가면 첫 화면으로 돌아오고 다시 들어갈 수 있다', await (async () => { await run(() => __ciga.endXR()); await p.waitForFunction(() => __ciga.mode === null); await p.click('#mr'); await p.waitForFunction(() => __ciga.placed && __ciga.mode === 'mr'); return true; })());
const words = await run(() => document.body.innerText); check('흡연을 칭찬하거나 세는 말이 없다', !/모금 \d|맛본|발견|애연가|업적/.test(words));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
