import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRODUCTS, parseProducts, validateProducts, enabledProducts, smokeFor, shelfPage, GROUPS } from '../../src/products.js';

const SELLING = '디스 레종 에쎄 더원 심플 타임 보헴시가 클라우드나인 토니노람보르기니 한라산 라일락 다비도프 호그스헤드 아리랑 말보로 메비우스 던힐 팔리아멘트 카멜 버지니아슬림 켄트 하모니 블랙데빌 중화'.split(' ');
const GONE = '럭키스트라이크 세븐스타 PEEL KOOL 블랙스톤 캐스터 로스만스 내추럴아메리칸스피릿 장미 솔 도라지 도라지연 오아시스 청자 해바라기 환희 화랑 YISSTYLE 88'.split(' ');
const key = (s) => s.replace(/\s/g, '');
const find = (b) => PRODUCTS.find((p) => key(p.brand) === b);

test('사용자가 준 43개 브랜드가 모두 있고 켜져 있다', () => { assert.equal(SELLING.length + GONE.length, 43); for (const b of [...SELLING, ...GONE]) assert.ok(find(b)?.enabled, b); });
test('단종 19개는 단종으로 표시된다', () => { for (const b of GONE) assert.equal(find(b).status, 'discontinued', b); for (const b of SELLING) assert.notEqual(find(b).status, 'discontinued', b); });
test('아리랑은 면세점 전용으로 표시된다', () => assert.equal(find('아리랑').status, 'dutyfree'));
test('넣지 않기로 한 브랜드는 없다', () => { for (const b of ['피스', '호프', '하이라이트', 'echo']) assert.equal(find(b), undefined, b); });
test('제품이 정해지지 않은 종류는 꺼져 있다', () => { for (const f of ['roll', 'pipe', 'hookah']) assert.ok(PRODUCTS.filter((p) => p.form === f).every((p) => !p.enabled)); });
test('데이터에 오류가 없다', () => assert.deepEqual(validateProducts(PRODUCTS), []));
test('잘못된 규격과 겹친 id를 잡아낸다', () => {
  const p = enabledProducts()[0];
  assert.equal(validateProducts([p, p]).length, 1);
  assert.equal(validateProducts([{ ...p, size: { len: 84, dia: 0, filter: 25 } }]).length, 1);
  assert.equal(validateProducts([{ ...p, size: { len: 30, dia: 7.8, filter: 30 } }]).length, 1);
});
test('실제 도안이 없는 제품의 규격은 임시값으로 표시된다', () => assert.ok(PRODUCTS.every((p) => ['measured', 'provisional'].includes(p.sizeSource))));
test('타르가 높을수록 연기가 진하고 .5~1.4 안에 있다', () => {
  const a = [.1, 1, 6, 10, 40].map((t) => smokeFor('stick', t).alpha);
  assert.ok(a.every((v, i) => (i === 0 || v >= a[i - 1]) && v >= .5 && v <= 1.4)); assert.ok(a[3] > a[1]);
});

const csv = readFileSync(new URL('./fixtures.products.csv', import.meta.url), 'utf8');
test('가져오기: 사라지는 줄이 없다', () => { const r = parseProducts(csv); assert.equal(r.products.length + r.rejected.length, 9); assert.deepEqual(r.rejected.map((x) => x.line), [7, 8, 9]); assert.ok(r.rejected.every((x) => x.reason)); });
test('가져오기: 쉼표와 따옴표가 든 이름을 읽는다', () => assert.equal(parseProducts(csv).products[2].name, '시험, 쉼표 "따옴표"'));
test('가져오기: 다시 해도 id가 같고 순서에 좌우되지 않는다', () => { const L = csv.trim().split('\n'), rev = [L[0], ...L.slice(1).reverse()].join('\n'); const ids = (c) => parseProducts(c).products.map((p) => p.id).sort(); assert.deepEqual(ids(csv), ids(rev)); assert.equal(new Set(ids(csv)).size, ids(csv).length); });
test('가져오기: 종류와 함량을 읽고 짐작한 형태를 표시한다', () => { const p = parseProducts(csv).products; assert.equal(p[1].tar, 6); assert.equal(p[4].form, 'heated'); assert.equal(p[4].tar, null); assert.equal(p[3].form, 'slim'); assert.equal(p[3].formSource, 'guessed'); });
test('가져오기: 결과가 검사를 통과한다', () => assert.deepEqual(validateProducts(parseProducts(csv).products), []));

test('진열장: 모든 면을 넘기면 빠짐없이 한 번씩 나온다', () => {
  const many = Array.from({ length: 123 }, (_, i) => ({ id: 'x' + i, status: 'selling', group: 'import' })); const seen = [];
  const { pages } = shelfPage(many, { group: 'all', page: 0 }); assert.equal(pages, 3);
  for (let p = 0; p < pages; p++) seen.push(...shelfPage(many, { group: 'all', page: p }).items.map((x) => x.id));
  assert.deepEqual(seen, many.map((x) => x.id));
});
test('진열장: 묶음을 고르면 그 묶음만 나온다', () => {
  const all = enabledProducts();
  assert.ok(shelfPage(all, { group: 'discontinued', page: 0 }).items.every((p) => p.status === 'discontinued'));
  assert.equal(shelfPage(all, { group: 'discontinued', page: 0 }).items.length, 19);
  assert.equal(GROUPS.filter((g) => g.id !== 'all').reduce((n, g) => n + all.filter((p) => shelfPage([p], { group: g.id, page: 0 }).items.length).length, 0), all.length, '묶음마다 한 번씩만');
});
test('진열장: 없는 면을 달라고 해도 비지 않는다', () => { const all = enabledProducts(); for (const page of [-3, 99]) assert.ok(shelfPage(all, { group: 'all', page }).items.length > 0); });
