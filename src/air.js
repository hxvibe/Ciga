// 얼굴 앞 약 1m 상자의 공기 흐름. 연기가 밀고 손이 휘저으면 이어서 말려 들고 되돌아온다.
const N = 24, H = .045, NN = N * N, SIZE = NN * N, MAX_V = 4, PASSES = 6;
let table = null;
const clampi = (v) => (v < 0 ? 0 : v > N - 2 ? N - 2 : v);

export class Air {
  constructor() {
    table ??= build(); // 쓰는 도중에 멈칫하지 않게 미리 만든다
    const f = () => new Float32Array(SIZE);
    this.u = f(); this.v = f(); this.w = f(); this.u2 = f(); this.v2 = f(); this.w2 = f(); this.p = f(); this.div = f();
    this.rho = f(); this.light = f().fill(1); this.solid = new Int16Array(SIZE); this.cells = []; this.cx = this.cy = this.cz = null; this.ox = this.oy = this.oz = 0;
  }

  // 상자를 머리 앞에 둔다. 칸 단위로 옮겨 흐름이 제자리에 남는다
  centerAt(x, y, z) {
    const c = [x, y, z].map((q) => Math.round(q / H));
    if (this.cx !== null) { const d = [c[0] - this.cx, c[1] - this.cy, c[2] - this.cz]; if (!d[0] && !d[1] && !d[2]) return; for (const n of ['u', 'v', 'w', 'p', 'light']) this[n] = this.shift(this[n], d, n === 'light' ? 1 : 0); }
    [this.cx, this.cy, this.cz] = c; this.ox = (c[0] - N / 2) * H; this.oy = (c[1] - N / 2) * H; this.oz = (c[2] - N / 2) * H;
  }
  shift(a, [dx, dy, dz], fill) {
    const o = new Float32Array(SIZE); let n = 0;
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, n++) { const x = i + dx, y = j + dy, z = k + dz; o[n] = x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N ? a[x + N * y + NN * z] : fill; }
    return o;
  }

  // 여덟 칸에 나눠 담거나 읽는다. 상자 밖이면 false
  locate(x, y, z) {
    const gx = (x - this.ox) / H, gy = (y - this.oy) / H, gz = (z - this.oz) / H; if (!(gx >= 0 && gy >= 0 && gz >= 0 && gx < N - 1 && gy < N - 1 && gz < N - 1)) return false;
    const i = gx | 0, j = gy | 0, k = gz | 0; this.n = i + N * j + NN * k; this.fx = gx - i; this.fy = gy - j; this.fz = gz - k; return true;
  }
  put(a, v) {
    const { n, fx, fy, fz } = this, gx = 1 - fx, gy = 1 - fy, gz = 1 - fz, p = v * gz, q = v * fz;
    a[n] += p * gx * gy; a[n + 1] += p * fx * gy; a[n + N] += p * gx * fy; a[n + N + 1] += p * fx * fy; a[n + NN] += q * gx * gy; a[n + NN + 1] += q * fx * gy; a[n + NN + N] += q * gx * fy; a[n + NN + N + 1] += q * fx * fy;
  }
  get(a) {
    const { n, fx, fy, fz } = this, gx = 1 - fx, gy = 1 - fy;
    return (1 - fz) * (gy * (a[n] * gx + a[n + 1] * fx) + fy * (a[n + N] * gx + a[n + N + 1] * fx)) + fz * (gy * (a[n + NN] * gx + a[n + NN + 1] * fx) + fy * (a[n + NN + N] * gx + a[n + NN + N + 1] * fx));
  }
  push(x, y, z, vx, vy, vz) { if (!this.locate(x, y, z)) return; this.put(this.u, vx); this.put(this.v, vy); this.put(this.w, vz); }
  sample(x, y, z, out) { if (this.locate(x, y, z)) { out[0] = this.get(this.u); out[1] = this.get(this.v); out[2] = this.get(this.w); } else out[0] = out[1] = out[2] = 0; return out; }

  step(dt, caps) { this.press(caps); this.flow(dt); }
  press(caps) { this.mark(caps); this.force(caps); this.project(); this.force(caps); }
  // 손가락이 차지한 칸을 찾아 둔다 (solid: 막대 번호+1)
  mark(caps) {
    for (const n of this.cells) this.solid[n] = 0; this.cells.length = 0; const { ox, oy, oz, solid, cells } = this;
    caps.forEach((c, id) => {
      const R = Math.max(c.ra, c.rb) + H * .4, lo = (a, b, o) => Math.max(1, Math.ceil((Math.min(a, b) - R - o) / H)), hi = (a, b, o) => Math.min(N - 2, Math.floor((Math.max(a, b) + R - o) / H));
      const x1 = hi(c.ax, c.bx, ox), y1 = hi(c.ay, c.by, oy), z1 = hi(c.az, c.bz, oz), dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz || 1e-9;
      for (let k = lo(c.az, c.bz, oz); k <= z1; k++) for (let j = lo(c.ay, c.by, oy); j <= y1; j++) for (let i = lo(c.ax, c.bx, ox); i <= x1; i++) {
        const x = ox + i * H - c.ax, y = oy + j * H - c.ay, z = oz + k * H - c.az, t = Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / L)), a = x - dx * t, b = y - dy * t, d = z - dz * t;
        if (a * a + b * b + d * d < R * R) { const n = i + N * j + NN * k; if (!solid[n]) cells.push(n); solid[n] = id + 1; }
      }
    });
  }
  force(caps) { const { u, v, w, solid } = this; for (const n of this.cells) { const c = caps[solid[n] - 1]; u[n] = c.vx; v[n] = c.vy; w[n] = c.vz; } }

  // 공기는 눌려 고이지 않으므로, 압력을 풀어 밀린 만큼 옆으로 돌아 흐르게 한다
  project() {
    const { u, v, w, p, div } = this;
    for (let k = 1; k < N - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1, n = 1 + N * j + NN * k; i < N - 1; i++, n++) div[n] = (u[n + 1] - u[n - 1] + v[n + N] - v[n - N] + w[n + NN] - w[n - NN]) * .5;
    for (let q = 0; q < PASSES; q++) for (let k = 1; k < N - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1, n = 1 + N * j + NN * k; i < N - 1; i++, n++) p[n] += 1.6 * ((p[n - 1] + p[n + 1] + p[n - N] + p[n + N] + p[n - NN] + p[n + NN] - div[n]) / 6 - p[n]);
    for (let k = 1; k < N - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1, n = 1 + N * j + NN * k; i < N - 1; i++, n++) { u[n] -= (p[n + 1] - p[n - 1]) * .5; v[n] -= (p[n + N] - p[n - N]) * .5; w[n] -= (p[n + NN] - p[n - NN]) * .5; }
  }
  flow(dt) {
    const { u, v, w, u2, v2, w2 } = this, s = dt / H, keep = Math.exp(-.35 * dt), cap = (q) => (q > MAX_V ? MAX_V : q < -MAX_V ? -MAX_V : q);
    for (let k = 1; k < N - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1, n = 1 + N * j + NN * k; i < N - 1; i++, n++) {
      if (Math.abs(u[n]) + Math.abs(v[n]) + Math.abs(w[n]) < 1e-5) { u2[n] = v2[n] = w2[n] = 0; continue; }
      const x = Math.max(0, Math.min(N - 1.001, i - cap(u[n]) * s)), y = Math.max(0, Math.min(N - 1.001, j - cap(v[n]) * s)), z = Math.max(0, Math.min(N - 1.001, k - cap(w[n]) * s)), a = clampi(x | 0), b = clampi(y | 0), c = clampi(z | 0);
      this.n = a + N * b + NN * c; this.fx = x - a; this.fy = y - b; this.fz = z - c; u2[n] = cap(this.get(u) * keep); v2[n] = cap(this.get(v) * keep); w2[n] = cap(this.get(w) * keep);
    }
    [this.u, this.u2, this.v, this.v2, this.w, this.w2] = [u2, u, v2, v, w2, w];
  }

  // 위에서 내려온 빛이 연기를 지나며 약해진다
  clearDensity() { this.rho.fill(0); }
  addDensity(x, y, z, m) { if (this.locate(x, y, z)) this.put(this.rho, m); }
  shade() { const { rho, light } = this; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { let L = 1; for (let j = N - 1; j >= 0; j--) { const n = i + N * j + NN * k; L *= Math.exp(-rho[n] * .5); light[n] = L; L *= Math.exp(-rho[n] * .5); } } }
  lightAt(x, y, z) { return this.locate(x, y, z) ? this.get(this.light) : 1; }

  stats() { // 시험용: 평균 속도와 평균 발산
    let speed = 0, div = 0, max = 0; const { u, v, w } = this;
    for (let k = 2; k < N - 2; k++) for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const n = i + N * j + NN * k, s = Math.hypot(u[n], v[n], w[n]); speed += s; max = Math.max(max, s); div += Math.abs(u[n + 1] - u[n - 1] + v[n + N] - v[n - N] + w[n + NN] - w[n - NN]) * .5; }
    return { speed, div, max };
  }
}

// 격자보다 작은 잔물결. 여러 방향의 물결을 겹쳐 만든 고이지 않는 흐름을 표로 만들어 두고 읽는다
const T = 32, TILE = .42;
function build() {
  const out = new Float32Array(T * T * T * 3); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let m = 0; m < 28; m++) {
    const K = 1 + (m / 28) * 5, k = [0, 0, 0]; while (!k[0] && !k[1] && !k[2]) for (let i = 0; i < 3; i++) k[i] = Math.round(rnd() * K);
    const a = [rnd(), rnd(), rnd()], c = [k[1] * a[2] - k[2] * a[1], k[2] * a[0] - k[0] * a[2], k[0] * a[1] - k[1] * a[0]], L = Math.hypot(...k), s = .62 / (Math.hypot(...c) || 1) / L ** .75, ph = rnd() * 3.14, q = Math.PI * 2 / T;
    for (let z = 0, n = 0; z < T; z++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++, n += 3) { const h = Math.cos((k[0] * x + k[1] * y + k[2] * z) * q + ph) * s; out[n] += c[0] * h; out[n + 1] += c[1] * h; out[n + 2] += c[2] * h; }
  }
  return out;
}
export function ripple(x, y, z, out) {
  table ??= build(); const s = T / TILE, X = x * s, Y = y * s, Z = z * s, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), fx = X - i, fy = Y - j, fz = Z - k, W = T - 1;
  const i0 = i & W, i1 = (i + 1) & W, j0 = (j & W) * T, j1 = ((j + 1) & W) * T, k0 = (k & W) * T * T, k1 = ((k + 1) & W) * T * T;
  for (let c = 0; c < 3; c++) {
    const g = (a) => table[a * 3 + c];
    out[c] = (1 - fz) * ((1 - fy) * (g(i0 + j0 + k0) * (1 - fx) + g(i1 + j0 + k0) * fx) + fy * (g(i0 + j1 + k0) * (1 - fx) + g(i1 + j1 + k0) * fx)) + fz * ((1 - fy) * (g(i0 + j0 + k1) * (1 - fx) + g(i1 + j0 + k1) * fx) + fy * (g(i0 + j1 + k1) * (1 - fx) + g(i1 + j1 + k1) * fx));
  }
  return out;
}
