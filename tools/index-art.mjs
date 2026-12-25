// assets/products/<제품 id>/{front,back,side,stick}.{png,jpg,webp} 를 찾아 src/art-index.json 을 만든다.
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { PRODUCTS } from '../src/products.js';
const root = new URL('../assets/products/', import.meta.url), out = {}, ids = new Set(PRODUCTS.map((p) => p.id));
for (const id of existsSync(root) ? readdirSync(root) : []) {
  if (!ids.has(id)) { console.warn(`목록에 없는 제품: ${id}`); continue; }
  for (const f of readdirSync(new URL(id + '/', root))) { const m = f.match(/^(front|back|side|stick)\.(png|jpe?g|webp)$/i); if (m) (out[id] ??= {})[m[1].toLowerCase()] = `${id}/${f}`; else console.warn(`쓰지 않는 파일: ${id}/${f}`); }
}
writeFileSync(new URL('../src/art-index.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`도안 ${Object.keys(out).length}개 / 제품 ${PRODUCTS.length}개`);
