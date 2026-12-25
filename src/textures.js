// 모든 텍스처는 캔버스로 직접 그린다 (외부 이미지 없음).
import * as THREE from '../vendor/three.js';

export const FONT = '"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';

export function canvasTexture(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const rnd = (a, b) => a + Math.random() * (b - a);

function speckle(g, w, h, n, colors, size) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect(rnd(0, w), rnd(0, h), rnd(size[0], size[1]), rnd(size[0], size[1]));
  }
}

function dataTexture(data, w, h) { const t = new THREE.DataTexture(data, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
// 이음매 없는 잡음 (0~1). 가로 fx칸, 세로 fy칸에서 시작해 네 번 잘게 쪼갠다
function tileNoise(seed) {
  const R = new Float32Array(4096); let q = seed * 7919 + 1; for (let i = 0; i < 4096; i++) R[i] = (q = (q * 16807) % 2147483647) / 2147483647; const at = (x, y, w, h, o) => R[((x % w) * 131 + (y % h) * 977 + o * 517 + 13) & 4095];
  return (u, v, fx, fy) => { let s = 0, amp = .5; for (let o = 0; o < 4; o++, amp *= .5) { const w = fx << o, h = fy << o, x = ((u % 1 + 1) % 1) * w, y = ((v % 1 + 1) % 1) * h, i = x | 0, j = y | 0; let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); s += amp * ((at(i, j, w, h, o) * (1 - a) + at(i + 1, j, w, h, o) * a) * (1 - b) + (at(i, j + 1, w, h, o) * (1 - a) + at(i + 1, j + 1, w, h, o) * a) * b); } return s / .9375; };
}

// 이음매 없는 삼차원 잡음 두 겹. r: 뭉게뭉게한 큰 덩어리, g: 가는 결. 연기의 속을 파내는 데 쓴다
let volume = null;
function noise3() {
  if (volume) return volume; const N = 48, D = new Uint8Array(N * N * N * 4), R = new Float32Array(4096); let q = 4711; for (let i = 0; i < 4096; i++) R[i] = (q = (q * 16807) % 2147483647) / 2147483647;
  const grid = (F, o) => { // 한 겹: 칸 수 F인 격자를 부드럽게 잇는다
    const out = new Float32Array(N * N * N), at = (x, y, z) => R[((x % F) * 73 + (y % F) * 419 + (z % F) * 1031 + o * 257) & 4095], ax = Array.from({ length: N }, (_, i) => { const x = i / N * F, k = Math.floor(x), f = x - k; return [k, f * f * (3 - 2 * f)]; });
    for (let z = 0, n = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, n++) { const [i, a] = ax[x], [j, b] = ax[y], [k, c] = ax[z], m = (u, v, t) => u + (v - u) * t; out[n] = m(m(m(at(i, j, k), at(i + 1, j, k), a), m(at(i, j + 1, k), at(i + 1, j + 1, k), a), b), m(m(at(i, j, k + 1), at(i + 1, j, k + 1), a), m(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), a), b), c); }
    return out;
  };
  const A = grid(4, 1), B = grid(8, 2), C = grid(16, 3), E = grid(6, 4), F = grid(12, 5), G = grid(24, 6), big = new Float32Array(N * N * N), fine = new Float32Array(N * N * N), ridge = (v) => 1 - Math.abs(v * 2 - 1);
  for (let i = 0; i < big.length; i++) { big[i] = A[i] * .55 + B[i] * .3 + C[i] * .15; fine[i] = ridge(E[i]) * .5 + ridge(F[i]) * .32 + G[i] * .18; }
  const W = [grid(4, 7), grid(4, 8), grid(4, 9)], k = N * .2, read = (a, x, y, z) => { const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), u = x - i, v = y - j, w = z - l, q = (n) => ((n % N) + N) % N, i1 = q(i + 1), i0 = q(i), j0 = q(j) * N, j1 = q(j + 1) * N, l0 = q(l) * N * N, l1 = q(l + 1) * N * N; return ((a[i0 + j0 + l0] * (1 - u) + a[i1 + j0 + l0] * u) * (1 - v) + (a[i0 + j1 + l0] * (1 - u) + a[i1 + j1 + l0] * u) * v) * (1 - w) + ((a[i0 + j0 + l1] * (1 - u) + a[i1 + j0 + l1] * u) * (1 - v) + (a[i0 + j1 + l1] * (1 - u) + a[i1 + j1 + l1] * u) * v) * w; };
  for (let z = 0, n = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, n++) { const p = x + (W[0][n] - .5) * k, q = y + (W[1][n] - .5) * k, r = z + (W[2][n] - .5) * k; D[n * 4] = 255 * read(big, p, q, r); D[n * 4 + 1] = 255 * read(fine, p, q, r); D[n * 4 + 3] = 255; } // 한 번 비틀어 말린 모양을 만든다
  volume = new THREE.Data3DTexture(D, N, N, N); volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping; volume.minFilter = volume.magFilter = THREE.LinearFilter; volume.unpackAlignment = 1; volume.needsUpdate = true; return volume;
}

export const tex = {
  noise3,
  paper: () => canvasTexture(64, 256, (g, w, h) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(150,140,120,.13)'; g.fillRect(0, y, w, 1); }
  }, { repeat: [1, 1] }),
  cork: () => canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#c98f4e'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 420, ['#e3b679', '#b07636', '#dba766'], [1, 5]);
  }, { repeat: [1, 1] }),
  leaf: () => canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#6d4022'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = Math.random() < .5 ? 'rgba(50,25,10,.22)' : 'rgba(165,105,60,.16)';
      g.lineWidth = rnd(.5, 2.5);
      const x = rnd(-w, w), y = rnd(0, h);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 90, y + 30, x + 190, y + 95); g.stroke();
    }
  }, { repeat: [1, 1] }),
  ash: () => canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#a9a7a3'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 900, ['#d8d6d2', '#6f6d6a', '#4a4846', '#c0beba'], [1, 6]);
  }, { repeat: [1, 1] }),
  ember: () => canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = '#ff6a18'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 260, ['#ffcf6b', '#ff8a2a', '#8a1c04', '#c93608'], [2, 9]);
  }, { repeat: [1, 1] }),
  tobacco: () => canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#4d2f16'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      g.strokeStyle = ['#8a5a2b', '#6b431f', '#2d1a0b', '#a5713a'][(Math.random() * 4) | 0];
      g.lineWidth = rnd(1, 3);
      const x = rnd(0, w), y = rnd(0, h), a = rnd(0, 6.3);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); g.stroke();
    }
  }),
  wood: (base = '#5a3620', dark = 'rgba(30,14,6,.25)') => canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const y = rnd(0, h), a = rnd(2, 12);
      g.strokeStyle = Math.random() < .6 ? dark : 'rgba(210,150,95,.10)';
      g.lineWidth = rnd(.6, 3);
      g.beginPath();
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * .006 + i) * a);
      g.stroke();
    }
  }),
  shadow: () => canvasTexture(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(.55, 'rgba(0,0,0,.28)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  }),
  glow: () => canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }),
  // 막에 새겨지는 가는 결: 가로로 촘촘하고 세로(흐름 방향)로 길다. 이음매 없이 되풀이된다
  grain: () => {
    const W = 256, H = 128, data = new Uint8Array(W * H * 4), a = tileNoise(3), b = tileNoise(11);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, n = .5 * a(u, v, 8, 3) + .3 * (1 - Math.abs(2 * b(u, v, 14, 3) - 1)) + .28 * (1 - Math.abs(2 * a(u, v, 30, 4) - 1)) ** 3, k = (y * W + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255 * Math.max(0, Math.min(1, (n - .22) * 1.5)); data[k + 3] = 255;
    }
    const t = dataTexture(data, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  },
};

// 원본 도안이 오기 전의 갑: 흰 바탕에 제품명만. 도안을 흉내 내지 않는다.
export function drawName(g, name, x, y, w, h) {
  g.fillStyle = '#f4f2ee'; g.fillRect(x, y, w, h); g.fillStyle = '#1c1a18'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = name.split(/ · | /), lines = words.length > 3 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : words, size = Math.min(w * .24, h * .16);
  g.font = `800 ${size}px ${FONT}`; lines.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.25, w * .88));
}
export const nameTexture = (name, aspect) => canvasTexture(Math.round(400 * aspect), 400, (g, w, h) => drawName(g, name, 0, 0, w, h));

export function labelTexture(text, { w = 256, h = 64, bg = '#1b1512', fg = '#f0dcb8', size = 34 } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${size}px ${FONT}`; g.fillText(text, w / 2, h / 2 + 2, w - 12);
  });
}
