// 방향 벡터로 자세를 만든다. +Z = dir, +Y ≈ up
import * as THREE from '../vendor/three.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(), Y = V(), Z = V(), M = new THREE.Matrix4(), UP = V(0, 1, 0), AX = V(1, 0, 0), AZ = V(0, 0, 1);
export function basis(out, dir, up = UP) {
  Z.copy(dir).normalize(); X.crossVectors(up, Z); if (X.lengthSq() < 1e-6) X.crossVectors(Z.x * Z.x < .5 ? AX : AZ, Z);
  X.normalize(); Y.crossVectors(Z, X); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
