import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';
const { run, errors, shot } = await start({ mic: false, mode: 'vr' });
const take = (id) => run(async (id) => { const s = __ciga.shelf; await G.move('right', s.cellWorld(id), { speed: 3 }); await G.pinch('right', true); return G.h('right').item?.product?.id; }, id);
const put = () => run(async () => { await G.move('right', G.local(-.3, .07, -.1), { tol: .03, speed: 3 }); await G.pinch('right', false); await G.frame(30); return __ciga.station.slots.filter((s) => s.item).length; });
const got = []; for (const id of ['esse', 'rj-cigar', 'rose', 'iqos']) { got.push(await take(id)); await put(); }
check('여러 줄의 갑을 정확히 집는다', got.join() === 'esse,rj-cigar,rose,iqos', got.join());
check('네 갑이 겹치지 않고 놓인다', await run(() => new Set(__ciga.station.slots.map((s) => s.item)).size === 4 && __ciga.station.slots.every((s) => s.item))); await shot('packs');
await take('camel'); await put(); check('다섯 번째 갑도 놓은 자리 근처에 물리대로 놓인다', await run(async () => { const p = __ciga.items.find((i) => i.product?.id === 'camel'); return p && await G.until(() => p.state === 'rest', 4) && __ciga.station.slots.every((s) => s.item !== p); }), await run(() => __ciga.items.find((i) => i.product?.id === 'camel')?.state)); await shot('fifth');
check('진열장 앞에서 놓으면 돌아간다', await run(async () => { const s = __ciga.shelf; await G.move('right', s.cellWorld('dunhill'), { speed: 3 }); await G.pinch('right', true); const id = G.h('right').item?.product?.id; await G.pinch('right', false); await G.frame(4); return id === 'dunhill' && !__ciga.items.some((i) => i.product?.id === 'dunhill'); }));
check('손을 대면 제품 정보가 보인다', await run(async () => { await G.move('right', __ciga.shelf.cellWorld('kent'), { read: () => G.h('right').pinchPos, speed: 3 }); await G.frame(2); return __ciga.shelf.hover?.id === 'kent'; }), await run(() => __ciga.shelf.hover?.id));
check('묶음 단추를 누르면 그 묶음만 나온다', await run(async () => { const s = __ciga.shelf, b = s.buttons.find((b) => b.id === 'discontinued'); __d.hands.left.poseId = 'point'; await G.frame(3); const read = () => G.h('left').poke, at = (z) => () => s.localToWorld(new __ciga.V3(b.c.x, b.c.y, z)); await G.move('left', at(.07), { read, speed: 3 }); await G.move('left', at(.002), { read, speed: .5 }); await G.frame(3); return s.items.length === 19 && s.items.every((p) => p.status === 'discontinued'); }));
await shot('discontinued');
check('면을 20번 넘겨도 텍스처가 늘지 않는다', await run(async () => { const s = __ciga.shelf, all = s.products; s.products = Array.from({ length: 160 }, (_, i) => ({ ...all[i % all.length], id: 'x' + i })); s.group = 'all'; s.press('all'); await G.frame(4); s.press('next'); await G.frame(4); const n = __ciga.info.memory.textures; for (let i = 0; i < 20; i++) { s.press(i % 4 < 2 ? 'next' : 'prev'); await G.frame(1); } await G.frame(3); s.products = all; s.press('all'); return __ciga.info.memory.textures <= n && s.pages === 1; }));
check('진열장과 네 갑이 보일 때 드로콜 200 이하', await run(() => __ciga.info.render.calls / 2 <= 200), await run(() => __ciga.info.render.calls / 2));
check('오류가 없다', !errors.length, errors.join(' | ')); finish();
