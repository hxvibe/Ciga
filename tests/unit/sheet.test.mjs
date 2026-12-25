import test from 'node:test';
import assert from 'node:assert/strict';
import { Sheets, MAX_POINTS } from '../../src/sheet.js';
import { Air } from '../../src/air.js';

const DT = 1 / 72, K = {}; // 같은 담배를 가리키는 열쇠
const make = () => { const air = new Air(); air.centerAt(0, 1.2, 0); return { air, th: new Sheets() }; };
const go = (w, sec, { pos = () => [0, 1, 0], on = true, caps = [] } = {}) => { for (let t = 0; t < sec; t += DT) { if (on) w.th.emit(K, ...pos(t), 1, DT); w.th.update(DT, w.air, caps); w.air.step(DT, caps); } };
const pts = (w) => w.th.strands.flatMap((s) => s.rows.flatMap((r) => r.pts));
const lines = (w) => w.th.strands.flatMap((s) => Array.from({ length: s.lanes }, (_, l) => s.rows.map((r) => r.pts[l])));

test('담배 끝에서 끊기지 않는 실처럼 올라간다', () => { const w = make(); go(w, 2.5); for (const s of lines(w)) for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i]; assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < .03); } assert.ok(Math.max(...pts(w).map((p) => p.y)) > 1.15); });
test('담배 끝 연기는 천천히 오른다', () => { const w = make(); go(w, 2); const r = w.th.strands[0].rows.at(-1), y = r.pts[0].y; go(w, 1.5); const v = (r.pts[0].y - y) / 1.5; assert.ok(v > .07 && v < .15, v); });
test('내쉰 연기는 멈춘 뒤 천천히 위로 뜬다', () => { const w = make(); blow(w, .6); const m = () => { const P = pts(w); return P.reduce((a, p) => a + p.y, 0) / P.length; }; go(w, .8, { on: false }); const y = m(); go(w, 1, { on: false }); assert.ok(m() - y > .025 && m() - y < .12, m() - y); });
test('처음에는 곧게 오르고, 위에서 굽이친다', () => { const w = make(); go(w, 4.5); const off = (lo, hi) => { const L = pts(w).filter((p) => p.y > lo && p.y < hi).map((p) => Math.hypot(p.x, p.z)); return L.reduce((a, b) => a + b, 0) / L.length; }; const low = off(1, 1.04), high = off(1.2, 1.5); assert.ok(low < .004, `아래 ${low}`); assert.ok(high > low * 3, `아래 ${low} 위 ${high}`); });
test('담배를 옮기면 연기가 꼬리를 끈다', () => { const w = make(); go(w, 1, { pos: (t) => [t * .3, 1, 0] }); const x = pts(w).map((p) => p.x); assert.ok(Math.max(...x) - Math.min(...x) > .1); });
test('손가락을 넣으면 연기 줄기가 갈라져 비껴 간다', () => { const w = make(), caps = [{ ax: -.05, ay: 1.08, az: 0, bx: .05, by: 1.08, bz: 0, ra: .009, rb: .009, vx: 0, vy: 0, vz: 0 }]; go(w, 2, { caps }); for (const p of pts(w)) if (Math.abs(p.x) < .05) assert.ok(Math.hypot(p.y - 1.08, p.z) > .0085, '손가락 속을 지나지 않는다'); assert.ok(pts(w).some((p) => p.y > 1.12), '막히지 않고 넘어간다'); });
test('불을 끄면 남은 연기가 사라진다', () => { const w = make(); go(w, 1); go(w, 5, { on: false }); assert.equal(pts(w).length, 0); assert.equal(w.th.strands.length, 0); });
test('다시 피우면 앞 연기와 줄로 이어지지 않는다', () => { const w = make(); go(w, .5); go(w, .3, { on: false }); go(w, .2, { pos: () => [.3, 1, 0] }); for (const s of lines(w)) for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].x - s[i - 1].x) < .1); });
test('여러 개비가 타도 점 개수가 한도를 넘지 않는다', () => { const { air, th } = make(), ks = [{}, {}, {}, {}, {}, {}]; for (let i = 0; i < 400; i++) { ks.forEach((k, n) => th.emit(k, n * .05, 1, 0, 1, DT)); th.update(DT, air, []); } const n = pts({ th }).length; assert.ok(n <= MAX_POINTS && n > 200, `${n}`); assert.ok(th.count > 200 && th.count <= MAX_POINTS); });
test('맨 아래는 담배 끝에 붙어 있다', () => { const w = make(); go(w, 1); const s = w.th.strands[0], last = s.rows.at(-1); for (const p of last.pts) assert.ok(Math.hypot(p.x, p.y - 1, p.z) < .008); });
const blow = (w, sec) => { for (let t = 0; t < sec; t += DT) { w.th.blow('mouth', { x: 0, y: 1.2, z: .3 }, { x: 0, y: 0, z: -1 }, { size: 1, alpha: 1, speed: 1 }, .6, 1, DT); w.th.update(DT, w.air, []); w.air.step(DT, []); } };
test('내쉰 숨은 앞으로 나가며 넓어진다', () => { const w = make(); blow(w, 1.2); const P = pts(w), r = (lo, hi) => { const L = P.filter((p) => p.z < hi && p.z > lo).map((p) => Math.hypot(p.x, p.y - 1.2)); return L.reduce((a, b) => a + b, 0) / L.length; }; assert.ok(Math.min(...P.map((p) => p.z)) < 0); assert.ok(r(-.2, .1) > r(.25, .31) * 2, `${r(-.2, .1)} ${r(.25, .31)}`); });
test('내쉰 숨은 속이 비지 않는다: 어느 거리에서든 가운데에도 연기가 있다', () => {
  for (let n = 0; n < 5; n++) { const w = make(); blow(w, 1.4); for (const [lo, hi] of [[.2, .28], [.1, .2], [-.05, .1]]) {
    const L = pts(w).filter((p) => p.z < hi && p.z > lo), cx = L.reduce((a, p) => a + p.x, 0) / L.length, cy = L.reduce((a, p) => a + p.y, 0) / L.length, R = L.map((p) => Math.hypot(p.x - cx, p.y - cy)).sort((a, b) => a - b), out = R[Math.floor(R.length * .9)], k = R.filter((r) => r < out * .5).length / R.length;
    assert.ok(k > .2, `${lo}~${hi}: 가운데 ${k.toFixed(2)}`); } }
});
test('내쉰 숨은 이어진 관이 아니라 짧은 가닥 여러 개다', () => { const w = make(), seen = new Set(); let most = 0; for (let t = 0; t < 1.4; t += DT) { blow(w, DT * .5); for (const s of w.th.strands) seen.add(s); most = Math.max(most, w.th.strands.filter((s) => !s.cut && s.seen > w.th.time - .03).length); } assert.ok(most >= 4, most); assert.ok(seen.size >= 10, seen.size); for (const s of seen) assert.ok(s.row < 24, s.row); });
test('곡면 조각은 제 가닥의 점만 읽는다', () => { const w = make(); blow(w, .5); go(w, .5); const g = w.th.mesh.geometry, A = w.th.patch.array, B = w.th.film.array, m = g.instanceCount; assert.ok(m > 300); const spans = new Map(); for (let i = 0; i < m; i++) { const [s, r, N, l] = A.slice(i * 4, i * 4 + 4), L = B[i * 4]; assert.ok(r < N - 1 && l < L); spans.set(s, s + N * L); } const E = [...spans].sort((a, b) => a[0] - b[0]); for (let i = 1; i < E.length; i++) assert.equal(E[i][0], E[i - 1][1]); assert.equal(E.at(-1)[1], w.th.count); });
test('내쉰 막도 손바닥을 뚫지 않고 옆으로 퍼진다', () => {
  const w = make(), palm = [-.044, -.022, 0, .022, .044].map((x) => ({ ax: x, ay: 1.1, az: 0, bx: x, by: 1.3, bz: 0, ra: .02, rb: .014, vx: 0, vy: 0, vz: 0 }));
  for (let t = 0; t < 1.5; t += DT) { w.th.blow('mouth', { x: 0, y: 1.2, z: .3 }, { x: 0, y: 0, z: -1 }, { size: 1, alpha: 1, speed: 1 }, .6, 1, DT); w.th.update(DT, w.air, palm); w.air.step(DT, palm); }
  const old = w.th.strands[0].rows.filter((r) => r.t > .9).flatMap((r) => r.pts), behind = pts(w).filter((p) => p.z < -.03 && Math.abs(p.x) < .04 && p.y > 1.12 && p.y < 1.28); assert.ok(behind.length < pts(w).length * .03, `${behind.length}/${pts(w).length}`); assert.ok(old.some((p) => Math.hypot(p.x, p.y - 1.2) > .07));
});
