// 불, 재, 호흡, 연기. 날숨은 Lungs가 내보내라고 할 때만 만든다.
import * as THREE from '../vendor/three.js';
import { TRAY, ASH } from './station.js';
import { Stick, M } from './items.js';
import { Lungs } from './lungs.js';
import { exhaleStyle, pulseStyle, isFrench, isGhostPull } from './tricks.js';
import { STEP } from './breath.js';
import { TRICKS } from './tricks.js';
import { setLoop, setDuck, sfx } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const a = V(), b = V(), c = V(), d = V(), side = V(), up = V(), aim = V();
const AWAY = .025, BACK = .012; // 담배가 입에서 이만큼 멀어지면 뗀 것, 다시 이만큼 가까워지면 문 것(m)
const DRAW_LIPS = 1.6, REST_LIPS = 2.5; // 물고만 있을 때: 빠는 시간과 다음 모금까지 쉬는 시간

export function createSmoking(ctx, hold) {
  const { scene, station, smoke, hands, head, say, flameLight } = ctx, { tools } = ctx, lungs = new Lungs({ mode: 'auto' });
  const self = { lungs, active: null, style: 'plain', french: false, level: 0, note: '', noteT: -9 }; ctx.lipsT = 0;
  let bits = [], T = 0, k = null, strength = 0, acc = 0, quiet = 0, closest = 9, away = false;
  const heat = []; let heard = null;

  function light(it) { it.comb.light(); it.heat = 0; sfx.lit(); it.hand?.buzz(.6, 60); say('불이 붙었어요.', 2); }
  function fire(dt) {
    heat.length = 0; let L = 0; const li = tools.lighter; li.world(li.wick, a); ctx.flame.tick(dt, li.on, a, li.tipVel); if (li.on) { heat.push({ p: a.clone(), k: 1 }); flameLight.position.copy(a).y += .03; L = 1; }
    for (const m of ctx.items) if (m.type === 'match') {
      if (!m.used && m.state === 'held') { station.worldToLocal(m.world(m.wick, a)); const x = hold.boxDist(a, station.matchbox); if (x > .025 || m.age > .7) m.armed = true; if (m.armed && x < .016 && m.tipSpeed > .28) { m.used = m.on = true; sfx.strike(); m.hand.buzz(.8, 90); say('담배 끝에 대세요. 세게 흔들면 꺼져요.'); } }
      if (m.on && m.tipSpeed > 2.4 && m.fuel < 13) { m.on = false; for (let i = 0; i < 6; i++) smoke.wisp(m.world(m.wick, a), 1.3); }
      m.world(m.wick, a); m.flame.tick(dt, m.on, a, m.tipVel); if (m.on) { heat.push({ p: a.clone(), k: .9 }); if (!L) { flameLight.position.copy(a).y += .03; L = .8; } }
    }
    for (const it of ctx.items) if (it instanceof Stick && it.lit) heat.push({ p: it.world(it.tip, V()), k: .7, src: it }); // 담뱃불 나눠 붙이기
    flameLight.intensity += (L * (.17 + Math.sin(T * 23) * .012 + Math.sin(T * 41) * .01) - flameLight.intensity) * .4; setLoop('flame', L ? .16 : 0);

    for (const it of ctx.items) {
      if (it instanceof Stick && !it.heated && !it.lit && !it.spent && !['trash', 'pull', 'toss'].includes(it.state)) {
        it.world(it.tip, a); let hot = 0; for (const s of heat) if (s.src !== it) { const y = clamp(a.y - s.p.y, 0, s.src ? 0 : .03), r = s.src ? .012 : it.r > .006 ? .034 : .024; if (Math.hypot(a.x - s.p.x, a.y - s.p.y - y, a.z - s.p.z) < r) hot = Math.max(hot, s.k); }
        it.heat = Math.max(0, it.heat + (hot ? dt * hot * (it === self.active ? 1.8 : 1) / it.lightTime : -dt * .5)); if (hot && Math.random() < dt * 14) smoke.wisp(a);
        if (it.heat >= 1) { if (it.cut) light(it); else { it.heat = .9; say('먼저 시가 머리를 커터로 자르세요.'); } }
      }
      const full = it.burn?.(dt, T); if (it instanceof Stick && it.state !== 'pull') ash(it, dt, full);
      if (it.smolder && it.state !== 'trash') { it.world(a.set(0, 0, it.burnZ), b); smoke.sheets.emit(it, b.x, b.y, b.z, (it.r > .006 ? 1.5 : 1) * (it.draw > .3 ? .7 : 1), dt); }
    }
    const dv = tools.device; if (dv.changed) { if (dv.changed === 'ready') { sfx.ready(); dv.hand?.buzz(1, 200); say('준비됐어요. 입에 대고 피우세요.'); } if (dv.changed === 'done') { sfx.ready(); dv.hand?.buzz(1, 400); say('다 피웠어요. 스틱을 빼서 버리세요.'); } dv.changed = null; }
  }

  /* ---------- 재 ---------- */
  function ash(it, dt, full) {
    if (it.state !== 'held' && it.state !== 'lips') { if (full) fallAsh(it); it.flicked = false; return; }
    station.worldToLocal(it.world(it.tip, a)); const r = Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z), over = r < .068 && a.y > -.01, flick = it.flicked; it.flicked = false;
    if (it.comb.ash > 1.5 && (full || flick || (over && a.y < .05) || it.tipSpeed > (over ? .7 : 2.6))) { fallAsh(it); if (over) { sfx.tap(); it.hand?.buzz(.25, 20); } }
    // 담배가 테두리에 걸려 끝이 바닥에 안 닿아도 손이 그만큼 눌렀으면 비벼 끈 것이다
    const pushed = it.state === 'held' && it.goalP && station.worldToLocal(b.copy(it.tip).applyQuaternion(it.goalQ).add(it.goalP)).y < .012;
    if (it.lit && it.state === 'held' && r < .05 && (a.y < .017 || (pushed && a.y < .04)) && a.y > -.03) {
      it.press += dt; if (it.press > .4) { it.press = 0; it.stub(); station.setAsh(station.ashAmount + .03); sfx.hiss(); it.hand.buzz(.7, 120); for (let i = 0; i < 14; i++) smoke.wisp(it.world(it.tip, a), 1.5); if (hold.propMode) { const h = it.hand; h.item = null; it.hand = null; hold.trash(it); } }
    } else it.press = 0;
  }
  const geo = new THREE.DodecahedronGeometry(1, 0);
  function fallAsh(it) {
    it.world(it.tip, a); const n = clamp(Math.round(it.comb.ash / 4), 1, 7), r = it.r; it.dropAsh(); if (bits.length > 40) bits.shift().mesh.removeFromParent();
    for (let i = 0; i < n; i++) { const mesh = new THREE.Mesh(geo, M.ash); mesh.scale.set(r * (.4 + Math.random() * .4), r * (.3 + Math.random() * .3), r * (.4 + Math.random() * .5)); mesh.position.copy(a).add(b.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.008)); scene.add(mesh); bits.push({ mesh, vel: V((Math.random() - .5) * .1, 0, (Math.random() - .5) * .1), t: 0, down: false }); }
  }
  ctx.clearAsh = () => { for (const s of bits) s.mesh.removeFromParent(); bits = []; };
  function moveAsh(dt) {
    bits = bits.filter((s) => {
      s.t += dt; if (s.down) { if (s.t > 25) { s.mesh.removeFromParent(); return false; } return true; }
      s.vel.y -= 5 * dt; s.mesh.position.addScaledVector(s.vel, dt); s.mesh.rotation.x += dt * 5; station.worldToLocal(a.copy(s.mesh.position)); const r = Math.hypot(a.x - ASH.pos.x, a.z - ASH.pos.z);
      if (r < .05 && a.y < ASH.floor + .004 && a.y > -.1) { station.setAsh(station.ashAmount + .008); s.mesh.removeFromParent(); return false; }
      const over = Math.abs(a.x) < TRAY.w / 2 && Math.abs(a.z) < TRAY.d / 2 && a.y > -.1; if (over ? a.y < .001 : s.mesh.position.y < .001) { s.down = true; s.t = 0; if (over) station.attach(s.mesh); } return true;
    });
  }

  /* ---------- 숨 ---------- */
  const want = () => TRICKS[station.trick].id; // 펼쳐 둔 기술 카드
  function listen(blocked) { // 담배를 입에 댄 동안의 숨소리는 들숨일 수 있어 날숨으로 치지 않는다
    if (lungs.mode !== 'mic' && !lungs.missed) return null; if (!ctx.mic || !ctx.detector) { lungs.micLost(); return null; }
    const d = ctx.detector; lungs.pulseMax = d.pulseMax; let ended = null;
    for (const level of ctx.mic.read()) { const r = heard = d.push(level, STEP); self.level = level; ended ??= r.ended; if (blocked && r.blowing) { heard = null; d.cut?.(); } }
    if (blocked) return heard = { blowing: false }; const r = { ...heard, ended }; if (heard) heard.ended = null; return r;
  }
  // 무엇으로 들었는지 안내판에 적는다. 왜 안 됐는지 알아야 다시 해 볼 수 있다
  function explain(b, out, before) {
    if (!b?.ended || b.ended.duration < .06) return; const sec = `${b.ended.duration.toFixed(1)}초`, short = b.ended.duration <= lungs.pulseMax;
    self.note = before <= 0 ? '머금은 연기가 없어요' : out.pulse ? `"훅" ${sec} · ${{ ghost: '덩어리', ring: '도넛', smallRing: '작은 도넛' }[self.lastPulse]}` : `"후-" ${sec}${!short && b.ended.duration < 1 ? ' · 더 짧게 끊으면 도넛' : ''}`; self.noteT = T;
  }
  function breathe(dt) {
    let it = null; for (const i of ctx.items) if (i.type === 'smoke' && i.state !== 'inserted' && i.group.visible && i.mouthD < (i === self.active ? .085 : .06) && (!it || i.mouthD < it.mouthD)) it = i;
    if (it !== self.active) { closest = 9; away = false; } self.active = it;
    if (it?.state === 'held') { closest = Math.min(closest, it.mouthD); if (it.mouthD > closest + AWAY) away = true; else if (it.mouthD < closest + BACK) away = false; } else away = false; // 입에서 떼기 시작하면 바로 불 수 있다
    if (away) it = null; const lips = it?.state === 'lips'; let drawing = !!it?.ready;
    if (lips) { ctx.lipsT += dt; drawing &&= ctx.lipsT > .4 && ctx.lipsT < .4 + DRAW_LIPS; if (ctx.lipsT > .4 + DRAW_LIPS + REST_LIPS && lungs.amount === 0) ctx.lipsT = 0; }
    const pitch = Math.asin(clamp(head.fwd.y, -1, 1)) * 57.2958;
    const breath = listen(drawing || (it?.state === 'held' && it.ready)), before = lungs.amount, out = lungs.update(dt, { drawing, breath, wait: pitch >= 10 });
    if (out.drew) { k = it.smoke; ctx.focus = it; if (Math.random() < dt * 9) it.hand?.buzz(.12, 12); }
    for (const i of ctx.items) if (i.type === 'smoke') i.draw += ((out.drew && i === it ? 1 : 0) - i.draw) * Math.min(1, dt * 7);
    setLoop('draw', out.drew ? .04 : 0); setLoop('crackle', out.drew && !it.isDevice ? .5 : 0); setDuck(lungs.mode === 'mic' && lungs.amount > 0);
    if (out.switched) say('숨소리가 잘 안 잡혀서 자동으로 내쉬게 바꿨어요. 불면 다시 마이크로 돌아와요.', 6); if (out.back) say('숨소리가 다시 잡혀요.', 3);
    if (k) exhale(dt, out, pitch); explain(breath, out, before); if (k) extras(dt, out, pitch, drawing);
  }

  function exhale(dt, out, pitch) {
    b.set(0, -.1, 0).applyQuaternion(head.quat); a.copy(head.fwd).add(b).normalize(); side.set(1, 0, 0).applyQuaternion(head.quat); up.set(0, 1, 0).applyQuaternion(head.quat); c.copy(head.mouth).addScaledVector(head.fwd, .02);
    if (out.pulse) { const s = pulseStyle({ ...out.pulse, want: want(), big: smoke.rings.some((r) => !r.small && r.age < 4) }); self.lastPulse = s; if (s === 'ghost') smoke.addBall(c, a, k); else smoke.addRing(c, a, { k, small: s === 'smallRing' }); }
    if (out.emit > 0) {
      strength += (out.speed - strength) * Math.min(1, dt * 10); self.style = out.leak ? 'leak' : exhaleStyle({ strength, pitchDeg: pitch, aimsAtTray: aims(), want: want() });
      acc += out.emit * 95 * k.vol * (out.leak ? .3 : self.style === 'waterfall' ? .7 : 1); while (acc >= 1) { acc--; puff(self.style); } film(dt, self.style);
    } else strength = 0;
    setLoop('exhale', out.emit > 0 && lungs.mode === 'auto' ? .12 : 0);
  }
  // 입이나 코에서 나오는 얇은 막. 새어 나오는 연기는 입자로만 그린다
  function film(dt, style) {
    const f = Math.max(.15, strength), sheets = smoke.sheets; if (style === 'plain') return sheets.blow('mouth', c, a, k, f, 1, dt); if (style === 'waterfall') return sheets.blow('pour', c, a, k, f, 1, dt, { to: aim }); if (style === 'leak') return;
    for (const s of [-1, 1]) { d.copy(head.mouth).addScaledVector(up, .028).addScaledVector(head.fwd, .012).addScaledVector(side, s * .008); b.copy(head.fwd).multiplyScalar(.45).addScaledVector(up, -.8).addScaledVector(side, s * .28).normalize(); sheets.blow(s < 0 ? 'noseL' : 'noseR', d, b, k, f * .8, .45, dt); }
    if (style !== 'nose') for (const s of [-1, 1]) { d.copy(c).addScaledVector(side, s * .02); b.copy(a).multiplyScalar(.55).addScaledVector(side, s * .85).addScaledVector(up, .1).normalize(); sheets.blow(s < 0 ? 'sideL' : 'sideR', d, b, k, f, .6, dt); }
  }
  function puff(style) {
    const f = Math.max(.15, strength), j = Math.random() * .02, s = Math.random() < .5 ? 1 : -1;
    if (style === 'waterfall') return smoke.pour(d.copy(c).addScaledVector(side, (Math.random() - .5) * .02), a, k, aim);
    if (style === 'plain') return smoke.exhale(d.copy(c).addScaledVector(a, j), a, k, f);
    const nose = style === 'nose' || Math.random() < .55;
    if (nose) { d.copy(head.mouth).addScaledVector(up, .028).addScaledVector(head.fwd, .012).addScaledVector(side, s * .008); b.copy(head.fwd).multiplyScalar(.45).addScaledVector(up, -.8).addScaledVector(side, s * .28).normalize(); return smoke.exhale(d, b, k, f * (style === 'leak' ? .3 : .8), .45); }
    d.copy(c).addScaledVector(side, s * .02); b.copy(a).multiplyScalar(.55).addScaledVector(side, s * .85).addScaledVector(up, .1).normalize(); smoke.exhale(d, style === 'leak' ? a : b, k, f, .5);
  }
  function aims() { // 시선이 트레이 윗면을 지나는지
    station.worldToLocal(d.copy(head.mouth)); station.worldToLocal(b.copy(head.mouth).add(head.fwd)).sub(d); if (b.y > -.05) return false; const t = -d.y / b.y; const x = d.x + b.x * t, z = d.z + b.z * t; if (!(t > 0 && t < 1.4 && Math.abs(x) < TRAY.w / 2 && Math.abs(z) < TRAY.d / 2)) return false;
    station.localToWorld(aim.set(clamp(x, -TRAY.w / 2 + .1, TRAY.w / 2 - .1), 0, clamp(z, -TRAY.d / 2 + .08, TRAY.d / 2 - .08))); return true;
  }
  function extras(dt, out, pitch, drawing) {
    quiet = lungs.amount > .2 && !drawing && !out.emit && !out.pulse ? quiet + dt : 0;
    self.french = isFrench({ amount: lungs.amount, quietFor: quiet, pitchDeg: pitch, want: want() }) || (self.french && quiet > 0 && pitch > 4);
    if (self.french) { if (lungs.mode === 'mic') lungs.take(0); acc += dt * 46; while (acc >= 1) { acc--; smoke.french(head, k); } }
    const speed = head.vel.dot(head.fwd); for (const ball of smoke.balls) if (!ball.to && isGhostPull({ ballAge: ball.age, dist: ball.pos.distanceTo(head.mouth), headForwardSpeed: speed })) { smoke.swallow(ball, head.mouth); lungs.take(.14); }
  }

  function cutter() {
    const cut = tools.cutter; cut.world(cut.hole, a);
    for (const it of ctx.items) if (it instanceof Stick && !it.cut && it.state === 'held' && it.world(it.mouth, b).distanceTo(a) < .03) { it.snip(); cut.snap = 1; sfx.snip(); it.hand.buzz(.9, 40); cut.hand?.buzz(.9, 40); }
  }

  const movers = [];
  return Object.assign(self, {
    gauge() { // 안내판의 숨 막대. fill: 지금 세기, mark: 이 선을 넘으면 숨으로 본다
      const d = ctx.detector; if (!ctx.mic || !d || (lungs.mode !== 'mic' && !lungs.missed)) return null; const top = d.soft * 2.5, f = (v) => Math.sqrt(clamp(v / top, 0, 1)); return { fill: f(self.level), mark: f(d.mark), on: d.blowing, full: lungs.amount, note: T - self.noteT < 6 ? self.note : '' };
    },
    use(product) { k = product.smoke; }, // 지금 머금은 연기의 제품
    setMode(m) { Object.assign(lungs, new Lungs({ mode: m })); quiet = acc = strength = 0; heard = null; self.note = ''; self.french = false; },
    update(dt) {
      T += dt; cutter(); breathe(dt); fire(dt); moveAsh(dt);
      movers.length = 0; for (const h of hands) if (h.tracked) movers.push({ pos: h.palm, vel: h.vel, speed: h.speed, tip: h.poke, caps: h.caps }); smoke.follow(head); smoke.update(dt, movers);
    },
  });
}
