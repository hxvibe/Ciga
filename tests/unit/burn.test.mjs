import test from 'node:test';
import assert from 'node:assert/strict';
import { Combustion, Heater } from '../../src/burn.js';

const king = { size: { len: 84, dia: 7.8, filter: 25 }, minutes: 5 };
// every초마다 2초씩 빨며 꺼질 때까지 걸린 시간
function smokeOut(c, every = 30) { c.light(); let t = 0; while (c.lit && t < 3000) { c.step(.05, every && t % every < 2 ? 1 : 0); if (c.ash > 10) c.dropAsh(); t += .05; } return t; }

test('보통 속도로 피우면 약 5분 간다', () => { const t = smokeOut(new Combustion(king)); assert.ok(t >= 270 && t <= 330, `${t}`); });
test('빨지 않으면 더 오래 간다', () => assert.ok(smokeOut(new Combustion(king), 0) > 400));
test('필터 앞 4mm에서 꺼지고 다 탄 상태가 된다', () => { const c = new Combustion(king); smokeOut(c); assert.ok(Math.abs(c.left - 29) < .01); assert.equal(c.spent, true); c.light(); assert.equal(c.lit, false, '다 탄 것은 다시 붙지 않는다'); });
test('불을 붙이기 전에는 줄지 않는다', () => { const c = new Combustion(king); c.step(.05, 1); assert.equal(c.left, 84); });
test('재가 20mm가 되면 알려주고, 털면 0이 된다', () => { const c = new Combustion(king); c.light(); let full = false, n = 0; while (!full && n++ < 1e5) full = c.step(.05, 1).ashFull; assert.ok(Math.abs(c.ash - 20) < .2); assert.ok(c.dropAsh() > 19); assert.equal(c.ash, 0); });
test('헤드셋을 벗어 시간이 튀어도 한 번에 타지 않는다', () => { const a = new Combustion(king), b = new Combustion(king); a.light(); b.light(); a.step(60, 0); b.step(.05, 0); assert.equal(a.left, b.left); });
test('비벼 끄면 다시 피울 수 없다', () => { const c = new Combustion(king); c.light(); c.stub(); assert.equal(c.lit, false); assert.equal(c.spent, true); });

const run = (h, s, draw = 0) => { for (let t = 0; t < s; t += .05) h.step(.05, draw); };
test('가열: 꽂으면 0.5초 뒤 예열, 20초 뒤 준비', () => { const h = new Heater(); assert.equal(h.state, 'empty'); h.insert(); assert.equal(h.state, 'loaded'); run(h, .6); assert.equal(h.state, 'heating'); run(h, 19); assert.equal(h.state, 'heating'); run(h, 1.5); assert.equal(h.state, 'ready'); });
test('가열: 준비된 뒤 6분이면 끝난다', () => { const h = new Heater(); h.insert(); run(h, 21); run(h, 355); assert.equal(h.state, 'ready'); run(h, 10); assert.equal(h.state, 'done'); assert.equal(h.left, 0); });
test('가열: 14모금이면 끝난다', () => { const h = new Heater(); h.insert(); run(h, 21); for (let i = 0; i < 14; i++) { assert.equal(h.state, 'ready'); run(h, 1.5, 1); run(h, 1); } assert.equal(h.state, 'done'); });
test('가열: 도중에 빼면 비고, 다시 꽂으면 처음부터 예열한다', () => { const h = new Heater(); h.insert(); run(h, 10); h.eject(); assert.equal(h.state, 'empty'); h.insert(); run(h, 15); assert.equal(h.state, 'heating'); });
