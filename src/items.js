// 피울 거리와 도구의 모델 + 연소 상태.
// 공통 규약: 입에 무는 끝 = 로컬 원점, +Z = 불 붙는 쪽, +Y = 위.
import * as THREE from '../vendor/three.js';
import { tex, canvasTexture, FONT } from './textures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// r 반지름, len 길이, filter 필터 길이, light 점화 시간(s), burn/idle 연소 속도(m/s)
// smoke: size/alpha/speed/vol = 날숨 연기 성격
export const KINDS = {
  king: { name: '클래식', sub: '기본 궐련', desc: '코르크 필터의 표준 사이즈. 무난하게 한 대.', stick: true, r: .0039, len: .084, filter: .025, tip: 'cork', skin: 'paper', light: .5, burn: .0026, idle: .00013, hold: .03, maxAsh: .02, smoke: { size: 1, alpha: 1, speed: 1, vol: 1 } },
  slim: { name: '슬림', sub: '얇고 긴 궐련', desc: '가늘고 길다. 연기도 가볍고 여리다.', stick: true, r: .0028, len: .098, filter: .03, tip: 'white', skin: 'paper', light: .4, burn: .0033, idle: .00016, hold: .035, maxAsh: .018, smoke: { size: .78, alpha: .7, speed: 1.1, vol: .7 } },
  menthol: { name: '멘솔 캡슐', sub: '톡 터지는 필터', desc: '손에 든 채로 반대 손으로 필터를 꼬집으면 캡슐이 톡!', stick: true, r: .0039, len: .084, filter: .027, tip: 'mint', skin: 'paper', light: .5, burn: .0027, idle: .00013, hold: .032, maxAsh: .02, capsule: true, smoke: { size: 1, alpha: .85, speed: 1.15, vol: 1 } },
  roll: { name: '롤링', sub: '손으로 만 담배', desc: '필터 없이 손으로 말았다. 빨리 타고 연기가 거칠다.', stick: true, r: .0036, len: .072, filter: 0, skin: 'paper', cone: .8, light: .45, burn: .0032, idle: .0001, hold: .02, min: .02, maxAsh: .012, smoke: { size: 1.05, alpha: 1.15, speed: .95, vol: 1.1 } },
  cigarillo: { name: '시가릴로', sub: '작은 시가', desc: '담뱃잎으로 만 작은 시가. 커팅 없이 바로.', stick: true, r: .0048, len: .092, filter: .02, tip: 'wood', skin: 'leaf', light: 1, burn: .0019, idle: .00008, hold: .028, maxAsh: .024, smoke: { size: 1.15, alpha: 1.2, speed: .85, vol: 1.15 } },
  cigar: { name: '시가', sub: '커팅 후 천천히', desc: '커터로 머리를 자르고, 불을 오래 쬐어 천천히.', stick: true, r: .0088, len: .138, filter: 0, skin: 'leaf', light: 2.6, burn: .0013, idle: .00004, hold: .048, min: .04, maxAsh: .034, cut: true, smoke: { size: 1.4, alpha: 1.35, speed: .72, vol: 1.5 } },
  pipe: { name: '파이프', sub: '브라이어 파이프', desc: '볼 위에 불을 대고 뻐끔. 제자리에 두면 잎이 채워진다.', light: 1.5, smoke: { size: 1.2, alpha: 1.1, speed: .75, vol: 1.2 } },
  vape: { name: '전자담배', sub: '불 없이 바로', desc: '불이 필요 없다. 입에 대면 바로, 구름은 크게.', smoke: { size: 1.75, alpha: 1.25, speed: 1.15, vol: 1.9 } },
  hookah: { name: '물담배', sub: '시샤', desc: '호스 손잡이를 잡고 입에 대면 물이 보글보글.', smoke: { size: 1.85, alpha: 1.35, speed: .9, vol: 2 } },
};
export const KIND_IDS = Object.keys(KINDS);

/* ---------- 공유 리소스 ---------- */
const std = (o) => new THREE.MeshStandardMaterial(o);
const T = { paper: tex.paper(), cork: tex.cork(), leaf: tex.leaf(), ash: tex.ash(), ember: tex.ember(), tobacco: tex.tobacco(), glow: tex.glow() };
export const M = {
  paper: std({ map: T.paper, roughness: .9 }), leaf: std({ map: T.leaf, roughness: .7 }), cork: std({ map: T.cork, roughness: .8 }),
  white: std({ color: 0xf3f1ec, roughness: .8 }), mint: std({ color: 0xcfeee0, roughness: .75 }), wood: std({ color: 0xb98652, roughness: .7 }),
  ash: std({ map: T.ash, roughness: 1 }), tobacco: std({ map: T.tobacco, roughness: 1 }), char: std({ color: 0x161210, roughness: 1 }),
  foam: std({ color: 0xe9e2d2, roughness: 1 }), green: std({ color: 0x1f9d6b, roughness: .5 }),
  steel: std({ color: 0xc4c8cf, metalness: .95, roughness: .22 }), gold: std({ color: 0xd9a94e, metalness: .9, roughness: .3 }),
  black: std({ color: 0x121214, roughness: .45 }), briar: std({ color: 0x5c2613, roughness: .28 }), red: std({ color: 0x9e1f22, roughness: .5 }),
};
export const skinOf = (k) => M[KINDS[k].skin];
export const tipOf = (k) => M[KINDS[k].tip || KINDS[k].skin];

const additive = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // 알파를 건드리지 않아 패스스루가 어두워지지 않는다
function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color, ...additive })); s.scale.setScalar(size); s.renderOrder = 5; return s;
}
const emberMat = () => std({ map: T.ember, color: 0x55392c, emissive: 0xff5a14, emissiveMap: T.ember, emissiveIntensity: 0, roughness: 1 });
const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
export const zCyl = (r0, r1, len, seg = 16) => new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2).translate(0, 0, len / 2);

// Z축을 따라 [a,b] 구간만 그리는 튜브. 타들어가도 텍스처가 늘어나지 않는다.
class Tube extends THREE.Mesh {
  constructor(r, mat, taper = 1, len = 1, seg = 16) {
    const g = new THREE.BufferGeometry(), n = seg + 1;
    const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    super(g, mat); Object.assign(this, { r, taper, len, seg });
    for (let i = 0; i < n; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const k of [0, 1]) { const q = (k * n + i); nor[q * 3] = c; nor[q * 3 + 1] = s; uv[q * 2] = i / seg; }
      if (i < seg) idx.push(i, i + 1, n + i, i + 1, n + i + 1, n + i);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere(V(0, 0, .07), .1);
  }
  radiusAt(z) { return this.r * (this.taper + (1 - this.taper) * Math.min(1, z / this.len)); }
  range(a, b) {
    this.visible = b - a > 1e-5; if (!this.visible) return;
    const { position: p, normal: o, uv } = this.geometry.attributes, n = this.seg + 1;
    [a, b].forEach((z, k) => { const r = this.radiusAt(z); for (let i = 0; i < n; i++) { const q = k * n + i; p.setXYZ(q, o.getX(q) * r, o.getY(q) * r, z); uv.setY(q, z / .024); } });
    p.needsUpdate = uv.needsUpdate = true;
  }
}

/* ---------- 불꽃 ---------- */
const flameGeo = new THREE.LatheGeometry([[0, 0], [.0028, .001], [.0044, .005], [.0046, .009], [.0034, .016], [.0016, .024], [0, .031]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
export class Flame extends THREE.Mesh {
  constructor(scale = 1) {
    super(flameGeo, new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, lean: { value: new THREE.Vector2() } },
      vertexShader: `uniform float t; uniform vec2 lean; varying float h; varying float rim;
        void main(){ h=position.y/.031; vec3 p=position; float k=h*h;
          p.x+=k*(sin(t*17.+h*4.)*.0014+sin(t*29.)*.0008)+lean.x*k; p.z+=k*cos(t*21.+h*3.)*.0012+lean.y*k; p.y*=1.+.09*sin(t*13.);
          vec4 mv=modelViewMatrix*vec4(p,1.); rim=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying float h; varying float rim;
        void main(){ vec3 c=mix(vec3(.12,.3,1.),vec3(1.,.62,.16),smoothstep(.06,.3,h)); c=mix(c,vec3(1.,.9,.55),smoothstep(.2,.5,h)*rim); c=mix(c,vec3(1.,.36,.05),smoothstep(.7,1.,h));
          gl_FragColor=vec4(c,(.25+.75*rim)*smoothstep(0.,.12,h)*.85); }`,
    }));
    this.size = scale; this.visible = false; this.renderOrder = 6; this.frustumCulled = false; this.k = 0;
    this.add(this.glow = glowSprite(0xff9a3c, .09)); this.glow.position.y = .014; this.glow.material.opacity = .3;
  }
  tick(dt, on, pos, vel) {
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 16);
    this.visible = this.k > .03; if (!this.visible) return;
    this.position.copy(pos); this.scale.setScalar(this.size * this.k);
    const u = this.material.uniforms; u.t.value += dt;
    u.lean.value.set(-vel.x, -vel.z).multiplyScalar(.018).clampLength(0, .014);
  }
}

/* ---------- 아이템 ---------- */
export class Item {
  constructor(type) {
    this.type = type; this.group = new THREE.Group(); this.group.userData.item = this;
    this.state = 'rest'; this.hand = null; this.age = 0; this.rest = 0;
    this.vel = V(); this.grip = V(); this.relQ = new THREE.Quaternion(); this.tipSpeed = 0; this.lastTip = V();
    this.unique = false; this.home = null; this.near = 0;
  }
  world(local, out) { return out.copy(local).applyMatrix4(this.group.matrixWorld); }
}

export class Smokable extends Item {
  constructor(kind) {
    super('smoke'); this.kind = kind; this.k = KINDS[kind];
    this.mouth = V(); this.tip = V(); this.lit = false; this.heat = 0; this.draw = 0; this.spent = false; this.puffs = 0; this.smokeAcc = 0; this.press = 0;
  }
  get ready() { return this.lit; }
  get smolder() { return 0; }
}

export class Stick extends Smokable {
  constructor(kind) {
    super(kind); const k = this.k, g = this.group;
    this.grip.set(0, 0, k.hold); this.burnZ = k.len; this.ash = 0; this.min = k.min || k.filter + .004; this.cut = !k.cut; this.popped = false;
    this.phase = Math.random() * 9;
    if (k.filter) { this.filter = new Tube(k.r * 1.02, tipOf(kind)); this.filter.range(0, k.filter); g.add(this.filter); }
    this.body = new Tube(k.r, skinOf(kind), k.cone || 1, k.len); g.add(this.body);
    this.ember = new Tube(k.r * .97, emberMat(), k.cone || 1, k.len); g.add(this.ember);
    this.ashT = new Tube(k.r * .92, M.ash, k.cone || 1, k.len); g.add(this.ashT);
    const disc = new THREE.CircleGeometry(1, 16);
    this.head = add(g, disc, k.filter ? M.foam : M.tobacco); this.head.rotation.y = Math.PI; this.head.scale.setScalar(k.r * (k.cone || 1));
    this.end = add(g, disc, M.tobacco); this.end.scale.setScalar(k.r * .99);
    this.glow = glowSprite(0xff5a18, .03); g.add(this.glow);
    if (k.cut) {
      this.cap = add(g, new THREE.SphereGeometry(k.r, 18, 8, 0, 6.2832, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, .75), M.leaf);
      this.band = new THREE.Group(); g.add(this.band);
      const b = new Tube(k.r * 1.03, M.red); b.range(.026, .042); const c = new Tube(k.r * 1.045, M.gold); c.range(.032, .036); this.band.add(b, c);
      this.mouth.z = -.005;
    }
    if (k.capsule) { const b = new Tube(k.r * 1.03, M.green); b.range(.012, .0145); g.add(b); }
    this.refresh();
  }
  get smolder() { return this.lit ? 16 : 0; }
  get lying() { return this.k.r; }
  snip() { this.cut = true; this.cap.visible = false; this.mouth.z = 0; }
  refresh() {
    const { burnZ: b, ash } = this, burnt = b < this.k.len - 1e-6 || this.lit, e = burnt ? .0022 : 0;
    this.body.range(this.k.filter, b); this.ember.range(b, b + e); this.ashT.range(b + e, b + e + ash);
    this.end.position.z = b + e + ash; this.end.scale.setScalar(this.body.radiusAt(b) * (burnt ? .92 : .99));
    this.end.material = !burnt ? M.tobacco : ash > .001 ? M.ash : this.ember.material;
    this.tip.set(0, 0, b + e + ash); this.glow.position.z = b + e * .5;
    if (this.band && b < .044) this.band.visible = false;
  }
  burn(dt, T) {
    const glow = this.lit ? .8 + this.draw * 3.6 + Math.sin(T * 5 + this.phase) * .15 : 0;
    this.ember.material.emissiveIntensity = glow;
    this.glow.visible = this.lit; this.glow.material.opacity = .22 + this.draw * .6; this.glow.scale.setScalar(this.k.r * (6 + this.draw * 7));
    if (!this.lit) return false;
    const d = Math.min((this.k.idle + this.k.burn * this.draw) * dt, this.burnZ - this.min);
    this.burnZ -= d; this.ash += d * .85;
    if (this.burnZ <= this.min + 1e-6) { this.lit = false; this.spent = true; }
    this.refresh(); return this.ash > this.k.maxAsh;
  }
  dropAsh() { const a = this.ash; this.ash = 0; this.refresh(); return a; }
  stub() { this.lit = false; this.heat = 0; this.spent = true; this.ash = 0; this.refresh(); }
  dispose() { this.group.traverse((o) => { if (o instanceof Tube) o.geometry.dispose(); }); this.ember.material.dispose(); this.glow.material.dispose(); }
}

export class Pipe extends Smokable {
  constructor() {
    super('pipe'); this.unique = true; const g = this.group;
    this.grip.set(0, .002, .1); this.fuel = 1; this.tip.set(0, .03, .118);
    const stem = new THREE.CatmullRomCurve3([V(0, 0, .002), V(0, .001, .03), V(0, -.004, .07), V(0, -.008, .108)]);
    add(g, new THREE.TubeGeometry(stem, 24, .0046, 10), M.black); add(g, new THREE.SphereGeometry(.0052, 12, 8).scale(1.2, .8, .7), M.black, 0, 0, .002);
    add(g, zCyl(.0062, .0066, .006), M.gold, 0, -.0045, .07);
    add(g, zCyl(.0062, .0085, .03), M.briar, 0, -.006, .076);
    add(g, new THREE.LatheGeometry([[0, -.02], [.010, -.0195], [.0165, -.012], [.0185, 0], [.0175, .016], [.0158, .029], [.0112, .0295], [.0108, .02]].map((p) => new THREE.Vector2(...p)), 28), M.briar, 0, 0, .118);
    this.weed = add(g, new THREE.CircleGeometry(.0112, 20).rotateX(-Math.PI / 2), M.tobacco, 0, .024, .118);
    this.hotM = emberMat(); this.glow = glowSprite(0xff5a18, .05); this.glow.position.set(0, .027, .118); g.add(this.glow);
  }
  get smolder() { return this.lit ? 5 : 0; }
  burn(dt, T) {
    this.weed.material = this.lit ? this.hotM : this.spent ? M.ash : M.tobacco;
    this.hotM.emissiveIntensity = .5 + this.draw * 3 + Math.sin(T * 4) * .1;
    this.glow.visible = this.lit; this.glow.material.opacity = .15 + this.draw * .55;
    if (this.lit) { this.fuel -= dt * (.0012 + .035 * this.draw); if (this.fuel <= 0) { this.lit = false; this.spent = true; } }
  }
  onHome() { if (this.fuel < .5) { this.fuel = 1; this.spent = false; this.heat = 0; this.lit = false; } }
}

export class Vape extends Smokable {
  constructor() {
    super('vape'); this.unique = true; const g = this.group; this.grip.set(0, 0, .055); this.tip.set(0, 0, .112);
    const body = std({ color: 0x27304a, metalness: .75, roughness: .32 });
    add(g, new THREE.RoundedBoxGeometry(.021, .013, .088, 4, .0055), body, 0, 0, .069);
    add(g, new THREE.RoundedBoxGeometry(.0135, .0075, .032, 3, .0034), M.black, 0, 0, .0155);
    add(g, new THREE.RoundedBoxGeometry(.0215, .0135, .003, 2, .001), M.gold, 0, 0, .03);
    this.led = std({ color: 0x0b1420, emissive: 0x38c8ff, emissiveIntensity: .4 });
    add(g, new THREE.RoundedBoxGeometry(.0022, .001, .034, 2, .0004), this.led, 0, .0066, .08);
  }
  get ready() { return true; }
  burn(dt, T) { this.led.emissiveIntensity = .4 + this.draw * 5 + Math.sin(T * 2) * .15; }
}

export class HookahHose extends Smokable {
  constructor() {
    super('hookah'); this.unique = true; const g = this.group; this.grip.set(0, 0, .085); this.tip.set(0, 0, .17); this.noLips = true;
    add(g, zCyl(.0042, .006, .04), M.gold); add(g, zCyl(.0075, .0095, .105), M.briar, 0, 0, .04); add(g, zCyl(.0105, .0085, .025), M.gold, 0, 0, .145);
    for (const z of [.05, .13]) add(g, new THREE.TorusGeometry(.0092, .0012, 6, 20), M.gold, 0, 0, z);
  }
  get ready() { return true; }
  burn() {}
}

export class Lighter extends Item {
  constructor() {
    super('lighter'); this.unique = true; const g = this.group; this.grip.set(0, -.006, .004); this.wick = V(0, .021, 0); this.onT = 0; this.open = 0; this.on = false;
    const art = canvasTexture(256, 256, (c) => { c.fillStyle = '#b9bdc6'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#4b5260'; c.lineWidth = 6; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(128, 150, 22 + i * 17, Math.PI, 0); c.stroke(); } c.fillStyle = '#4b5260'; c.font = `800 40px ${FONT}`; c.textAlign = 'center'; c.fillText('CIGA', 128, 208); });
    const face = std({ map: art, metalness: .9, roughness: .28 });
    const box = new THREE.RoundedBoxGeometry(.036, .035, .0125, 4, .0028);
    add(g, box, M.steel, 0, -.0105, 0);
    for (const s of [1, -1]) { const p = add(g, new THREE.PlaneGeometry(.029, .029), face, 0, -.0105, s * .0064); if (s < 0) p.rotation.y = Math.PI; }
    add(g, new THREE.BoxGeometry(.017, .013, .009), M.steel, 0, .0125, 0);
    add(g, new THREE.CylinderGeometry(.0035, .0035, .005, 14).rotateX(Math.PI / 2), M.black, .0115, .0125, 0);
    this.lid = new THREE.Group(); this.lid.position.set(-.018, .0072, 0); g.add(this.lid);
    this.lidBox = add(this.lid, new THREE.RoundedBoxGeometry(.036, .0205, .0125, 4, .0028), M.steel, .018, .0104, 0);
  }
  burn(dt) { this.open += ((this.on || this.onT > 0 ? 1 : 0) - this.open) * Math.min(1, dt * 18); this.lid.rotation.z = this.open * 2.1; }
}

export class Match extends Item {
  constructor() {
    super('match'); const g = this.group; this.grip.set(0, 0, .007); this.wick = V(0, .001, .044); this.fuel = 14; this.on = false; this.used = false; this.armed = false;
    add(g, new THREE.BoxGeometry(.0021, .0021, .044), M.wood, 0, 0, .022);
    this.charred = add(g, new THREE.BoxGeometry(.0022, .0022, 1), M.char); this.charred.visible = false;
    this.bulb = add(g, new THREE.SphereGeometry(.0021, 10, 8).scale(1, 1, 1.35), M.red, 0, 0, .0445);
  }
  get lying() { return .0015; }
  burn(dt) {
    if (!this.on) return; this.fuel -= dt; const c = (1 - this.fuel / 14) * .03 + .002;
    this.charred.visible = true; this.charred.scale.z = c; this.charred.position.z = .0442 - c / 2; this.bulb.material = M.char; this.wick.z = .044 - c * .6;
    if (this.fuel <= 0) this.on = false;
  }
  dispose() {}
}

export class Cutter extends Item {
  constructor() {
    super('cutter'); this.unique = true; const g = this.group; this.grip.set(.026, 0, 0); this.hole = V(); this.snap = 0;
    add(g, new THREE.TorusGeometry(.0145, .0032, 8, 32).rotateX(Math.PI / 2), M.steel);
    for (const s of [1, -1]) add(g, new THREE.TorusGeometry(.0095, .0026, 8, 24).rotateX(Math.PI / 2), M.black, s * .026, 0, 0);
    this.blades = [1, -1].map((s) => add(g, new THREE.RingGeometry(.006, .013, 20, 1, s > 0 ? -1.2 : Math.PI - 1.2, 2.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe3ea, metalness: 1, roughness: .15, side: THREE.DoubleSide }), 0, .0004 * s, 0));
  }
  burn(dt) { this.snap = Math.max(0, this.snap - dt * 4); this.blades.forEach((b, i) => { b.position.x = (i ? 1 : -1) * Math.sin(this.snap * Math.PI) * .006; }); }
}
