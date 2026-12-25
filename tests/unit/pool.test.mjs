import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from '../../src/pool.js';
const DT = 1 / 72, tray = (x, z) => Math.abs(x) < .49 && Math.abs(z) < .23, run = (p, sec, f) => { for (let t = 0; t < sec; t += DT) { f?.(t); p.update(DT); } };
const width = (p) => { let m = 0; p.h.forEach((h, n) => { if (h > .001) m = Math.max(m, Math.hypot(p.at(n).x, p.at(n).z)); }); return m; };

test('한곳에 부은 연기가 저절로 퍼지고, 퍼질수록 얇아진다', () => { const p = new Pool(); for (let i = 0; i < 20; i++) p.add(0, 0, 4e-5); p.update(DT); const w0 = width(p), h0 = Math.max(...p.h); run(p, 1.5); assert.ok(width(p) > w0 + .08, `${w0} → ${width(p)}`); assert.ok(Math.max(...p.h) < h0 * .6); });
test('책상 밖으로 새지 않고, 넘친 만큼은 떨어진다', () => { const p = new Pool(); p.shape(tray); let spill = 0, put = 0; run(p, 3, (t) => { if (t < 1) { p.add(0, .18, 3e-5); put += 3e-5; } for (const s of p.spill) spill += s.vol; }); p.h.forEach((h, n) => { if (!p.floor[n]) assert.equal(h, 0); }); assert.ok(spill > put * .05, `넘친 양 ${spill / put}`); assert.ok(spill + p.total <= put * 1.001); });
test('물건을 돌아 흐른다', () => { const p = new Pool(); p.block([{ x: .12, z: 0, r: .056 }]); run(p, 2, (t) => { if (t < 1) p.add(0, 0, 4e-5); }); assert.equal(p.h[p.cell(.12, 0)], 0); assert.ok(p.h[p.cell(.12, .1)] > .001); });
test('손으로 밀면 그쪽으로 쏠린다', () => { const p = new Pool(); run(p, 1, () => p.add(0, 0, 2e-5)); const c = () => { let s = 0, m = 0; p.h.forEach((h, n) => { s += h * p.at(n).x; m += h; }); return s / m; }; const a = c(); for (let t = 0; t < .5; t += DT) p.update(DT, null, [-.08, 0, .08].map((z) => ({ x: -.1 + t * .5, y: .01, z, r: .03, vx: .5, vz: 0 }))); assert.ok(c() > a + .02, `${a} → ${c()}`); });
test('시간이 지나면 사라지고 숫자가 깨지지 않는다', () => { const p = new Pool(); p.shape(tray); run(p, 25, (t) => { if (t < 2) p.add(Math.sin(t * 9) * .3, 0, 4e-5, 3, -3); }); assert.ok(p.h.every(Number.isFinite)); assert.ok(p.total < 1e-6, p.total); assert.equal(p.mesh.visible, false); });
test('한 장면 계산은 가볍다', () => { const p = new Pool(); run(p, 1, () => p.add(0, 0, 4e-5)); const t = performance.now(); run(p, 2); assert.ok((performance.now() - t) / 144 < 1.2, `${(performance.now() - t) / 144}ms`); });
