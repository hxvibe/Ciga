import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exhaleStyle, pulseStyle, isFrench, isGhostPull, isTwirl, isToss, isLighterSnap, TRICKS } from '../../src/tricks.js';

test('날숨 모양', () => {
  assert.equal(exhaleStyle({ strength: .5, pitchDeg: 0, aimsAtTray: false }), 'plain');
  assert.equal(exhaleStyle({ strength: .9, pitchDeg: -24, aimsAtTray: false }), 'plain');
  assert.equal(exhaleStyle({ strength: .5, pitchDeg: -25, aimsAtTray: false }), 'nose');
  assert.equal(exhaleStyle({ strength: .7, pitchDeg: -25, aimsAtTray: true }), 'dragon');
  assert.equal(exhaleStyle({ strength: .35, pitchDeg: -40, aimsAtTray: true }), 'waterfall');
  assert.equal(exhaleStyle({ strength: .36, pitchDeg: -40, aimsAtTray: true }), 'nose');
});
test('짧은 숨 모양', () => assert.deepEqual([.2, .3, .7].map((strength) => pulseStyle({ strength })), ['ghost', 'ring', 'smallRing']));
test('프렌치 인헤일', () => {
  assert.equal(isFrench({ amount: .3, quietFor: .8, pitchDeg: 15 }), true);
  assert.equal(isFrench({ amount: .3, quietFor: .8, pitchDeg: 5 }), false);
  assert.equal(isFrench({ amount: .3, quietFor: .7, pitchDeg: 15 }), false);
  assert.equal(isFrench({ amount: .2, quietFor: .8, pitchDeg: 15 }), false);
});
test('고스트 되삼키기', () => {
  assert.equal(isGhostPull({ ballAge: 1, dist: .2, headForwardSpeed: .35 }), true);
  assert.equal(isGhostPull({ ballAge: 1.6, dist: .2, headForwardSpeed: .35 }), false);
  assert.equal(isGhostPull({ ballAge: 1, dist: .3, headForwardSpeed: .5 }), false);
  assert.equal(isGhostPull({ ballAge: 1, dist: .2, headForwardSpeed: .3 }), false);
});
test('손가락 돌리기', () => {
  assert.equal(isTwirl({ grip: 'scissor', rollSpeed: 9, heldFor: .08 }), true);
  assert.equal(isTwirl({ grip: 'pinch', rollSpeed: 12, heldFor: .1 }), false);
  assert.equal(isTwirl({ grip: 'scissor', rollSpeed: 8.9, heldFor: .1 }), false);
  assert.equal(isTwirl({ grip: 'scissor', rollSpeed: 12, heldFor: .05 }), false);
});
test('던져 물기: 위로 0.5m/s 이상이고 궤적이 입 15cm 안을 지날 때만', () => {
  const mouth = { x: 0, y: 1.3, z: 0 }, pos = { x: 0, y: 1.0, z: -.3 };
  assert.equal(isToss({ vel: { x: 0, y: 2.4, z: .9 }, pos, mouth }), true);
  assert.equal(isToss({ vel: { x: 0, y: 2.4, z: -1 }, pos, mouth }), false, '반대쪽으로');
  assert.equal(isToss({ vel: { x: 0, y: .4, z: 1 }, pos: { x: 0, y: 1.3, z: -.1 }, mouth }), false, '그냥 놓음');
});
test('라이터 스냅', () => { assert.equal(isLighterSnap({ wristSpeed: 8, state: 'closed' }), true); assert.equal(isLighterSnap({ wristSpeed: 8, state: 'lit' }), false); assert.equal(isLighterSnap({ wristSpeed: 7.9, state: 'closed' }), false); });
test('기술 카드는 스펙의 표와 같다', () => {
  const spec = readFileSync(new URL('../../docs/superpowers/specs/2026-12-25-smoking-sim-design.md', import.meta.url), 'utf8');
  const rows = spec.slice(spec.indexOf('| 기술 |'), spec.indexOf('- 마이크 없이도 된다')).trim().split('\n').slice(2).map((r) => r.split('|').slice(1, 3).map((c) => c.trim()));
  assert.equal(rows.length, 14); assert.deepEqual(TRICKS.map((t) => [t.name, t.how]), rows);
});
