# come-on — 새 프로젝트 스타터 키트

> 던전 메이커와 **별개의 새 게임**을 처음부터 세팅하기 위한 단일 문서입니다.
> GitHub 저장소 · Vercel · (선택) DB까지 모두 새로 연결하며, 던전 메이커 저장소와 코드·배포·데이터를 공유하지 않습니다.
>
> - **1부**: 사람이 할 일 (계정·저장소·Vercel·DB 연결 순서)
> - **2부**: 새 저장소에서 Claude가 할 일 (프로젝트 뼈대 생성 지시서)
> - **3부**: 게임 기획서 — 새 저장소의 `docs/SPEC.md`가 될 내용
> - **부록**: 던전 메이커에서 검증된 코드 중 그대로 가져갈 것 (기하 함수, 모바일 탭 보정, 배포 스크립트)
>
> 게임·저장소 이름: **come-on** (화면 표시 이름도 come-on으로 시작하고, 바꾸려면 `layout.tsx` 메타데이터에서 수정).

---

# 1부. 사람이 할 일 — 새 프로젝트 연결 순서

### 1단계. GitHub 저장소 만들기
1. GitHub에서 새 저장소 생성: 이름 `come-on` (비공개 권장), **README·.gitignore 없이 빈 저장소**로.
2. Claude GitHub App이 이 저장소에 접근할 수 있게 설치 범위에 추가: https://github.com/apps/claude/installations/select_target

### 2단계. Claude Code 세션 시작
1. claude.ai/code에서 **새 저장소(`come-on`)를 선택해** 새 세션을 연다. (던전 메이커 세션에서 하지 않는다.)
2. 이 문서 파일을 첨부하고 **6단계의 1단계 지시문**을 보낸다. (한 번에 전부 시키지 않는다.)
3. Claude가 뼈대를 만들고 `main`에 첫 커밋까지 올리면 3단계로.

### 3단계. Vercel 연결 (새 프로젝트)
1. vercel.com → **Add New… → Project** → GitHub의 `come-on` 저장소 **Import**.
   - 던전 메이커 프로젝트와 같은 팀(계정)에 있어도 되지만 **반드시 새 Project로** 만든다.
2. Framework Preset: **Next.js** (자동 감지). Build/Output 설정은 기본값 그대로.
3. Production Branch: `main`. 작업 브랜치 푸시마다 Preview 배포가 자동 생성된다.
4. 배포 후 주소(예: `come-on.vercel.app`)를 Claude에게 알려 주면 `src/app/layout.tsx`의 `SITE_URL`에 넣는다.
5. (선택) 도메인: Project → Settings → Domains.

### 4단계. (선택) DB — 데일리 도전 리더보드를 만들 때만
게임 자체는 DB 없이 동작한다 (저장은 브라우저 localStorage). **3부 §12 데일리 도전 · 리더보드**를 켤 때만 필요하다.

1. supabase.com에서 **새 프로젝트** 생성 (리전: Northeast Asia (Seoul) 권장). 던전 메이커와 무관한 새 프로젝트로.
2. Project Settings → API에서 `Project URL`, `anon public key`, `service_role key` 확인.
3. Vercel Project → Settings → Environment Variables에 등록:

| 이름 | 값 | 환경 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Production, Preview |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key | Production, Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (**절대 클라이언트 코드에 넣지 않음**) | Production, Preview |

4. 키는 **채팅에 붙여 넣지 말고** Vercel 대시보드에만 입력한다. 로컬/세션에서 필요하면 Claude가 안전한 입력 양식을 띄운다.
5. 테이블 생성 SQL은 3부 §12.3 — Supabase SQL Editor에서 실행하거나 Claude에게 마이그레이션 파일로 만들어 달라고 한다.

> Vercel Marketplace의 Supabase 연동(Storage → Supabase)을 쓰면 2~3번 환경변수가 자동으로 들어간다. 어느 쪽이든 결과는 같다.

### 5단계. 이후 배포
새 저장소의 `CLAUDE.md`에 배포 규칙이 들어가므로, 세션에서 **"배포해줘"** 라고 하면
커밋 → PR → main 머지 → Vercel 배포 확인까지 진행된다.

### 6단계. 작업 진행 방식 — 단계별로 나눠 시키기

**원칙**: 설계와 재미 검증은 **한 세션이 하위 에이전트 없이** 끝까지 한다 (가장 강한 모델, 예: Opus).
경계(폴더·타입)가 정해진 뒤에만 하위 에이전트 2~3명으로 병렬화한다 (범위가 분명한 작업이라 Sonnet으로 충분).
처음부터 여러 명으로 나누면 반응·물리처럼 맞물린 핵심을 각자 다른 가정으로 짜서 합치는 비용이 더 크다.

| 단계 | 세션 / 모델 | 하위 에이전트 | 완료 기준 |
|---|---|---|---|
| 1. 세팅 + 시뮬레이션 뼈대 | 새 세션, Opus | 없음 | `npm run sim`으로 레시피 6종 재현 + 첫 배포 |
| 2. 회색 박스 슬라이스 | 같은 세션 | 없음 | 도형만으로 지층 1 플레이 가능 → **폰으로 직접 플레이해 재미 확인** |
| 3. 아트·UI·밸런스 | 새 세션, Opus (리뷰·통합) | 2~3명, Sonnet | §14.1 합격 기준 충족 |
| 4. 콘텐츠 확장 | 새 세션 | 4~5명까지, Sonnet | §14.2 항목별 |

**1단계 지시문**
> 이 문서의 2부대로 프로젝트를 세팅해줘. 그다음 3부를 docs/SPEC.md로 저장하고, src/game/sim/에 결정적 시뮬레이션의 뼈대를 만들어줘: 타입, 월드, 30Hz 틱, 시드 RNG, 반응 규칙 테이블, 밀침·구덩이·벽꿍·볼링 물리. 그래픽은 아직 만들지 마. scripts/sim.ts로 §4.4 레시피 6종이 실제로 재현되는지 화면 없이 검증하고 결과를 보고해줘. 끝나면 타이틀→빈 맵 화면까지 배포해줘.

**2단계 지시문**
> PixiJS로 도형만 써서(원·사각형, 아트 없음) 배치·웨이브·보상 3택 1·연쇄 카운터까지 지층 1을 플레이할 수 있게 만들어줘. 연계 미리보기 선도 넣어줘. 끝나면 배포해줘.

→ 재미가 없으면 여기서 수치·반응을 고친다. 재미가 확인될 때만 3단계로.

**3단계 지시문**
> 지금 구조 그대로 두고 하위 에이전트 3명에게 나눠서 시켜줘. 각자 별도 worktree에서 작업하고, 메인 세션이 리뷰한 뒤 합쳐줘.
> 1. 아트·렌더: `src/game/render/`만 수정. 픽셀아트 스프라이트, 조명, 반응 이펙트, 히트스톱.
> 2. UI·UX: `src/components/`만 수정. 씬, 도크, 연계 미리보기 다듬기, 결과 화면.
> 3. 밸런스: `src/game/data/`와 `scripts/sim.ts`만 수정. §9 기준선을 맞추고 근거를 보고.

**공통 습관**
- 단계마다 **새 세션**을 연다. 단계 끝에 "다음 세션을 위해 docs/PROGRESS.md에 현재 상태·결정 사항·남은 일을 정리해줘", 새 세션 첫 지시는 "CLAUDE.md와 docs/PROGRESS.md부터 읽어줘".
- 단계 끝마다 **"배포해줘"** 후 폰으로 직접 확인.
- 기획을 바꿀 땐 **docs/SPEC.md부터** 고치게 한다.

---

# 2부. Claude가 할 일 — 프로젝트 뼈대 생성 지시서

> 새 저장소 세션의 Claude는 이 절을 위에서부터 순서대로 수행한다.

### 2.1 기술 스택

| 영역 | 선택 | 메모 |
|---|---|---|
| 앱 셸 | Next.js (최신, App Router) + React + TypeScript | 메뉴·결과·모달 UI |
| 스타일 | Tailwind CSS v4 | |
| 상태 | Zustand | 메타 진행·설정·런 저장 |
| 전투 렌더 | **PixiJS v8** (WebGL) | 클라이언트 전용 동적 import, React 밖 자체 루프 |
| 시뮬레이션 | 순수 TypeScript | 고정 30Hz 틱, 시드 RNG, 렌더와 완전 분리 |
| 스크립트 실행 | tsx | 밸런스 시뮬레이션·검증 스크립트 |
| 배포 | Vercel (GitHub 연동) | |
| DB (선택) | Supabase (Postgres) | 데일리 도전 리더보드만 |

### 2.2 생성 순서

```bash
npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
```

```bash
npm i pixi.js zustand
```

```bash
npm i -D tsx
```

- 설치 후 `node_modules/next/dist/docs/`의 가이드를 먼저 읽는다 (Next 최신 버전은 학습 데이터와 API가 다를 수 있음).
- `next dev`가 `AGENTS.md`를 자동 생성·갱신하면 그대로 커밋한다.

### 2.3 폴더 구조

```
docs/SPEC.md                 ← 3부 전체
CLAUDE.md                    ← 2.4
.claude/settings.json        ← 2.5
scripts/merge-pr.sh          ← 부록 C
scripts/sim.ts               ← 화면 없이 런 시뮬레이션 (밸런스 검증)
src/app/                     ← layout, page (단일 페이지), manifest
src/components/
  GameViewport.tsx           ← 16:9 레터박스 + 720x405 가상 좌표 스케일 + 탭 보정(부록 B)
  SceneRouter.tsx            ← 전역 씬 머신 (URL 라우팅 없음)
  scenes/                    ← Title, Build, Wave, Reward, Shop, RunResult
  modals/                    ← 도감, 설정 (씬 이탈 없는 오버레이)
src/game/
  sim/                       ← 결정적 시뮬레이션 (Pixi·React import 금지)
    world.ts  tick.ts  rng.ts  reactions.ts  physics.ts  ai.ts  nav.ts
  render/                    ← PixiJS 렌더 (sim 상태를 읽기만)
    stage.ts  sprites.ts  lights.ts  fx.ts  camera.ts
  data/                      ← 함정·몬스터·모험가·반응·유물·맵 정의 (데이터만)
  placement.ts               ← 구역 스냅·클램핑·빈자리 찾기·연계 미리보기
src/lib/geometry.ts          ← 부록 A
src/store/                   ← Zustand
public/sprites/ public/audio/
```

**불변 규칙**: `src/game/sim/`은 브라우저 API·Pixi·React를 import하지 않는다. 그래야 `scripts/sim.ts`(Node)와 서버 검증(§12)에서 같은 코드를 돌릴 수 있다.

### 2.4 `CLAUDE.md` (새 저장소 루트에 그대로 생성)

````markdown
# 최우선 규칙

**모든 작업 전 반드시 `docs/SPEC.md`를 읽고 규칙·수치·제약을 엄격히 준수할 것.**
**조합(퓨전) 시스템 · 타일 그리드 · 상단 웹앱 탭은 절대 사용하지 말 것.**

- 연계(반응)가 게임의 주인공이다. 새 함정·몬스터·밸런스 변경은 "연계를 더 재밌게 만드는가"로 판단한다.
- `src/game/sim/`은 결정적이어야 한다: Math.random·Date·브라우저 API 금지, 시드 RNG만 사용.
- 밸런스를 바꾸면 `npm run sim`으로 SPEC §9 기준선을 확인하고 결과를 보고한다.

---

@AGENTS.md

## 배포

"배포해줘"라고 하면 확인을 묻지 말고 끝까지 진행한다:

1. 변경 사항을 작업 브랜치에 커밋
2. `bash scripts/merge-pr.sh "PR 제목" "PR 본문"` 실행 — 푸시, PR 생성(열린 PR이 있으면 재사용), main 머지까지 한 번에 처리한다
   - Claude Code 세션에서는 GitHub GraphQL이 막혀 있어 `gh pr create`/`gh pr merge`는 실패한다. 반드시 이 스크립트(REST `gh api`)를 쓴다
   - 충돌로 실패하면 `git fetch origin main` 후 main을 반영해 충돌을 해결하고 다시 실행
3. Vercel의 main 배포가 성공했는지 확인하고, 배포 주소와 반영된 변경을 보고
````

### 2.5 `.claude/settings.json`

```json
{
  "permissions": {
    "allow": [
      "Bash(bash scripts/merge-pr.sh:*)",
      "Bash(git add:*)",
      "Bash(git commit:*)",
      "Bash(git push:*)",
      "Bash(git fetch:*)",
      "Bash(git merge:*)",
      "Bash(gh api:*)",
      "Bash(npm run:*)"
    ]
  }
}
```

### 2.6 `package.json` 스크립트 추가

```json
{
  "scripts": {
    "sim": "tsx scripts/sim.ts",
    "typecheck": "tsc --noEmit"
  }
}
```

### 2.7 첫 커밋 기준
- 빈 화면이 아니라 **타이틀 → [시작] → 맵이 보이는 BUILD 씬**까지 동작하는 상태로 첫 배포한다.
- `README.md`에는 게임 한 줄 소개, 로컬 실행 방법(`npm run dev`), 배포 방식만 적는다.

---

# 3부. 게임 기획서 (새 저장소 `docs/SPEC.md`)

> 모바일 가로형(16:9) · 브라우저 즉시 플레이 · **함정과 몬스터의 연계가 주인공인** 미니 로그라이트 디펜스
> 숫자는 버티컬 슬라이스에서 플레이 테스트하며 조정하는 **초기값**이다.

## 0. 방향

### 0.1 한 줄 정의
**"모험가가 내가 설계한 연쇄 함정에 줄줄이 걸려드는 걸 지켜보는 게임."**
압착 벽으로 밀어 구덩이에 떨어뜨리고, 물을 쏟은 뒤 전기를 흘려 감전시키고, 소용돌이로 한데 모은 다음 지뢰 하나로 쓸어 버린다.

### 0.2 미니 플래시 게임 원칙
| 원칙 | 기준 |
|---|---|
| 즉시 플레이 | 접속 → **10초 안에 첫 함정 배치**. 로그인·회원가입 없음 |
| 짧은 한 판 | 런 1회 **15~20분**, 웨이브 1개 30~50초 |
| 한 판 더 | 런 종료 화면에서 **[다시 도전] 한 번 탭**으로 새 런 |
| 메뉴 최소화 | 타이틀 화면 하나에 시작·이어하기·도감·설정 |
| 손맛 최우선 | 반응이 터질 때 화면이 확실히 반응한다 (슬로모션·반응 이름·연쇄 카운터·효과음 음정 상승) |

### 0.3 설계 4원칙
| # | 원칙 | 의미 |
|---|---|---|
| 1 | **연계가 주인공** | 반응 피해가 기본 피해의 2~5배. 단독으로 강한 조각보다 조합해야 강한 조각 |
| 2 | **읽히는 인과** | 배치 전에 결과를 예측할 수 있다. 확률 발동·치명타 없음 |
| 3 | **화려한 보상** | 연계 성공이 시각·청각적으로 크게 보상된다 |
| 4 | **매번 다른 판** | 보상 선택으로 매 런 다른 빌드 |

### 0.4 금지
- **조합(퓨전) 금지** — 유닛·함정을 재료로 합치거나 교환하지 않는다. "연계(반응)"는 배치된 개체들이 전투 중 상호작용하는 것이다. ★ 강화도 중복 카드 합성이 아니라 보상 선택지로만 얻는다.
- **타일 그리드 금지** — 연속 좌표 자유 배치. 적 길찾기는 내비메시/경로 그래프 (격자를 화면·배치에 노출하지 않음).
- **상단 웹앱 탭·URL 라우팅 금지** — 단일 뷰포트 + 전역 씬 머신.
- **전설 등급 없음** — 희귀도는 일반 / 희귀 / 정예.

---

## 1. 게임 루프

```
[초]  웨이브: 모험가가 내 연계에 걸려드는 걸 본다 + 주인 권능으로 직접 기폭
[분]  웨이브 사이: 보상 3택 1 → 배치·재배치
[판]  런 종료: 마석 획득 → 새 조각·주인 해금 → 다시 도전
```

### 1.1 런 구조
- **1런 = 3지층 × 4웨이브** (일반 3 + 지층 보스 1) = 12웨이브, 약 15~20분.
- 같은 지층 안에서는 **던전이 누적**된다. 다음 지층은 새 맵이며, 보유 조각·유물을 유지한 채 처음부터 다시 배치한다.
- 3지층 보스를 막으면 **런 승리**, 코어 HP 0이면 **런 실패** (도달 깊이만큼 보상).

### 1.2 웨이브 사이
```
웨이브 종료 → 결산(등급·최고 연쇄·골드) → 보상 3택 1 → 정비(배치·재배치) → [웨이브 시작]
```
- 정비 중 이번 지층의 모든 조각을 **자유롭게 이동·회수** (비용 없음). 몬스터는 웨이브마다 부활·완전 회복. 함정은 자동 재장전.
- 다음 웨이브 **모험가 구성과 특성**을 정비 화면 상단에 항상 표시.
- **지층 사이 상점 1회** (지층 1·2 보스 뒤): 골드로 조각 구매 / ★ 강화 / 조각 제거 / 코어 수리.

### 1.3 씬 머신
```
LOADING → TITLE → BUILD ⇄ WAVE → REWARD → BUILD … (지층 끝) → SHOP → BUILD … → RUN_RESULT → TITLE / BUILD(다시 도전)
```
| 씬 | 내용 |
|---|---|
| `TITLE` | [시작] (첫 실행 시 바로 첫 런) · [이어하기] · [데일리 도전](§12) · 던전 주인 선택 · 도감·설정·마석 제단은 **오버레이 모달** |
| `BUILD` | 배치·재배치·연계 미리보기 |
| `WAVE` | 전투, 1x/2x, 일시정지, 주인 권능 |
| `REWARD` | 결산 + 보상 3택 1 (다시 뽑기 25골드, 웨이브당 1회) |
| `SHOP` | 지층 사이 상점 |
| `RUN_RESULT` | 최고 연쇄 리플레이 5초, 발견한 반응, 마석, 다음 해금까지 남은 양, [다시 도전] |

- 씬 전환 0.2초 페이드. 웨이브 단위 자동 저장. 탭 이탈 시 자동 일시정지.

---

## 2. 화면

| 항목 | 값 |
|---|---|
| 화면 | 16:9 가로 고정, 세로로 들면 회전 안내, 레터박스 `#0a0a0c` |
| UI 가상 좌표 | `720 x 405` (CSS transform scale로 화면에 맞춤) |
| 맵 월드 | `1200 x 520` (입구 왼쪽 → 코어 오른쪽) |
| HUD | 상단 32px: 코어 HP · 지층/웨이브 · 골드 · 배속 / 하단 도크 84px: 보유 조각 + 주인 권능 |

- 카메라: BUILD는 맵 전체 보기. WAVE는 1.5배 확대 + 모험가 무리 자동 추적 (탭으로 고정/해제). 핀치·휠 x1 ~ x2.5, 맵 밖으로 벗어나지 않음.
- **모바일 터치 보정** (던전 메이커에서 검증된 규칙):
  - 드래그 고스트를 손가락보다 45px 위에 표시 + 실제 놓일 위치에 바닥 마커 + 범위 원
  - 도크 카드: 위쪽 120° 부채꼴로 끌거나 0.2초 길게 누르면 집기, 누르는 즉시 눌림 반응
  - 겹치는 곳에 놓으면 거부하지 않고 반경 96px 안 가장 가까운 빈자리로 자동 배치
  - 모든 버튼 18px 탭 보정 + 유령 클릭 차단 (부록 B), 보이지 않는 터치 여백으로 최소 터치 영역 확보
  - 바텀 시트는 드래그 바를 70px 이상 끌어내리거나 튕기면 닫힘

---

## 3. 자원

| 자원 | 범위 | 얻는 법 | 쓰는 곳 |
|---|---|---|---|
| 코어 HP | 런 | 시작 15, 상점 수리 | 통과 시 감소, 0이면 실패 |
| 던전 용량 | 지층 | 지층 1: 7 · 2: 10 · 3: 13 (+유물) | 조각 배치 비용 (1~3) |
| 골드 | 런 | 처치, 연쇄 보너스 | 상점, 보상 다시 뽑기 |
| 마석 | 영구 | 런 정산, 업적, 첫 반응 발견 | 마석 제단 해금 (§10) |

- **코어 통과 피해**: 일반 1 · 특성 보유 2 · 지층 보스 10.
- 제약은 **던전 용량 하나뿐**. 좁은 용량 안에서 가장 효율 좋은 연계를 짜는 것이 실력이다.

---

## 4. 연계 시스템 (핵심)

### 4.1 재료: 상태 · 지형 · 강제 이동

**상태** (모험가 머리 위 아이콘으로 항상 표시)

| 상태 | 지속 | 단독 효과 |
|---|---|---|
| 젖음 💧 | 6초 | 없음 |
| 기름 🛢 | 8초 | 이동속도 -20% |
| 냉기 ❄ | 3초 | 이동속도 -40% |
| 독 ☠ | 5초 | 초당 4 피해 |
| 화상 🔥 | 3초 | 초당 8 피해 |
| 정지 계열 (기절·빙결·속박) | 개별 | 이동·공격 불가 |

**지형**

| 지형 | 효과 |
|---|---|
| 물웅덩이 | 들어온 적에게 젖음. 전기가 웅덩이 전체로 퍼진다 |
| 기름 장판 | 들어온 적에게 기름. 불이 닿으면 장판 전체 폭발 |
| 독구름 | 들어온 적에게 독. 가연성 |
| 구덩이 | 모험가는 걸어서는 피해 간다. **강제 이동으로만 빠진다** |
| 가시 벽 | 벽에 부딪힌 적 추가 피해 |

**강제 이동**: 밀침(압착 벽·오우거·스프링) · 끌어당김(소용돌이) · 유인(금화 미끼) · 정지(거미줄·빙결·기절)

### 4.2 반응표 (10종, 결정적)

반응 피해는 아군 몬스터에게 들어가지 않는다. 모험가끼리는 맞는다.

| # | 반응 | 조건 | 효과 |
|---|---|---|---|
| 1 | **감전** | 젖음 + 전기 피해 | 그 피해 ×2.5, 같은 물웅덩이 안 + 60px 안 젖은 적 전원에게 전파(100%), 0.6초 기절. 젖음 소모 |
| 2 | **발화** | 기름(상태·장판) + 불 | 장판 전체 즉시 폭발 40 + 화상. 장판 소모 |
| 3 | **빙결** | 젖음 + 냉기 | 2초 정지 |
| 4 | **파쇄** | 빙결 중 충격 피해(밀침·낙석·폭발) | 그 피해 ×2, 빙결 해제 |
| 5 | **가스 폭발** | 독구름 + 불 | 구름 범위 폭발 60, 남은 독 피해 즉시 전부 |
| 6 | **증발** | 젖음 + 불 | 젖음 제거, 증기 4초 (안에서 원거리 공격 불가) — *상쇄 반응, 배치 실수 경고용* |
| 7 | **낙하** | 강제 이동 중 구덩이 진입 | 일반 즉사 · 특성 보유 최대HP 40% · 보스 10% + 3초 정지 |
| 8 | **벽꿍** | 밀침이 벽에 막힘 | 남은 밀침 거리(px) × 0.6 피해 + 0.8초 기절. 가시 벽이면 ×2 + 출혈 |
| 9 | **볼링** | 날아간 적이 다른 적과 충돌 | 둘 다 남은 거리 × 0.3 피해 + 0.5초 넘어짐, 맞은 적도 밀려남 (연쇄 가능) |
| 10 | **약점 공략** | 정지 계열 상태 적에게 낙석·몬스터 공격 | 피해 ×1.5 (빙결은 파쇄 우선) |

- **밀집 보너스**: 폭발형 함정은 한 번에 맞은 적 1명당 피해 +15% (최대 +120%).

### 4.3 연쇄
- 반응 후 **1.5초 안에** 다음 반응이 일어나면 연쇄가 이어진다.
- 연쇄 N: 이후 반응 피해 +10% × (N-1) (최대 +100%), 처치 골드 +5% × N.

| 연쇄 | 연출 |
|---|---|
| 2 | 반응 이름 + `x2` |
| 3~4 | 0.3배 슬로모션 0.4초, 카운터 확대 |
| 5~9 | `대연쇄!` 배너, 화면 테두리 발광 |
| 10+ | `던전의 분노` — 0.6초 슬로모션 + 카메라 줌인, 결산 별도 기록 |

### 4.4 레시피 (설계 검증용)
| 레시피 | 흐름 |
|---|---|
| 감전 풀 | 급수관 → 무리가 웅덩이 통과 → 전기 코일 방전 → 전원 감전 |
| 낭떠러지 | 거미줄(정지) → 압착 벽 → 구덩이 |
| 볼링장 | 소용돌이(밀집) → 스프링으로 한 명 튕김 → 볼링 연쇄 → 벽꿍 |
| 화약고 | 기름통 + 독버섯 겹치기 → 화염 포탑 → 발화 + 가스 폭발 |
| 얼음 망치 | 급수관 → 냉기 분사구(빙결) → 오우거 강타(파쇄) → 벽꿍 |
| 밀집 지뢰 | 기름(둔화) + 소용돌이 → 지뢰 1개로 8명 (+105%) |

---

## 5. 조각

### 5.1 역할 3분류 (보상 선택지에 고르게 섞음)
| 역할 | 하는 일 | 색 |
|---|---|---|
| 세팅 | 상태·지형을 깐다 | 파랑 |
| 이동 | 적을 원하는 곳으로 보내거나 묶는다 | 노랑 |
| 기폭 | 세팅된 적에게 반응 피해를 터뜨린다 | 빨강 |

기폭 조각의 단독 피해는 약하게 둔다. **세팅 없이 기폭만 깔면 지층 2부터 막을 수 없게** 수치를 잡는다.

### 5.2 함정 12종 (★1)
구역: `FLOOR` 통로 바닥 · `WALL` 벽 스냅(통로 방향 회전) · `AIR` 어디든 · `WALL_SPAN` 벽에서 반대편 벽까지 자동 연결

| # | 이름 | 역할 | 구역 | 용량 | 희귀 | 효과 | 쿨 |
|---|---|---|---|---|---|---|---|
| 1 | 급수관 | 세팅 | WALL | 1 | 일반 | 앞쪽 반경 70 물웅덩이 8초 | 10초 |
| 2 | 기름통 | 세팅 | FLOOR | 1 | 일반 | 밟으면 반경 60 기름 장판 12초 | 14초 |
| 3 | 냉기 분사구 | 세팅 | WALL | 2 | 희귀 | 부채꼴 85 냉기 2초 | 8초 |
| 4 | 독버섯 | 세팅 | FLOOR | 1 | 희귀 | 밟으면 반경 64 독구름 6초 | 12초 |
| 5 | 압착 벽 | 이동 | WALL | 2 | 일반 | 통로 가로 방향 밀침 120px + 15 | 6초 |
| 6 | 스프링 발판 | 이동 | FLOOR | 1 | 일반 | 지정 방향으로 150px 튕김 | 5초 |
| 7 | 소용돌이 토템 | 이동 | FLOOR | 2 | 희귀 | 반경 90 적을 중심으로 2초 끌어당김 | 9초 |
| 8 | 구덩이 | 이동(지형) | FLOOR | 2 | 일반 | 지름 56. 통로를 완전히 막을 수 없음 | 상시 |
| 9 | 전기 코일 | 기폭 | WALL/FLOOR | 2 | 일반 | 반경 80 안 1명 방전 20 (전기) | 3초 |
| 10 | 화염 포탑 | 기폭 | WALL | 2 | 일반 | 부채꼴 85 화염 초당 12 (불) | 상시 |
| 11 | 지뢰 | 기폭 | FLOOR | 1 | 일반 | 반경 58 폭발 50 (충격) + 밀집 보너스 | 웨이브당 1회 |
| 12 | 낙석 | 기폭 | AIR | 2 | 정예 | 0.8초 예고 후 낙하 70 (충격). 움직이는 적은 피할 수 있음 | 7초 |

### 5.3 몬스터 6종 (★1)
몬스터의 저지(붙잡아 둠) 자체가 "함정 범위에 묶어 두는" 세팅이다.

| # | 이름 | 역할 | 구역 | 용량 | 희귀 | HP | ATK | 특성 |
|---|---|---|---|---|---|---|---|---|
| 1 | 슬라임 | 세팅 | FLOOR | 1 | 일반 | 300 | 6 | 맞을 때마다 주변 50에 물 튀김(젖음). 저지 2명 |
| 2 | 오우거 | 이동 | FLOOR | 2 | 일반 | 420 | 30 | 3타마다 강타: 밀침 90px (충격) |
| 3 | 거미 | 이동 | WALL | 1 | 일반 | 160 | 12 | 거미줄 1.5초 속박, 쿨 6초 |
| 4 | 고블린 방화범 | 기폭 | FLOOR | 1 | 희귀 | 140 | 10 | 원거리 화염병 (불) |
| 5 | 얼음 정령 | 세팅 | AIR | 2 | 희귀 | 180 | 10 | 원거리 냉기 탄 |
| 6 | 임프 | 이동 | AIR | 2 | 정예 | 150 | 8 | 12초마다 적 1명을 들어 가장 가까운 구덩이·물웅덩이로 던짐 |

### 5.4 ★ 강화
- 보상·상점에서 **특정 조각의 강화 카드**로 올린다 (합성 아님). ★2: 핵심 수치 ×1.5. ★3: ★2 + 고유 변화 1개.

| 조각 | ★3 고유 변화 |
|---|---|
| 급수관 | 물웅덩이가 웨이브 끝까지 유지 |
| 압착 벽 | 밀침 2연타 |
| 소용돌이 토템 | 끌어당김 종료 시 중심 폭발 30 (밀집 보너스) |
| 전기 코일 | 젖은 적이 있으면 젖은 적 전원에게 방전 |
| 지뢰 | 폭발 후 기름 장판을 남김 |
| 오우거 | 볼링 반응 시 맞은 적도 강타 판정 |

### 5.5 유물 10종 (런 한정, 최대 5개)
단순 스탯 +%는 넣지 않는다. 연계를 증폭하거나 규칙을 비튼다.

| 유물 | 효과 |
|---|---|
| 도체 은사슬 | 감전 전파 거리 60 → 120 |
| 끈적한 기름 | 기름 상태 적은 밀침 거리 +50% |
| 깊은 구덩이 | 낙하가 특성 보유 적도 즉사 |
| 영구 동토 | 빙결 2초 → 3.5초 |
| 연쇄 반응로 | 연쇄 유지 시간 1.5초 → 2.5초 |
| 화약 냄새 | 발화 폭발이 주변 지뢰를 즉시 기폭 |
| 탐욕의 저주 | 모든 모험가가 탐욕 특성 |
| 증기 기관 | 증발 시 증기 안 적 둔화 50% (상쇄를 이득으로) |
| 확장 설계도 | 던전 용량 +2 |
| 수호 결계 | 지층마다 첫 코어 통과 1회 무효 |

---

## 6. 배치 (BUILD)

- 구역(FLOOR / WALL / AIR / WALL_SPAN)과 레이어(지상 함정 / 지상 유닛 / 공중 유닛) 분리. 공중 유닛은 바닥 함정 위 겹침 허용.
- 최소 통로 폭 90px, 모든 개체 footprint 반경 ≤ 28px.
- 경로를 완전히 막는 배치는 빨간 표시와 함께 거부.

### 6.1 연계 미리보기 (가장 중요한 UX)
- **연계 선**: 조각을 끄는 동안, 범위가 겹쳐 반응할 수 있는 조각과 점선 + 반응 아이콘으로 연결 (예: 급수관 ↔ 전기 코일 `⚡💧 감전`).
- **이동 궤적**: 밀침·튕김 조각은 화살표와 착지 지점 표시. 착지점에 구덩이·벽이 있으면 `낙하`/`벽꿍` 아이콘.
- **상쇄 경고**: 증발처럼 방해하는 조합은 회색 점선 + ⚠.
- **적 경로**: 다음 웨이브 예상 경로를 흐린 선으로 (미끼 우회 포함).
- **[미리 보기]**: 허수아비 3명이 경로를 걸어가며 연계 시연 (보상 없음, 무제한).

---

## 7. 모험가

| # | 이름 | 등장 | HP | ATK | 속도 | 특성 |
|---|---|---|---|---|---|---|
| 1 | 전사 | 지층 1 | 120 | 12 | 44 | 근접 기본 |
| 2 | 궁수 | 지층 1 | 70 | 14 | 46 | 원거리, 공중 몬스터 우선 |
| 3 | 사제 | 지층 1 | 80 | 8 | 40 | 6초마다 주변 회복 20 + 상태 1개 정화 (젖음·기름 우선) |
| 4 | 도적 | 지층 1 | 75 | 16 | 58 | 매복형(지뢰·기름통·독버섯·스프링) 1개 해체 (웨이브당 1회) |
| 5 | 중갑 기사 | 지층 2 | 260 | 18 | 36 | 밀침 거리 -50% |
| 6 | 마법사 | 지층 2 | 75 | 22 | 40 | 원거리 화염 — 내 기름 장판을 일찍 터뜨릴 수 있음 (모험가도 맞음) |

| 지층 보스 | HP | 특성 |
|---|---|---|
| 기사단장 (1) | 1400 | 밀침 면역, 정지 지속 2배. 주변 아군 받는 피해 -20% |
| 대현자 (2) | 2200 | 8초마다 전체 정화 + 보호막. 정화 직후 3초 받는 피해 ×1.5 |
| 용사 (3) | 3600 | HP 50%마다 돌진. 구덩이 낙하 시 6초 정지 |

**특성** (후반 웨이브에 붙음, 웨이브당 최대 2종, 카운터가 반드시 존재)

| 특성 | 효과 | 카운터 |
|---|---|---|
| 탐욕 | 금화(미끼·떨어진 금화)로 경로 이탈 | 미끼로 함정 지대 유인 |
| 겁쟁이 | 반경 100 안 동료 2명 사망 시 3초 역주행 | 역주행 경로에 두 번째 함정 지대 |
| 방수 망토 | 젖음 면역 | 기름·독 계열 |
| 내화 갑옷 | 불 피해 -70% | 감전·낙하·벽꿍 |
| 단단한 발 | 밀침 거리 -50% | 정지 + 약점 공략 |

**AI**: 내비메시 경로로 코어 이동, **보이는 위험(구덩이·불타는 장판·독구름)은 돌아감**. 4~6명 대열로 진입. 저지당하면 저지한 몬스터 공격. 원거리 공격은 벽에 막힘(근접 거리·공중 공격자 예외).

---

## 8. 던전 주인 & 권능

| 주인 | 해금 | 시작 조각 | 권능 (쿨) | 지향 |
|---|---|---|---|---|
| 물의 군주 | 처음부터 | 급수관, 전기 코일, 슬라임 | 폭우: 반경 100 물웅덩이 (20초) | 감전·빙결 |
| 공병 대장 | 마석 100 | 압착 벽, 구덩이, 오우거 | 지진: 반경 90 바깥으로 밀침 80px (18초) | 낙하·벽꿍·볼링 |
| 화염 연금술사 | 마석 220 | 기름통, 독버섯, 고블린 방화범 | 불씨 투척: 지정 지점에 불 (12초) | 발화·가스 폭발 |

권능은 버튼 → 조준 모드(시간 0.3배) → 맵 탭으로 시전, [취소]로 해제.

---

## 9. 난이도 곡선

```ts
// w = 런 전체 웨이브 순번 (0 ~ 11), threat = 위협 단계 (0 ~ 10)
enemyHp  = baseHp  * (1 + 0.2 * w)  * (1 + 0.12 * threat)
enemyAtk = baseAtk * (1 + 0.12 * w) * (1 + 0.08 * threat)
waveSize = 6 + w                       // 6명 → 17명
traitCount = Math.floor(w / 3)         // 특성 보유 모험가 수
```

**기준선** (`npm run sim`으로 검증, 같은 용량 기준)
- 기폭만 깐 배치: 지층 1 클리어, 지층 2 중반에 무너짐
- 반응 1종 연계: 지층 2 클리어, 지층 3 보스 실패
- 반응 2종 이상 + 연쇄: 지층 3 클리어

**위협 단계**: 런 승리 시 다음 단계 개방, 단계마다 규칙 1개 추가 (예: 3단계 사제 2배, 6단계 모든 웨이브에 특성 1개).

---

## 10. 영구 성장 (마석 제단)

레벨 노가다 없음. 영구 성장 = **선택지가 넓어지는 것**. 영구 스탯 보너스 없음.

```ts
manaStone = 10 * 클리어한 웨이브 수 + 2 * 최고 연쇄 + (런 승리 ? 50 : 0) + 15 * 첫 발견 반응 수
```

| 해금 | 내용 | 비용 |
|---|---|---|
| 조각 | 보상 풀에 함정·몬스터 추가 (처음엔 함정 7 + 몬스터 3) | 30 ~ 120 |
| 유물 | 보상 풀에 유물 추가 | 50 ~ 100 |
| 던전 주인 | §8 | 100 / 220 |

---

## 11. 중독 & 성취

| 장치 | 내용 |
|---|---|
| 연계 도감 | 반응 10종 + 레시피. 첫 반응은 전투 중 `새 반응 발견!` 팡파르 + 마석 15 |
| 웨이브 등급 | S/A/B/C (통과 수 · 최고 연쇄 · 반응 다양성) |
| 기록 | 최고 연쇄, 한 반응 최다 처치, 최고 위협 단계 |
| 업적 | `볼링 7연쇄`, `보스를 구덩이에`, `반응만으로 웨이브 전멸` 등 — 마석 |
| 아깝다 | "코어 3 남기고 실패", "다음 해금까지 마석 18" |
| 하이라이트 | 런 결과에서 최고 연쇄 장면 5초 리플레이 (결정적 시뮬레이션이라 입력 기록만으로 재생) |

---

## 12. 데일리 도전 & 리더보드 (선택 — DB 필요)

### 12.1 규칙
- 하루 1개 시드(날짜 기반)로 **모두 같은 맵·웨이브·보상 순서**. 던전 주인 고정.
- 점수 = 클리어 웨이브 × 1000 + 최고 연쇄 × 50 + 남은 코어 HP × 200. 하루 **1회 기록** (연습은 무제한, 기록 안 됨).
- 닉네임만 입력 (로그인 없음). 기기마다 익명 ID(localStorage UUID).

### 12.2 부정 방지
- 클라이언트는 점수가 아니라 **시드 + 입력 기록(배치·권능 사용 타임라인)**을 제출한다.
- 서버(Next.js Route Handler)가 `src/game/sim/`을 그대로 돌려 점수를 재계산하고, 그 값만 저장한다.

### 12.3 테이블 (Supabase SQL)
```sql
create table daily_runs (
  id          bigint generated always as identity primary key,
  day         date        not null,
  device_id   uuid        not null,
  nickname    text        not null check (char_length(nickname) between 1 and 12),
  score       integer     not null,
  max_chain   integer     not null,
  replay      jsonb       not null,
  created_at  timestamptz not null default now(),
  unique (day, device_id)
);
create index daily_runs_rank on daily_runs (day, score desc);

alter table daily_runs enable row level security;
-- 누구나 순위 조회 가능, 쓰기는 서버(service_role)만
create policy "read leaderboard" on daily_runs for select using (true);
```

---

## 13. 비주얼 & 사운드

### 13.1 아트
- **PixiJS(WebGL)**. 코드로 도형을 그려 캐릭터를 만들지 않는다.
- **픽셀아트 통일 스타일**: 캐릭터 32×32, 제한 팔레트 (던전은 차가운 남색, 함정·반응은 고채도 강조색). CC0 에셋팩으로 시작하고 부족분은 같은 팔레트로 제작. 출처는 설정 모달에 표기.
- 애니메이션: 대기 / 걷기 / 공격 / 피격 / 사망 + 상태 표현(물방울, 얼음, 감전 떨림). 3/4 탑다운.

### 13.2 조명 & 이펙트
- 어두운 기본 조명 + 점광원(횃불·화염·전기 아크). 반응 시 순간 섬광.
- 물웅덩이 일렁임, 기름 무지갯빛, 독구름 소용돌이, 구덩이 안쪽 그림자.
- 전투 흔적(그을음·핏자국·부서진 갑옷)이 지층 끝까지 남는다 (개수 상한).

### 13.3 타격감
- 히트스톱: 반응 0.05초, 연쇄 3+ 0.1초. 밀침·볼링은 감속 곡선 궤적 + 착지 먼지.
- 반응 이름 텍스트는 반응별 고유 색·모션 (감전 지글, 발화 확대, 빙결 깨짐).
- 설정: 화면 흔들림·번쩍임 끄기.

### 13.4 사운드
- 반응마다 고유 효과음, 연쇄 단계가 오를수록 음정 상승.
- BGM: 타이틀 / 전투 / 결과 3곡, CC0 음원, Web Audio 0.8초 크로스페이드, 탭 이탈 시 정지.

---

## 14. 개발 순서

### 14.1 버티컬 슬라이스 (최우선)
**지층 1만, 최종 퀄리티로.** 재미가 확인되기 전엔 콘텐츠를 늘리지 않는다.

| 항목 | 범위 |
|---|---|
| 맵 | 1개 |
| 주인 | 물의 군주 |
| 함정 | 급수관, 기름통, 압착 벽, 스프링 발판, 구덩이, 전기 코일, 화염 포탑, 지뢰 (8) |
| 몬스터 | 슬라임, 오우거, 거미 (3) |
| 모험가 | 전사, 궁수, 사제, 도적 + 기사단장 |
| 반응 | 감전, 발화, 낙하, 벽꿍, 볼링, 증발 + 밀집 보너스 + 연쇄 |
| 흐름 | 웨이브 4개, 보상 3택 1, 연계 미리보기, 연쇄 연출 |

**합격 기준**
1. 처음 하는 사람이 설명 없이 3웨이브 안에 연계를 1회 이상 의도적으로 만든다.
2. 연쇄 5+ 장면이 런당 2회 이상.
3. 테스트 플레이어가 끝나고 [다시 도전]을 누른다.

### 14.2 이후
1. 지층 2·3 + 보스 + 나머지 반응 + 상점
2. 나머지 조각·유물 + 마석 제단 + 던전 주인 3명 + 위협 단계
3. 도감·업적·하이라이트 리플레이
4. (선택) 데일리 도전 + 리더보드

---

# 부록 — 던전 메이커에서 가져갈 검증된 코드

> 아래 코드는 던전 메이커에서 실제로 쓰며 모바일 실기기로 검증한 것이다. 새 저장소에 그대로 복사해서 쓴다.
> (그 밖의 던전 메이커 코드는 가져가지 않는다 — 규칙·구조가 다르다.)

### 부록 A. `src/lib/geometry.ts` — 2D 기하 (통로 다각형 생성·점/선분 판정·광선 교차)

맵을 "꺾인 중심선 → 원호로 둥글림(filletPolyline) → ±폭/2 오프셋(corridorPolygon)"으로 만들고,
벽 선분(wallSegments)으로 시야 차단·벽꿍·밀침 충돌을 판정하는 데 쓴다.

```ts
/**
 * 2D 기하 유틸 — 맵 생성/검증과 이후 배치·전투 엔진이 공용으로 사용
 */

export type Vec2 = { x: number; y: number };
export type Polygon = Vec2[];

export const vec = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const length = (a: Vec2): number => Math.hypot(a.x, a.y);
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function normalize(a: Vec2): Vec2 {
  const l = length(a);
  return l === 0 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
}

/** 화면 좌표계(y 아래) 기준 진행 방향의 왼쪽 법선 */
export const leftNormal = (dir: Vec2): Vec2 => ({ x: dir.y, y: -dir.x });

/** 선분 위 최근접점 */
export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  if (len2 === 0) return a;
  const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / len2));
  return lerp(a, b, t);
}

export function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  return distance(p, closestPointOnSegment(p, a, b));
}

/** even-odd 규칙 점-다각형 포함 판정 */
export function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** 선분 교차 (끝점 접촉 제외한 진교차) */
export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(sub(b, a), sub(c, a));
  const d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c));
  const d4 = cross(sub(d, c), sub(b, c));
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** 광선(origin + t*dir, t ≥ 0)과 선분의 교차 t. 없으면 null. dir 은 단위 벡터일 필요 없음 */
export function raySegment(origin: Vec2, dir: Vec2, a: Vec2, b: Vec2): number | null {
  const ab = sub(b, a);
  const denom = cross(dir, ab);
  if (Math.abs(denom) < 1e-12) return null;
  const ao = sub(a, origin);
  const t = cross(ao, ab) / denom;
  const u = cross(ao, dir) / denom;
  if (t < 0 || u < 0 || u > 1) return null;
  return t;
}

/** 다각형 자기 교차 여부 (인접하지 않은 변끼리) */
export function isSimplePolygon(poly: Polygon): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsIntersect(a, b, poly[j], poly[(j + 1) % n])) return false;
    }
  }
  return true;
}

/**
 * 꺾인 선의 각 내부 꼭짓점을 반경 radius 의 원호로 둥글린 조밀한 중심선을 만든다.
 * 곡률 반경이 radius 로 보장되므로 radius ≥ 통로 폭/2 이면 안쪽 벽이 자기 교차하지 않는다.
 */
export function filletPolyline(points: Vec2[], radius: number, arcStep = 6): Vec2[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const n = points.length;
  const turns: number[] = new Array(n).fill(0);
  const tangents: number[] = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const d1 = normalize(sub(points[i], points[i - 1]));
    const d2 = normalize(sub(points[i + 1], points[i]));
    turns[i] = Math.atan2(cross(d1, d2), dot(d1, d2));
    tangents[i] = radius * Math.tan(Math.abs(turns[i]) / 2);
  }
  // 각 변은 양 끝 원호의 접선 길이 합을 수용해야 한다
  for (let i = 0; i < n - 1; i++) {
    const need = tangents[i] + tangents[i + 1];
    const have = distance(points[i], points[i + 1]);
    if (need > have + 1e-6) {
      throw new Error(
        `fillet radius ${radius} too large on edge (${points[i].x},${points[i].y})→(${points[i + 1].x},${points[i + 1].y}): needs ${need.toFixed(1)} > ${have.toFixed(1)}`,
      );
    }
  }
  const out: Vec2[] = [{ ...points[0] }];
  for (let i = 1; i < n - 1; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    const d1 = normalize(sub(cur, prev));
    const d2 = normalize(sub(next, cur));
    const turn = turns[i];
    if (Math.abs(turn) < 1e-6) {
      out.push({ ...cur });
      continue;
    }
    const tangentLen = tangents[i];
    const start = sub(cur, scale(d1, tangentLen));
    // 회전 방향 쪽 법선으로 원 중심
    const perp = { x: -d1.y, y: d1.x };
    const side = dot(perp, d2) >= 0 ? perp : scale(perp, -1);
    const center = add(start, scale(side, radius));
    const a0 = Math.atan2(start.y - center.y, start.x - center.x);
    const steps = Math.max(2, Math.ceil((Math.abs(turn) * radius) / arcStep));
    for (let s = 0; s <= steps; s++) {
      const a = a0 + (turn * s) / steps;
      out.push({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
    }
  }
  out.push({ ...points[points.length - 1] });
  // 중복점 제거
  return out.filter((p, i) => i === 0 || distance(p, out[i - 1]) > 1e-6);
}

/** 중심선을 ±width/2 로 마이터 오프셋해 통로 다각형을 만든다. [왼쪽 정방향..., 오른쪽 역방향...] */
export function corridorPolygon(center: Vec2[], width: number): Polygon {
  const half = width / 2;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i < center.length; i++) {
    const dPrev = i > 0 ? normalize(sub(center[i], center[i - 1])) : null;
    const dNext = i < center.length - 1 ? normalize(sub(center[i + 1], center[i])) : null;
    const nPrev = dPrev ? leftNormal(dPrev) : null;
    const nNext = dNext ? leftNormal(dNext) : null;
    let offset: Vec2;
    if (nPrev && nNext) {
      const bis = normalize(add(nPrev, nNext));
      const cosHalf = dot(bis, nNext);
      offset = scale(bis, half / Math.max(cosHalf, 0.2));
    } else {
      offset = scale((nPrev ?? nNext)!, half);
    }
    left.push(add(center[i], offset));
    right.push(sub(center[i], offset));
  }
  return [...left, ...right.reverse()];
}

/** 꺾인 선을 일정 간격으로 재샘플 */
export function resamplePolyline(points: Vec2[], step: number): Vec2[] {
  const out: Vec2[] = [{ ...points[0] }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segLen = distance(a, b);
    let t = step - carry;
    while (t <= segLen) {
      out.push(lerp(a, b, t / segLen));
      t += step;
    }
    carry = segLen - (t - step);
  }
  const last = points[points.length - 1];
  if (distance(out[out.length - 1], last) > 1e-6) out.push({ ...last });
  return out;
}

export const round1 = (p: Vec2): Vec2 => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
```

### 부록 B. 모바일 제스처 차단 + 탭 보정 — `GameViewport.tsx`의 `useEffect`에서 두 함수를 호출하고 반환값으로 정리

- `guardTouchGestures()`: iOS 핀치 확대·당겨서 새로고침·러버밴드·더블탭 확대 차단 (pointer 이벤트는 그대로라 드래그 배치에 영향 없음)
- `rescueTaps()`: 손가락이 조금 미끄러지거나 버튼 밖에서 떼도 18px 이내면 그 버튼을 확실히 누르고, 브라우저 click·유령 클릭은 막음. 직접 포인터를 다루는 요소(캔버스·도크)는 `data-raw-pointer` 속성으로 제외
- 뷰포트: 루트 `h-dvh w-screen overflow-hidden select-none`, 배경 `#0a0a0c`. 720x405 스테이지를 `scale = min(화면폭/720, 화면높이/405)`(safe-area 안쪽 기준)로 `transform: scale()` 해 가운데 배치

```ts
/** 네이티브 스크롤을 허용하는 영역 (그 밖의 한 손가락 드래그는 브라우저 기본 동작 차단) */
const NATIVE_SCROLL_SELECTOR = ".game-scroll, .dock-scroll, input, textarea, select";

/**
 * 모바일 브라우저 기본 제스처 차단 — 게임 입력(pointer 이벤트)은 그대로 둔다.
 * - iOS Safari 는 viewport `user-scalable=no` 를 무시하므로 gesture* / 멀티터치 touchmove 를 직접 막는다.
 * - 스크롤 영역 밖 드래그는 당겨서 새로고침 · 러버밴드 · 주소창 접힘을 일으키지 않도록 막는다.
 *   (touchmove 를 막아도 pointermove 는 계속 발생하므로 드래그 배치에는 영향 없음)
 * - 데스크톱 트랙패드 핀치(ctrl+wheel)로 페이지가 확대되지 않도록 막는다.
 */
function guardTouchGestures(): () => void {
  const prevent = (e: Event) => e.preventDefault();
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    const target = e.target instanceof Element ? e.target : null;
    if (!target?.closest(NATIVE_SCROLL_SELECTOR) && e.cancelable) e.preventDefault();
  };
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) e.preventDefault();
  };
  const active = { passive: false } as const;
  const gestures = ["gesturestart", "gesturechange", "gestureend"] as const;
  gestures.forEach((g) => document.addEventListener(g, prevent, active));
  document.addEventListener("touchmove", onTouchMove, active);
  document.addEventListener("dblclick", prevent, active);
  document.addEventListener("wheel", onWheel, active);
  return () => {
    gestures.forEach((g) => document.removeEventListener(g, prevent));
    document.removeEventListener("touchmove", onTouchMove);
    document.removeEventListener("dblclick", prevent);
    document.removeEventListener("wheel", onWheel);
  };
}

/** 탭으로 인정하는 손가락 이동 허용치 (화면 px) — 브라우저 click 판정(약 10px)보다 너그럽게 */
const TAP_SLOP_PX = 18;

/**
 * 모바일 탭 보정 — 모든 버튼에 적용.
 * 브라우저의 click 은 손가락이 조금만 미끄러지거나 버튼 밖에서 떼면 조용히 취소돼
 * 작은 버튼(특히 화면 맨 위)이 "잘 안 눌린다". 터치를 직접 추적해
 * 누른 버튼 근처(18px 이내)에서 떼면 그 버튼을 확실히 click 하고, 브라우저 click 은 막아 두 번 눌리지 않게 한다.
 * - 스크롤로 넘어가면(pointercancel) · 많이 움직이면 취소 → 목록 스크롤은 그대로
 * - 직접 포인터를 처리하는 요소는 data-raw-pointer 로 제외
 */
function rescueTaps(): () => void {
  let press: { id: number; x: number; y: number; el: HTMLElement } | null = null;
  let fired: { el: HTMLElement; t: number } | null = null;
  const onDown = (e: PointerEvent) => {
    press = null;
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    const el = e.target instanceof Element ? (e.target.closest("button, [role=button]") as HTMLElement | null) : null;
    if (!el || el.closest("[data-raw-pointer]") || (el as HTMLButtonElement).disabled) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, el };
  };
  const onMove = (e: PointerEvent) => {
    if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP_PX) press = null;
  };
  const onCancel = (e: PointerEvent) => {
    if (press?.id === e.pointerId) press = null;
  };
  const onUp = (e: PointerEvent) => {
    const pr = press;
    if (!pr || pr.id !== e.pointerId) return;
    press = null;
    if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > TAP_SLOP_PX) return;
    fired = { el: pr.el, t: performance.now() };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const f = fired;
    fired = null;
    if (!f || performance.now() - f.t > 500) return;
    // 브라우저 click(및 화면이 바뀐 뒤 엉뚱한 곳에 떨어지는 유령 click) 차단 후 직접 실행
    if (e.cancelable) e.preventDefault();
    if (f.el.isConnected && !(f.el as HTMLButtonElement).disabled) f.el.click();
  };
  const cap = { capture: true } as const;
  document.addEventListener("pointerdown", onDown, cap);
  document.addEventListener("pointermove", onMove, cap);
  document.addEventListener("pointercancel", onCancel, cap);
  document.addEventListener("pointerup", onUp, cap);
  document.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
  return () => {
    document.removeEventListener("pointerdown", onDown, cap);
    document.removeEventListener("pointermove", onMove, cap);
    document.removeEventListener("pointercancel", onCancel, cap);
    document.removeEventListener("pointerup", onUp, cap);
    document.removeEventListener("touchend", onTouchEnd, cap);
  };
}
```

### 부록 C. `scripts/merge-pr.sh` — REST API로 푸시·PR·머지 (저장소 주소는 git remote에서 자동 인식)

```bash
#!/usr/bin/env bash
# 현재 브랜치를 푸시하고, PR을 만들거나 찾아서 main에 머지한다.
# Claude Code 세션에서는 GitHub GraphQL이 막혀 있어 `gh pr create/merge`가 실패하므로
# REST API(`gh api`)만 사용한다.
#
# 사용법: bash scripts/merge-pr.sh ["PR 제목"] ["PR 본문"]
#   제목을 생략하면 마지막 커밋 메시지 첫 줄을 사용한다.
set -euo pipefail

REPO="${REPO:-$(git remote get-url origin | sed -E 's#\.git$##; s#.*[:/]([^/]+/[^/]+)$#\1#')}"
BASE="${BASE:-main}"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"

if [ "$BRANCH" = "$BASE" ] || [ "$BRANCH" = "HEAD" ]; then
  echo "작업 브랜치에서 실행해야 합니다 (현재: $BRANCH)" >&2
  exit 1
fi

TITLE="${1:-$(git log -1 --pretty=%s)}"
BODY="${2:-}"

echo "▶ 푸시: $BRANCH"
git -c push.negotiate=true push -u origin "$BRANCH"

OWNER="${REPO%%/*}"
PR_NUMBER="$(gh api "repos/$REPO/pulls?state=open&head=$OWNER:$BRANCH&base=$BASE" --jq '.[0].number // empty')"

if [ -z "$PR_NUMBER" ]; then
  echo "▶ PR 생성: $TITLE"
  PR_NUMBER="$(gh api "repos/$REPO/pulls" \
    -f title="$TITLE" -f head="$BRANCH" -f base="$BASE" -f body="$BODY" \
    --jq '.number')"
else
  echo "▶ 기존 PR 사용: #$PR_NUMBER"
fi

# GitHub가 머지 가능 여부를 계산할 때까지 잠시 대기
for _ in $(seq 1 10); do
  MERGEABLE="$(gh api "repos/$REPO/pulls/$PR_NUMBER" --jq '.mergeable')"
  [ "$MERGEABLE" != "null" ] && break
  sleep 2
done

if [ "$MERGEABLE" = "false" ]; then
  echo "✖ PR #$PR_NUMBER 에 충돌이 있어 머지할 수 없습니다. main을 반영해 충돌을 해결하세요." >&2
  exit 1
fi

echo "▶ 머지: #$PR_NUMBER → $BASE"
MERGE_SHA="$(gh api -X PUT "repos/$REPO/pulls/$PR_NUMBER/merge" -f merge_method=merge --jq '.sha')"
echo "  머지 커밋: $MERGE_SHA (Vercel 상태: gh api repos/$REPO/commits/$MERGE_SHA/statuses)"

echo "✔ 완료: https://github.com/$REPO/pull/$PR_NUMBER"
```

생성 후 `chmod +x scripts/merge-pr.sh`.
