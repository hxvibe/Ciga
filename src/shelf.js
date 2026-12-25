// 편의점 진열장. 한 면에 5줄 x 10칸. 원점 = 아래 중앙, +Z = 사용자 쪽.
import * as THREE from '../vendor/three.js';
import { shelfPage, GROUPS } from './products.js';
import { packSize } from './items.js';
import { drawName, FONT } from './textures.js';
import { loadImage } from './art.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial(o);
const COLS = 10, ROWS = 5, PX = .062, PY = .127, BASE = .062, W = COLS * PX + .02, MAXH = .106;
const S = 2048, CW = S / COLS, CH = S / ROWS, TAG = 74; // 텍스처 한 칸: 위는 갑, 아래는 이름표
const _p = V();

export class Shelf extends THREE.Group {
  constructor(products) {
    super(); this.products = products; this.group = 'all'; this.page = 0; this.pages = 1; this.items = []; this.turn = 0;
    const wood = std({ color: 0x23272d, roughness: .6 }), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.add(m); return m; };
    this.back = add(new THREE.BoxGeometry(W, 1, .006), wood, 0, 0, -.034);
    this.boards = new THREE.InstancedMesh(new THREE.BoxGeometry(W, .004, .036), wood, ROWS + 1); this.boards.frustumCulled = false; this.add(this.boards);
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, -.5), std({ color: 0xf4f2ee, roughness: .55 }), COLS * ROWS); this.boxes.frustumCulled = false; this.add(this.boxes);
    // 앞면과 이름표를 한 메시, 한 텍스처로 그린다
    const c = document.createElement('canvas'); c.width = c.height = S; this.g = c.getContext('2d'); this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    const n = COLS * ROWS * 2, geo = new THREE.BufferGeometry(), idx = []; this.pos = new THREE.BufferAttribute(new Float32Array(n * 12), 3); this.uv = new THREE.BufferAttribute(new Float32Array(n * 8), 2);
    for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    geo.setAttribute('position', this.pos); geo.setAttribute('uv', this.uv); geo.setIndex(idx); this.quads = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false })); this.quads.frustumCulled = false; this.add(this.quads);
    // 아래쪽 단추와 정보
    const pc = document.createElement('canvas'); pc.width = 1536; pc.height = 144; this.pg = pc.getContext('2d'); this.panel = new THREE.CanvasTexture(pc); this.panel.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.BoxGeometry(W, .058, .008), wood, 0, .029, -.0045); add(new THREE.PlaneGeometry(W, .058), new THREE.MeshBasicMaterial({ map: this.panel, toneMapped: false }), 0, .029, 0);
    const bw = W / (GROUPS.length + 2); this.buttons = [...GROUPS.map((q) => ({ id: q.id, label: q.name })), { id: 'prev', label: '◀ 이전' }, { id: 'next', label: '다음 ▶' }].map((b, i) => ({ ...b, c: V((i + .5) * bw - W / 2, .0165, 0), hx: bw / 2 - .002, hy: .0145, down: false }));
    this.hover = null; this.refresh();
  }
  get folded() { return !this.visible; }
  set folded(v) { this.visible = !v; }

  rowsUsed() { return Math.max(1, Math.ceil(this.items.length / COLS)); }
  cell(i) { const r = Math.floor(i / COLS), rows = this.rowsUsed(), inRow = r === rows - 1 ? this.items.length - r * COLS : COLS; return V((i % COLS - (inRow - 1) / 2) * PX, BASE + (rows - 1 - r) * PY + .018, 0); }
  shown(product) { const s = packSize(product), k = Math.min(1, MAXH / s.h); return { w: s.w * k, h: s.h * k, d: s.d * k }; }

  refresh() {
    const r = shelfPage(this.products, { group: this.group, page: this.page }); Object.assign(this, r); const token = ++this.turn, rows = this.rowsUsed(), H = BASE + rows * PY, m = new THREE.Matrix4(), g = this.g;
    this.back.scale.y = H; this.back.position.y = H / 2;
    for (let i = 0; i <= ROWS; i++) this.boards.setMatrixAt(i, i <= rows ? m.makeTranslation(0, BASE + i * PY, -.018) : m.makeScale(0, 0, 0)); this.boards.instanceMatrix.needsUpdate = true;
    g.fillStyle = '#23272d'; g.fillRect(0, 0, S, S); this.pos.array.fill(0);
    for (let i = 0; i < COLS * ROWS; i++) {
      const p = this.items[i]; if (!p) { this.boxes.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
      const c = this.cell(i), s = this.shown(p), u = (i % COLS) * CW, v = Math.floor(i / COLS) * CH, ih = CH - TAG;
      this.boxes.setMatrixAt(i, m.makeScale(s.w, s.h, s.d).setPosition(c.x, c.y, c.z - .001));
      drawName(g, p.name, u, v, CW, ih); this.tag(p, u, v + ih);
      this.quad(i * 2, c.x, c.y + s.h / 2, 0, s.w, s.h, u, v, CW, ih); this.quad(i * 2 + 1, c.x, c.y - .0095, .002, PX * .96, .0165, u, v + ih, CW, TAG);
      loadImage(p, 'front').then((img) => { if (img && token === this.turn) { g.drawImage(img, u, v, CW, ih); this.map.needsUpdate = true; } });
    }
    this.pos.needsUpdate = this.uv.needsUpdate = this.boxes.instanceMatrix.needsUpdate = this.map.needsUpdate = true; this.drawPanel();
  }
  tag(p, x, y) {
    const g = this.g, tag = { discontinued: '단종', dutyfree: '면세점' }[p.status]; g.fillStyle = tag ? '#5a2320' : '#ece7da'; g.fillRect(x, y, CW, TAG); g.fillStyle = tag ? '#ffe9d6' : '#1c1a18'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 38px ${FONT}`; g.fillText(tag ? `${p.name} ${tag}` : p.name, x + CW / 2, y + TAG / 2, CW - 14);
  }
  quad(k, x, y, z, w, h, u, v, uw, vh) {
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => { this.pos.setXYZ(k * 4 + j, x + a * w / 2, y + b * h / 2, z); this.uv.setXY(k * 4 + j, (u + (a + 1) / 2 * uw) / S, 1 - (v + (1 - b) / 2 * vh) / S); });
  }
  drawPanel() {
    const g = this.pg, K = 1536 / W; g.fillStyle = '#14171b'; g.fillRect(0, 0, 1536, 144); g.textBaseline = 'middle';
    const p = this.hover; g.textAlign = 'left'; g.font = `700 38px ${FONT}`; g.fillStyle = '#fff';
    const num = (n, v) => (v == null ? '' : `  ${n} ${v}mg`); g.fillText(p ? `${p.name}${p.maker ? '  ·  ' + p.maker : ''}${num('타르', p.tar)}${num('니코틴', p.nicotine)}` : '갑을 집어 트레이에 놓으세요', 24, 34, 1230); g.textAlign = 'right'; g.fillStyle = '#b9c0c8'; g.fillText(`${this.page + 1} / ${this.pages}`, 1512, 34);
    g.textAlign = 'center'; g.font = `700 32px ${FONT}`;
    for (const b of this.buttons) { const on = b.id === this.group, off = (b.id === 'prev' && this.page === 0) || (b.id === 'next' && this.page >= this.pages - 1), x = (b.c.x + W / 2) * K; g.fillStyle = on ? '#e59a3c' : '#2c323a'; g.fillRect(x - b.hx * K, 66, b.hx * 2 * K, 72); g.fillStyle = on ? '#1a0f06' : off ? '#5b636d' : '#fff'; g.fillText(b.label, x, 103, b.hx * 2 * K - 10); }
    this.panel.needsUpdate = true;
  }
  setHover(p) { if (p === this.hover) return; this.hover = p; this.drawPanel(); }
  press(id) { if (id === 'prev') this.page--; else if (id === 'next') this.page++; else { this.group = id; this.page = 0; } this.hover = null; this.refresh(); }

  // 손 위치에서 가장 가까운 갑
  target(world) {
    if (this.folded) return null; const l = this.worldToLocal(_p.copy(world)); if (l.z > .06 || l.z < -.06) return null; let best = null;
    this.items.forEach((product, i) => { const c = this.cell(i), s = this.shown(product), d = Math.hypot(Math.max(0, Math.abs(l.x - c.x) - s.w / 2), Math.max(0, Math.abs(l.y - c.y - s.h / 2) - s.h / 2), Math.max(0, Math.abs(l.z + .01) - .02)); if (d < .025 && (!best || d < best.d)) best = { product, i, d }; });
    return best;
  }
  near(world) { if (this.folded) return false; const l = this.worldToLocal(_p.copy(world)); return Math.abs(l.x) < W / 2 + .03 && l.y > 0 && l.y < BASE + this.rowsUsed() * PY + .05 && Math.abs(l.z) < .075; }
  cellWorld(id) { const i = this.items.findIndex((p) => p.id === id), c = this.cell(i); c.y += this.shown(this.items[i]).h / 2; c.z = 0; return this.localToWorld(c); }
}
