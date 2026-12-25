// 집기, 놓기, 빼기, 물건의 자세. 불과 연기는 smoking.js가 맡는다.
import * as THREE from '../vendor/three.js';
import { basis } from './pose.js';
import { TRAY, ASH } from './station.js';
import { Stick, Pack, HeatDevice, Lighter, Match, Cutter, Flame, HOLE } from './items.js';
import { PullOut, isFilterFlick, RollMeter } from './feel.js';
import { between } from './fingergrip.js';
import { isTuck } from './letgo.js';
import { isTwirl, isToss } from './tricks.js';
import { sfx, toggleMute } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, UP = V(0, 1, 0), DOWN = V(0, -1, 0), FRONT = V(0, 0, 1), O = V();
const a = V(), b = V(), c = V(), q = Q(), q2 = Q(), line = new THREE.Line3(), cp = V();
const LOST_LIPS = 1.5;   // 입가에서 손 인식이 끊긴 채 이만큼 지나면 입에 문 것으로 본다
const TUCK = .036;       // 검지와 중지가 이보다 붙어 있어야 그 사이에 끼운다
const BESIDE = .022;     // 엄지를 뗄 때 담배가 중지에서 이만큼 안에 있어야 옮겨 끼운다
const REACH = .072;      // 엄지와 검지가 이보다 가까우면 집으려는 손이다. 물건을 밀어내지 않는다
const GONE = .7;         // 방금 놓은 것은 이만큼(초) 저절로 다시 끼워지지 않는다
const LOW = .12, LEFT = .7, AFAR = 1; // 트레이보다 이만큼 낮은 곳에 이만큼(초) 있거나 이만큼 멀어지면 책상으로 돌아온다
const DWELL = .08;       // 두 손가락 사이에 이만큼 머물면 끼운다
const TWIRL = .42;       // 한 바퀴 도는 시간

export function createInteraction(ctx) {
  const { scene, station, shelf, hands, head, say, physics: phys } = ctx;
  const tools = ctx.tools = {}, self = { propMode: false, moved: false, dragging: null, hover: null };
  ctx.items = [];

  function addTool(name, item, x, y, z, dir) {
    item.home = item.ownHome = { pos: V(x, y, z), quat: basis(Q(), dir) }; item.group.position.copy(item.home.pos); item.group.quaternion.copy(item.home.quat);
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
    item.hand = hand; hand.item = item; hand.grip = grip; item.state = 'held'; item.pinned = false; item.hop = null; item.vel.set(0, 0, 0); item.spin = 0;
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
    drop(it);
  }

  function overAsh(it) { station.worldToLocal(it.world(it.tip, a)); station.worldToLocal(it.world(it.grip, b)); a.lerp(b, .5); return Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z) < .095 && a.y > -.02 && a.y < .16; }
  function reblend(it) { it.blend = 0; it.fromP = it.group.position.clone(); it.fromQ = it.group.quaternion.clone(); }
  // 놓기 전에 같은 손 안에서 옮겨 쥐는지 본다: 엄지만 천천히 떼면 검지와 중지 사이로, 엄지와 검지로 집으면 다시 집게로
  function regrip(h) {
    const it = h.item; if (!(it instanceof Stick) || !h.isHand || it.state !== 'held' || self.propMode) return false;
    if (h.grip === 'scissor') { if (!h.pinch) return false; h.grip = 'pinch'; h.noTuck = 1; }
    else {
      if (h.noTuck > 0 || h.speed > .5 || it.mouthD < .1 || overAsh(it)) return false; it.world(it.mouth, line.start); it.world(it.tip, line.end);
      const beside = Math.min(...h.middle.slice(0, 2).map((p) => { line.closestPointToPoint(p, true, cp); return cp.distanceTo(p); })) < BESIDE, across = between(h.index, h.middle, line.start, line.end); if (!isTuck({ ...h.opening, beside })) return false; h.hook(across?.depth);
    }
    reblend(it); sfx.slip(); return true;
  }
  // 빈손의 검지와 중지 사이로 담배가 들어오면 끼운다 (다른 손, 입, 재떨이에서)
  function slipIn(h, dt) {
    let best = null; if (h.isHand && h.speed < .8) for (const s of ctx.items) if (s !== h.gone && s instanceof Stick && !['trash', 'pull', 'toss', 'inserted'].includes(s.state) && s.group.visible) { const r = between(h.index, h.middle, s.world(s.mouth, line.start), s.world(s.tip, line.end)); if (r && r.gap < TUCK && (!best || r.gap < best.r.gap)) best = { s, r }; }
    h.slipT = best && best.s === h.slip ? h.slipT + dt : 0; h.slip = best?.s ?? null; if (!best || h.slipT < DWELL) return false;
    h.slip = null; h.hook(best.r.depth); grab(best.s, h, 'scissor'); return true;
  }

  function flyHome(it) { it.state = 'fly'; it.pinned = false; it.blend = 0; station.attach(it.group); it.fromP = it.group.position.clone(); it.fromQ = it.group.quaternion.clone(); it.flyT = .28 + it.fromP.distanceTo(it.home.pos) * .45; it.arc = Math.max(.04, it.home.pos.y - it.fromP.y + .12); }
  // 갑을 놓는다. 진열장에 대면 돌려놓고, 깔개 위면 자리에 세우고, 다른 곳이면 그대로 떨어진다
  function placePack(pack) {
    const pos = pack.group.getWorldPosition(a); if (shelf.near(b.copy(pos).setY(pos.y + pack.size.h / 2))) { sfx.drop(); remove(pack); return refreshDevice(); }
    station.worldToLocal(a); const free = station.slots.filter((s) => !s.item).sort((s, t) => Math.abs(s.pos.x - a.x) - Math.abs(t.pos.x - a.x))[0];
    if (!free || a.x < -.47 || a.x > -.12 || Math.abs(a.z + .12) > .09 || a.y < -.03 || a.y > .14) return drop(pack);
    free.item = pack; pack.home = { pos: free.pos, quat: Q() }; flyHome(pack); refreshDevice(pack);
  }
  // 가열식 갑이 트레이에 있으면 그 제품용 기기를 꺼내 둔다
  function refreshDevice(latest) {
    const d = tools.device; if (d.hand || d.stick) return;
    const pack = latest?.product.device ? latest : packs().find((p) => p.product.device); d.group.visible = !!pack; d.name = pack?.product.device ?? null; station.showDevice(d.name);
  }

  const packs = () => ctx.items.filter((i) => i instanceof Pack && !i.hand && ['rest', 'fall', 'fly'].includes(i.state));
  // 손을 떠난 물건은 물리(physics.js)가 맡는다. still: 던지지 않고 그 자리에서 놓는다
  function drop(it, still = false) {
    if (it instanceof Stick && overAsh(it)) { if (it.spent) return trash(it); const n = station.notches.find((s) => !s.item); if (n) return restOn(it, n); } // 재떨이 위에 놓으면 걸치거나 버린다
    it.state = 'fall'; it.still = still; it.low = 0; scene.attach(it.group); if (it instanceof Pack) refreshDevice(it);
  }
  function restOn(it, n) {
    station.attach(it.group); it.state = 'rest'; it.pinned = true; it.rest = 0; n.item = it; a.set(Math.sin(n.a), .13, Math.cos(n.a)).normalize(); // 바깥쪽 = 입에 무는 쪽
    b.copy(ASH.pos).add(c.set(Math.sin(n.a) * ASH.rim, ASH.top + it.r, Math.cos(n.a) * ASH.rim)); it.group.position.copy(b).addScaledVector(a, it.tip.z - .022); it.group.quaternion.copy(basis(q, c.copy(a).negate())); sfx.tap();
  }
  // 재떨이 한가운데 위로 옮겨 떨어뜨린다. 꽁초는 거기서 서로 부딪히며 쌓인다
  function trash(it) {
    it.state = 'trash'; it.pinned = false; station.attach(it.group); const ang = Math.random() * 6.28, L = (it.tip ?? it.wick).z; a.set(Math.cos(ang), -.35, Math.sin(ang)).normalize();
    it.home = { pos: ASH.pos.clone().add(b.set(0, .034, 0)).addScaledVector(a, -L / 2), quat: basis(Q(), a) }; it.hop = { t: 0, p: it.group.position.clone(), q: it.group.quaternion.clone(), sec: .16 + it.group.position.distanceTo(it.home.pos) * .5 };
    const t = ctx.items.filter((i) => i.state === 'trash'); if (t.length > 12) remove(t[0]);
  }
  // 바닥에 떨어졌거나 손이 닿지 않는 곳에 있으면 책상 위 빈자리로 돌아온다
  const SPOTS = [[-.2, -.02], [.15, -.03], [.21, -.03], [-.14, -.03], [.27, -.03], [.21, -.12], [.27, -.12], [.15, -.12], [-.24, .06], [-.2, .17], [.13, .19], [.2, .19], [-.03, .19]].map(([x, z]) => V(x, 0, z));
  function fetch(it) {
    if ((it instanceof Stick && (it.spent || it.used)) || (it.type === 'match' && it.used)) return trash(it);
    if (it.unique) it.home = it.ownHome; else {
      const pack = it instanceof Pack, slot = pack && station.slots.find((s) => !s.item); if (slot) { slot.item = it; it.home = { pos: slot.pos, quat: Q() }; } else {
        const taken = ctx.items.filter((i) => i !== it && i.state !== 'trash' && i.group.visible).map((i) => station.worldToLocal(i.group.getWorldPosition(V())).setY(0)), room = (p) => Math.min(1, ...taken.map((t) => t.distanceTo(p))), spot = SPOTS.reduce((m, p) => (room(p) > Math.max(.05, room(m)) && room(m) < .05 ? p : m));
        it.home = { pos: spot.clone().setY(pack ? .001 : (it.r ?? .0015) + .0005).add(b.set(0, 0, pack ? 0 : -.04)), quat: pack ? Q() : basis(Q(), a.set(.12, 0, 1)) };
      }
    }
    flyHome(it); it.fetched = true;
  }
  function lost(it, dt) {
    station.worldToLocal(it.group.getWorldPosition(a)); const low = a.y < -LOW, far = Math.hypot(a.x, a.z) > AFAR; it.low = low || far ? (it.low || 0) + (it.state === 'rest' || !low ? dt : dt * .4) : 0; return it.low > LEFT || a.y < -4 || Math.hypot(a.x, a.z) > 6;
  }
  function toss(it, vel) { // 궤적이 입에 가장 가까운 때에 맞춰 문다
    const p0 = it.group.position.clone(), v = vel.clone(); let best = 9, end = .3;
    for (let t = .08; t < 1; t += .02) { const d = Math.hypot(p0.x + v.x * t - head.mouth.x, p0.y + v.y * t - 4.9 * t * t - head.mouth.y, p0.z + v.z * t - head.mouth.z); if (d < best) { best = d; end = t; } }
    it.state = 'toss'; it.toss = { p0, v, end, t: 0, q0: it.group.quaternion.clone() }; sfx.flick();
  }

  function remove(it) {
    phys.remove(it); it.group.removeFromParent(); it.dispose?.(); ctx.items = ctx.items.filter((i) => i !== it); if (it.hand) it.hand.item = null; if (ctx.focus === it) ctx.focus = null;
    for (const s of [...station.notches, ...station.slots]) if (s.item === it) s.item = null; if (it.flame) { it.flame.removeFromParent(); it.flame.material.dispose(); it.flame.glow.material.dispose(); }
  }
  function reset() {
    if (tools.device.stick) { const s = tools.device.unload(); s.state = 'rest'; }
    for (const it of [...ctx.items]) if (!it.unique) remove(it);
    for (const it of ctx.items) { if (it.hand) it.hand.item = null; it.hand = null; if (it.unique) it.home = it.ownHome; flyHome(it); }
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
    if (t.handle) { self.dragging = { hand }; self.moved = true; hand.buzz(.5, 40); sfx.pick(); return; }
    if (t.pull) return startPull(t.pull, hand);
    if (t.item) return grab(t.item, hand);
    if (t.shelf) { const p = new Pack(t.shelf.product); ctx.items.push(p); shelf.updateMatrixWorld(); shelf.add(p.group); const s = shelf.cell(t.shelf.i); p.group.position.set(s.x, s.y, s.z - p.size.d / 2); p.group.updateMatrixWorld(true); return grab(p, hand); }
    const loose = ctx.items.filter((i) => !i.unique && i.type === 'match'); if (loose.length > 5) remove(loose[0]);
    const m = new Match(); m.flame = new Flame(.72); scene.add(m.group, m.flame); m.group.position.copy(hand.pinchPos); basis(m.group.quaternion, hand.stickDir(a, true)); m.group.updateMatrixWorld(); ctx.items.push(m); grab(m, hand); say('성냥 머리를 성냥갑 옆면에 빠르게 그으세요.');
  }

  /* ---------- 매 프레임 ---------- */
  function holding(h) {
    const it = h.item; if (self.propMode && it instanceof Stick && it.state === 'held') return true;
    if (h.grip === 'scissor') return h.scissor; return h.pinch || (it === tools.lighter && h.isHand && h.fist); // 엄지를 들어 라이터를 켤 때 놓치지 않게
  }
  function matchSides() {
    for (const h of hands) if (h.joined) { h.joined = false; const side = h.src?.handedness, other = hands.find((g) => g !== h); if (side && h.side !== side && other.side === side) h.takeOver(other); h.side = side; }
  }
  function updateHands(dt) {
    matchSides();
    for (const h of hands) {
      h.lips = !!h.item && h.item.mouthD < .12; h.noTuck = Math.max(0, (h.noTuck || 0) - dt); h.goneT = (h.goneT || 0) - dt; if (h.goneT <= 0) h.gone = null; h.update(dt); const it = h.item;
      phys.finger(hands.indexOf(h), h.tracked && h.caps && !h.item && !h.pinch && h.reach > REACH && !(!h.fist && h.gap > .012 && h.gap < .045) ? h.caps : null); // 집거나 끼우려는 손이 아니면 밀 수 있다
      if (!h.tracked) {
        if (it && it.state === 'held' && it.mouthD < .12 && it.type === 'smoke') { // 입가에서 인식이 끊기면 머리를 따라간다
          h.anchor ??= { p: it.group.position.clone().sub(head.pos).applyQuaternion(q.copy(head.quat).invert()), q: q.clone().multiply(it.group.quaternion) };
          it.group.position.copy(h.anchor.p).applyQuaternion(head.quat).add(head.pos); it.group.quaternion.copy(head.quat).multiply(h.anchor.q); it.goalP ??= V(); it.goalQ ??= Q(); it.goalP.copy(it.group.position); it.goalQ.copy(it.group.quaternion);
        }
        if (it && h.lost > LOST_LIPS && !(self.propMode && it instanceof Stick)) { h.vel.set(0, 0, 0); it.still = true; release(h); }
        if (self.dragging?.hand === h && h.lost > .4) endDrag(); continue;
      }
      h.anchor = null;
      if (self.dragging?.hand === h) { if (h.pinchEnd || !h.pinch) endDrag(); continue; }
      if (it) { if (!holding(h) && !regrip(h)) { h.gone = it; h.goneT = GONE; release(h); } }
      else if (h.wasHolding) { // 놓친 것으로 처리했지만 손이 아직 쥐고 있으면 다시 잡는다
        const { it: w, grip } = h.wasHolding, grips = grip === 'scissor' ? h.scissor : h.pinch; if (w.state !== 'lips' || !grips) h.wasHolding = null; else if (itemDist(w, grip === 'scissor' ? h.scissorPos : h.pinchPos) < .08) { h.wasHolding = null; grab(w, h, grip); }
      } else if (h.pinchStart) tryGrab(h);
      else if (slipIn(h, dt)) continue;
      else if (h.scissorStart) { let best = null, bd = .035; for (const s of ctx.items) if (s !== h.gone && s instanceof Stick && !['trash', 'pull', 'toss'].includes(s.state)) { const x = itemDist(s, h.scissorPos); if (x < bd) { bd = x; best = s; } } if (best) { h.depth = .5; grab(best, h, 'scissor'); } }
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
  function endDrag() { self.dragging = null; sfx.drop(); const desk = ctx.room?.heightAt(station.position); if (desk) { station.position.y = desk.y + .014; say('실제 탁자 높이에 맞췄어요.'); } }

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
  // 손이 가리키는 자리를 물리에 넘긴다. 실제 자리는 부딪히는 것을 따져 물리가 정한다
  function poseHeld(it, dt) {
    it.goalP ??= V(); it.goalQ ??= Q(); if (it.fresh !== it.fromP) { it.fresh = it.fromP; it.goalP.copy(it.fromP); it.goalQ.copy(it.fromQ); } if (!it.hand.tracked) return; if (it.rigid) poseRigid(it); else poseStick(it); it.blend = Math.min(1, it.blend + dt * 7);
    if (it.blend < 1) { it.goalP.lerpVectors(it.fromP, b, it.blend); it.goalQ.slerpQuaternions(it.fromQ, q, it.blend); } else { it.goalP.copy(b); it.goalQ.slerp(q, it.spin > 0 || it.rigid ? 1 : 1 - Math.exp(-dt * 40)); }
  }
  // 물건의 상태에 맞춰 물리 몸체를 만들고 켜고 끈다
  const wp = V(), wq = Q();
  function body(it) {
    const want = it.state === 'held' ? 'held' : it.pinned ? 'pin' : ['fall', 'rest'].includes(it.state) || (it.state === 'trash' && !it.hop) ? 'free' : 'off'; let t = phys.things.get(it);
    if (it.isDevice && !it.group.visible) { phys.rest(it); return null; } if (!t) { if (want === 'off') return null; it.group.updateWorldMatrix(true, false); t = phys.add(it, it.spec, it.group.getWorldPosition(wp), it.group.getWorldQuaternion(wq)); if (want === 'free') return t; } else if (want !== 'off' && it.stale) phys.shape(it, it.spec);
    if (want === t.mode) { if (want === 'pin') phys.place(it, it.group.getWorldPosition(wp), it.group.getWorldQuaternion(wq)); return t; } const was = t.mode;
    if (want === 'off') { phys.rest(it); return t; } if (was === 'off' || was === 'pin') phys.place(it, it.group.getWorldPosition(wp), it.group.getWorldQuaternion(wq));
    if (want === 'pin') phys.pin(it, it.group.getWorldPosition(wp), it.group.getWorldQuaternion(wq)); else { scene.attach(it.group); if (want === 'held') phys.hold(it); else phys.free(it, { still: it.still || was !== 'held' }); it.still = false; } return t;
  }
  const onTray = (l) => Math.abs(l.x) < TRAY.w / 2 + .04 && Math.abs(l.z) < TRAY.d / 2 + .05 && l.y > -.03 && l.y < .4;
  phys.onhit = (it, v) => { if (it.state !== 'trash' || v > .4) sfx.hit(it.spec.metal ? 'metal' : it instanceof Pack ? 'box' : 'light', v); };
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
    phys.moveTray(station.getWorldPosition(wp), station.getWorldQuaternion(wq), onTray);
    for (const it of [...ctx.items]) { it.age += dt; if (it.state !== 'held') animate(it, dt); if (it.state === 'held') poseHeld(it, dt); }
    for (const it of ctx.items) if (body(it) && it.state === 'held') { const h = it.hand; phys.aim(it, it.goalP, it.goalQ, h.tracked ? h.wrist : null, h.tracked ? h.quat : null); }
    phys.step(dt);
    for (const it of [...ctx.items]) {
      const t = phys.things.get(it); if (t && (t.mode === 'held' || t.mode === 'free')) { if (it.group.parent !== scene) scene.attach(it.group); it.group.position.copy(t.body.translation()); it.group.quaternion.copy(t.body.rotation()); }
      if (it.state === 'held') { it.group.updateMatrixWorld(); handTricks(it, dt); }
      else if (t?.mode === 'free') settle(it, t, dt);
      if (!['held', 'lips'].includes(it.state)) it.mouthD = 9; if (it === tools.lighter && it.state !== 'held') it.mech.update(dt, { held: false });
      it.group.updateWorldMatrix(true, true); const end = it.tip || it.wick;
      if (end) { it.world(end, a); it.tipVel ??= V(); it.tipVel.subVectors(a, it.lastTip).divideScalar(Math.max(dt, .004)); it.tipSpeed += (it.tipVel.length() - it.tipSpeed) * .5; it.lastTip.copy(a); }
    }
  }
  // 놓인 물건: 멈췄는지, 다시 움직였는지, 잃어버렸는지
  function settle(it, t, dt) {
    if (it.state === 'trash') { station.worldToLocal(a.copy(it.group.position)); if (t.still > .3 && Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z) > .2) trash(it); return; } // 재떨이 밖으로 튀었으면 다시
    if (t.still > .25) it.state = 'rest'; else if (it.state === 'rest' && t.still === 0 && Math.hypot(t.last.x, t.last.y, t.last.z) > .06) it.state = 'fall';
    if (it.type === 'match' && it.on && t.touch && it.state === 'rest') it.on = false; for (const s of station.slots) if (s.item === it) { station.worldToLocal(a.copy(it.group.position)); if (a.distanceTo(s.pos) > .05) s.item = null; }
    if (lost(it, dt)) fetch(it);
  }
  // 물리에 맡기지 않는 움직임: 갑에서 빠지는 중, 입에 문 것, 입으로 던진 것, 제자리로 돌아가는 것
  function animate(it, dt) {
    if (it.hop) { const s = it.hop; s.t += dt / s.sec; const e = Math.min(1, s.t); it.group.position.lerpVectors(s.p, it.home.pos, e).y += Math.sin(e * Math.PI) * Math.max(.02, .12 + it.home.pos.y - s.p.y); it.group.quaternion.slerpQuaternions(s.q, it.home.quat, e); if (e >= 1) it.hop = null; }
    else if (it.state === 'pull') {
      const h = it.hand; if (!h.tracked) return; it.pack.group.updateWorldMatrix(true, false); it.pack.group.worldToLocal(a.copy(h.pinchPos)).sub(it.start); const { offset, free } = it.pull.update(a.y + Math.hypot(a.x, a.z) * .4); it.group.position.copy(it.spot).y += offset;
      if (free) { it.state = 'held'; it.vel.set(0, 0, 0); scene.attach(it.group); reblend(it); if (self.propMode) h.grip = 'scissor'; sfx.slip(); h.buzz(.5, 30); shelf.folded = true; if (h.isHand && !self.propMode) say('검지와 중지를 붙인 채 엄지만 천천히 떼면 그 사이에 끼워져요. 손을 펴면 놓여요.', 5); }
    } else if (it.state === 'lips') { a.copy(head.fwd).add(b.set(0, -.22, 0).applyQuaternion(head.quat)); basis(q, a, b.set(0, 1, 0).applyQuaternion(head.quat)); it.group.quaternion.copy(q); it.group.position.copy(head.mouth).sub(b.copy(it.mouth).applyQuaternion(q)); it.mouthD = 0; }
    else if (it.state === 'toss') {
      const s = it.toss; s.t += dt; const k = Math.min(1, s.t / s.end); a.copy(s.p0).addScaledVector(s.v, s.t); a.y -= 4.9 * s.t * s.t; it.group.position.copy(a).lerp(head.mouth, k * k);
      basis(q, b.copy(head.fwd)); it.group.quaternion.slerpQuaternions(s.q0, q, k).multiply(q2.setFromAxisAngle(b.set(1, 0, 0), (1 - k) * (1 - k) * -6.28)); if (k >= 1) { it.state = 'lips'; ctx.lipsT = 0; sfx.tap(); }
    } else if (it.state === 'fly') {
      it.blend = Math.min(1, it.blend + dt / it.flyT); const e = smooth(it.blend, 0, 1); it.group.position.lerpVectors(it.fromP, it.home.pos, e); it.group.position.y += Math.sin(e * Math.PI) * it.arc; it.group.quaternion.slerpQuaternions(it.fromQ, it.home.quat, e);
      if (it.blend >= 1) { it.state = 'rest'; it.low = 0; sfx.tap(); if (it.fetched) { it.fetched = false; say('떨어진 것을 책상에 올려 놨어요.', 2.5); } if (it.isDevice || it instanceof Pack) refreshDevice(); }
    }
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
  function putDown() { for (const h of hands) if (h.item instanceof Stick && h.item.state === 'held') { const it = h.item; h.item = null; it.hand = null; drop(it, true); } }

  return Object.assign(self, { packs, grab, release, placePack, drop, trash, remove, reset, setProp, putDown, newStick, boxDist, planeY: setY, update(dt, active) { if (active) { updateHands(dt); drag(); } moveItems(dt); buttons(); } });
}
