import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exhaleStyle, pulseStyle, isFrench, isGhostPull, isTwirl, isToss, isLighterSnap, TRICKS } from '../../src/tricks.js';

test('날숨 모양', () => {
  const f = (strength, pitchDeg, aimsAtTray = false, want) => exhaleStyle({ strength, pitchDeg, aimsAtTray, want });
  assert.equal(f(.5, 0), 'plain'); assert.equal(f(.9, -21), 'plain'); assert.equal(f(.5, -22), 'nose'); assert.equal(f(.7, -22, true), 'dragon');
  assert.equal(f(.4, -40, true), 'waterfall'); assert.equal(f(.45, -40, true), 'nose');
});
test('고른 기술 카드 쪽으로 너그럽게 본다', () => {
  const f = (want, strength, pitchDeg, aimsAtTray = false) => exhaleStyle({ strength, pitchDeg, aimsAtTray, want }), g = (want, strength, big = false) => pulseStyle({ strength, want, big });
  assert.equal(f('nose', .3, -14, true), 'nose'); assert.equal(f('dragon', .4, -14, true), 'dragon'); assert.equal(f('waterfall', .7, -30, true), 'waterfall'); assert.equal(f('nose', .5, 0), 'plain');
  for (const w of ['ring', 'rings', 'push', 'heart']) for (const s of [0, .2, .5, 1]) assert.equal(g(w, s, true), 'ring');
  assert.equal(g('ghost', .6), 'ghost'); assert.equal(g('through', .4, false), 'ring'); assert.equal(g('through', .4, true), 'smallRing');
  assert.equal(isFrench({ amount: .3, quietFor: .4, pitchDeg: 7, want: 'french' }), true); assert.equal(isFrench({ amount: .3, quietFor: .4, pitchDeg: 7 }), false);
});
test('짧은 숨 모양', () => assert.deepEqual([.2, .25, .75].map((strength) => pulseStyle({ strength })), ['ghost', 'ring', 'smallRing']));
test('프렌치 인헤일', () => {
  assert.equal(isFrench({ amount: .3, quietFor: .4, pitchDeg: 10 }), true);
  assert.equal(isFrench({ amount: .3, quietFor: .4, pitchDeg: 5 }), false);
  assert.equal(isFrench({ amount: .3, quietFor: .3, pitchDeg: 15 }), false);
  assert.equal(isFrench({ amount: .1, quietFor: .8, pitchDeg: 15 }), false);
});
test('고스트 되삼키기', () => {
  assert.equal(isGhostPull({ ballAge: 3, dist: .3, headForwardSpeed: .2 }), true);
  assert.equal(isGhostPull({ ballAge: 3.3, dist: .2, headForwardSpeed: .35 }), false);
  assert.equal(isGhostPull({ ballAge: 1, dist: .35, headForwardSpeed: .5 }), false);
  assert.equal(isGhostPull({ ballAge: 1, dist: .2, headForwardSpeed: .15 }), false);
});
test('손가락 돌리기', () => {
  assert.equal(isTwirl({ grip: 'scissor', rollSpeed: 7, heldFor: .06 }), true);
  assert.equal(isTwirl({ grip: 'pinch', rollSpeed: 12, heldFor: .1 }), false);
  assert.equal(isTwirl({ grip: 'scissor', rollSpeed: 6.9, heldFor: .1 }), false);
  assert.equal(isTwirl({ grip: 'scissor', rollSpeed: 12, heldFor: .04 }), false);
});
test('던져 물기: 위로 0.5m/s 이상이고 궤적이 입 15cm 안을 지날 때만', () => {
  const mouth = { x: 0, y: 1.3, z: 0 }, pos = { x: 0, y: 1.0, z: -.3 };
  assert.equal(isToss({ vel: { x: 0, y: 2.4, z: .9 }, pos, mouth }), true);
  assert.equal(isToss({ vel: { x: 0, y: 2.4, z: -1 }, pos, mouth }), false, '반대쪽으로');
  assert.equal(isToss({ vel: { x: 0, y: .4, z: 1 }, pos: { x: 0, y: 1.3, z: -.1 }, mouth }), false, '그냥 놓음');
});
test('라이터 스냅', () => { assert.equal(isLighterSnap({ wristSpeed: 6, state: 'closed' }), true); assert.equal(isLighterSnap({ wristSpeed: 8, state: 'lit' }), false); assert.equal(isLighterSnap({ wristSpeed: 5.9, state: 'closed' }), false); });
test('기술 카드는 스펙의 표와 같다', () => {
  const spec = readFileSync(new URL('../../docs/superpowers/specs/2026-12-25-smoking-sim-design.md', import.meta.url), 'utf8');
  const rows = spec.slice(spec.indexOf('| 기술 |'), spec.indexOf('- 트레이에 펼쳐 둔')).trim().split('\n').slice(2).map((r) => r.split('|').slice(1, 3).map((c) => c.trim()));
  assert.equal(rows.length, 14); assert.deepEqual(TRICKS.map((t) => [t.name, t.how]), rows);
});
