import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../vendor/three.js';
import { RADII, fitBones, FingerCaps, clearOf } from '../../src/handfit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NAMES = Object.keys(RADII);
// 손가락을 -Z로 뻗은 손. k: 크기, fat: 두께만 따로
function joints(k = 1, fat = 1, off = V(0, 0, 0)) {
  const J = {}, X = { thumb: -.04, index: -.025, middle: -.005, ring: .015, pinky: .033 };
  for (const n of NAMES) { const f = n.split('-')[0], order = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].findIndex((s) => n.endsWith(s)); J[n] = { visible: true, jointRadius: RADII[n] * k * fat, position: n === 'wrist' ? off.clone() : V(X[f] * k, 0, -(.03 + order * .03) * k).add(off), quaternion: new THREE.Quaternion() }; }
  return J;
}
const bones = () => NAMES.map((n) => ({ jointName: n, scale: V(1, 1, 1) }));

test('기준 크기 손은 그대로다', () => { const b = bones(); fitBones(b, joints()); for (const x of b) assert.ok(Math.abs(x.scale.x - 1) < 1e-6 && Math.abs(x.scale.z - 1) < 1e-6); });
test('손이 15% 크면 두께도 15% 굵어진다', () => { const b = bones(); fitBones(b, joints(1.15)); for (const x of b) assert.ok(Math.abs(x.scale.x - 1.15) < .001 && Math.abs(x.scale.y - 1.15) < .001, x.jointName); });
test('손이 작으면 가늘어진다', () => { const b = bones(); fitBones(b, joints(.8)); for (const x of b) assert.ok(Math.abs(x.scale.x - .8) < .001); });
test('손가락 하나만 굵으면 그 손가락만 굵어진다', () => { const J = joints(); for (const n of NAMES) if (n.startsWith('index')) J[n].jointRadius *= 1.2; const b = bones(); fitBones(b, J); assert.ok(Math.abs(b.find((x) => x.jointName === 'index-finger-tip').scale.x - 1.2) < .001); assert.ok(Math.abs(b.find((x) => x.jointName === 'ring-finger-tip').scale.x - 1) < .001); });
test('두께를 알 수 없거나 말이 안 되는 값이면 손이 사라지거나 부풀지 않는다', () => { for (const bad of [undefined, 0, NaN, 1]) { const J = joints(); for (const n of NAMES) J[n].jointRadius = bad; const b = bones(); fitBones(b, J); for (const x of b) assert.ok(x.scale.x >= .6 && x.scale.x <= 1.6, `${bad} ${x.scale.x}`); } });

test('손가락 마디마다 부딪힘 막대가 생기고 두께가 실측값과 같다', () => { const c = new FingerCaps(), L = c.update(joints(1.1), 1 / 72); assert.equal(L.length, 19); const tip = L.find((x) => x.name === 'index-finger-tip'); assert.ok(Math.abs(tip.rb - RADII['index-finger-tip'] * 1.1) < 1e-6); });
test('막대는 손가락이 움직인 속도를 안다', () => { const c = new FingerCaps(); c.update(joints(), .02); let L; for (let i = 1; i < 6; i++) L = c.update(joints(1, 1, V(.01 * i, 0, 0)), .02); for (const x of L) assert.ok(Math.abs(x.vx - .5) < .05, `${x.vx}`); });
test('인식이 끊겼다 돌아온 첫 장면에 튀지 않는다', () => { const c = new FingerCaps(); c.update(joints(), .02); c.reset(); const L = c.update(joints(1, 1, V(.5, 0, 0)), .02); for (const x of L) assert.equal(x.vx, 0); });

const one = (v = 0) => [{ ax: 0, ay: 0, az: 0, bx: .1, by: 0, bz: 0, ra: .01, rb: .01, vx: 0, vy: v, vz: 0 }];
test('연기는 손가락 속에 들어가지 못하고 옆으로 비껴 흐른다', () => { const p = { x: .05, y: -.004, z: .001, vx: .1, vy: .3, vz: 0 }; assert.ok(clearOf(p, one(), .002) >= 0); assert.ok(Math.hypot(p.y, p.z) >= .0119); const out = p.vy * p.y + p.vz * p.z; assert.ok(out >= -1e-6, '더 파고들지 않는다'); assert.ok(p.vx > .05, '손가락을 따라 흐르는 속도는 남는다'); });
test('움직이는 손가락은 연기를 밀어낸다', () => { const p = { x: .05, y: .008, z: 0, vx: 0, vy: 0, vz: 0 }; clearOf(p, one(.8), .002); assert.ok(p.vy >= .7); });
test('닿지 않은 연기는 건드리지 않는다', () => { const p = { x: .05, y: .03, z: 0, vx: .1, vy: 0, vz: 0 }; assert.equal(clearOf(p, one(.8), .002), -1); assert.deepEqual(p, { x: .05, y: .03, z: 0, vx: .1, vy: 0, vz: 0 }); });
