// 집기, 놓기, 빼기, 물건의 자세. 불과 연기는 smoking.js가 맡는다.
import * as THREE from '../vendor/three.js';
import { basis } from './pose.js';
import { TRAY, ASH } from './station.js';
import { Stick, Pack, HeatDevice, Lighter, Match, Cutter, Flame, HOLE } from './items.js';
import { PullOut, isFilterFlick, RollMeter } from './feel.js';
import { between } from './fingergrip.js';
import { isTwirl, isToss } from './tricks.js';
import { sfx, toggleMute } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, UP = V(0, 1, 0), DOWN = V(0, -1, 0), FRONT = V(0, 0, 1), O = V();
const a = V(), b = V(), c = V(), q = Q(), q2 = Q(), line = new THREE.Line3(), cp = V();
const LOST_LIPS = 1.5;   // 입가에서 손 인식이 끊긴 채 이만큼 지나면 입에 문 것으로 본다
const TUCK = .036;       // 엄지를 뗄 때 검지와 중지가 이보다 붙어 있으면 그 사이에 끼운다
const DWELL = .08;       // 두 손가락 사이에 이만큼 머물면 끼운다
const TWIRL = .42;       // 한 바퀴 도는 시간

export function createInteraction(ctx) {
  const { scene, station, shelf, hands, head, say } = ctx;
  const tools = ctx.tools = {}, self = { propMode: false, dragging: null, hover: null };
  ctx.items = [];

  function addTool(name, item, x, y, z, dir) {
    item.home = { pos: V(x, y, z), quat: basis(Q(), dir) }; item.group.position.copy(item.home.pos); item.group.quaternion.copy(item.home.quat);
    station.add(item.group); ctx.items.push(item); tools[name] = item;
  }
  addTool('cutter', new Cutter(), -.1, .0035, .1, V(0, 0, 1));
  addTool('lighter', new Lighter(), .185, .0285, .1, V(.15, 0, 1));
  addTool('device', new HeatDevice(), -.02, .0085, -.12, V(1, 0, 0));

  /* ---------- 집기 / 놓기 ---------- */
  function grab(item, hand, grip = 'pinch') {
    if (item.hand && item.hand !== hand) item.hand.item = null;
    for (const s of [...station.notches, ...station.slots]) if (s.item === item) s.item = null;
    if (item.state === 'inserted') { tools.device.unload(); item.noInsert = 1.2; sfx.insert(); }
    if (self.propMode && item instanceof Stick) grip = 'scissor'; if (grip === 'scissor') hand.hook(hand.depth);
    item.hand = hand; hand.item = item; hand.grip = grip; item.state = 'held'; item.vel.set(0, 0, 0); item.spin = 0;
    scene.attach(item.group); item.blend = 0; item.fromP = item.group.position.clone(); item.fromQ = item.group.quaternion.clone();
    if (item.rigid) { // 쥔 그 자리에서 손목을 따라간다. 멀리서 집었으면 손가락 사이로 당겨 온다
      q.copy(hand.quat).invert(); item.relQ.copy(q).multiply(item.group.quaternion);
      a.copy(hand.pinchPos); if (item instanceof Pack) { item.group.worldToLocal(b.copy(a)); const s = item.size; b.set(clamp(b.x, -s.w / 2, s.w / 2), clamp(b.y, .01, s.h * .8), clamp(b.z, -s.d / 2, s.d / 2)); } else b.copy(item.grip);
      b.applyQuaternion(item.group.quaternion); item.relP = a.sub(b).sub(hand.wrist).applyQuaternion(q).clone();
    }
    sfx.pick(); hand.buzz(.35, 25); if (item.type === 'smoke') ctx.focus = item;
  }

  function release(hand) {
    const it = hand.item; if (!it) return; hand.item = null; it.hand = null;
    if (it.state === 'pull') { it.pack.setLeft(it.pack.left + 1); sfx.pull(); return remove(it); }
    if (it === tools.lighter && it.mech.state !== 'closed') sfx.lidClose();
    if (it instanceof Pack) return placePack(it);
    if (it.type === 'smoke' && !it.noLips && it.mouthD < .1) { it.state = 'lips'; ctx.lipsT = 0; hand.wasHolding = { it, grip: hand.grip }; sfx.tap(); return; }
    if (it instanceof Stick && isToss({ vel: hand.vel, pos: it.group.position, mouth: head.mouth })) return toss(it, hand.vel);
    drop(it, hand.vel);
  }

  function overAsh(it) { station.worldToLocal(it.world(it.tip, a)); station.worldToLocal(it.world(it.grip, b)); a.lerp(b, .5); return Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z) < .095 && a.y > -.02 && a.y < .16; }
  function reblend(it) { it.blend = 0; it.fromP = it.group.position.clone(); it.fromQ = it.group.quaternion.clone(); }
  // 놓기 전에 같은 손 안에서 옮겨 쥐는지 본다: 엄지를 떼면 검지와 중지 사이로, 엄지와 검지로 집으면 다시 집게로
  function regrip(h) {
    const it = h.item; if (!(it instanceof Stick) || !h.isHand || it.state !== 'held' || self.propMode) return false;
    if (h.grip === 'scissor') { if (!h.pinch) return false; h.grip = 'pinch'; }
    else { if (h.gap > TUCK || h.speed > .8 || it.mouthD < .1 || overAsh(it)) return false; h.hook(); }
    reblend(it); sfx.slip(); return true;
  }
  // 빈손의 검지와 중지 사이로 담배가 들어오면 끼운다 (다른 손, 입, 재떨이에서)
  function slipIn(h, dt) {
    let best = null; if (h.isHand && h.speed < .8) for (const s of ctx.items) if (s instanceof Stick && !['trash', 'pull', 'toss', 'inserted'].includes(s.state) && s.group.visible) { const r = between(h.index, h.middle, s.world(s.mouth, line.start), s.world(s.tip, line.end)); if (r && r.gap < TUCK && (!best || r.gap < best.r.gap)) best = { s, r }; }
    h.slipT = best && best.s === h.slip ? h.slipT + dt : 0; h.slip = best?.s ?? null; if (!best || h.slipT < DWELL) return false;
    h.slip = null; h.hook(best.r.depth); grab(best.s, h, 'scissor'); return true;
  }

  function flyHome(it) { it.state = 'fly'; it.blend = 0; station.attach(it.group); it.fromP = it.group.position.clone(); it.fromQ = it.group.quaternion.clone(); }
  function placePack(pack) {
    const back = () => { sfx.drop(); remove(pack); refreshDevice(); }, pos = pack.group.position;
    if (shelf.near(a.copy(pos).setY(pos.y + pack.size.h / 2))) return back();
    station.worldToLocal(a.copy(pos)); const free = station.slots.filter((s) => !s.item).sort((s, t) => Math.abs(s.pos.x - a.x) - Math.abs(t.pos.x - a.x))[0];
    if (!free) { say('트레이에는 갑을 네 개까지 놓을 수 있어요. 하나를 진열장에 돌려놓으세요.'); return back(); }
    free.item = pack; pack.home = { pos: free.pos, quat: Q() }; flyHome(pack); refreshDevice(pack);
  }
  // 가열식 갑이 트레이에 있으면 그 제품용 기기를 꺼내 둔다
  function refreshDevice(latest) {
    const d = tools.device; if (d.hand || d.stick) return;
    const pack = latest?.product.device ? latest : station.slots.map((s) => s.item).find((p) => p?.product.device); d.group.visible = !!pack; d.name = pack?.product.device ?? null; station.showDevice(d.name);
  }

  function drop(it, vel) {
    if (it.unique) return flyHome(it);
    if (it instanceof Stick) { // 재떨이 근처에 놓으면 걸치거나 버린다
      if (overAsh(it)) { if (it.spent) return trash(it); const n = station.notches.find((s) => !s.item); if (n) return restOn(it, n); }
    }
    it.state = 'fall'; it.vel.copy(vel).multiplyScalar(.8).clampLength(0, 3);
  }
  function restOn(it, n) {
    station.attach(it.group); it.state = 'rest'; it.rest = 0; n.item = it; a.set(Math.sin(n.a), .13, Math.cos(n.a)).normalize(); // 바깥쪽 = 입에 무는 쪽
    b.copy(ASH.pos).add(c.set(Math.sin(n.a) * ASH.rim, ASH.top + it.r, Math.cos(n.a) * ASH.rim)); it.group.position.copy(b).addScaledVector(a, it.tip.z - .022); it.group.quaternion.copy(basis(q, c.copy(a).negate())); sfx.tap();
  }
  function trash(it) {
    station.attach(it.group); it.state = 'trash'; const ang = Math.random() * 6.28, r = Math.random() * .012; a.set(Math.cos(ang), .22, Math.sin(ang)).normalize();
    it.group.quaternion.copy(basis(q, a)); it.group.position.copy(ASH.pos).add(b.set(Math.cos(ang + 1.6) * r, .014 + Math.random() * .006, Math.sin(ang + 1.6) * r)).addScaledVector(a, -Math.min(.03, it.tip.z / 2)); sfx.drop();
    const t = ctx.items.filter((i) => i.state === 'trash'); if (t.length > 12) remove(t[0]);
  }
  function toss(it, vel) { // 궤적이 입에 가장 가까운 때에 맞춰 문다
    const p0 = it.group.position.clone(), v = vel.clone(); let best = 9, end = .3;
    for (let t = .08; t < 1; t += .02) { const d = Math.hypot(p0.x + v.x * t - head.mouth.x, p0.y + v.y * t - 4.9 * t * t - head.mouth.y, p0.z + v.z * t - head.mouth.z); if (d < best) { best = d; end = t; } }
    it.state = 'toss'; it.toss = { p0, v, end, t: 0, q0: it.group.quaternion.clone() }; sfx.flick();
  }

  function remove(it) {
    it.group.removeFromParent(); it.dispose?.(); ctx.items = ctx.items.filter((i) => i !== it); if (it.hand) it.hand.item = null; if (ctx.focus === it) ctx.focus = null;
    for (const s of [...station.notches, ...station.slots]) if (s.item === it) s.item = null; if (it.flame) { it.flame.removeFromParent(); it.flame.material.dispose(); it.flame.glow.material.dispose(); }
  }
  function reset() {
    if (tools.device.stick) { const s = tools.device.unload(); s.state = 'rest'; }
    for (const it of [...ctx.items]) if (!it.unique) remove(it);
    for (const it of ctx.items) { if (it.hand) it.hand.item = null; it.hand = null; if (it.state !== 'rest') flyHome(it); }
    ctx.clearAsh?.(); station.setAsh(0); refreshDevice();
  }

  /* ---------- 대상 찾기 ---------- */
  const boxDist = (p, z) => Math.hypot(Math.max(0, Math.abs(p.x - z.c.x) - z.h.x), Math.max(0, Math.abs(p.y - z.c.y) - z.h.y), Math.max(0, Math.abs(p.z - z.c.z) - z.h.z));
  function itemDist(it, p) {
    if (it instanceof Pack) return it.distances(p).body;
    if (it === tools.cutter) return Math.max(0, p.distanceTo(it.group.getWorldPosition(cp)) - .03);
    if (it === tools.lighter) return Math.max(0, p.distanceTo(it.group.getWorldPosition(cp)) - .022);
    if (it.state === 'inserted') { it.world(O, line.start); it.world(a.set(0, 0, HOLE - .006), line.end); } else if (it.isDevice) { it.world(a.set(0, 0, HOLE + .012), line.start); it.world(it.tip, line.end); } else { it.world(it.mouth || O, line.start); it.world(it.tip || it.wick, line.end); }
    line.closestPointToPoint(p, true, cp); return cp.distanceTo(p);
  }
  function findTarget(p, hand) {
    let best = null, bd = .05; const take = (d, t) => { if (d < bd) { bd = d; best = t; } };
    for (const it of ctx.items) {
      if (it.hand === hand || ['trash', 'pull', 'toss'].includes(it.state) || !it.group.visible) continue;
      if (it instanceof Pack) { const d = it.distances(p); if (it.left > 0 && it.open && d.top < .024) { take(d.top - .012, { pull: it }); continue; } if (d.body < .03) take(d.body, { item: it }); continue; }
      take(itemDist(it, p) - (it.state === 'rest' ? 0 : .012), { item: it });
    }
    station.worldToLocal(a.copy(p)); { const x = boxDist(a, station.matchbox); if (x < .03) take(x, { match: true }); }
    take(Math.max(0, Math.hypot(Math.max(0, Math.abs(a.x - station.handleLocal.x) - .075), a.y - station.handleLocal.y, a.z - station.handleLocal.z) - .008), { handle: true });
    const cell = shelf.target(p); if (cell) take(cell.d, { shelf: cell }); return best;
  }

  function newStick(product, art) { const it = new Stick(product, art); ctx.items.push(it); return it; }
  function startPull(pack, hand) {
    const it = newStick(pack.product, pack.art?.stick); pack.setLeft(pack.left - 1); const spot = pack.spots[pack.left];
    pack.group.add(it.group); basis(it.group.quaternion, DOWN, FRONT); it.group.position.copy(spot);
    it.state = 'pull'; it.pack = pack; it.pull = new PullOut(); it.spot = spot; it.hand = hand; hand.item = it; hand.grip = 'pinch'; it.start = pack.group.worldToLocal(hand.pinchPos.clone()); sfx.pull(); hand.buzz(.2, 20); ctx.focus = it;
  }
  function tryGrab(hand) {
    const t = findTarget(hand.pinchPos, hand); if (!t) return;
    if (t.handle) { self.dragging = { hand }; hand.buzz(.5, 40); sfx.pick(); return; }
    if (t.pull) return startPull(t.pull, hand);
    if (t.item) return grab(t.item, hand);
    if (t.shelf) { const p = new Pack(t.shelf.product); ctx.items.push(p); shelf.updateMatrixWorld(); shelf.add(p.group); const s = shelf.cell(t.shelf.i); p.group.position.set(s.x, s.y, s.z - p.size.d / 2); p.group.updateMatrixWorld(true); return grab(p, hand); }
    const loose = ctx.items.filter((i) => !i.unique && i.type === 'match'); if (loose.length > 5) remove(loose[0]);
    const m = new Match(); m.flame = new Flame(.72); scene.add(m.group, m.flame); m.group.position.copy(hand.pinchPos); basis(m.group.quaternion, hand.stickDir(a, true)); m.group.updateMatrixWorld(); ctx.items.push(m); grab(m, hand); say('성냥 머리를 성냥갑 옆면에 빠르게 그으세요.');
  }

  /* ---------- 매 프레임 ---------- */
  function holding(h) {
    const it = h.item; if (self.propMode && it instanceof Stick && it.state === 'held') return true;
    if (h.grip === 'scissor') return h.scissor; return h.pinch || (it.rigid && h.fist); // 엄지를 들어 라이터를 켤 때 놓치지 않게
  }
  function matchSides() {
    for (const h of hands) if (h.joined) { h.joined = false; const side = h.src?.handedness, other = hands.find((g) => g !== h); if (side && h.side !== side && other.side === side) h.takeOver(other); h.side = side; }
  }
  function updateHands(dt) {
    matchSides();
    for (const h of hands) {
      h.update(dt); const it = h.item;
      if (!h.tracked) {
        if (it && it.state === 'held' && it.mouthD < .12 && it.type === 'smoke') { // 입가에서 인식이 끊기면 머리를 따라간다
          h.anchor ??= { p: it.group.position.clone().sub(head.pos).applyQuaternion(q.copy(head.quat).invert()), q: q.clone().multiply(it.group.quaternion) };
          it.group.position.copy(h.anchor.p).applyQuaternion(head.quat).add(head.pos); it.group.quaternion.copy(head.quat).multiply(h.anchor.q);
        }
        if (it && h.lost > LOST_LIPS && !(self.propMode && it instanceof Stick)) { h.vel.set(0, 0, 0); release(h); }
        if (self.dragging?.hand === h && h.lost > .4) endDrag(); continue;
      }
      h.anchor = null;
      if (self.dragging?.hand === h) { if (h.pinchEnd || !h.pinch) endDrag(); continue; }
      if (it) { if (!holding(h) && !regrip(h)) release(h); }
      else if (h.wasHolding) { // 놓친 것으로 처리했지만 손이 아직 쥐고 있으면 다시 잡는다
        const { it: w, grip } = h.wasHolding, grips = grip === 'scissor' ? h.scissor : h.pinch; if (w.state !== 'lips' || !grips) h.wasHolding = null; else if (itemDist(w, grip === 'scissor' ? h.scissorPos : h.pinchPos) < .08) { h.wasHolding = null; grab(w, h, grip); }
      } else if (h.pinchStart) tryGrab(h);
      else if (slipIn(h, dt)) continue;
      else if (h.scissorStart) { let best = null, bd = .035; for (const s of ctx.items) if (s instanceof Stick && !['trash', 'pull', 'toss'].includes(s.state)) { const x = itemDist(s, h.scissorPos); if (x < bd) { bd = x; best = s; } } if (best) { h.depth = .5; grab(best, h, 'scissor'); } }
      if (h.stickY) setY(station.position.y - h.stickY * dt * .35);
    }
    // 손이 다가가면 뚜껑이 열리고 진열장이 정보를 보여 준다
    for (const p of ctx.items) if (p instanceof Pack) { let near = p.state === 'rest'; for (const h of hands) if (h.tracked && h !== p.hand && !h.item && p.topWorld(a).distanceTo(h.pinchPos) < .09) near = true; if (near !== p.open) { p.open = near; sfx.flip(); } p.tick(dt); }
    let hov = null; for (const h of hands) if (h.tracked && !h.item) { const t = shelf.target(h.pinchPos); if (t) hov = t.product; } shelf.setHover(hov);
  }

  function setY(y) { station.position.y = clamp(y, .3, 1.4); }
  function drag() {
    let hot = 0; for (const h of hands) if (h.tracked && !h.item) { station.localToWorld(a.copy(station.handleLocal)); if (a.distanceTo(h.pinchPos) < .1) hot = .25; }
    const h = self.dragging?.hand;
    if (h) {
      hot = .8; if (h.tracked) {
        a.subVectors(head.pos, h.pos).setY(0); if (a.lengthSq() > .01) { let dy = Math.atan2(a.x, a.z) - station.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); station.rotation.y += dy * .15; }
        b.copy(station.handleLocal).applyAxisAngle(UP, station.rotation.y); a.copy(h.pos).sub(b); station.position.x += (a.x - station.position.x) * .5; station.position.z += (a.z - station.position.z) * .5; setY(station.position.y + (a.y - station.position.y) * .5);
      }
    }
    station.handleM.emissiveIntensity += (hot - station.handleM.emissiveIntensity) * .2;
  }
  function endDrag() { self.dragging = null; sfx.drop(); const y = ctx.planeUnder?.(station.position); if (y != null) { station.position.y = y + .014; say('실제 탁자 높이에 맞췄어요.'); } }

  function poseRigid(it) { const h = it.hand; q.multiplyQuaternions(h.quat, it.relQ); b.copy(it.relP).applyQuaternion(h.quat).add(h.wrist); }
  function poseStick(it) {
    const h = it.hand; basis(q, h.stickDir(a, it.type === 'match')); const gz = it instanceof Stick ? Math.min(it.grip.z, it.burnZ - .012) : it.grip.z; c.set(it.grip.x, it.grip.y, gz);
    if (it.type === 'smoke') { // 입에 가까워질수록 무는 끝이 입을 향하도록 돕는다
      const w = 1 - smooth(h.pos.distanceTo(head.mouth), gz + .06, gz + .2);
      if (w > 0) { a.subVectors(h.pos, head.mouth).addScaledVector(head.fwd, .05); basis(q2, a, b.set(0, 1, 0).applyQuaternion(head.quat)); q.slerp(q2, w); }
      if (it.spin > 0) q.premultiply(q2.setFromAxisAngle(h.fwd, (1 - it.spin) * Math.PI * 2));
      b.copy(c).sub(it.mouth).applyQuaternion(q).negate().add(h.pos); it.mouthD = b.distanceTo(head.mouth); b.copy(c).applyQuaternion(q).negate().add(h.pos);
      if (it.mouthD < .08) b.addScaledVector(a.copy(it.mouth).applyQuaternion(q).add(b).sub(head.mouth), -(1 - smooth(it.mouthD, .035, .08)));
    } else b.copy(c).applyQuaternion(q).negate().add(h.pos);
  }
  function poseHeld(it, dt) {
    if (!it.hand.tracked) return; if (it.rigid) poseRigid(it); else poseStick(it); it.blend = Math.min(1, it.blend + dt * 7);
    if (it.blend < 1) { it.group.position.lerpVectors(it.fromP, b, it.blend); it.group.quaternion.slerpQuaternions(it.fromQ, q, it.blend); } else { it.group.position.copy(b); it.group.quaternion.slerp(q, it.spin > 0 || it.rigid ? 1 : 1 - Math.exp(-dt * 40)); }
  }
  // 손가락 돌리기, 필터 튕기기, 라이터, 기기에 꽂기
  function handTricks(it, dt) {
    const h = it.hand; if (!h.tracked) return;
    if (it === tools.lighter) {
      const before = it.mech.state; a.set(0, 1, 0).applyQuaternion(it.relQ); it.mech.update(dt, { held: true, controller: !h.isHand, thumbH: h.thumbLocal.dot(a), wristSpeed: h.wristSpeed });
      const now = it.mech.state; if (now !== before) { if (before === 'closed') sfx.lidOpen(); if (now === 'lit') sfx.spark(); h.buzz(.6, 30); } return;
    }
    if (!(it instanceof Stick)) return;
    const twist = (h.rollMeter ??= new RollMeter()).push(h.rollStep, dt);
    if (it.spin > 0) it.spin = Math.max(0, it.spin - dt / TWIRL); else if (it.mouthD > .15 && isTwirl({ grip: h.grip, ...twist })) { it.spin = 1; h.rollMeter = null; sfx.flick(); }
    it.flickT = Math.max(0, (it.flickT || 0) - dt);
    if (h.isHand && !it.flickT && it.mouthD > .1) { it.world(it.mouth, line.start); it.world(a.set(0, 0, Math.min(.012, it.grip.z)), line.end); line.closestPointToPoint(h.thumb, true, cp); if (isFilterFlick({ grip: h.grip, dist: cp.distanceTo(h.thumb), speed: h.thumbSpeed })) { it.flickT = .3; it.flicked = true; sfx.flick(); } }
    it.noInsert = Math.max(0, (it.noInsert || 0) - dt); const d = tools.device;
    if (it.heated && !it.used && !it.noInsert && d.group.visible && !d.stick) { it.world(it.tip, a); d.world(b.set(0, 0, HOLE), c); if (a.distanceTo(c) < .02) { h.item = null; it.hand = null; d.load(it); d.hand?.buzz(.6, 60); h.buzz(.6, 60); sfx.insert(); say('예열을 시작해요. 20초쯤 기다리면 알려 드려요.'); } }
  }

  function moveItems(dt) {
    for (const it of [...ctx.items]) {
      it.age += dt;
      if (it.state === 'held') { poseHeld(it, dt); it.group.updateMatrixWorld(); handTricks(it, dt); }
      else if (it.state === 'pull') {
        const h = it.hand; if (h.tracked) { it.pack.group.worldToLocal(a.copy(h.pinchPos)).sub(it.start); const { offset, free } = it.pull.update(a.y + Math.hypot(a.x, a.z) * .4); it.group.position.copy(it.spot).y += offset; if (free) { it.state = 'held'; it.vel.set(0, 0, 0); scene.attach(it.group); it.blend = 0; it.fromP = it.group.position.clone(); it.fromQ = it.group.quaternion.clone(); if (self.propMode) h.grip = 'scissor'; sfx.slip(); h.buzz(.5, 30); shelf.folded = true; if (h.isHand && !self.propMode) say('검지와 중지를 붙인 채 엄지를 떼면 그 사이에 끼워져요.', 5); } }
      } else if (it.state === 'lips') { a.copy(head.fwd).add(b.set(0, -.22, 0).applyQuaternion(head.quat)); basis(q, a, b.set(0, 1, 0).applyQuaternion(head.quat)); it.group.quaternion.copy(q); it.group.position.copy(head.mouth).sub(b.copy(it.mouth).applyQuaternion(q)); it.mouthD = 0; }
      else if (it.state === 'toss') {
        const s = it.toss; s.t += dt; const k = Math.min(1, s.t / s.end); a.copy(s.p0).addScaledVector(s.v, s.t); a.y -= 4.9 * s.t * s.t; it.group.position.copy(a).lerp(head.mouth, k * k);
        basis(q, b.copy(head.fwd)); it.group.quaternion.slerpQuaternions(s.q0, q, k).multiply(q2.setFromAxisAngle(b.set(1, 0, 0), (1 - k) * (1 - k) * -6.28)); if (k >= 1) { it.state = 'lips'; ctx.lipsT = 0; sfx.tap(); }
      } else if (it.state === 'fly') { it.blend = Math.min(1, it.blend + dt * 3.2); const e = smooth(it.blend, 0, 1); it.group.position.lerpVectors(it.fromP, it.home.pos, e); it.group.position.y += Math.sin(e * Math.PI) * .04; it.group.quaternion.slerpQuaternions(it.fromQ, it.home.quat, e); if (it.blend >= 1) { it.state = 'rest'; sfx.tap(); if (it.isDevice) refreshDevice(); } }
      else if (it.state === 'fall') fall(it, dt);
      else if (it.state === 'rest' && !it.unique && !(it instanceof Pack)) { it.rest += dt; if ((it.floor && it.rest > 8) || (it.type === 'match' && it.rest > 5)) { remove(it); continue; } }
      if (!['held', 'lips'].includes(it.state)) it.mouthD = 9; if (it === tools.lighter && it.state !== 'held') it.mech.update(dt, { held: false });
      it.group.updateWorldMatrix(true, true); const end = it.tip || it.wick;
      if (end) { it.world(end, a); it.tipVel ??= V(); it.tipVel.subVectors(a, it.lastTip).divideScalar(Math.max(dt, .004)); it.tipSpeed += (it.tipVel.length() - it.tipSpeed) * .5; it.lastTip.copy(a); }
    }
  }
  function fall(it, dt) {
    it.vel.y -= 9.8 * dt; it.group.position.addScaledVector(it.vel, dt); station.worldToLocal(a.copy(it.group.position)); const over = Math.abs(a.x) < TRAY.w / 2 && Math.abs(a.z) < TRAY.d / 2, y = over && a.y > -.12 ? station.position.y : 0;
    if (it.group.position.y > y + it.lying || it.vel.y >= 0) return;
    it.group.position.y = y + it.lying; a.set(0, 0, 1).applyQuaternion(it.group.quaternion).setY(0); if (a.lengthSq() < .01) a.set(1, 0, 0); basis(it.group.quaternion, a); it.state = 'rest'; it.rest = 0; it.floor = y === 0; sfx.drop(); if (y !== 0) station.attach(it.group); if (it.type === 'match') it.on = false;
  }

  function buttons() {
    const free = hands.filter((h) => h.tracked && (!h.item || self.propMode) && self.dragging?.hand !== h);
    for (const btn of station.buttons) {
      if (!btn.mesh.visible) continue; let on = false; for (const h of free) { station.worldToLocal(a.copy(h.poke)); if (Math.abs(a.x - btn.c.x) < btn.hx && Math.abs(a.z - btn.c.z) < .021 && a.y < .022 && a.y > -.03) on = true; }
      btn.mesh.position.y = on ? .003 : .008; if (on && !btn.down) { sfx.ui(); press(btn.id); } btn.down = on;
    }
    let card = false; for (const h of free) { station.card.worldToLocal(a.copy(h.poke)); if (Math.abs(a.x) < .083 && Math.abs(a.y) < .048 && a.z < .012 && a.z > -.03) card = true; } if (card && !station.cardDown) { sfx.ui(); station.nextTrick(); } station.cardDown = card;
    if (!shelf.folded) for (const btn of shelf.buttons) { let on = false; for (const h of free) { if (h.pinch) continue; shelf.worldToLocal(a.copy(h.poke)); if (Math.abs(a.x - btn.c.x) < btn.hx && Math.abs(a.y - btn.c.y) < btn.hy && a.z < .012 && a.z > -.03) on = true; } if (on && !btn.down) { sfx.ui(); shelf.press(btn.id); } btn.down = on; }
  }
  function press(id) {
    if (id === 'reset') { reset(); say('트레이를 정리했어요.'); } else if (id === 'mute') say(toggleMute() ? '소리를 껐어요.' : '소리를 켰어요.');
    else if (id === 'shelf') shelf.folded = !shelf.folded; else if (id === 'putdown') putDown();
    else { setProp(!self.propMode); say(self.propMode ? '소품 모드를 켰어요. 소품에는 불을 붙이지 마세요.' : '소품 모드를 껐어요.'); }
  }
  function setProp(on) { self.propMode = on; station.buttons.find((x) => x.id === 'putdown').mesh.visible = on; }
  function putDown() { for (const h of hands) if (h.item instanceof Stick && h.item.state === 'held') { const it = h.item; h.item = null; it.hand = null; drop(it, V()); } }

  return Object.assign(self, { grab, release, placePack, drop, trash, remove, reset, setProp, putDown, newStick, boxDist, planeY: setY, update(dt, active) { if (active) { updateHands(dt); drag(); } moveItems(dt); buttons(); } });
}
