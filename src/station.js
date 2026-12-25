// 트레이: 진열, 재떨이, 도구 자리, 안내판. 원점 = 트레이 윗면 중앙, +Z = 사용자 쪽.
import * as THREE from '../vendor/three.js';
import { tex, packTexture, labelTexture, FONT } from './textures.js';
import { KINDS, KIND_IDS, M, skinOf, tipOf, zCyl } from './items.js';

export const TRAY = { w: .98, d: .46 };
export const ASH = { pos: new THREE.Vector3(.02, 0, .08), rim: .056, floor: .007, top: .028 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial(o);

export class Station extends THREE.Group {
  constructor() {
    super();
    const add = (geo, mat, x = 0, y = 0, z = 0, parent = this) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    this.add_ = add;
    const wood = std({ map: tex.wood(), roughness: .5 }), dark = std({ color: 0x2a1910, roughness: .55 });
    add(new THREE.BoxGeometry(TRAY.w, .012, TRAY.d), wood, 0, -.006, 0);
    for (const s of [1, -1]) {
      add(new THREE.RoundedBoxGeometry(TRAY.w + .016, .024, .012, 3, .004), dark, 0, -.002, s * (TRAY.d / 2 + .002));
      add(new THREE.RoundedBoxGeometry(.012, .024, TRAY.d, 3, .004), dark, s * (TRAY.w / 2 + .002), -.002, 0);
    }
    // VR용 탁자 다리
    this.table = new THREE.Group(); this.add(this.table);
    this.leg = add(new THREE.CylinderGeometry(.035, .045, 1, 20).translate(0, -.5, 0), dark, 0, -.012, 0, this.table);
    this.foot = add(new THREE.CylinderGeometry(.24, .27, .025, 36), dark, 0, 0, 0, this.table);

    const shadow = new THREE.MeshBasicMaterial({ map: tex.shadow(), transparent: true, depthWrite: false, opacity: .8 });
    const blob = (x, z, w, d) => { const m = add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), shadow, x, .0006, z); m.renderOrder = -1; };

    // 이동 손잡이
    this.handleLocal = V(0, .012, TRAY.d / 2 + .028);
    this.handleM = std({ color: 0xd9a94e, metalness: .85, roughness: .35, emissive: 0xffa030, emissiveIntensity: 0 });
    add(new THREE.CapsuleGeometry(.007, .15, 6, 14).rotateZ(Math.PI / 2), this.handleM, ...this.handleLocal.toArray());
    for (const s of [1, -1]) add(new THREE.CylinderGeometry(.004, .004, .024, 8).rotateX(Math.PI / 2), this.handleM, s * .06, .009, TRAY.d / 2 + .014);

    /* 진열 */
    this.dispensers = [];
    const disp = (id, x, y, z, hx, hy, hz) => this.dispensers.push({ id, c: V(x, y, z), h: V(hx, hy, hz) });
    const label = (text, x, z, w = .062) => { const m = add(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: labelTexture(text) }), x, .006, z); m.rotation.x = -.9; };
    const inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach(([p, r], i) => { o.position.set(...p); o.rotation.set(...(r || [0, 0, 0])); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); this.add(m); return m; };

    const packs = [['king', -.415, packTexture('클래식', 'KING SIZE', '#8f1d22', '#fff3df', '#e8c07a'), 0x8f1d22], ['slim', -.33, packTexture('슬림', 'SUPER SLIM', '#e9e4da', '#2a2a33', '#b18a5a'), 0xe9e4da], ['menthol', -.245, packTexture('멘솔', 'CAPSULE', '#0f5b48', '#effff8', '#7be0b8'), 0x0f5b48]];
    for (const [id, x, map, color] of packs) {
      const k = KINDS[id], z = -.13, side = std({ color, roughness: .5 }), front = std({ map, roughness: .5 });
      blob(x, z, .1, .06);
      add(new THREE.BoxGeometry(.056, .07, .023), [side, side, side, side, front, front], x, .035, z);
      add(new THREE.BoxGeometry(.05, .001, .018), M.char, x, .0702, z);
      const lid = add(new THREE.BoxGeometry(.056, .021, .023), side, x, .083, z - .0205); lid.rotation.x = -1.15;
      const list = []; const n = Math.floor(.05 / (k.r * 2.1));
      for (let r = 0; r < 2; r++) for (let i = r; i < n; i++) list.push([[x - .025 + k.r + i * k.r * 2.08, .058 + (r ? .004 : 0), z + (r ? .004 : -.004)], [-Math.PI / 2, 0, 0]]);
      inst(zCyl(k.r, k.r, .024, 10), tipOf(id), list);
      disp(id, x, .07, z, .03, .022, .016); label(k.name, x, z + .042);
    }
    // 틴 케이스 / 시가 상자
    const tray = (id, x, w, len, n, box) => {
      const k = KINDS[id], z = -.13, d = len + .012; blob(x, z, w * 1.6, d * 1.5);
      add(new THREE.BoxGeometry(w, .004, d), box, x, .002, z);
      for (const s of [1, -1]) { add(new THREE.BoxGeometry(w, .016, .003), box, x, .008, z + s * d / 2); add(new THREE.BoxGeometry(.003, .016, d + .003), box, x + s * w / 2, .008, z); }
      const lid = add(new THREE.BoxGeometry(w + .003, .003, d * .62), box, x, .016 + d * .3, z - d / 2 - .012); lid.rotation.x = Math.PI / 2 - .2;
      const list = Array.from({ length: n }, (_, i) => [[x + (i - (n - 1) / 2) * k.r * 2.35, .004 + k.r, z + len / 2]]).map(([p]) => [p, [0, Math.PI, 0]]);
      inst(zCyl(k.r * (k.cone || 1), k.r, len, 12), skinOf(id), list);
      if (k.filter) inst(zCyl(k.r * 1.03, k.r * 1.03, k.filter, 12), tipOf(id), list);
      if (k.cut) inst(zCyl(k.r * 1.04, k.r * 1.04, .015, 14).translate(0, 0, .026), M.red, list);
      disp(id, x, .012, z, w / 2, .014, d / 2); label(k.name, x, z + d / 2 + .013);
    };
    tray('roll', -.135, .062, .072, 6, std({ color: 0x3b4d5c, metalness: .7, roughness: .4 }));
    tray('cigarillo', -.045, .072, .092, 5, std({ color: 0xa88a4a, metalness: .75, roughness: .35 }));
    tray('cigar', .075, .1, .138, 4, std({ map: tex.wood('#7a3f1f'), roughness: .45 }));

    // 성냥갑
    this.matchbox = { c: V(.27, .009, .1), h: V(.028, .009, .019) };
    blob(.27, .1, .09, .07);
    const mb = this.matchbox.c, strikeM = std({ color: 0x4a2a22, roughness: 1 }), mbTop = std({ map: labelTexture('성 냥', { w: 256, h: 160, bg: '#d8b14a', fg: '#7c1a14', size: 72 }), roughness: .8 }), mbSide = std({ color: 0xd8b14a, roughness: .8 });
    add(new THREE.BoxGeometry(.056, .017, .038), [mbSide, mbSide, mbTop, mbSide, strikeM, strikeM], mb.x, mb.y, mb.z);
    add(new THREE.BoxGeometry(.016, .012, .034), M.white, mb.x - .034, mb.y, mb.z);
    inst(new THREE.SphereGeometry(.0021, 8, 6), M.red, Array.from({ length: 8 }, (_, i) => [[mb.x - .037, .0155, mb.z - .013 + i * .0037]]));
    label('성냥', mb.x, .142); label('라이터', .185, .142); label('커터', -.09, .142); label('파이프', -.37, .142); label('전자담배', -.215, .142, .07);

    // 재떨이
    const pts = [[0, 0], [.05, 0], [.06, .006], [.063, .024], [.0615, .028], [.054, .028], [.0505, .023], [.047, .009], [.043, .007], [0, .007]].map((p) => new THREE.Vector2(...p));
    add(new THREE.LatheGeometry(pts, 48), std({ color: 0x20333a, roughness: .16, metalness: .15, side: THREE.DoubleSide }), ...ASH.pos.toArray()); blob(ASH.pos.x, ASH.pos.z, .19, .19);
    this.pile = add(new THREE.SphereGeometry(.03, 20, 8, 0, 6.2832, 0, Math.PI / 2), M.ash, ASH.pos.x, ASH.floor, ASH.pos.z); this.ashAmount = 0; this.setAsh(0);
    this.notches = [.75, -.75, 2.2].map((a) => ({ a, item: null }));

    // 물담배 본체
    const hx = .385, hz = -.115; this.hookahPos = V(hx, 0, hz); blob(hx, hz, .2, .2); label('물담배', hx - .01, hz + .085);
    const glass = std({ color: 0x3c7fb8, transparent: true, opacity: .42, roughness: .06, metalness: .1, depthWrite: false });
    const lathe = (p, m, y = 0) => add(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), 32), m, hx, y, hz);
    lathe([[0, .002], [.044, .002], [.054, .02], [.05, .05], [.028, .078], [.016, .1], [.018, .118]], glass);
    lathe([[0, .004], [.043, .004], [.051, .02], [.047, .048], [0, .048]], std({ color: 0x9fd4f2, transparent: true, opacity: .4, roughness: .05, depthWrite: false }));
    lathe([[.02, .112], [.02, .122], [.009, .128], [.007, .15], [.013, .162], [.007, .175], [.007, .2], [.012, .208], [.006, .215], [.006, .235]], M.gold);
    lathe([[.006, .235], [.045, .232], [.05, .238], [.045, .236], [.006, .24]], M.gold);
    lathe([[.006, .24], [.011, .248], [.022, .262], [.023, .276], [.018, .277], [0, .272]], std({ color: 0x8c3a26, roughness: .5 }));
    this.coal = std({ color: 0x2a1a14, emissive: 0xff4a10, emissiveIntensity: 1, roughness: 1 }); this.coalPos = V(hx, .285, hz);
    for (let i = 0; i < 3; i++) { const c = add(new THREE.BoxGeometry(.012, .009, .012), this.coal, hx + Math.cos(i * 2.1) * .009, .281, hz + Math.sin(i * 2.1) * .009); c.rotation.y = i; }
    this.port = V(hx - .02, .14, hz + .012); const pm = add(zCyl(.005, .005, .022), M.gold, hx, .14, hz); pm.lookAt(this.port);
    this.bubbles = Array.from({ length: 7 }, () => { const b = add(new THREE.SphereGeometry(.0035, 8, 6), std({ color: 0xffffff, transparent: true, opacity: .7 }), hx, .01, hz); b.visible = false; b.userData.t = Math.random(); return b; });
    this.buildHose();

    // 버튼
    this.buttons = [['정리', .372, 'reset'], ['소리', .44, 'mute']].map(([t, x, id]) => {
      const m = add(new THREE.RoundedBoxGeometry(.052, .014, .034, 3, .004), dark, x, .008, .13), l = add(new THREE.PlaneGeometry(.044, .022).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: labelTexture(t, { w: 128, h: 64, bg: '#2a1910' }) }), 0, .0074, 0, m);
      return { id, mesh: m, label: l, c: V(x, .012, .13), down: false };
    });

    this.buildBoard();
  }

  setAsh(v) { this.ashAmount = Math.min(1, v); const s = .25 + .95 * Math.sqrt(this.ashAmount); this.pile.visible = this.ashAmount > .002; this.pile.scale.set(s, .06 + .16 * this.ashAmount, s); }

  buildHose() {
    this.hSeg = 36; this.hRad = 7; const n = (this.hSeg + 1) * (this.hRad + 1), g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i < this.hSeg; i++) for (let k = 0; k < this.hRad; k++) { const a = i * (this.hRad + 1) + k, b = a + this.hRad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setIndex(idx); this.hose = new THREE.Mesh(g, std({ color: 0x5b1f38, roughness: .55 })); this.hose.frustumCulled = false; this.add(this.hose); this.hoseEnd = V(9, 9, 9);
  }
  // end/dir: 손잡이 꼬리의 위치와 바깥 방향 (트레이 로컬)
  updateHose(end, dir) {
    if (this.hoseEnd.distanceToSquared(end) < 1e-8) return; this.hoseEnd.copy(end);
    const A = this.port, out = V(-.82, 0, .5), d = A.distanceTo(end), slack = Math.max(0, .75 - d);
    const c1 = A.clone().addScaledVector(out, .08 + slack * .14), c2 = end.clone().addScaledVector(dir, .06 + slack * .12);
    c1.y -= slack * .12; c2.y -= slack * .22;
    const curve = new THREE.CubicBezierCurve3(A, c1, c2, end), p = V(), t = V(), x = V(1, 0, 0), y = V(), P = this.hose.geometry.attributes.position, N = this.hose.geometry.attributes.normal;
    for (let i = 0; i <= this.hSeg; i++) {
      curve.getPoint(i / this.hSeg, p); curve.getTangent(i / this.hSeg, t);
      const over = Math.abs(p.x) < TRAY.w / 2 + .01 && Math.abs(p.z) < TRAY.d / 2 + .01; if (over && p.y < .006) p.y = .006;
      x.addScaledVector(t, -x.dot(t)).normalize(); y.crossVectors(t, x);
      for (let k = 0; k <= this.hRad; k++) {
        const a = k / this.hRad * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = i * (this.hRad + 1) + k, r = .0052 + (i % 2) * .0006;
        const nx = x.x * c + y.x * s, ny = x.y * c + y.y * s, nz = x.z * c + y.z * s;
        N.setXYZ(q, nx, ny, nz); P.setXYZ(q, p.x + nx * r, p.y + ny * r, p.z + nz * r);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }

  updateHookah(dt, draw) {
    this.coal.emissiveIntensity = .9 + draw * 3;
    for (const b of this.bubbles) {
      b.visible = draw > .1; if (!b.visible) continue;
      b.userData.t += dt * 2.4; if (b.userData.t > 1) { b.userData.t %= 1; const a = Math.random() * 6.28; b.userData.x = Math.cos(a) * .018; b.userData.z = Math.sin(a) * .018; }
      b.position.set(this.hookahPos.x + (b.userData.x || 0), .008 + b.userData.t * .04, this.hookahPos.z + (b.userData.z || 0));
    }
  }

  buildBoard() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.bctx = c.getContext('2d');
    this.btex = new THREE.CanvasTexture(c); this.btex.colorSpace = THREE.SRGBColorSpace; this.btex.anisotropy = 4;
    const g = new THREE.Group(); g.position.set(-.05, .275, -.262); g.rotation.x = -.14; this.add(g);
    this.add_(new THREE.RoundedBoxGeometry(.6, .31, .01, 3, .004), std({ color: 0x2a1910, roughness: .5 }), 0, 0, -.0065, g);
    this.add_(new THREE.PlaneGeometry(.58, .29), new THREE.MeshBasicMaterial({ map: this.btex, toneMapped: false }), 0, 0, 0, g);
    for (const s of [1, -1]) this.add_(new THREE.CylinderGeometry(.005, .005, .28, 8), M.gold, s * .24, .13, -.262 + .02);
  }
  drawBoard({ title, sub, hint, tried, stats }) {
    const key = title + sub + hint + tried.join() + stats; if (key === this.bkey) return; this.bkey = key;
    const g = this.bctx; g.fillStyle = '#191310'; g.fillRect(0, 0, 1024, 512); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#f7e6c8'; g.font = `800 62px ${FONT}`; g.fillText(title, 44, 92); const tw = g.measureText(title).width;
    g.fillStyle = '#c69b62'; g.font = `500 32px ${FONT}`; g.fillText(sub, 44 + tw + 24, 90, 930 - tw);
    g.fillStyle = '#fff'; g.font = `500 41px ${FONT}`; let y = 172;
    for (const para of hint.split('\n')) {
      let line = ''; for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > 936) { g.fillText(line, 44, y); y += 56; line = w; } else line = t; }
      g.fillText(line, 44, y); y += 56;
    }
    g.fillStyle = '#3a2a1e'; g.fillRect(44, 384, 936, 2);
    KIND_IDS.forEach((id, i) => {
      const on = tried.includes(id), x = 44 + (i % 9) * 105.5; g.fillStyle = on ? '#e59a3c' : '#2b211b'; g.beginPath(); g.roundRect(x, 402, 96, 40, 8); g.fill();
      g.fillStyle = on ? '#1a0f06' : '#8f7f70'; g.font = `700 22px ${FONT}`; g.textAlign = 'center'; g.fillText(KINDS[id].name, x + 48, 430, 88);
    });
    g.textAlign = 'left'; g.fillStyle = '#b8a48c'; g.font = `500 27px ${FONT}`; g.fillText(stats, 44, 486);
    this.btex.needsUpdate = true;
  }

  setHeight(y) { this.leg.scale.y = Math.max(.05, y - .02); this.foot.position.y = -y + .0125; }
}
