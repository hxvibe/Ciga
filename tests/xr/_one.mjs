// 한 개비 전 과정: 진열장 → 트레이 → 빼기 → 점화 → 빨기 → 내쉬기 → 재 → 끄기 → 버리기
import { check, finish } from './_lib.mjs';
import { start } from './_harness.mjs';

export async function one(mode, input) {
  const { run, errors, shot } = await start({ mode, input });
  await run(async () => { const s = __ciga.shelf; await G.move('right', s.cellWorld('marlboro')); await G.pinch('right', true); });
  check('진열장에서 갑을 집는다', await run(() => G.h('right').item?.type === 'pack' && G.h('right').item.product.id === 'marlboro'), await run(() => String(G.h('right').item?.product?.id)));
  await shot(`${mode}-${input}-1`);
  await run(async () => { const s = __ciga.station.slots[1].pos; await G.move('right', G.local(s.x, .06, s.z), { tol: .02 }); await G.pinch('right', false); });
  check('트레이에 갑이 놓인다', await run(() => G.until(() => __ciga.station.slots.some((s) => s.item?.state === 'rest'), 4)));
  await run(async () => { const pack = window.pk = __ciga.station.slots.find((s) => s.item).item; await G.move('right', () => pack.topWorld()); await G.pinch('right', true); });
  check('갑에서 개비를 잡는다', await run(() => G.h('right').item?.state === 'pull'), await run(() => `${G.h('right').item?.type} ${G.h('right').item?.state}`));
  await run(async () => { const y = G.h('right').pinchPos.y; await G.move('right', G.v(G.h('right').pinchPos).setY(y + .1), { speed: .3 }); });
  check('개비가 빠져 손에 남는다', await run(() => { const i = G.h('right').item; return i?.state === 'held' && pk.left === 19; }));
  await run(async () => { await G.move('left', () => __ciga.tools.lighter.group.getWorldPosition(new __ciga.V3())); await G.pinch('left', true); });
  check('라이터를 쥔다', await run(() => G.h('left').item === __ciga.tools.lighter));
  await run(async () => { await G.move('left', G.local(.05, .3, .1), { tol: .02 }); });
  check('라이터가 켜진다', await run(() => G.until(() => __ciga.tools.lighter.on, 8)));
  await run(async () => { const it = window.it = G.h('right').item, L = __ciga.tools.lighter; await G.move('right', () => L.world(L.wick, new __ciga.V3()).add(new __ciga.V3(0, .012, 0)), { read: () => it.world(it.tip, new __ciga.V3()), tol: .006 }); });
  check('불이 붙는다', await run(() => G.until(() => it.lit, 5))); await shot(`${mode}-${input}-2`);
  await run(async () => { await G.pinch('left', false); await G.toMouth('right', it); });
  check('입에 대면 연기를 머금는다', await run(() => G.until(() => __ciga.lungs.amount > .5, 6)));
  const before = await run(async () => { await G.away('right'); await G.frame(20); return __ciga.lungs.amount; });
  check('불기 전까지 머금고 있다', before > .5, before);
  await run(async () => { __blow(.25); await G.until(() => __ciga.lungs.amount === 0, 6); }); await shot(`${mode}-${input}-3`);
  check('부는 숨에 맞춰 연기가 나온다', await run(() => { __blow(.008); return __ciga.lungs.amount === 0 && __ciga.smoke.p.filter((p) => p.drag === 1.9).length > 20; }));
  check('재가 재떨이에 떨어진다', await run(async () => { await G.tipDown('right'); it.comb.ash = 12; await G.move('right', G.local(__ciga.ASH.x, .04, __ciga.ASH.z), { read: () => it.world(it.tip, new __ciga.V3()), tol: .008 }); return G.until(() => it.comb.ash < 2, 3); }));
  check('바닥에 누르면 꺼진다', await run(async () => { await G.move('right', G.local(__ciga.ASH.x, .008, __ciga.ASH.z), { read: () => it.world(it.tip, new __ciga.V3()), tol: .004, max: 80 }); return G.until(() => it.spent, 3); })); await shot(`${mode}-${input}-4`);
  check('놓으면 재떨이에 버려진다', await run(async () => { await G.pinch('right', false); await G.frame(4); return it.state === 'trash'; }), await run(() => it.state));
  check('한쪽 눈 드로콜 200 이하', await run(() => __ciga.info.render.calls / 2 <= 200), await run(() => __ciga.info.render.calls / 2));
  check('오류가 없다', errors.length === 0, errors.join(' | '));
  finish();
}
