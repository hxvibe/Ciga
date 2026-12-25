import test from 'node:test';
import assert from 'node:assert/strict';
import { levels } from '../../src/mic.js';

const R = 48000, tone = (n, from, to, a = .2) => Float32Array.from({ length: n }, (_, i) => (i >= from && i < to ? a * Math.sin(i * .3) : 0));
test('0.01초마다 하나씩, 오래된 것부터 세기를 돌려준다', () => {
  const s = tone(8192, 8192 - R * .05, 8192), l = levels(s, R, 10); assert.equal(l.length, 10); assert.ok(l[2] < .01 && l[9] > .12, l.map((x) => x.toFixed(3)).join());
});
test('화면이 느려도 그 사이의 짧은 소리를 놓치지 않는다', () => { const l = levels(tone(8192, 2000, 2000 + R * .04), R, 15); assert.ok(Math.max(...l) > .1); assert.ok(l.at(-1) < .001); });
test('담아 둔 것보다 오래 멈췄으면 가장 오래된 세기로 채운다', () => assert.equal(levels(tone(8192, 0, 8192), R, 40).length, 40));
