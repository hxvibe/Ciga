# CIGA 현실적 흡연 체험 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 초안을, 실제 날숨에 맞춰 연기가 나오고 기술 14가지를 할 수 있고 편의점 담배 전 제품을 고를 수 있는 Quest 3 흡연 체험으로 바꾼다.

**Architecture:** 판정 로직(날숨, 폐, 기술, 연소, 제품)은 Three.js와 DOM에 의존하지 않는 순수 모듈로 만들고 Node에서 시험한다. 초안의 `main.js`는 장면과 세션만 맡도록 줄이고, 집기와 흡연 진행을 따로 뗀다. 첫 두 태스크 뒤에 실제 Quest 3 확인 관문이 있다.

**Tech Stack:** 정적 ES 모듈(빌드 없음), `vendor/three.js`(0.188), WebXR, Web Audio, `node --test`, Playwright(사전 설치본) + IWER 2.10.0

**Spec:** `docs/superpowers/specs/2026-12-25-smoking-sim-design.md`

## Global Constraints

- 점수, 업적, 종류 수집, 흡연을 칭찬하는 문구를 넣지 않는다.
- 소리는 기기 안에서 세기만 계산한다. 녹음, 저장, 전송하지 않는다.
- 도안이 없는 제품은 이름만 글자로 표시하고, 도안을 흉내 내지 않는다.
- 제품 도안 파일은 저장소 공개 여부가 정해질 때까지 커밋하지 않는다.
- 판정이 애매하면 기술이 아니라 평범한 연기를 낸다.
- 마이크 권한은 XR 세션에 들어가기 전에 받는다. 거절해도 시작할 수 있다.
- Quest 3에서 72fps. 대리 기준: 한쪽 눈 기준 드로콜 200 이하, 연기 입자 640 이하.
- 화면 문구는 한국어. 19세 이상 안내를 유지한다. 외부 CDN을 쓰지 않는다.
- 시험 스크립트 하나는 1분 안에 끝난다.

## Review Focus

1. 체험 도중 마이크가 끊기거나 다른 앱이 가져감: 자동 날숨으로 바뀌고 계속 피울 수 있다. (Task 3)
2. 선풍기 같은 지속 소음: 날숨으로 굳어 연기가 끝없이 나오지 않는다. (Task 1)
3. 담배가 입가에 있을 때 양손 인식이 끊김: 담배가 떨어지거나 사라지지 않는다. (Task 6)
4. 헤드셋을 잠시 벗었다 다시 씀: 그 사이 담배가 타 버리거나 연기가 한꺼번에 나오지 않는다. (Task 5)
5. 도안 파일이 없거나 깨짐: 멈추지 않고 제품명 글자로 표시한다. (Task 4)

## File Structure

| 파일 | 책임 |
|---|---|
| `src/breath.js` (신규) | 소리 세기 → 날숨 판정, 감도 맞추기. 순수 |
| `src/mic.js` (신규) | 마이크 열기, 세기 읽기, 끊김 알림 |
| `breath-test.html` (신규) | 실기기 날숨 시험 화면. 상표 내용 없음 |
| `src/lungs.js` (신규) | 머금기, 내쉬기, 새기, 자동 전환. 순수 |
| `src/products.js`, `src/products.data.json`, `tools/import-products.mjs` (신규) | 제품 목록, 검사, 가져오기. 순수 |
| `src/shelf.js` (신규) | 편의점 진열장, 면 넘기기 |
| `src/burn.js` (신규) | 연소와 재. 순수 |
| `src/tricks.js` (신규) | 기술 판정. 순수 |
| `src/interact.js` (신규, `main.js`에서 분리) | 집기, 놓기, 쥔 자세, 이동 |
| `src/smoking.js` (신규, `main.js`에서 분리) | 점화, 빨기, 날숨 연결, 재떨이 |
| `src/smoke.js`, `items.js`, `station.js`, `input.js`, `audio.js`, `main.js`, `index.html` (수정) | 연기, 모델, 트레이, 입력, 소리, 장면, 첫 화면 |
| `tests/unit/*.test.mjs`, `tests/xr/*.mjs` (신규) | 순수 로직 시험, 에뮬레이터 시험 |

---

### Task 1: 날숨 판정

**Files:** Create `src/breath.js`, `tests/unit/breath.test.mjs`. Modify `package.json`: `"test:unit": "node --test tests/unit/"`

**Interfaces:**
- Produces: `calibrate(quiet: number[], blow: number[]) -> { noise, soft, ok }`: noise는 조용할 때의 중앙값, soft는 불 때의 80백분위, ok는 `soft > noise * 2.5`
- Produces: `class BreathDetector({ noise, soft })`, `push(level, dt) -> { blowing, strength: 0..1, ended: null | { duration, peak } }`

- [ ] **Step 1: 실패하는 시험 작성.** 보조 함수 `feed(det, level, seconds)`는 10ms 간격으로 넣고 모든 결과를 배열로 돌려준다.

```js
const cal = { noise: .01, soft: .1 };
test('감도: 숨과 소음이 구분되면 ok', () => assert.equal(calibrate([.01, .01, .02], [.08, .1, .1]).ok, true));
test('감도: 차이가 없으면 ok가 아니다', () => assert.equal(calibrate([.05, .05], [.06, .07]).ok, false));
test('후 하고 불면 100ms 안에 시작된다', () => { const d = new BreathDetector(cal); feed(d, .01, .5); assert.ok(feed(d, .1, .1).at(-1).blowing); });
test('20ms짜리 딱 소리는 무시한다', () => { const d = new BreathDetector(cal); feed(d, .3, .02); assert.ok(feed(d, .01, .3).every(r => !r.blowing && !r.ended)); });
test('끝나면 실제로 분 길이를 알려준다', () => { const d = new BreathDetector(cal); feed(d, .1, 1); const e = feed(d, .01, .3).find(r => r.ended).ended; assert.ok(Math.abs(e.duration - 1) < .06); });
test('세게 불수록 strength가 크다', () => { const a = new BreathDetector(cal), b = new BreathDetector(cal); assert.ok(feed(a, .06, .3).at(-1).strength < feed(b, .18, .3).at(-1).strength); });
test('지속 소음은 10초 안에 배경으로 받아들인다', () => { const d = new BreathDetector(cal); assert.equal(feed(d, .08, 10).at(-1).blowing, false); assert.ok(feed(d, .3, .2).at(-1).blowing); });
```

- [ ] **Step 2:** `npm run test:unit` → `breath.js`가 없어 FAIL
- [ ] **Step 3: 구현.** 켜짐 `noise + .35*(soft-noise)`가 40ms, 꺼짐 `noise + .2*(soft-noise)`가 90ms 이어져야 상태가 바뀐다. `duration`에서 꺼짐 대기 90ms를 뺀다. 8초 넘게 이어지면 현재 세기를 새 `noise`로 삼고 `soft`를 같은 차이만큼 올린다.
- [ ] **Step 4:** `npm run test:unit` → PASS
- [ ] **Step 5:** 커밋 `Add breath detector`

### Task 2: 마이크와 실기기 시험 화면 (관문)

**Files:** Create `src/mic.js`, `breath-test.html`, `tests/xr/breath-page.mjs`. Modify `package.json`: `"test:xr"`은 `tests/xr/*.mjs`를 각각 별도 프로세스로 최대 3개씩 실행한다.

**Interfaces:**
- Consumes: `calibrate`, `BreathDetector`
- Produces: `openMic(audioContext) -> Promise<Mic>`. `Mic { level(): number, onlost: (() => void) | null, close() }`. 100Hz 하이패스 뒤 1024샘플 RMS. `echoCancellation`, `noiseSuppression`, `autoGainControl`은 모두 `false`. 스트림을 파일이나 네트워크로 보내지 않는다.

- [ ] **Step 1: 실패하는 시험.** Chromium 가짜 마이크로 화면을 열고 단언한다: 시작 전에는 `getUserMedia`를 부르지 않는다. 시작하면 `#level`이 0보다 커진다. 권한을 거절하면 `#state`에 "마이크 없이도 시작할 수 있어요"가 나온다.
- [ ] **Step 2:** `npm run test:xr` → FAIL
- [ ] **Step 3: 구현.** 화면 순서는 조용히 2초 → "후-" 2초 → 시험. 시험 중 세기 막대, 현재 판정, 마지막 숨의 길이(ms)와 세기, "훅"과 "후-" 구분 횟수를 큰 글씨로 보인다. VR로 들어가 같은 판정을 보는 버튼을 둔다(XR 안에서 마이크가 유지되는지 확인).
- [ ] **Step 4:** `npm run test:unit`, `npm run test:xr` → PASS
- [ ] **Step 5:** 커밋 `Add on-device breath test page`, 푸시
- [ ] **Step 6: 관문.** 사용자에게 GitHub Pages 켜기(Settings → Pages → 이 브랜치)와 Quest 3 확인을 요청하고 기다린다: 조용한 방에서 "후-" 10번 중 9번 이상, "훅" 10번 중 7번 이상 맞는가, VR 안에서도 되는가. 통과하지 못하면 멈추고 사용자와 방식을 다시 정한다. 측정된 "훅" 길이로 Task 3의 `PULSE_MAX`를 정한다.

### Task 3: 폐 상태

**Files:** Create `src/lungs.js`, `tests/unit/lungs.test.mjs`

**Interfaces:**
- Consumes: `BreathDetector.push`의 반환 형태
- Produces: `class Lungs({ mode: 'mic' | 'auto' })`, 속성 `amount: 0..1`, `mode`, 메서드 `micLost()`, `take(x)`(고스트로 되삼킨 양을 더함), `update(dt, { drawing, breath }) -> { emit: 0..1, speed: 0..1, leak: boolean, pulse: null | { strength, amount }, switched: boolean }`
- Produces: `PULSE_MAX = .18`

- [ ] **Step 1: 실패하는 시험.** 이름과 단언:
  - `빨면 2.6초에 가득 찬다`: `amount`가 1
  - `마이크 모드는 불기 전까지 머금는다`: 2초 동안 `emit === 0`
  - `부는 동안만 나온다`: 부는 중 `emit > 0`, 멈추면 다음 갱신에서 0
  - `세게 불면 speed가 크다`
  - `0.18초 이하로 끊으면 pulse, 연기 줄기는 없다`
  - `빈 폐로 불면 아무것도 안 나온다`
  - `6초 동안 안 불면 leak으로 비워진다`
  - `세 번 연속 leak이면 auto로 바뀌고 switched가 한 번만 true`
  - `중간에 숨이 잡히면 연속 횟수가 0으로 돌아간다`
  - `micLost()면 머금은 연기를 잃지 않고 auto로 내쉰다`
  - `auto: 0.8초 미만으로 빨면 pulse, 그 이상이면 0.22초 뒤 줄기`
- [ ] **Step 2:** `npm run test:unit` → FAIL
- [ ] **Step 3: 구현.** 연기 줄기는 부는 시간이 `PULSE_MAX`를 넘는 순간 시작하고, 기다린 만큼을 첫 갱신에 함께 낸다. auto의 내쉬는 시간은 `.5 + 1.7 * amount`초.
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5:** 커밋 `Add lung state machine`

### Task 4: 전 제품 목록과 표시

**Files:** Create `tools/import-products.mjs`, `src/products.js`, `src/products.data.json`, `tests/unit/products.test.mjs`, `tests/unit/fixtures/products.csv`, `tests/xr/products.mjs`. Modify `src/items.js`, `src/main.js`, `src/textures.js`, `.gitignore`(`assets/products/` 추가)

**Interfaces:**
- Consumes: 스펙의 브랜드 43개(브랜드마다 대표 제품 하나, 함량과 규격은 임시값). 세부 목록 CSV가 오면 같은 브랜드 아래에 더한다. 가져오기 시험은 `products.csv` 12줄로 한다.
- Produces: `parseProducts(csv) -> { products: Product[], rejected: { line, reason }[] }`, `validateProducts(list) -> string[]`, `enabledProducts() -> Product[]`, `brands() -> { name, count }[]`
- Produces: `Product { id, name, brand, maker, form: 'stick' | 'slim' | 'superslim' | 'mini' | 'heated' | 'cigarillo' | 'cigar' | 'roll' | 'pipe' | 'hookah', formSource: 'given' | 'guessed', size: { len, dia, filter }, sizeSource: 'measured' | 'provisional', status: 'selling' | 'dutyfree' | 'discontinued', tar: number | null, nicotine: number | null, capsule: boolean, minutes, smoke: { size, alpha, speed, vol }, enabled }`. 길이는 mm, 함량은 mg
- Produces: `loadArt(product, 'shelf' | 'full') -> Promise<{ pack: Texture, stick: Texture | null, isArt: boolean }>`. `assets/products/<id>/pack.*`, `stick.*`를 찾는다.

- [ ] **Step 1: 실패하는 시험.** 모든 줄이 `products` 아니면 `rejected`에 들어감(조용히 사라지는 줄 없음). id가 겹치지 않고, 다시 가져와도 같은 제품은 같은 id. 크기가 0 이하이거나 `filter >= len`이면 오류. 스펙의 브랜드 43개가 모두 있고 단종 19개는 `status: 'discontinued'`이면서 `enabled: true`. 피스·호프·하이라이트·echo는 없음. 롤링·파이프·물담배는 `enabled: false`. 타르가 높을수록 `smoke.alpha`가 크고 .5~1.4 사이. 형태를 이름으로 짐작한 제품은 `formSource: 'guessed'`. 화면 시험(XR 세션 없이 첫 화면 미리보기로): 도안이 없거나 깨진 파일이면 `isArt === false`이고 제품명이 나오며 멈추지 않음.
- [ ] **Step 2:** `npm run test:unit`, `npm run test:xr` → FAIL
- [ ] **Step 3: 구현.** 초안의 `KINDS`와 가상 상표 텍스처(`packTexture`의 원형 로고 포함)를 지운다. 형태별 임시 규격: 일반 84×7.8/25, 슬림 84×7/27, 초슬림 100×5.4/30, 짧은 것 70×7.8/21, 가열식 스틱 45×7.2/33, 시가릴로 95×9/0, 시가 130×17/0. 가져오기 끝에 전체, 제외, 짐작한 제품 수를 출력한다.
- [ ] **Step 4:** PASS 확인. 실제 파일이 왔다면 가져온 수와 제외한 수의 합이 원본 줄 수와 같은지 확인하고, 짐작한 형태의 목록을 사용자에게 보여 고친다.
- [ ] **Step 5:** 커밋 `Import full product list`

### Task 4B: 편의점 진열장

**Files:** Create `src/shelf.js`, `tests/unit/shelf.test.mjs`, `tests/xr/shelf.mjs`. Modify `src/station.js`, `src/main.js`

**Interfaces:**
- Consumes: `enabledProducts()`, `brands()`, `loadArt`
- Produces: `shelfPage(products, { brand: string | null, discontinued: boolean, page }) -> { items: Product[], page, pages }`(한 면 50개, 범위를 벗어난 page는 가장 가까운 면), `class Shelf extends Group`, `shelf.target(point) -> { product } | { button } | null`, `shelf.folded: boolean`
- Produces: `class Pack extends Item { product, left: number }`, `station.placePack(pack) -> boolean`(4개가 차 있으면 false)

- [ ] **Step 1: 실패하는 시험.** 모든 면을 넘기면 `enabledProducts()`가 빠짐없이 한 번씩 나옴. 브랜드를 고르면 그 브랜드만 나옴. "단종"을 고르면 단종 제품만 나옴. 없는 면 번호를 줘도 빈 화면이 아님. XR: 갑을 집어 트레이에 놓고 한 개비를 뺄 수 있음. 다섯 번째 갑은 진열장으로 돌아가고 안내가 나옴. 진열장 쪽에서 놓으면 돌아감. 20번 넘긴 뒤 텍스처 수가 처음 두 면을 본 뒤보다 늘지 않음. 진열장이 보일 때도 드로콜 200 이하.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 한 면의 갑 50개는 인스턴스 메시 하나와 2048px 텍스처 한 장으로 그린다. 큰 도안은 집은 갑에만 불러오고 최대 8개까지 둔다.
- [ ] **Step 4:** PASS 확인. 화면을 찍어 제품명이 읽히는지 본다.
- [ ] **Step 5:** 커밋 `Add convenience store shelf`

### Task 5: 연소와 초안 정리

**Files:** Create `src/burn.js`, `src/interact.js`, `src/smoking.js`, `tests/unit/burn.test.mjs`, `tests/xr/harness.mjs`, `tests/xr/one-cigarette.mjs`. Modify `src/main.js`, `src/items.js`, `src/station.js`, `index.html`

**Interfaces:**
- Consumes: `Product`, `Lungs`, `BreathDetector`, `openMic`
- Produces: `class Combustion(product)`, 속성 `lit, burnt: 0..1, ash(mm), spent`, 메서드 `light()`, `stub()`, `dropAsh() -> mm`, `step(dt, draw: 0..1) -> { ashFull: boolean }`
- Produces: `createInteraction(ctx) -> { update(dt), grab(item, hand, grip), release(hand) }`, `createSmoking(ctx) -> { update(dt), lungs }`
- Produces (시험용): `harness.start({ mode: 'mr' | 'vr', input: 'hand' | 'controller', breath: (t) => level }) -> { hand(side).moveTo(point), pinch(on), scissor(on), head(pose), state(), shot(name), close() }`

- [ ] **Step 1: 실패하는 시험.** 연소: 30초마다 2초씩 빨면 일반 궐련이 270~330초에 끝남. 빨지 않으면 더 느림. 필터 앞 4mm에서 꺼짐. 재는 20mm에서 `ashFull`. `step(60, 0)`은 0.05초로 제한됨. XR: 진열장에서 갑 집기 → 갑에서 빼기 → 점화 → 빨기 → 불기 → 재 털기 → 비벼 끄기가 MR·VR × 맨손·컨트롤러 네 조합에서 끝까지 됨. 세션이 `hidden`인 동안 연소와 연기가 멈춤. 체험 중 `Mic.onlost`가 불리면 안내판에 알리고 자동 날숨으로 한 개비를 끝까지 피울 수 있음. 안내판 문구에 "모금", "맛본", "발견", "애연가"가 없음.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** `main.js`에서 집기와 흡연을 옮기고 `stats`, `localStorage`, 종류 칩, `sfx.award`를 지운다. 날숨은 `Lungs`의 출력으로만 만든다. 날숨 판정 중 `city`와 `flame` 소리를 30%로 낮춘다. 첫 화면에 감도 맞추기와 "소리는 기기 안에서 세기만 계산하며 저장하거나 보내지 않아요"를 넣고, 글자가 배경과 겹치지 않게 하고, 안내판 앞 기둥을 뒤로 보낸다. 오래 빨면 기침하는 초안의 처리와 문구를 없앤다. 폐가 가득 차면 더 들어가지 않을 뿐이다.
- [ ] **Step 4:** `npm run test:unit`, `npm run test:xr` → PASS. 네 조합과 첫 화면의 화면을 찍어 본다.
- [ ] **Step 5:** 커밋 `Drive smoking from breath and split main`

### Task 6: 손맛

**Files:** Modify `src/input.js`, `src/interact.js`, `src/items.js`, `src/audio.js`. Create `tests/xr/hand-feel.mjs`

**Interfaces:**
- Consumes: `createInteraction`, `harness`
- Produces: `Hand.angVel: Vector3`, `Hand.thumbLocal: Vector3`(손목 기준), `Lighter.state: 'closed' | 'open' | 'lit'`

- [ ] **Step 1: 실패하는 시험.**
  - `빼기`: 15mm까지는 개비가 갑 축을 벗어나지 않고 손보다 덜 움직이며, 그 뒤 손을 따라옴
  - `라이터`: 엄지를 15mm 올리면 `open`, 이어 10mm 내리면 `lit`
  - `라이터 대체`: 켜지 못한 채 2초를 두 번 넘기면 쥐는 것만으로 `lit`. 컨트롤러는 처음부터 쥐면 `lit`
  - `빨면서 점화`가 그냥 대는 것보다 1.5배 이상 빠름
  - `엄지로 필터 튕기기`: 끼운 상태에서 엄지가 필터 20mm 안에서 0.4m/s를 넘으면 재가 떨어짐
  - `입가에서 양손 인식이 5초 끊김`: 담배가 입에서 8cm 안에 남아 있음
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 집기, 빠짐, 필터 접촉, 재떨이 접촉에 각각 다른 소리와 1mm 이하의 움직임을 준다. 컨트롤러는 진동도 준다.
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5:** 커밋 `Add hand feel interactions`

### Task 7: 연기로 하는 기술

**Files:** Create `src/tricks.js`, `tests/unit/tricks.test.mjs`, `tests/xr/smoke-tricks.mjs`. Modify `src/smoke.js`, `src/smoking.js`

**Interfaces:**
- Consumes: `Lungs.update` 출력, `Lungs.take`, `Hand`
- Produces: `exhaleStyle({ strength, pitchDeg, aimsAtTray }) -> 'plain' | 'nose' | 'dragon' | 'waterfall'`, `pulseStyle({ strength }) -> 'ghost' | 'ring' | 'smallRing'`, `isFrench({ amount, quietFor, pitchDeg }) -> boolean`, `isGhostPull({ ballAge, dist, headForwardSpeed }) -> boolean`
- Produces: `smoke.rings: Ring[]`, `Ring { pos, dir, radius, speed, age, heart: boolean }`, `smoke.addRing(pos, dir, { small }) -> Ring`, `smoke.addBall(pos, dir) -> Ball`, `smoke.swallow(ball, mouth)`, `smoke.pour(pos, dir)`, `smoke.vortex(pos)`

- [ ] **Step 1: 실패하는 시험.** 경계값을 그대로 단언한다. `pitchDeg`는 위가 양수.

```js
assert.equal(exhaleStyle({ strength: .5, pitchDeg: 0, aimsAtTray: false }), 'plain');
assert.equal(exhaleStyle({ strength: .5, pitchDeg: -25, aimsAtTray: false }), 'nose');
assert.equal(exhaleStyle({ strength: .7, pitchDeg: -25, aimsAtTray: true }), 'dragon');
assert.equal(exhaleStyle({ strength: .35, pitchDeg: -40, aimsAtTray: true }), 'waterfall');
assert.deepEqual([.2, .3, .7].map(strength => pulseStyle({ strength })), ['ghost', 'ring', 'smallRing']);
assert.equal(isFrench({ amount: .3, quietFor: .8, pitchDeg: 15 }), true);
assert.equal(isFrench({ amount: .3, quietFor: .8, pitchDeg: 5 }), false);
assert.equal(isGhostPull({ ballAge: 1, dist: .2, headForwardSpeed: .35 }), true);
assert.equal(isGhostPull({ ballAge: 1.6, dist: .2, headForwardSpeed: .35 }), false);
```

  XR: 짧게 세 번 불면 고리 3개. 작은 고리(1.1m/s)가 큰 고리(0.6m/s)를 앞질러 중심 안쪽을 지남. 손바닥으로 뒤에서 밀면 고리 속도가 늘고 흩어지지 않음. 손끝이 고리 윗부분 25mm 안에서 0.3m/s 미만으로 80ms 머물면 `heart`. 깔린 입자 20개 이상을 손이 0.5m/s로 위로 훑으면 소용돌이. 앞을 보고 평범하게 10번 내쉬면 기술이 한 번도 나오지 않음. 입자 640개 이하.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 고리 입자는 좌표가 아니라 고리 객체의 각도를 갖고, 고리가 끝날 때 일반 입자로 풀린다. 하트는 반지름 함수를 0.4초에 걸쳐 섞는다. 폭포 입자는 트레이 윗면을 따라 흐르고 가장자리에서 떨어진다.
- [ ] **Step 4:** PASS 확인. 기술마다 화면을 찍어 모양을 본다.
- [ ] **Step 5:** 커밋 `Add smoke tricks`

### Task 8: 손 기술과 안내 카드

**Files:** Modify `src/tricks.js`, `src/interact.js`, `src/station.js`, `tests/unit/tricks.test.mjs`. Create `tests/xr/hand-tricks.mjs`

**Interfaces:**
- Consumes: `Hand.angVel`, `Lighter.state`
- Produces: `isTwirl({ grip, rollSpeed, heldFor }) -> boolean`, `isToss({ vel, pos, mouth }) -> boolean`, `isLighterSnap({ wristSpeed, state }) -> boolean`, `TRICKS: { id, name, how }[]`

- [ ] **Step 1: 실패하는 시험.** `isTwirl`: `scissor`이고 9rad/s 이상이 80ms 이상일 때만 true. `isToss`: 위로 0.5m/s 이상이고 중력 경로가 입 15cm 안을 지날 때만 true. `isLighterSnap`: `closed`이고 8rad/s 이상. `TRICKS`는 스펙 표의 14개 이름과 하는 법이 순서까지 같음. XR: 던지면 `lips`가 됨. 돌리는 동안 담배가 손에서 빠지지 않음. 카드를 손끝으로 누르면 다음 기술로 넘어감.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 카드는 트레이 왼쪽에 세우고 이름, 하는 법, "3/14" 쪽 번호만 보인다. 성공 표시는 없다.
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5:** 커밋 `Add hand tricks and trick card`

### Task 9: 가열식 담배

**Files:** Modify `src/items.js`, `src/smoking.js`, `src/interact.js`, `src/audio.js`. Create `tests/unit/heated.test.mjs`, `tests/xr/heated.mjs`

**Interfaces:**
- Consumes: `Product`(form `heated`. 기기는 `brand`로 정한다), `Lungs`
- Produces: `class Heater()`, 속성 `state: 'empty' | 'loaded' | 'heating' | 'ready' | 'done'`, `left: 0..1`, 메서드 `insert()`, `eject()`, `step(dt, draw)`

- [ ] **Step 1: 실패하는 시험.** 꽂으면 `loaded`, 0.5초 뒤 `heating`, 20초 뒤 `ready`. `ready` 전에는 빨아도 연기 없음. 6분 또는 14모금 중 먼저 오는 쪽에서 `done`. 가열 중 스틱을 빼면 `empty`. XR: 스틱을 기기 구멍 2cm 안에 대면 꽂히고, 재와 불이 생기지 않음.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 준비되면 소리와 불빛, 컨트롤러 진동으로 알린다. 하이브리드는 `smoke.vol`만 크게 한다. 기기 도면이 오기 전에는 로고 없는 단순한 막대로 두고 이름만 표시한다.
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5:** 커밋 `Add heated tobacco devices`

### Task 10: 소품 모드

**Files:** Modify `src/interact.js`, `src/input.js`, `index.html`, `src/station.js`. Create `tests/xr/prop-mode.mjs`

**Interfaces:**
- Consumes: `createInteraction`
- Produces: `interaction.propMode: boolean`

- [ ] **Step 1: 실패하는 시험.** 켜면 손가락을 벌리거나 놓아도 담배가 남음. 재떨이에 눌러 끄거나 안내판 "내려놓기"를 누르면 놓임. 끄면 원래대로 떨어짐. 첫 화면에 "소품에는 불을 붙이지 마세요"가 보임.
- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3: 구현.** 담배 위치는 검지와 중지 끝마디의 중간에 고정하고 방향은 손등 방향을 따른다. 첫 화면과 안내판 양쪽에서 켜고 끈다.
- [ ] **Step 4:** PASS 확인
- [ ] **Step 5:** 커밋 `Add prop mode`

### Task 11: 전체 확인과 실기기 점검

**Files:** Create `tests/xr/budget.mjs`, `README.md`

- [ ] **Step 1: 시험 작성.** 연기가 가장 많은 장면에서 드로콜 200 이하(한쪽 눈), 입자 640 이하. 10개비를 연속으로 피운 뒤 `renderer.info.memory`의 geometry와 texture 수가 첫 개비 뒤와 같음. MR에서 손을 놓았을 때 인식된 탁자 높이로 트레이가 맞춰짐.
- [ ] **Step 2:** 실행하고, 넘으면 고친 뒤 다시 실행해 PASS 확인
- [ ] **Step 3:** `README.md`에 여는 법, 조작, 제품 추가 방법(목록 가져오기와 도안 파일), 시험 실행법, 마이크 처리 방식을 적는다.
- [ ] **Step 4:** `npm run test:unit`과 `npm run test:xr` 전체 PASS 확인, 커밋 `Add budget checks and README`
- [ ] **Step 5:** 사용자에게 Quest 3 확인을 요청한다: 프레임, 입가 손 인식, 라이터, 도넛, "한 대 폈다"는 느낌. 확인 전에는 실기기에서 된다고 말하지 않는다.
