// 제품 목록. 브랜드는 사용자가 준 목록이며 세부 제품은 추측해서 넣지 않는다.
// 규격(mm)을 받지 못한 제품은 형태별 임시값을 쓰고 sizeSource를 'provisional'로 둔다.

const FORMS = {
  stick: { size: [84, 7.8, 25], minutes: 5, smoke: [1, 1, 1], count: 20 },
  slim: { size: [84, 7, 27], minutes: 5, smoke: [.9, 1.05, .85], count: 20 },
  superslim: { size: [100, 5.4, 30], minutes: 5, smoke: [.78, 1.1, .7], count: 20 },
  mini: { size: [70, 7.8, 21], minutes: 3.5, smoke: [1, 1, 1], count: 20 },
  heated: { size: [45, 7.2, 33], minutes: 6, smoke: [1.05, .95, .9], alpha: .6, count: 20 },
  cigarillo: { size: [95, 9, 0], minutes: 9, smoke: [1.15, .85, 1.15], alpha: 1.2, count: 5 },
  cigar: { size: [130, 17, 0], minutes: 20, smoke: [1.4, .72, 1.5], alpha: 1.35, count: 3 },
  roll: { size: [72, 7.2, 0], minutes: 4, smoke: [1.05, .95, 1.1], alpha: 1.1, count: 20 },
  pipe: { size: [140, 38, 0], minutes: 15, smoke: [1.2, .75, 1.2], alpha: 1.1, count: 0 },
  hookah: { size: [170, 20, 0], minutes: 30, smoke: [1.85, .9, 2], alpha: 1.35, count: 0 },
};

export function smokeFor(form, tar) {
  const f = FORMS[form], alpha = f.alpha ?? (tar == null ? 1 : Math.min(1.4, Math.max(.5, .62 + tar * .065)));
  return { size: f.smoke[0], alpha, speed: f.smoke[1], vol: f.smoke[2] };
}

function make({ id, name, brand = name, maker = null, group = 'import', form = 'stick', formSource = 'guessed', status = 'selling', tar = null, nicotine = null, capsule = false, leaf = false, enabled = true, device = null }) {
  const f = FORMS[form], [len, dia, filter] = f.size;
  return { id, name, brand, maker, group, form, formSource, status, tar, nicotine, capsule, leaf, enabled, device, size: { len, dia, filter }, sizeSource: 'provisional', minutes: f.minutes, smoke: smokeFor(form, tar), count: f.count };
}

const KTNG = 'KT&G', PM = '한국필립모리스', BAT = 'BAT', JTI = 'JTI';
const list = (rows, common) => rows.map(([id, name, extra]) => make({ id, name, ...common, ...extra }));

export const PRODUCTS = [
  ...list([
    ['this', '디스'], ['raison', '레종'], ['esse', '에쎄', { form: 'superslim', formSource: 'given' }], ['theone', '더원'], ['simple', '심플'], ['time', '타임'],
    ['bohem', '보헴 시가', { leaf: true }], ['cloud9', '클라우드 나인'], ['lamborghini', '토니노 람보르기니'], ['hallasan', '한라산'], ['lilac', '라일락'],
    ['davidoff', '다비도프'], ['hogshead', '호그스헤드'], ['arirang', '아리랑', { status: 'dutyfree' }],
  ], { maker: KTNG, group: 'ktng' }),
  ...list([
    ['marlboro', '말보로', { maker: PM }], ['mevius', '메비우스', { maker: JTI }], ['dunhill', '던힐', { maker: BAT }], ['parliament', '팔리아멘트', { maker: PM }],
    ['camel', '카멜', { maker: JTI }], ['virginia', '버지니아 슬림', { maker: PM, form: 'slim', formSource: 'given' }], ['kent', '켄트', { maker: BAT }],
    ['harmony', '하모니'], ['blackdevil', '블랙데빌'], ['chunghwa', '중화'],
  ]),
  ...list([
    ['lil-able', '릴 에이블 · 에임', { brand: '에임', maker: KTNG, form: 'heated', formSource: 'given', device: '릴 에이블 3.0' }],
    ['lil-hybrid', '릴 하이브리드 · 믹스', { brand: '믹스', maker: KTNG, form: 'heated', formSource: 'given', device: '릴 하이브리드 3.0' }],
    ['iqos', '아이코스 · 테리아', { brand: '테리아', maker: PM, form: 'heated', formSource: 'given', device: '아이코스 일루마 i' }],
    ['rj-cigar', '로미오 이 훌리에타', { form: 'cigar', formSource: 'given' }],
    ['rj-club', '로미오 이 훌리에타 클럽', { form: 'cigarillo', formSource: 'given' }],
  ], { group: 'other' }),
  ...list([
    ['luckystrike', '럭키 스트라이크', { maker: BAT }], ['sevenstars', '세븐스타', { maker: JTI }], ['peel', 'PEEL'], ['kool', 'KOOL', { maker: BAT }], ['blackstone', '블랙 스톤'],
    ['caster', '캐스터', { maker: JTI }], ['rothmans', '로스만스', { maker: BAT }], ['spirit', '내추럴 아메리칸 스피릿'],
    ['rose', '장미'], ['sol', '솔'], ['doraji', '도라지'], ['doraji-yeon', '도라지 연'], ['oasis', '오아시스'], ['cheongja', '청자'], ['sunflower', '해바라기'], ['hwanhui', '환희'], ['hwarang', '화랑'], ['yisstyle', 'Y IS STYLE'], ['eighty-eight', '88'],
  ], { status: 'discontinued', group: 'discontinued' }),
  // 실제 제품이 정해지면 이름을 넣고 enabled를 켠다
  ...list([['roll', '롤링 (제품 미정)', { form: 'roll' }], ['pipe', '파이프 (제품 미정)', { form: 'pipe' }], ['hookah', '물담배 (제품 미정)', { form: 'hookah' }]], { group: 'other', enabled: false }),
];

export const enabledProducts = () => PRODUCTS.filter((p) => p.enabled);
export const GROUPS = [{ id: 'all', name: '전체' }, { id: 'ktng', name: 'KT&G' }, { id: 'import', name: '수입' }, { id: 'other', name: '가열식·시가' }, { id: 'discontinued', name: '단종' }];

export const PAGE = 50;
export function shelfPage(products, { group, page }) {
  const all = group === 'all' ? products : products.filter((p) => p.group === group);
  const pages = Math.max(1, Math.ceil(all.length / PAGE)), at = Math.min(pages - 1, Math.max(0, page));
  return { items: all.slice(at * PAGE, (at + 1) * PAGE), page: at, pages };
}

export function validateProducts(products) {
  const errors = [], seen = new Set();
  for (const p of products) {
    if (seen.has(p.id)) errors.push(`${p.id}: id가 겹칩니다`); seen.add(p.id);
    if (!p.name) errors.push(`${p.id}: 이름이 없습니다`);
    if (!FORMS[p.form]) errors.push(`${p.id}: 모르는 형태 ${p.form}`);
    const { len, dia, filter } = p.size;
    if (!(len > 0 && dia > 0 && filter >= 0)) errors.push(`${p.id}: 규격이 0 이하입니다`);
    else if (filter >= len) errors.push(`${p.id}: 필터가 길이보다 깁니다`);
  }
  return errors;
}

/* ---------- 세부 목록 가져오기 (CSV) ---------- */
function csvRows(text) {
  const rows = [[]]; let cell = '', q = false;
  const src = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').trimEnd();
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows.at(-1).push(cell.trim()); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell.trim()); return rows;
}
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };

export function parseProducts(csv) {
  const [head, ...rows] = csvRows(csv), col = (re) => head.findIndex((h) => re.test(h));
  const at = { name: col(/제품/), maker: col(/업체|제조|수입|판매/), kind: col(/구분|종류|유형/), tar: col(/타르/), nic: col(/니코틴/) };
  const products = [], rejected = [], seen = new Set();
  rows.forEach((r, i) => {
    const line = i + 2, get = (k) => (at[k] < 0 ? '' : r[at[k]] ?? ''), num = (k) => { const v = parseFloat(get(k)); return Number.isFinite(v) ? v : null; };
    const name = get('name'), maker = get('maker') || null, kind = get('kind');
    if (!name) return rejected.push({ line, reason: '제품명이 없음' });
    if (/액상/.test(kind)) return rejected.push({ line, reason: '액상형은 아직 지원하지 않음' });
    const id = 'p' + hash(`${name}|${maker}|${kind}`);
    if (seen.has(id)) return rejected.push({ line, reason: '같은 제품이 이미 있음' }); seen.add(id);
    const form = /궐련형|가열/.test(kind) ? 'heated' : /에쎄|초슬림/.test(name) ? 'superslim' : /슬림/.test(name) ? 'slim' : /미니/.test(name) ? 'mini' : 'stick';
    products.push(make({ id, name, maker, form, formSource: form === 'heated' ? 'given' : 'guessed', group: form === 'heated' ? 'other' : /케이티|KT/.test(maker || '') ? 'ktng' : 'import', tar: form === 'heated' ? null : num('tar'), nicotine: num('nic') }));
  });
  return { products, rejected };
}
