import test from 'node:test';
import assert from 'node:assert/strict';
import { Calibrator } from '../../src/calibration.js';

const DT = 1 / 72;
const run = (level) => { const c = new Calibrator(), phases = []; let t = 0, r = null; while (!r && t < 20) { if (phases.at(-1) !== c.phase) phases.push(c.phase); r = c.push(level(c.phase), DT); t += DT; } return { r, phases, t }; };
test('조용함, 준비, 불기, 멈춤, 짧게 끊기 순서로 약 10초 만에 끝난다', () => { const { r, phases, t } = run((p) => (p === 'blow' ? .1 : .01)); assert.deepEqual(phases, ['quiet', 'ready', 'blow', 'rest', 'huff', 'settle']); assert.ok(t > 9 && t < 11); assert.equal(r.ok, true); });
test('불지 않으면 맞추지 못했다고 알린다', () => assert.equal(run(() => .01).r.ok, false));
test('단계마다 안내 문구가 있다', () => { const c = new Calibrator(); assert.ok(c.text.length > 5); });
