# 결정 기록

새 의존성과 주요 기술 결정을 한 줄씩 남긴다 (CLAUDE.md 12장).

## 2026-12-05 Phase 0

### 의존성

- `next@16.5` / `react@19.3` / `tailwindcss@4.3`: CLAUDE.md 5장 확정 스택. create-next-app 최신판으로 생성.
- `prisma@7` + `@prisma/client@7` + `@prisma/adapter-better-sqlite3@7`: ORM은 Prisma로 통일. 스키마 하나로 SQLite(개발) → Postgres(배포) provider만 바꾸면 되기 때문 (Drizzle은 방언별 스키마를 따로 써야 함).
- `dotenv`: `prisma.config.ts`가 `.env.local`을 읽게 하기 위해.
- `zod@4`: `content/` 수동 입력과 DB 저장 전 검증 (CLAUDE.md 5장).
- `server-only`: API 키를 다루는 모듈이 클라이언트 번들에 들어가지 않게 막기 위해.
- `vitest@5`: 단위 테스트 (CLAUDE.md 5장).
- `@playwright/test`: 주요 페이지 스모크 테스트, 모바일 390px + 데스크톱 (CLAUDE.md 5장).
- `tsx`: `scripts/` 아래 TypeScript 수집 스크립트 실행.
- `@types/node@24`: 로컬 Node 24 및 vitest 5 peer 요구에 맞춤.
- `@types/better-sqlite3`: SQLite 드라이버 타입.

### 설정

- npm `allowScripts`에 `@prisma/engines`, `prisma`, `better-sqlite3`, `esbuild` 설치 스크립트만 승인. 네이티브 바인딩·엔진 설치에 필요.
- `next.config.ts`에서 `agentRules: false`, `experimental.agentUpgrade/agentFeedback: false`: `next dev`가 AGENTS.md에 블록을 자동으로 다시 쓰는 것을 막는다. AGENTS.md는 "CLAUDE.md를 읽어라" 한 줄만 유지 (CLAUDE.md 14장).
  - 대신 알아둘 것: Next.js 16은 학습 데이터와 API가 다를 수 있다. Next 관련 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 읽는다.
- Prisma Client 생성 위치: `lib/db/generated/` (git 제외, `postinstall`에서 `prisma generate`).
- `Valuation`의 조건부 필수(press → sourceUrl, estimate → calcVersion)는 Prisma 스키마로 표현할 수 없어서 마이그레이션 CHECK 제약 + zod 검증 두 겹으로 강제한다 (Phase 1 data 에이전트).
- `typecheck` 스크립트는 `next typegen && tsc --noEmit`: `LayoutProps` 등 라우트 타입을 먼저 생성해야 해서.

### herdr

- 역할 에이전트 이름: 같은 herdr 서버의 다른 작업 공간(Football Journal)이 `frontend`, `qa`, `security` 이름을 이미 쓰고 있어 이름이 겹친다. 에이전트 이름은 서버 전체에서 고유해야 하므로 `pl-data`, `pl-frontend`, `pl-analysis`, `pl-qa`, `pl-security`로 붙인다.

## 2026-12-05 Phase 1 시작

- 시드 범위 축소 (사용자 결정): 약 100명 → 빅4(맨유·아스널·첼시·리버풀) 주전급만. CLAUDE.md 2장 반영. 구단 목록과 구단별 인원은 스크립트 상수로 두어 나중에 100명으로 넓힌다.

## 2026-12-05 Phase 1 data

- 스키마: `FplSeasonStat` 테이블 추가. bootstrap-static 응답(추가 호출 없음)의 리그 전체 선수 시즌 합계를 저장해 analysis 에이전트가 "같은 포지션 + 최소 출전시간" 백분위를 리그 전체 기준으로 계산하게 한다. 시드 대상 외 선수도 들어가므로 Player FK 없이 `fplId`로 연결한다.
- 스키마: `Player.fplCode`(FPL `code` = Opta 숫자 ID) 추가. reep `key_opta_numeric`과 같은 값이라 FPL ↔ 위키데이터 ↔ API-Football 을 이름 추측 없이 연결할 수 있다. `Player.positionDetail`(위키데이터 P413 세부 포지션) 추가.
- 출처 강제: Transfer·Valuation·Issue 에 마이그레이션 CHECK 제약 추가(SQLite 는 테이블 재생성). 빈 문자열·http(s) 아닌 URL 도 막는다. Valuation 은 press → 출처 URL·이름·금액, estimate → 계산 버전·범위(하한 ≤ 상한) 필수. zod(`lib/db/validation.ts`)와 두 겹. Prisma 는 CHECK 를 모르므로 이후 이 테이블들을 재생성하는 마이그레이션은 CHECK 를 다시 넣어야 한다(`lib/db/checks.test.ts`가 감시).

## 2026-12-05 Phase 2 frontend

- 새 폴더 `lib/view-models/`: 화면이 받는 데이터 모양(타입)과 DB 원자료 → 화면 모양 변환(순수 함수)을 둔다. 분석 결과 자리는 `Analysis<T>`(`pending`/`empty`/`ready`)로 두어 analysis 모듈이 붙기 전에도 "분석 준비 중"으로 렌더링되고, 붙일 때는 변환 함수만 바꾸면 되게 하기 위해서다.
- 새 폴더 `lib/db/queries/`: 화면 전용 읽기 쿼리. 기존 `lib/db` 파일(data 담당)은 건드리지 않는다. `'use cache'` + `cacheLife('hours')` + `cacheTag('players')`로 캐시.
- 선수 나이는 현재 시각 대신 FPL 스냅숏 시각 기준으로 계산한다. 현재 시각을 읽으면 Cache Components 에서 페이지를 정적으로 만들 수 없고, 데이터 기준일과 나이 기준일이 같아야 일관되기 때문.
