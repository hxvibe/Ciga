// 여러 개비를 이어 피워도 메모리가 쌓이지 않는지
import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { p, run, errors, shot } = await start({ shelf: false, mode: 'vr', mic: false });
const mem = await run(async () => { const one = async () => { const a = await G.give('left', 'marlboro'); a.comb.ash = 12; a.flicked = true; await G.frame(3); __ciga.hold.remove(a); await G.pinch('left', false); await G.frame(3); return { ...__ciga.info.memory }; }; const first = await one(); let last; for (let i = 0; i < 10; i++) last = await one(); __ciga.hold.reset(); await G.frame(3); return { first, last, end: { ...__ciga.info.memory } }; });
check('열 개비를 피워도 메모리가 늘지 않는다', mem.last.geometries <= mem.first.geometries && mem.last.textures <= mem.first.textures, JSON.stringify(mem));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
