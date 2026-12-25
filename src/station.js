// 트레이: 진열, 재떨이, 도구 자리, 안내판. 원점 = 트레이 윗면 중앙, +Z = 사용자 쪽.
import * as THREE from '../vendor/three.js';
import { tex, labelTexture, FONT } from './textures.js';
import { M } from './items.js';
import { TRICKS } from './tricks.js';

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

    const label = (text, x, z, w = .062) => { const m = add(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: labelTexture(text) }), x, .006, z); m.rotation.x = -.9; };
    const inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); this.add(m); return m; };
    // 갑을 놓는 네 자리
    this.slots = [-.42, -.34, -.26, -.18].map((x) => ({ pos: V(x, 0, -.12), item: null }));
    const mat = std({ color: 0x1d1411, roughness: .95 }); add(new THREE.BoxGeometry(.33, .002, .05), mat, -.3, .001, -.12);

    // 성냥갑
    this.matchbox = { c: V(.27, .009, .1), h: V(.028, .009, .019) };
    blob(.27, .1, .09, .07);
    const mb = this.matchbox.c, strikeM = std({ color: 0x4a2a22, roughness: 1 }), mbTop = std({ map: labelTexture('성 냥', { w: 256, h: 160, bg: '#d8b14a', fg: '#7c1a14', size: 72 }), roughness: .8 }), mbSide = std({ color: 0xd8b14a, roughness: .8 });
    add(new THREE.BoxGeometry(.056, .017, .038), [mbSide, mbSide, mbTop, mbSide, strikeM, strikeM], mb.x, mb.y, mb.z);
    add(new THREE.BoxGeometry(.016, .012, .034), M.white, mb.x - .034, mb.y, mb.z);
    inst(new THREE.SphereGeometry(.0021, 8, 6), M.red, Array.from({ length: 8 }, (_, i) => [mb.x - .037, .0155, mb.z - .013 + i * .0037]));
    label('성냥', mb.x, .142); label('라이터', .185, .142); label('시가 커터', -.1, .142, .07);
    this.deviceLabel = add(new THREE.PlaneGeometry(.13, .0217), new THREE.MeshBasicMaterial({ map: labelTexture('', { w: 384, h: 64 }) }), .05, .006, -.075); this.deviceLabel.rotation.x = -.9; this.deviceLabel.visible = false;

    // 재떨이
    const pts = [[0, 0], [.05, 0], [.06, .006], [.063, .024], [.0615, .028], [.054, .028], [.0505, .023], [.047, .009], [.043, .007], [0, .007]].map((p) => new THREE.Vector2(...p));
    add(new THREE.LatheGeometry(pts, 48), std({ color: 0x20333a, roughness: .16, metalness: .15, side: THREE.DoubleSide }), ...ASH.pos.toArray()); blob(ASH.pos.x, ASH.pos.z, .19, .19);
    this.pile = add(new THREE.SphereGeometry(.03, 20, 8, 0, 6.2832, 0, Math.PI / 2), M.ash, ASH.pos.x, ASH.floor, ASH.pos.z); this.ashAmount = 0; this.setAsh(0);
    this.notches = [.75, -.75, 2.2].map((a) => ({ a, item: null }));

    // 버튼
    this.buttons = [['shelf', '진열장', .37, .06], ['reset', '정리', .44, .06], ['mute', '소리', .37, .115], ['prop', '소품', .44, .115], ['putdown', '내려놓기', .405, .175]].map(([id, t, x, z]) => {
      const w = id === 'putdown' ? .11 : .058, m = add(new THREE.RoundedBoxGeometry(w, .014, .038, 3, .004), dark, x, .008, z), l = add(new THREE.PlaneGeometry(w * .86, .026).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: labelTexture(t, { w: id === 'putdown' ? 256 : 128, h: 64, bg: '#2a1910' }) }), 0, .0074, 0, m);
      m.visible = id !== 'putdown'; return { id, mesh: m, label: l, c: V(x, .012, z), hx: w / 2, down: false };
    });

    // 기술 카드
    const c = document.createElement('canvas'); c.width = 768; c.height = 432; this.cctx = c.getContext('2d'); this.ctex = new THREE.CanvasTexture(c); this.ctex.colorSpace = THREE.SRGBColorSpace; this.ctex.anisotropy = 4;
    this.card = new THREE.Group(); this.card.position.set(-.385, .05, .1); this.card.rotation.set(-.62, .3, 0, 'YXZ'); this.add(this.card); this.cardDown = false;
    add(new THREE.RoundedBoxGeometry(.166, .096, .004, 3, .002), dark, 0, 0, -.0025, this.card); add(new THREE.PlaneGeometry(.16, .09), new THREE.MeshBasicMaterial({ map: this.ctex, toneMapped: false }), 0, 0, 0, this.card);
    this.trick = 0; this.drawCard();

    this.buildBoard();
  }

  // 물건이 부딪히는 곳: 나무판과 테두리, 재떨이(둥근 벽을 열여섯 조각으로), 성냥갑, 안내판, 카드, 단추
  solids() {
    const wood = { friction: .45, bounce: .22 }, glass = { friction: .3, bounce: .3 }, { w, d } = TRAY, L = [{ h: [w / 2, .015, d / 2], c: [0, -.015, 0], ...wood }]; for (const s of [1, -1]) L.push({ h: [w / 2 + .008, .012, .006], c: [0, -.002, s * (d / 2 + .002)], ...wood }, { h: [.006, .012, d / 2], c: [s * (w / 2 + .002), -.002, 0], ...wood }, { h: [.005, .14, .005], c: [s * .24, .13, -.285], ...wood });
    const P = ASH.pos, N = 16, R = .0565; L.push({ h: [.036, ASH.floor / 2, .036], c: [P.x, ASH.floor / 2, P.z], ...glass }, { h: [.036, ASH.floor / 2, .036], c: [P.x, ASH.floor / 2, P.z], turn: Math.PI / 4, ...glass }); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; L.push({ h: [R * Math.tan(Math.PI / N) + .001, .014, .006], c: [P.x + Math.sin(a) * R, .014, P.z + Math.cos(a) * R], turn: a, ...glass }); }
    const m = this.matchbox; L.push({ h: m.h.toArray(), c: m.c.toArray(), friction: .7, bounce: .1 }, { h: [.3, .155, .006], c: [0, .275, -.268], ...wood }, { h: [.08, .045, .012], c: [-.385, .045, .09], turn: .3, ...wood }); for (const b of this.buttons) if (b.id !== 'putdown') L.push({ h: [b.hx, .007, .019], c: [b.c.x, .008, b.c.z], ...wood }); return L;
  }

  setAsh(v) { this.ashAmount = Math.min(1, v); const s = .25 + .95 * Math.sqrt(this.ashAmount); this.pile.visible = this.ashAmount > .002; this.pile.scale.set(s, .06 + .16 * this.ashAmount, s); }

  nextTrick() { this.trick = (this.trick + 1) % TRICKS.length; this.drawCard(); }
  drawCard() {
    const g = this.cctx, t = TRICKS[this.trick]; g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 768, 432); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#7a4a1c'; g.font = `600 34px ${FONT}`; g.fillText('연기 기술', 40, 62); g.textAlign = 'right'; g.fillText(`${this.trick + 1}/${TRICKS.length}`, 728, 62); g.textAlign = 'left';
    g.fillStyle = '#1b130c'; g.font = `800 66px ${FONT}`; g.fillText(t.name, 40, 150); g.font = `500 42px ${FONT}`; wrap(g, t.how, 40, 224, 690, 56);
    g.fillStyle = '#8b7a62'; g.font = `500 30px ${FONT}`; g.fillText('손끝으로 누르면 다음 기술', 40, 402); this.ctex.needsUpdate = true;
  }
  showDevice(name) { const m = this.deviceLabel; m.visible = !!name; if (!name || this.deviceName === name) return; this.deviceName = name; m.material.map.dispose(); m.material.map = labelTexture(name, { w: 384, h: 64, size: 38 }); }

  buildBoard() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.bctx = c.getContext('2d');
    this.btex = new THREE.CanvasTexture(c); this.btex.colorSpace = THREE.SRGBColorSpace; this.btex.anisotropy = 4;
    const g = new THREE.Group(); g.position.set(0, .275, -.262); g.rotation.x = -.14; this.add(g);
    this.add_(new THREE.RoundedBoxGeometry(.6, .31, .01, 3, .004), std({ color: 0x2a1910, roughness: .5 }), 0, 0, -.0065, g);
    this.add_(new THREE.PlaneGeometry(.58, .29), new THREE.MeshBasicMaterial({ map: this.btex, toneMapped: false }), 0, 0, 0, g);
    this.buildGauge(g);
    for (const s of [1, -1]) this.add_(new THREE.CylinderGeometry(.005, .005, .28, 8), M.gold, s * .24, .13, -.285);
  }
  // 안내판 아래의 숨 막대. 마이크가 얼마나 듣는지, 방금 무엇으로 들었는지 보여 준다
  buildGauge(g) {
    const m = this.gauge = new THREE.Group(), flat = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), W = .25; m.position.set(-.14, -.118, .001); g.add(m); m.visible = false;
    this.add_(new THREE.PlaneGeometry(W, .012), flat(0x3a2d22), 0, 0, 0, m); this.gFill = this.add_(new THREE.PlaneGeometry(W, .012).translate(W / 2, 0, 0), flat(0x9a6a34), -W / 2, 0, .0006, m); this.gMark = this.add_(new THREE.PlaneGeometry(.002, .02), flat(0xf7e6c8), 0, 0, .0012, m); this.gW = W;
    const c = document.createElement('canvas'); c.width = 512; c.height = 64; this.nctx = c.getContext('2d'); this.ntex = new THREE.CanvasTexture(c); this.ntex.colorSpace = THREE.SRGBColorSpace; this.add_(new THREE.PlaneGeometry(.27, .03375), new THREE.MeshBasicMaterial({ map: this.ntex, toneMapped: false }), .275, 0, 0, m);
  }
  drawGauge(v) {
    this.gauge.visible = !!v; if (!v) return; this.gFill.scale.x = Math.max(.001, v.fill); this.gFill.material.color.set(v.on ? 0xffb964 : 0x9a6a34); this.gMark.position.x = (v.mark - .5) * this.gW;
    const t = v.note || `머금은 연기 ${Math.round(v.full * 10) * 10}%`; if (t === this.gText) return; this.gText = t; const g = this.nctx; g.fillStyle = '#191310'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#e8c797'; g.font = `500 34px ${FONT}`; g.textBaseline = 'middle'; g.fillText(t, 6, 34, 500); this.ntex.needsUpdate = true;
  }
  drawBoard({ title, sub, hint }) {
    const key = title + sub + hint; if (key === this.bkey) return; this.bkey = key;
    const g = this.bctx; g.fillStyle = '#191310'; g.fillRect(0, 0, 1024, 512); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#f7e6c8'; g.font = `800 66px ${FONT}`; g.fillText(title, 48, 108); const tw = g.measureText(title).width;
    g.fillStyle = '#c69b62'; g.font = `500 34px ${FONT}`; g.fillText(sub, 48 + tw + 24, 104, Math.max(40, 920 - tw));
    g.fillStyle = '#fff'; g.font = `500 46px ${FONT}`; let y = 204; for (const para of hint.split('\n')) y = wrap(g, para, 48, y, 928, 66);
    this.btex.needsUpdate = true;
  }

  setHeight(y) { this.leg.scale.y = Math.max(.05, y - .02); this.foot.position.y = -y + .0125; }
}

function wrap(g, text, x, y, w, lh) {
  let line = ''; for (const word of text.split(' ')) { const t = line ? line + ' ' + word : word; if (g.measureText(t).width > w) { g.fillText(line, x, y); y += lh; line = word; } else line = t; }
  g.fillText(line, x, y); return y + lh;
}
