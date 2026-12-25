import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { Room, trayOn, trim, inside } from '../../src/room.js';
import { Physics, loadPhysics } from '../../src/physics.js';

const TRAY = { w: .98, d: .46 }, rect = (x0, z0, x1, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], head = { x: 0, y: 1.2, z: 0 }, N = { x: 0, z: -1 };
before(loadPhysics);

test('앞에 있는 책상 가장자리에 맞춰 트레이를 놓는다', () => {
  const t = trayOn([{ y: .72, poly: rect(-.8, -1, .8, -.3) }], head, N, TRAY); assert.equal(t.y, .72); assert.ok(Math.abs(t.x) < .01 && Math.abs(t.z + .3 + .275) < .01, JSON.stringify(t)); assert.ok(Math.abs(Math.sin(t.yaw)) < 1e-6 && Math.cos(t.yaw) > 0, '손잡이가 사용자 쪽');
});
test('책상 끝에 앉아도 트레이가 밖으로 나가지 않는다', () => { const t = trayOn([{ y: .72, poly: rect(-.1, -1, 1.5, -.3) }], head, N, TRAY); assert.ok(t.x >= .389, `x ${t.x}`); });
test('뒤나 멀리 있는 책상, 바닥, 머리보다 높은 선반은 고르지 않는다', () => {
  assert.equal(trayOn([{ y: .72, poly: rect(-.8, .3, .8, 1) }, { y: .72, poly: rect(-.8, -3, .8, -2) }, { y: 0, poly: rect(-2, -2, 2, 2) }, { y: 1.4, poly: rect(-.8, -1, .8, -.3) }], head, N, TRAY), null);
});
test('책상에 몸을 조금 숙여도 놓고, 책상이 등 뒤까지 뻗어 있으면 놓지 않는다', () => { assert.ok(trayOn([{ y: .72, poly: rect(-.8, -1, .8, .1) }], head, N, TRAY)); assert.equal(trayOn([{ y: .72, poly: rect(-1, -1.5, 1, .45) }], head, N, TRAY), null); });
test('비스듬한 책상에는 비스듬히 맞춘다', () => { const a = .4, r = rect(-.8, -1, .8, -.35).map((p) => ({ x: p.x * Math.cos(a) + p.z * Math.sin(a), z: -p.x * Math.sin(a) + p.z * Math.cos(a) })), t = trayOn([{ y: .7, poly: r }], head, N, TRAY); assert.ok(Math.abs(Math.abs(t.yaw) - a) < .01, `각도 ${t.yaw}`); });
test('책상 바로 위의 울퉁불퉁한 그물만 뺀다', () => {
  const vtx = new Float32Array([0, .73, 0, .1, .7, 0, 0, .72, .1, 0, 1, 0, .1, 1, 0, 0, 1.1, .1]); assert.deepEqual([...trim(vtx, new Uint32Array([0, 1, 2, 3, 4, 5]), [{ y: .71, poly: rect(-.5, -.5, .5, .5) }])], [3, 4, 5]);
});
test('inside', () => { assert.ok(inside(rect(0, 0, 1, 1), .5, .5)); assert.ok(!inside(rect(0, 0, 1, 1), 1.03, .5)); assert.ok(inside(rect(0, 0, 1, 1), 1.03, .5, .05)); });

const at = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const frame = (planes, meshes) => ({ detectedPlanes: new Set(planes), detectedMeshes: new Set(meshes), getPose: (s) => ({ transform: { matrix: s } }) });
test('공간 설정의 책상, 바닥, 방 그물이 물리에 들어간다', () => {
  const p = new Physics(), r = new Room({ add() {} }, p), poly = (w, d) => rect(-w / 2, -d / 2, w / 2, d / 2);
  const f = frame([{ planeSpace: at(0, .7, -1), polygon: poly(1.4, .7), semanticLabel: 'desk' }, { planeSpace: at(0, -.02, 0), polygon: poly(5, 5), semanticLabel: 'floor' }], [{ meshSpace: at(2, .5, 0), vertices: new Float32Array([-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, .5]), indices: new Uint32Array([0, 2, 1, 0, 3, 2]), semanticLabel: 'global mesh' }]);
  assert.equal(r.update(f, null, .1), null); p.step(1 / 72); assert.equal(r.desks.length, 1); assert.ok(Math.abs(p.below(0, 1.2, -1) - .7) < .002); assert.ok(Math.abs(p.below(2, 1.2, 0) - .5) < .002); assert.ok(Math.abs(p.below(0, 1.2, 1) + .02) < .002);
  assert.equal(r.heightAt({ x: .1, y: .75, z: -1 }), r.desks[0]); assert.equal(r.heightAt({ x: 3, y: .75, z: -1 }), null);
  r.changed = false; r.update(f, null, 1); assert.ok(!r.changed, '그대로면 다시 만들지 않는다');
});
test('공간 설정이 없으면 한 번만 물어본다', () => { const r = new Room({ add() {} }, new Physics()), e = frame([], []); let n = 0; for (let i = 0; i < 40; i++) if (r.update(e, null, .5) === 'ask') n++; assert.equal(n, 1); });
