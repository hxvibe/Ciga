// 도안 파일이 있는 제품, 깨진 제품, 없는 제품
import { check, finish, chromium, GL, url } from './_lib.mjs';
const b = await chromium.launch({ args: GL }), p = await b.newPage({ viewport: { width: 900, height: 500 } }), errors = []; p.on('pageerror', (e) => errors.push(e.message));
const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 56; c.height = 88; const g = c.getContext('2d'); g.fillStyle = '#00f'; g.fillRect(0, 0, 56, 88); return c.toDataURL().split(',')[1]; }), 'base64');
await p.route('**/art-index.json', (r) => r.fulfill({ json: { kent: { front: 'kent/front.png', stick: 'kent/stick.png' }, camel: { front: 'camel/front.png' } } }));
await p.route('**/assets/products/kent/*', (r) => r.fulfill({ contentType: 'image/png', body: png })); await p.route('**/assets/products/camel/*', (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from('broken') }));
await p.goto(await url('/index.html')); await p.waitForFunction(() => window.__ciga); await p.waitForTimeout(700);
const px = (id) => p.evaluate((id) => { const s = __ciga.shelf, i = s.items.findIndex((x) => x.id === id), d = s.g.getImageData((i % 10) * 204.8 + 12, Math.floor(i / 10) * 409.6 + 12, 1, 1).data; return [...d].slice(0, 3).join(); }, id);
check('도안이 있으면 진열장에 도안이 나온다', await px('kent') === '0,0,255', await px('kent'));
check('도안이 깨졌으면 제품명 갑이 그대로 나온다', await px('camel') === '244,242,238', await px('camel'));
check('도안이 없으면 제품명 갑이 나온다', await px('marlboro') === '244,242,238');
const art = await p.evaluate(async () => { const r = {}; for (const id of ['kent', 'camel', 'marlboro']) { const k = __ciga.placeForTest(id), on = () => !!k.art?.front && k.frontM.map === k.art.front; for (let i = 0; i < (id === 'kent' ? 40 : 6) && !on(); i++) await new Promise((r) => setTimeout(r, 100)); r[id] = !!k.art?.front && k.frontM.map === k.art.front; } return r; });
check('집은 갑에도 같은 규칙이 적용된다', art.kent && !art.camel && !art.marlboro, JSON.stringify(art)); check('멈추지 않는다', !errors.length, errors.join(' | ')); finish();
