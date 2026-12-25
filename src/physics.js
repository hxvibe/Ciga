// 물건의 물리. 무게, 마찰, 튕김, 공기 저항은 실제 물건의 값이다. 엔진은 Rapier(vendor/rapier.js).
import R from '../vendor/rapier.js';

const G = 9.81, TICK = 1 / 200;             // 한 장면을 이만큼씩 나눠 계산한다(초)
const AIR = .5 * 1.2 * 1.1;                // 공기 저항: 밀도 × 저항 계수 ÷ 2
const ROLL = .03;                          // 종이로 만 담배의 구름 저항
const FAR = .16;                           // 쥔 물건이 막힌 채 손에서 이만큼 멀어지면 손으로 돌아온다(m)
const PRESS = 1;                           // 무언가에 닿은 채 밀 때의 가장 빠른 속도(m/s). 이보다 세면 얇은 판을 파고든다
const STUCK = .12;                        // 이만큼(초) 손을 못 따라가면 막힌 것으로 본다
const SOLID = 1, LOOSE = 2, HELD = 4, HAND = 8, TOOL = 16;
const groups = (is, hits) => (is << 16) | hits;
const FREE = SOLID | LOOSE | HELD | TOOL;
const qMul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
const turn = (q, v) => { const { x, y, z, w } = q, tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x); return { x: v.x + w * tx + y * tz - z * ty, y: v.y + w * ty + z * tx - x * tz, z: v.z + w * tz + x * ty - y * tx }; };
const len = (v) => Math.hypot(v.x, v.y, v.z), cap = (v, m) => { const l = len(v), k = l > m ? m / l : 1; return { x: v.x * k, y: v.y * k, z: v.z * k }; };
const ALONG_Z = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };

let ready = null;
export const loadPhysics = () => (ready ??= R.init());

export class Physics {
  constructor() {
    this.world = new R.World({ x: 0, y: -G, z: 0 }); this.world.lengthUnit = .02; // 물건이 몇 cm 크기다
    this.things = new Map(); this.hands = []; this.time = 0; this.onhit = null;
    this.floor = this.world.createCollider(R.ColliderDesc.cuboid(30, .5, 30).setTranslation(0, -.5, 0).setFriction(.6).setRestitution(.25).setCollisionGroups(groups(SOLID, LOOSE | HELD | TOOL)));
    this.tray = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); this.room = null;
  }

  /* ---------- 움직이지 않는 것 ---------- */
  // 트레이에 붙은 상자들. [{ h: [반너비, 반높이, 반깊이], c: [중심], turn: y축 회전, friction, bounce }]
  setTray(boxes) { for (const b of boxes) this.world.createCollider(this.solid(R.ColliderDesc.cuboid(...b.h).setTranslation(...b.c).setRotation({ x: 0, y: Math.sin((b.turn ?? 0) / 2), z: 0, w: Math.cos((b.turn ?? 0) / 2) }), b), this.tray); }
  solid(desc, { friction = .5, bounce = .2 } = {}) { return desc.setFriction(friction).setRestitution(bounce).setCollisionGroups(groups(SOLID, LOOSE | HELD | TOOL)); }
  // 트레이를 옮기면 위에 놓인 것도 함께 옮긴다
  moveTray(p, q, over) {
    const a = this.tray.translation(), b = this.tray.rotation(); if (Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) < 1e-5 && Math.abs(q.x * b.x + q.y * b.y + q.z * b.z + q.w * b.w) > 1 - 1e-9) return;
    const back = { x: -b.x, y: -b.y, z: -b.z, w: b.w }, d = qMul(q, back);
    for (const t of this.things.values()) {
      if (t.mode !== 'free') continue; const at = t.body.translation(), local = turn(back, { x: at.x - a.x, y: at.y - a.y, z: at.z - a.z }); if (!over(local)) continue;
      const n = turn(q, local); t.body.setTranslation({ x: n.x + p.x, y: n.y + p.y, z: n.z + p.z }, true); t.body.setRotation(qMul(d, t.body.rotation()), true);
    }
    this.tray.setTranslation(p, true); this.tray.setRotation(q, true);
  }
  // 공간 설정에서 읽은 방. meshes: [{ vertices, indices }], boxes: [{ h, p, q }]
  setRoom({ meshes = [], boxes = [], floorY = 0 }) {
    if (this.room) this.world.removeRigidBody(this.room); this.room = this.world.createRigidBody(R.RigidBodyDesc.fixed());
    for (const m of meshes) if (m.indices.length) this.world.createCollider(this.solid(R.ColliderDesc.trimesh(m.vertices, m.indices), { friction: .6 }), this.room);
    for (const b of boxes) this.world.createCollider(this.solid(R.ColliderDesc.cuboid(...b.h).setTranslation(b.p.x, b.p.y, b.p.z).setRotation(b.q), { friction: .5, bounce: .25 }), this.room);
    this.floor.setTranslation({ x: 0, y: floorY - .5, z: 0 }); for (const t of this.things.values()) if (t.mode === 'free') t.body.wakeUp();
  }
  // 바로 아래 움직이지 않는 면의 높이
  below(x, y, z, reach = 3) { const h = this.world.castRay(new R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), reach, true, undefined, groups(LOOSE, SOLID)); return h ? y - h.timeOfImpact : null; }

  /* ---------- 물건 ---------- */
  // spec: { parts: [{ rod: [반지름, 길이], z } | { box: [반너비...], c }], mass(kg), area(m², 바람 받는 넓이), friction, bounce, tool, round }
  add(key, spec, p, q) {
    const body = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true).setCanSleep(true)), t = { key, spec, body, cols: [], mode: 'free', ghost: 0, still: 0, log: [], hit: 0, last: { x: 0, y: 0, z: 0 } };
    this.things.set(key, t); this.shape(key, spec); return t;
  }
  // 타들어가 짧아지거나 개비가 빠져 가벼워지면 다시 부른다
  shape(key, spec) {
    const t = this.things.get(key); t.spec = spec; for (const c of t.cols) this.world.removeCollider(c, true); const n = spec.parts.length;
    t.cols = spec.parts.map((s) => { const d = s.rod ? R.ColliderDesc.cylinder(s.rod[1] / 2, s.rod[0]).setRotation(ALONG_Z).setTranslation(0, 0, s.z + s.rod[1] / 2) : R.ColliderDesc.cuboid(...s.box).setTranslation(...s.c); return this.world.createCollider(d.setMass(spec.mass / n).setFriction(spec.friction).setRestitution(spec.bounce), t.body); });
    t.k = AIR * spec.area / spec.mass; this.sort(t);
  }
  sort(t) { // 쥔 것끼리, 그리고 놓은 손가락과는 부딪히지 않는다
    const kind = t.spec.tool ? TOOL : LOOSE, g = t.mode === 'held' ? groups(HELD, t.spec.tool === false ? SOLID | LOOSE : SOLID | LOOSE | TOOL) : groups(kind, FREE | (t.ghost > 0 ? 0 : HAND)); for (const c of t.cols) c.setCollisionGroups(g);
  }
  remove(key) { const t = this.things.get(key); if (!t) return; this.world.removeRigidBody(t.body); this.things.delete(key); }

  // 손이 쥔다. 매 장면 aim으로 갈 자리를 알려 준다
  hold(key) { const t = this.things.get(key); this.wake(t, 'held'); t.body.setGravityScale(0, true); t.body.setLinearDamping(0); t.body.setAngularDamping(0); t.log.length = 0; }
  // wrist, wq: 손목. 놓을 때 손가락을 펴는 움직임이 던지는 힘으로 잘못 들어가지 않게 빠르기는 손목에서 잰다
  aim(key, p, q, wrist = null, wq = null) { const t = this.things.get(key); t.goal = { p: { x: p.x, y: p.y, z: p.z }, q: { x: q.x, y: q.y, z: q.z, w: q.w }, wrist: wrist && { x: wrist.x, y: wrist.y, z: wrist.z }, wq: wq && { x: wq.x, y: wq.y, z: wq.z, w: wq.w } }; }
  // 손을 떠난다. 손이 움직이던 빠르기와 돌던 빠르기를 그대로 갖고 간다
  free(key, { still = false } = {}) {
    const t = this.things.get(key), v = still ? null : swing(t.log, this.time), c = t.body.worldCom(), last = t.log.at(-1); if (v) { const r = { x: c.x - last.x, y: c.y - last.y, z: c.z - last.z }, { v: a, w } = v; a.x += w.y * r.z - w.z * r.y; a.y += w.z * r.x - w.x * r.z; a.z += w.x * r.y - w.y * r.x; } this.wake(t, 'free'); t.ghost = .3; this.sort(t); t.body.setGravityScale(1, true);
    t.body.setLinvel(v ? cap(v.v, 7) : { x: 0, y: 0, z: 0 }, true); t.body.setAngvel(v ? cap(v.w, 40) : { x: 0, y: 0, z: 0 }, true); t.log.length = 0;
  }
  // 입에 물었거나 날아 돌아오는 동안은 계산에서 뺀다
  rest(key) { const t = this.things.get(key); if (!t || t.mode === 'off') return; t.mode = 'off'; t.body.setEnabled(false); }
  // 붙박이로 둔다(재떨이 홈). 다른 것이 와서 부딪힐 수는 있다
  pin(key, p, q) { const t = this.things.get(key); this.wake(t, 'pin'); t.body.setBodyType(R.RigidBodyType.Fixed, true); this.place(key, p, q); }
  place(key, p, q) { const t = this.things.get(key); t.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); t.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); t.last = { x: 0, y: 0, z: 0 }; }
  wake(t, mode) { t.mode = mode; t.still = 0; t.goal = null; t.ghost = 0; t.body.setEnabled(true); if (t.body.bodyType() !== R.RigidBodyType.Dynamic) t.body.setBodyType(R.RigidBodyType.Dynamic, true); t.body.setLinvel({ x: 0, y: 0, z: 0 }, true); t.body.setAngvel({ x: 0, y: 0, z: 0 }, true); t.last = { x: 0, y: 0, z: 0 }; this.sort(t); }

  // 손가락 마디. caps가 null이면 그 손은 물건을 밀지 않는다
  finger(i, caps) {
    const L = (this.hands[i] ??= []); if (!caps) { for (const f of L) if (f.on) { f.on = false; f.body.setEnabled(false); } return; }
    caps.forEach((c, n) => {
      const dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, l = Math.hypot(dx, dy, dz) || 1e-6, p = { x: (c.ax + c.bx) / 2, y: (c.ay + c.by) / 2, z: (c.az + c.bz) / 2 }, uy = dy / l, k = Math.hypot(dz / l, dx / l, 1 + uy), q = k > 1e-4 ? { x: dz / l / k, y: 0, z: -dx / l / k, w: (1 + uy) / k } : { x: 1, y: 0, z: 0, w: 0 };
      let f = L[n]; if (!f) { const body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); f = L[n] = { body, on: true, half: l / 2, col: this.world.createCollider(R.ColliderDesc.capsule(l / 2, Math.min(c.ra, c.rb)).setFriction(.8).setRestitution(0).setCollisionGroups(groups(HAND, LOOSE | TOOL)), body) }; f.body.setTranslation(p, true); f.body.setRotation(q, true); }
      if (Math.abs(f.half - l / 2) > .002) { f.half = l / 2; f.col.setHalfHeight(l / 2); }
      if (!f.on) { f.on = true; f.body.setEnabled(true); f.body.setTranslation(p, true); f.body.setRotation(q, true); } else { f.body.setNextKinematicTranslation(p); f.body.setNextKinematicRotation(q); }
    });
  }

  /* ---------- 한 장면 ---------- */
  step(dt) {
    const steps = Math.min(12, Math.ceil(dt / TICK)), h = dt / steps; this.time += dt; this.world.timestep = h;
    for (const t of this.things.values()) if (t.mode === 'held' && t.goal) this.unstick(t, dt);
    for (let i = 0; i < steps; i++) {
      for (const t of this.things.values()) { if (t.mode === 'held' && t.goal) this.chase(t, dt - h * i); else if (t.mode === 'free' && !t.body.isSleeping()) this.resist(t, h); }
      this.world.step();
      if (!i) for (const L of this.hands) for (const f of L) if (f.on) { const p = f.body.nextTranslation(), q = f.body.nextRotation(); f.body.setNextKinematicTranslation(p); f.body.setNextKinematicRotation(q); }
    }
    for (const t of this.things.values()) {
      if (t.mode === 'held' || t.mode === 'free') t.touch = this.touching(t); if (t.mode === 'held' && t.goal) this.record(t); if (t.mode !== 'free') continue;
      if (t.ghost > 0 && (t.ghost -= dt) <= 0) this.sort(t);
      const v = t.body.linvel(), w = t.body.angvel(), calm = len(v) < .02 && len(w) < .6; t.still = calm && t.touch ? t.still + dt : 0;
      const kick = Math.hypot(v.x - t.last.x, v.y - t.last.y + (t.touch ? 0 : G * dt), v.z - t.last.z); t.hit -= dt; if (t.touch && kick > .25 && t.hit <= 0) { t.hit = .06; this.onhit?.(t.key, kick); } t.last = v;
    }
  }
  touching(t) { let hit = false; for (const c of t.cols) this.world.contactPairsWith(c, (o) => { if (!hit) this.world.contactPair(c, o, (m) => { if (m.numContacts() > 0) hit = true; }); }); return hit; }
  // 손은 위에 있는데 물건이 판 아래에 걸려 있으면 손으로 옮긴다
  unstick(t, dt) {
    const p = t.body.translation(), { p: P, q: Q } = t.goal; if (P.y < p.y + .01) { t.stuck = 0; return; } t.stuck = (t.stuck || 0) + dt; if (t.stuck < STUCK) return;
    for (const s of t.spec.parts) { const c = turn(Q, s.rod ? { x: 0, y: 0, z: s.z + s.rod[1] / 2 } : { x: s.c[0], y: s.c[1], z: s.c[2] }), shape = s.rod ? new R.Cylinder(s.rod[1] / 2, s.rod[0]) : new R.Cuboid(...s.box); if (this.world.intersectionWithShape({ x: P.x + c.x, y: P.y + c.y, z: P.z + c.z }, s.rod ? qMul(Q, ALONG_Z) : Q, shape, undefined, groups(LOOSE, SOLID))) return; }
    t.stuck = 0; t.body.setTranslation(P, true); t.body.setRotation(Q, true);
  }
  // 손이 가리키는 자리로 간다. 길이 막히면 막힌 곳에 멈춘다
  chase(t, left) {
    const b = t.body, p = b.translation(), q = b.rotation(), { p: P, q: Q } = t.goal; if (Math.hypot(P.x - p.x, P.y - p.y, P.z - p.z) > FAR) { b.setTranslation(P, true); b.setRotation(Q, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); return; }
    const c = b.localCom(), from = turn(q, c), to = turn(Q, c), e = qMul(Q, { x: -q.x, y: -q.y, z: -q.z, w: q.w }), s = e.w < 0 ? -1 : 1, n = Math.hypot(e.x, e.y, e.z), a = 2 * Math.atan2(n, e.w * s), k = n > 1e-7 ? a * s / n / left : 0;
    b.setLinvel(cap({ x: (P.x + to.x - p.x - from.x) / left, y: (P.y + to.y - p.y - from.y) / left, z: (P.z + to.z - p.z - from.z) / left }, t.touch ? PRESS : 15), true); b.setAngvel(cap({ x: e.x * k, y: e.y * k, z: e.z * k }, 60), true);
  }
  // 공기 저항(빠를수록 제곱으로 커진다)과 구름 저항
  resist(t, h) {
    const b = t.body, v = b.linvel(); b.setLinearDamping(t.k * len(v)); b.setAngularDamping(.4 + t.k * .6); if (!t.spec.round || !t.touch) return;
    const w = b.angvel(), l = len(w), cut = ROLL * G / t.spec.round * h; if (l < 1e-4) return; const k = Math.max(0, 1 - cut / l); b.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, false);
    const s = len(v), f = Math.max(0, 1 - ROLL * G * h / Math.max(s, 1e-6)); b.setLinvel({ x: v.x * f, y: v.y, z: v.z * f }, false);
  }
  record(t) { const { p, q, wrist, wq } = t.goal, c = turn(q, t.body.localCom()), at = wrist ?? { x: p.x + c.x, y: p.y + c.y, z: p.z + c.z }; t.log.push({ t: this.time, ...at, q: wq ?? q }); while (t.log.length > 2 && this.time - t.log[0].t > .16) t.log.shift(); }
}

// 놓기 직전 움직임. 손가락을 펴는 마지막 순간에는 손이 느려지므로 그 바로 앞을 본다
export function swing(log, now) {
  const near = log.filter((s) => now - s.t >= .015 && now - s.t <= .1), a = near[0], b = near.at(-1); if (!a || b.t - a.t < .01) return null;
  const dt = b.t - a.t, e = qMul(b.q, { x: -a.q.x, y: -a.q.y, z: -a.q.z, w: a.q.w }), s = e.w < 0 ? -1 : 1, n = Math.hypot(e.x, e.y, e.z), k = n > 1e-6 ? 2 * Math.atan2(n, e.w * s) * s / n / dt : 0;
  return { v: { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt, z: (b.z - a.z) / dt }, w: { x: e.x * k, y: e.y * k, z: e.z * k } };
}
