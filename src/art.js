// 제품 도안. src/art-index.json에 적힌 파일만 불러온다 (tools/index-art.mjs가 만든다).
import * as THREE from '../vendor/three.js';

const index = fetch(new URL('./art-index.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const base = new URL('../assets/products/', import.meta.url);

export async function loadImage(product, face) {
  const file = (await index)[product.id]?.[face]; if (!file) return null;
  const img = new Image(); img.src = new URL(file, base); 
  try { await img.decode(); return img; } catch { console.warn(`도안을 읽지 못했어요: ${file}`); return null; }
}

export async function loadArt(product) {
  const out = { front: null, back: null, side: null, stick: null, isArt: false };
  await Promise.all(['front', 'back', 'side', 'stick'].map(async (face) => {
    const img = await loadImage(product, face); if (!img) return;
    const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; out[face] = t; out.isArt = true;
  }));
  return out;
}
