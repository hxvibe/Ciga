// 피울 거리와 도구의 모델 + 연소 상태.
// 공통 규약: 입에 무는 끝 = 로컬 원점, +Z = 불 붙는 쪽, +Y = 위.
import * as THREE from '../vendor/three.js';
import { tex, nameTexture } from './textures.js';
import { Combustion, Heater } from './burn.js';
import { LighterMech } from './feel.js';
import { loadArt } from './art.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const MM = .001;
// 형태별 쥐는 위치(m)와 불이 붙는 데 걸리는 시간(초)
const FEEL = { stick: [.03, .8], slim: [.035, .7], superslim: [.038, .6], mini: [.026, .8], heated: [.018, 0], cigarillo: [.03, 1.6], cigar: [.045, 2.6], roll: [.02, .6] };

const std = (o) => new THREE.MeshStandardMaterial(o);
const T = { paper: tex.paper(), cork: tex.cork(), leaf: tex.leaf(), ash: tex.ash(), ember: tex.ember(), tobacco: tex.tobacco(), glow: tex.glow() };
export const M = {
  paper: std({ map: T.paper, roughness: .9 }), leaf: std({ map: T.leaf, roughness: .7 }), cork: std({ map: T.cork, roughness: .8 }),
  white: std({ color: 0xf3f1ec, roughness: .8 }), wood: std({ color: 0xb98652, roughness: .7 }),
  ash: std({ map: T.ash, roughness: 1 }), tobacco: std({ map: T.tobacco, roughness: 1 }), char: std({ color: 0x161210, roughness: 1 }),
  foam: std({ color: 0xe9e2d2, roughness: 1 }),
  steel: std({ color: 0xc4c8cf, metalness: .95, roughness: .22 }), gold: std({ color: 0xd9a94e, metalness: .9, roughness: .3 }),
  black: std({ color: 0x121214, roughness: .45 }), briar: std({ color: 0x5c2613, roughness: .28 }), red: std({ color: 0x9e1f22, roughness: .5 }),
};

const additive = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // 알파를 건드리지 않아 패스스루가 어두워지지 않는다
function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color, ...additive })); s.scale.setScalar(size); s.renderOrder = 5; return s;
}
const emberMat = () => std({ map: T.ember, color: 0x55392c, emissive: 0xff5a14, emissiveMap: T.ember, emissiveIntensity: 0, roughness: 1 });
const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
export const zCyl = (r0, r1, len, seg = 16) => new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2).translate(0, 0, len / 2);

// Z축을 따라 [a,b] 구간만 그리는 튜브. 타들어가도 텍스처가 늘어나지 않는다.
class Tube extends THREE.Mesh {
  constructor(r, mat, taper = 1, len = 1, seg = 16, whole = 0) { // whole: 도안 한 장을 이 길이에 걸쳐 입힌다
    const g = new THREE.BufferGeometry(), n = seg + 1;
    const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    super(g, mat); Object.assign(this, { r, taper, len, seg, whole });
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
    [a, b].forEach((z, k) => { const r = this.radiusAt(z); for (let i = 0; i < n; i++) { const q = k * n + i; p.setXYZ(q, o.getX(q) * r, o.getY(q) * r, z); uv.setY(q, this.whole ? 1 - z / this.whole : z / .024); } });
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

// 물리에 넘기는 값: 실제 무게(kg), 바람 받는 넓이(m²), 마찰, 튕김 (physics.js)
const HEAVY = { stick: .0008, slim: .0007, superslim: .0006, mini: .0007, heated: .0008, cigarillo: .0025, cigar: .011, roll: .0007 };

export class Smokable extends Item {
  constructor(product) {
    super('smoke'); this.product = product;
    this.mouth = V(); this.tip = V(); this.heat = 0; this.draw = 0; this.press = 0; this.mouthD = 9;
  }
}

export class Stick extends Smokable {
  constructor(product, art = null) {
    super(product); const g = this.group, { len, dia, filter } = product.size, [hold, light] = FEEL[product.form];
    this.r = dia / 2 * MM; this.len = len * MM; this.filterLen = filter * MM; this.lightTime = light; this.heated = product.form === 'heated';
    this.comb = new Combustion(product); this.grip.set(0, 0, hold); this.cut = product.form !== 'cigar'; this.used = false; this.phase = Math.random() * 9;
    const leaf = product.leaf || ['cigar', 'cigarillo'].includes(product.form), r = this.r, taper = product.form === 'roll' ? .8 : 1;
    if (art) this.artM = std({ map: art, roughness: .85 });
    const paper = this.artM || (leaf ? M.leaf : M.paper), tip = this.artM || (leaf ? M.leaf : product.form === 'stick' || product.form === 'mini' ? M.cork : M.white), whole = art ? this.len : 0;
    const tube = (k, mat, w = 0) => { const t = new Tube(r * k, mat, taper, this.len, 16, w); g.add(t); return t; };
    if (filter) { this.filter = tube(1.015, tip, whole); this.filter.range(0, this.filterLen); }
    this.body = tube(1, paper, whole); this.ember = tube(.97, emberMat()); this.ashT = tube(.92, M.ash);
    const disc = new THREE.CircleGeometry(1, 16);
    this.head = add(g, disc, filter ? M.foam : M.tobacco); this.head.rotation.y = Math.PI; this.head.scale.setScalar(r * taper);
    this.end = add(g, disc, M.tobacco); this.glow = glowSprite(0xff5a18, .03); g.add(this.glow);
    if (!this.cut) { this.cap = add(g, new THREE.SphereGeometry(r, 18, 8, 0, 6.2832, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, .75), M.leaf); this.mouth.z = -.005; }
    this.refresh();
  }
  get lit() { return this.comb.lit; }
  get spent() { return this.comb.spent || (this.heated && this.used); }
  get ready() { return this.lit && this.cut; }
  get smoke() { return this.product.smoke; }
  get smolder() { return this.lit; } // 끝에서 저절로 연기가 난다
  get spec() { const l = Math.max(this.filterLen, this.end.position.z), m = HEAVY[this.product.form] * (.25 + .75 * l / this.len); this.specLen = l; return { parts: [{ rod: [this.r, l], z: 0 }], mass: m, area: l * this.r * 2, friction: .45, bounce: .18, round: this.r, tool: false }; }
  get stale() { return Math.abs(this.specLen - Math.max(this.filterLen, this.end.position.z)) > .003; } // 타들어가 짧아졌다
  get burnZ() { return this.comb.left * MM; }
  snip() { this.cut = true; this.cap.visible = false; this.mouth.z = 0; }
  refresh() {
    const b = this.burnZ, ash = this.comb.ash * MM, burnt = this.comb.left < this.comb.len - 1e-6 || this.lit, e = burnt ? .0022 : 0;
    this.body.range(this.filterLen, b); this.ember.range(b, b + e); this.ashT.range(b + e, b + e + ash);
    this.end.position.z = b + e + ash; this.end.scale.setScalar(this.body.radiusAt(b) * (burnt ? .92 : .99));
    this.end.material = !burnt ? M.tobacco : ash > .001 ? M.ash : this.ember.material;
    this.tip.set(0, 0, b + e + ash); this.glow.position.z = b + e * .5;
  }
  burn(dt, T) {
    this.ember.material.emissiveIntensity = this.lit ? .8 + this.draw * 3.6 + Math.sin(T * 5 + this.phase) * .15 : 0;
    this.glow.visible = this.lit; this.glow.material.opacity = .22 + this.draw * .6; this.glow.scale.setScalar(this.r * (6 + this.draw * 7));
    if (!this.lit) return false;
    const { ashFull } = this.comb.step(dt, this.draw); this.refresh(); return ashFull;
  }
  dropAsh() { const a = this.comb.dropAsh(); this.refresh(); return a * MM; }
  stub() { this.comb.stub(); this.heat = 0; this.refresh(); }
  dispose() { this.group.traverse((o) => { if (o instanceof Tube) o.geometry.dispose(); }); this.head.geometry.dispose(); this.cap?.geometry.dispose(); this.ember.material.dispose(); this.glow.material.dispose(); this.artM?.dispose(); }
}

/* ---------- 갑 ---------- */
// 형태별 갑의 바깥 크기(mm)와 개비가 놓이는 줄. 규격을 받으면 바꾼다
const PACKS = { stick: [56, 88, 23, [7, 6, 7]], slim: [52, 88, 22, [7, 6, 7]], superslim: [57, 104, 15, [10, 10]], mini: [56, 74, 23, [7, 6, 7]], heated: [53, 49, 23, [7, 6, 7]], cigarillo: [50, 99, 12, [5]], cigar: [58, 135, 21, [3]], roll: [80, 88, 12, [10, 10]] };
export const packSize = (product) => { const [w, h, d] = PACKS[product.form]; return { w: w * MM, h: h * MM, d: d * MM }; };
const LID = .76; // 이 높이부터 뚜껑
function packBox(w, h, d, v0, v1) { // 재질 0: 옆면, 1: 앞, 2: 뒤
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; g.clearGroups(); g.addGroup(0, 24, 0); g.addGroup(24, 6, 1); g.addGroup(30, 6, 2);
  for (let i = 16; i < 24; i++) uv.setY(i, v0 + (v1 - v0) * uv.getY(i)); return g;
}

export class Pack extends Item {
  constructor(product) {
    super('pack'); this.product = product; this.left = product.count; this.rigid = true; this.lidK = 0; this.open = false; this.art = null;
    const { w, h, d } = Object.assign(this.size = packSize(product), {}), g = this.group, y = h * LID, rows = PACKS[product.form][3], r = product.size.dia / 2 * MM;
    this.sideM = std({ color: 0xf4f2ee, roughness: .55 }); this.frontM = std({ map: nameTexture(product.name, w / h), roughness: .55 }); this.backM = std({ color: 0xf4f2ee, roughness: .55 });
    const mats = [this.sideM, this.frontM, this.backM];
    this.meshes = [add(g, packBox(w, y, d, 0, LID), mats, 0, y / 2, 0)];
    this.lid = new THREE.Group(); this.lid.position.set(0, y, -d / 2); g.add(this.lid); this.meshes.push(add(this.lid, packBox(w, h - y, d, LID, 1), mats, 0, (h - y) / 2, d / 2));
    this.inner = add(g, new THREE.PlaneGeometry(w * .93, d * .86).rotateX(-Math.PI / 2), M.char, 0, y + .0004, 0); this.meshes.push(this.inner);
    this.spots = []; const pitch = rows.length > 1 ? (d - .003 - r * 2) / (rows.length - 1) : 0;
    rows.forEach((n, k) => { for (let i = 0; i < n; i++) this.spots.push(V((i - (n - 1) / 2) * r * 2.03, h - .004, (rows.length - 1) / 2 * pitch - k * pitch)); });
    const top = h - .004 - y; this.sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, top, 10).translate(0, -top / 2, 0), product.leaf || product.form.startsWith('cigar') ? M.leaf : product.form === 'stick' || product.form === 'mini' ? M.cork : M.white, this.spots.length);
    this.sticks.frustumCulled = false; g.add(this.sticks); this.setLeft(this.left);
    loadArt(product).then((art) => { if (this.gone || !art.isArt) return; this.art = art; if (art.front) this.frontM.map = art.front; if (art.back) { this.backM.map = art.back; this.backM.color.set(0xffffff); this.backM.needsUpdate = true; } if (art.side) { this.sideM.map = art.side; this.sideM.color.set(0xffffff); this.sideM.needsUpdate = true; } });
  }
  get spec() { const { w, h, d } = this.size; this.specLeft = this.left; return { parts: [{ box: [w / 2, h / 2, d / 2], c: [0, h / 2, 0] }], mass: .006 + (HEAVY[this.product.form] ?? .0008) * this.left, area: w * h, friction: .4, bounce: .12 }; }
  get stale() { return this.specLeft !== this.left; }
  setLeft(n) { this.left = n; const m = new THREE.Matrix4(); this.spots.forEach((p, i) => this.sticks.setMatrixAt(i, i < n ? m.makeTranslation(p.x, p.y, p.z) : m.makeScale(0, 0, 0))); this.sticks.instanceMatrix.needsUpdate = true; }
  topWorld(out = V()) { return out.set(0, this.size.h, 0).applyMatrix4(this.group.matrixWorld); }
  // 갑 겉면까지의 거리와 윗줄(개비가 나오는 곳)까지의 거리
  distances(p) {
    const l = this.group.worldToLocal(p.clone()), { w, h, d } = this.size, out = (x, a) => Math.max(0, Math.abs(x) - a);
    return { body: Math.hypot(out(l.x, w / 2), out(l.y - h / 2, h / 2), out(l.z, d / 2)), top: Math.hypot(out(l.x, w / 2), out(l.y - h, .012), out(l.z, d / 2)) };
  }
  tick(dt) { const k = this.lidK; this.lidK += ((this.open ? 1 : 0) - k) * Math.min(1, dt * 14); this.lid.rotation.x = -this.lidK * 2.1; this.sticks.visible = this.inner.visible = this.lidK > .02; }
  dispose() { this.gone = true; for (const m of this.meshes) m.geometry.dispose(); this.sticks.geometry.dispose(); this.sticks.dispose(); for (const m of [this.sideM, this.frontM, this.backM]) { m.map?.dispose(); m.dispose(); } this.art?.stick?.dispose(); }
}

/* ---------- 가열식 기기 ---------- */
export const HOLE = .025; // 물리는 끝에서 기기 입구까지
export class HeatDevice extends Smokable {
  constructor() {
    super(null); this.unique = true; this.noLips = true; this.isDevice = true; this.name = null; this.stick = null; this.heater = new Heater(); const g = this.group; this.grip.set(0, 0, .07); this.tip.set(0, 0, .125);
    const body = std({ color: 0x2c3038, metalness: .55, roughness: .38 });
    add(g, new THREE.RoundedBoxGeometry(.017, .0155, .1, 5, .007), body, 0, 0, HOLE + .05); add(g, new THREE.CircleGeometry(.0042, 18).rotateY(Math.PI), M.char, 0, 0, HOLE - .0003);
    this.led = std({ color: 0x0b1420, emissive: 0xffffff, emissiveIntensity: 0 }); add(g, new THREE.RoundedBoxGeometry(.0024, .001, .03, 2, .0004), this.led, 0, .0076, .075);
    g.visible = false;
  }
  get spec() { return { parts: [{ box: [.0085, .00775, .05], c: [0, 0, HOLE + .05] }], mass: .055, area: .0017, friction: .35, bounce: .15, tool: true }; }
  get ready() { return this.heater.state === 'ready'; }
  get lit() { return false; }
  get spent() { return this.heater.state === 'done'; }
  get smoke() { return this.stick.product.smoke; }
  load(stick) { this.stick = stick; this.product = stick.product; this.heater.insert(); this.group.add(stick.group); stick.group.position.set(0, 0, 0); stick.group.quaternion.identity(); stick.state = 'inserted'; }
  unload() { const s = this.stick; if (['ready', 'done'].includes(this.heater.state)) s.used = true; this.heater.eject(); this.stick = null; return s; }
  burn(dt, T) {
    const before = this.heater.state; this.heater.step(dt, this.draw); const s = this.heater.state;
    this.led.emissiveIntensity = s === 'heating' ? .8 + Math.sin(T * 7) * .7 : s === 'ready' ? 1.4 + this.draw * 2 : 0; this.led.emissive.set(s === 'heating' ? 0xffb060 : 0xffffff);
    if (s !== before) this.changed = s;
    return false;
  }
}

export class Lighter extends Item {
  constructor() {
    super('lighter'); this.unique = true; const g = this.group; this.grip.set(0, -.006, .004); this.wick = V(0, .021, 0); this.open = 0; this.rigid = true; this.mech = new LighterMech();
    const face = std({ color: 0xb4b8c1, metalness: .9, roughness: .34 });
    const box = new THREE.RoundedBoxGeometry(.036, .035, .0125, 4, .0028);
    add(g, box, M.steel, 0, -.0105, 0);
    for (const s of [1, -1]) { const p = add(g, new THREE.PlaneGeometry(.029, .029), face, 0, -.0105, s * .0064); if (s < 0) p.rotation.y = Math.PI; }
    add(g, new THREE.BoxGeometry(.017, .013, .009), M.steel, 0, .0125, 0);
    add(g, new THREE.CylinderGeometry(.0035, .0035, .005, 14).rotateX(Math.PI / 2), M.black, .0115, .0125, 0);
    this.lid = new THREE.Group(); this.lid.position.set(-.018, .0072, 0); g.add(this.lid);
    this.lidBox = add(this.lid, new THREE.RoundedBoxGeometry(.036, .0205, .0125, 4, .0028), M.steel, .018, .0104, 0);
  }
  get spec() { return { parts: [{ box: [.018, .0275, .00625], c: [0, -.0005, 0] }], mass: .057, area: .002, friction: .3, bounce: .22, tool: true, metal: true }; }
  get on() { return this.mech.state === 'lit'; }
  burn(dt) { this.open += ((this.mech.state === 'closed' ? 0 : 1) - this.open) * Math.min(1, dt * 22); this.lid.rotation.z = this.open * 2.1; }
}

export class Match extends Item {
  constructor() {
    super('match'); const g = this.group; this.grip.set(0, 0, .007); this.wick = V(0, .001, .044); this.fuel = 14; this.on = false; this.used = false; this.armed = false;
    add(g, new THREE.BoxGeometry(.0021, .0021, .044), M.wood, 0, 0, .022);
    this.charred = add(g, new THREE.BoxGeometry(.0022, .0022, 1), M.char); this.charred.visible = false;
    this.bulb = add(g, new THREE.SphereGeometry(.0021, 10, 8).scale(1, 1, 1.35), M.red, 0, 0, .0445);
  }
  get spec() { return { parts: [{ box: [.00105, .00105, .0225], c: [0, 0, .0225] }], mass: .00018, area: 9.5e-5, friction: .5, bounce: .2, tool: false }; }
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
  get spec() { return { parts: [{ box: [.013, .0032, .0175], c: [0, 0, 0] }, { box: [.0345, .0026, .0085], c: [0, 0, 0] }], mass: .04, area: .0018, friction: .3, bounce: .25, tool: true, metal: true }; }
  burn(dt) { this.snap = Math.max(0, this.snap - dt * 4); this.blades.forEach((b, i) => { b.position.x = (i ? 1 : -1) * Math.sin(this.snap * Math.PI) * .006; }); }
}
