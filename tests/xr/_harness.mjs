// 게임을 에뮬레이터에서 열고 손, 머리, 숨을 조종한다. 위치는 실제 게임이 읽은 손 위치를 보고 맞춘다.
import { chromium, IWER, GL, url } from './_lib.mjs';

export async function open({ mic = true, init = null, view = { width: 640, height: 400 } } = {}) {
  const b = await chromium.launch({ args: GL }), p = await b.newPage({ viewport: view }); p.setDefaultTimeout(20000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript({ path: IWER });
  await p.addInitScript((mic) => {
    const d = window.__d = new IWER.XRDevice(IWER.metaQuest3); d.installRuntime({ forceInstall: true }); d.position.set(0, 1.5, 0);
    let gain; window.__blow = (v) => { window.__blowV = v; if (gain) gain.gain.value = v; };
    navigator.mediaDevices.getUserMedia = async () => {
      if (!mic) throw new DOMException('no', 'NotAllowedError');
      const c = new AudioContext(), n = c.createBuffer(1, c.sampleRate, c.sampleRate), a = n.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      const s = c.createBufferSource(); s.buffer = n; s.loop = true; gain = c.createGain(); gain.gain.value = .008; const o = c.createMediaStreamDestination(); s.connect(gain).connect(o); s.start(); window.__stream = o.stream; return o.stream;
    };
  }, mic);
  if (init) await p.addInitScript(init);
  await p.goto(await url('/index.html')); await p.waitForFunction(() => window.__ciga && !document.querySelector('#mr').disabled);
  return { b, p, errors };
}

export async function start({ mode = 'mr', input = 'hand', mic = true, prop = false, init = null, shelf = true, view } = {}) {
  const { b, p, errors } = await open({ mic, init, view });
  if (prop) await p.check('#prop');
  if (mic) {
    await p.click('#mic');
    await p.waitForFunction(() => document.body.dataset.phase === 'blow'); await p.evaluate(() => __blow(.25));
    await p.waitForFunction(() => document.body.dataset.phase === 'rest'); await p.evaluate(() => __blow(.008));
    await p.waitForFunction(() => document.body.dataset.phase === 'ok');
  }
  await p.evaluate((i) => { __d.primaryInputMode = i; for (const [s, x] of [['left', -.35], ['right', .35]]) (i === 'hand' ? __d.hands : __d.controllers)[s].position.set(x, 1.1, -.25); }, input);
  await p.click('#' + mode); await p.waitForFunction(() => __ciga.placed && __ciga.hands.some((h) => h.tracked));
  await p.evaluate(async ({ input, shelf }) => {
    const G = window.G = {};
    G.frame = async (n = 1) => { const f = __ciga.frames; while (__ciga.frames < f + n) await new Promise((r) => setTimeout(r, 4)); };
    G.until = async (fn, sec = 12) => { const end = __ciga.time + sec, lim = performance.now() + 25000; while (!fn()) { if (__ciga.time > end || performance.now() > lim) return false; await G.frame(); } return true; };
    G.h = (s) => __ciga.hands.find((h) => h.src?.handedness === s);
    G.dev = (s) => (input === 'hand' ? __d.hands : __d.controllers)[s];
    G.v = (o) => new __ciga.V3(o.x, o.y, o.z);
    // read()가 돌려주는 점이 target에 오도록 손을 옮긴다. speed: m/s
    G.move = async (s, target, { read = () => G.aim(s), speed = 1.6, tol = .004, max = 260, stop = null } = {}) => {
      const d = G.dev(s);
      for (let i = 0; i < max; i++) {
        if (stop?.()) return true;
        const t = typeof target === 'function' ? target() : target, e = G.v(t).sub(read()); if (e.length() < tol) return true;
        e.clampLength(0, speed * __ciga.dt); d.position.set(d.position.x + e.x, d.position.y + e.y, d.position.z + e.z); await G.frame();
      }
      return false;
    };
    G.pinch = async (s, on) => { if (input === 'hand') G.dev(s).updatePinchValue(on ? 1 : 0); else G.dev(s).updateButtonValue('trigger', on ? 1 : 0); await G.until(() => G.h(s).pinch === on, 3); await G.frame(2); };
    // 손을 오므렸을 때 집는 점. 벌린 손과의 차이를 처음에 한 번 잰다
    G.off = {}; G.aim = (s) => { const h = G.h(s); return h.pinch || !G.off[s] ? h.pinchPos : G.off[s].clone().applyQuaternion(h.quat).add(h.wrist); };
    G.measure = async (s) => { await G.pinch(s, true); const h = G.h(s); await G.frame(4); G.off[s] = h.pinchPos.clone().sub(h.wrist).applyQuaternion(h.quat.clone().invert()); await G.pinch(s, false); };
    G.local = (x, y, z) => __ciga.station.localToWorld(new __ciga.V3(x, y, z));
    G.turn = async (s, axis, rad, sec) => { const d = G.dev(s), T = __ciga, q0 = new T.Q4(d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w), a = new T.V3(...axis), t0 = T.time; let f; do { f = Math.min(1, (T.time - t0) / sec); const q = new T.Q4().setFromAxisAngle(a, rad * f).multiply(q0); d.quaternion.set(q.x, q.y, q.z, q.w); await G.frame(); } while (f < 1); };
    G.head = async (o, frames = 3) => { if (o.pitch !== undefined) { const q = new __ciga.Q4().setFromAxisAngle(new __ciga.V3(1, 0, 0), o.pitch * Math.PI / 180); __d.quaternion.set(q.x, q.y, q.z, q.w); } if (o.pos) __d.position.set(...o.pos); await G.frame(frames); };
    // 담배를 바로 손에 쥐여 준다 (앞 단계가 시험 대상이 아닐 때)
    G.give = async (s, id = 'marlboro', { lit = true, grip = 'pinch' } = {}) => { await G.move(s, G.v(__ciga.head.pos).add(new __ciga.V3(s === 'right' ? .22 : -.22, -.35, -.35))); if (grip === 'pinch') await G.pinch(s, true); else await G.scissor(s, true); const it = __ciga.give(id, G.h(s), grip); if (lit) it.comb.light(); await G.frame(8); return it; };
    G.scissor = async (s, on) => { const d = G.dev(s); d.poseId = 'peace'; await G.frame(3); if (on) { d.setFingerPose('index', 'flat', 1); d.setFingerPose('middle', 'flat', 1); } await G.until(() => G.h(s).scissor === on, 3); };
    G.toMouth = (s, it, opt) => G.move(s, () => __ciga.head.mouth, { read: () => it.world(it.mouth, new __ciga.V3()), tol: .012, ...opt });
    // 손목을 돌려 쥔 담배의 불붙은 끝이 비스듬히 아래를 보게 한다. 세워서는 재떨이에 끝이 닿지 않는다
    G.tipDown = async (s) => { const T = __ciga, it = G.h(s).item, d = G.dev(s); for (let i = 0; i < 2; i++) { const a = new T.V3(0, 0, 1).applyQuaternion(it.group.quaternion), b = new T.V3(s === 'right' ? -.5 : .5, -.75, -.3).normalize(), q = new T.Q4().setFromUnitVectors(a, b).multiply(new T.Q4(d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w)); d.quaternion.set(q.x, q.y, q.z, q.w); await G.frame(10); } };
    G.away = (s) => G.move(s, G.v(__ciga.head.pos).add(new __ciga.V3(s === 'right' ? .25 : -.25, -.3, -.35)), { tol: .02 });
    __ciga.shelf.folded = !shelf; await G.until(() => G.h('left')?.tracked && G.h('right')?.tracked); await G.measure('left'); await G.measure('right');
  }, { input, shelf });
  const shot = async (name) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  return { b, p, errors, shot, run: (fn, a) => p.evaluate(fn, a) };
}
