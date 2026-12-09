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
- 선수 ID 매칭: reep 공개 CSV(CC0, v0 2026.25 동결본)의 `key_opta_numeric` = FPL `code` 로 FPL → 위키데이터 QID·API-Football ID 를 연결한다(1순위, 생년월일 대조). reep 에 없으면 위키데이터 생년월일 + 이름 + 소속 구단(P54)으로 대체 매칭(2순위). 확신할 수 없으면 비워 두고 `docs/unmatched.md` 에 남긴다.
- 새 npm 의존성 없음. CSV 파서는 직접 작성(reep 파일 형식이 단순), CHECK 제약 테스트는 Node 내장 `node:sqlite` 로 빈 DB 에 마이그레이션을 적용해 검증(better-sqlite3 직접 의존 추가를 피함).
- HTTP 캐시: `.cache/http/<소스>/` 파일 캐시(git 제외). TTL: bootstrap 20시간, element-summary 12시간, fixtures 1시간, 위키데이터·커먼즈 7일, reep 30일, API-Football 경기별 선수 기록 30일. 시드를 반복 실행해도 캐시가 유효하면 외부 호출 0회.
- `CareerStint.startPrecision/endPrecision` 추가: 위키데이터 소속 날짜는 연 단위만 있는 경우가 많아(예: 2014-01-01 = "2014년") 정밀도 없이 날짜만 저장하면 화면이 가짜 정확도를 보여 준다.
- `Photo.licenseUrl/fileName` 추가 + Photo CHECK(허용 라이선스·촬영자·커먼즈 원본 링크). 위키데이터 P18 이 "Public domain" 표기인 사진은 규칙(CC0·CC BY·CC BY-SA 만)대로 거부한다.
- API-Football 은 경기 단위 `/fixtures/players`(경기당 1회, 양 팀 전원 기록)로 보충한다. 빅4 경기 목록 4회 + 끝난 경기당 1회라 하루 100회 예산에 여유가 크다. 키가 없으면 시드는 이 단계를 건너뛴다.
- 포지션 세부 라벨은 위키데이터 한국어 라벨이 비거나 들쭉날쭉해서 `lib/sources/wikidata.ts` 의 영어 → 한국어 사전(POSITION_KO)을 먼저 쓴다.
- Valuation CHECK NULL 버그 수정(마이그레이션 `20261205110000`): SQLite CHECK 는 결과가 NULL 이면 통과시키므로 press 행이 `sourceUrl` NULL 로 저장될 수 있었다. coalesce 로 고침. CHECK 를 새로 쓸 때는 NULL 이 섞이는 조건을 coalesce 로 감싼다.
- GitHub Actions 데이터 워크플로(daily·after-match·weekly)는 저장소 변수 `DATA_PIPELINE_ENABLED='true'` 일 때만 돈다. 지금 DB 는 로컬 SQLite 라 Actions 에서 결과가 남지 않기 때문. 배포용 Postgres 연결 후 켠다.

## 2026-12-05 Phase 1 결과에 대한 사용자 결정

- 사진: 커먼즈 "퍼블릭 도메인" 표기 사진도 허용 (CC0·CC BY·CC BY-SA에 추가). 촬영자·출처 표기는 그대로 필수. CLAUDE.md 2·4장, 13-1 반영.
- 국적: 위키데이터 시민권과 별도로 대표팀 기준 필드를 추가해 화면에는 대표팀 기준으로 표기.
- 한국어 이름: `content/` 아래 선수별 한국어 이름 보정 파일(수동, zod 검증)을 두고 위키데이터 라벨보다 우선 적용.
- 시드 기준: 구단별 골키퍼 1명 + 필드 플레이어 출전시간 상위 4명.
- API-Football: 키를 받은 뒤 현재 시즌 조회 가능 여부를 확인하고 결정.
- 배포 DB(Postgres) 전환: 배포 직전(Phase 4).
- codex(security) 사용량 한도: 기다리기 (gpt-6-luna 전환 안 함).

## 2026-12-05 Phase 1b data

- 사진 라이선스 허용 목록에 퍼블릭 도메인 추가(`commons.ts`·zod·CHECK). 커먼즈 LicenseShortName "Public domain"·"PD"·"Public Domain Mark 1.0" 을 "Public domain" 으로 정규화. 촬영자(또는 출처 기관) 필수는 그대로.
- `Player.nationalTeam`·`nationalTeamQid` 추가(기존 `nationality` 는 시민권 그대로). 위키데이터 P54 의 성인 국가대표팀(연령별·올림픽·B팀 제외) 중 가장 최근 시작한 팀. 성인 대표 경력이 없으면 null → 화면은 `nationality` 로 대체.
- 한국어 이름 보정: `content/names/ko.json`(zod: 한글 포함, slug 중복·모르는 필드 거부). 위키데이터 동기화 뒤 `applyNameOverrides` 가 적용(seed·daily 의 content 단계, weekly).
- 시드 기준: 구단별 골키퍼 1 + 필드 출전시간 상위 4(`GOALKEEPERS_PER_CLUB`, `OUTFIELD_PER_CLUB`), `MIN_FORWARDS_PER_CLUB = 0`(사용자 미정, 1 로 바꾸면 출전시간이 가장 적은 비공격수를 공격수로 교체). 기준에서 빠진 기존 선수는 지우지 않고 로그만 남긴다.
- 날짜 검증: `z.coerce.date()` 대신 문자열·Date 만 받는 `strictDate`. YYYY-MM-DD 는 왕복 비교로 없는 날짜(2026-02-30) 거부. content 날짜도 같은 검사.
- CHECK 강화(마이그레이션 `20261205130000`): 모든 CHECK 를 `coalesce((...), FALSE)` 로 감쌈(NULL 통과 방지), URL 호스트·공백 검사, 탭·개행뿐인 이름 거부, estimate 음수 범위 거부, `Transfer.type`·`Issue.status` 값 제한, Issue 길이 제한, Photo 라이선스 형식·fileName·licenseUrl. SQLite·Postgres 공통 문법만 사용. Player·CareerStint 의 enum 컬럼(position·foot·type)은 다른 에이전트가 쓰는 테이블 재생성 부담 때문에 이번에 CHECK 를 넣지 않았다.
- 외부 호출 간격: FPL 실제 호출 사이 1.5초(`FPL_MIN_INTERVAL_MS`), 위키데이터 2초(`WIKIDATA_MIN_INTERVAL_MS`). 캐시 적중은 기다리지 않는다.

## 2026-12-05 Phase 2 frontend

- 새 폴더 `lib/view-models/`: 화면이 받는 데이터 모양(타입)과 DB 원자료 → 화면 모양 변환(순수 함수)을 둔다. 분석 결과 자리는 `Analysis<T>`(`pending`/`empty`/`ready`)로 두어 analysis 모듈이 붙기 전에도 "분석 준비 중"으로 렌더링되고, 붙일 때는 변환 함수만 바꾸면 되게 하기 위해서다.
- 새 폴더 `lib/db/queries/`: 화면 전용 읽기 쿼리. 기존 `lib/db` 파일(data 담당)은 건드리지 않는다. `'use cache'` + `cacheLife('hours')` + `cacheTag('players')`로 캐시.
- 선수 나이는 현재 시각 대신 FPL 스냅숏 시각 기준으로 계산한다. 현재 시각을 읽으면 Cache Components 에서 페이지를 정적으로 만들 수 없고, 데이터 기준일과 나이 기준일이 같아야 일관되기 때문.

## 2026-12-05 Phase 1~3 통합 후 사용자 결정

- 추정가치 v0: 이번 시즌 기록에 지난 시즌 기록(FPL `history_past`)도 섞는다. 공식 승인 전까지 화면에 "추정치" + "시안" 표시를 붙여 보여 준다.
- 사진: 음뵈모·자케 사진(라이선스 검토 기록 없음)은 내리지 않고 유지한다.

## 2026-12-05 design 질문 Q1~Q6 — 사용자 결정 (권장안 확정)

> 정정 이력: 처음에 자동 제안 문구를 사용자 입력으로 잘못 읽어 "사용자 결정"으로 적었다가 임시안으로 고쳤다. 이후 사용자가 메인 대화에서 "추천대로"라고 답해 아래 권장안을 확정했다(2026-12-05).

- Q1 상단 내비에 "구단"(/clubs) 추가.
- Q2 순위는 FPL 경기 결과로 자체 계산해 보여 주고 "우리 계산 · 공식 순위와 다를 수 있음" 표기.
- Q3 스쿼드 표에 FPL 출전 가능 상태(부상 등) 표시하지 않음.
- Q4 구단 단위 해석 문장 없음. 사실 숫자와 순위만.
- Q5 모바일 내비는 한 줄 가로 스크롤로. 검색 아이콘화는 110명 확대 후 다시 판단.
- Q6 홈 "선수 둘러보기"를 빅4 구단 카드 4장으로 교체, 선수 전체는 /players.

## 2026-12-05 Phase 3b·1c 후속 사용자 결정 ("추천대로")

- 이번 시즌 출전 0분 선수: 추정가치를 내지 않는다("정보 없음 + 이유"). 지난 시즌 기록만으로 추정하지 않는다.
- 지난 시즌 기록을 섞는 비율: 현재 값 유지.
- 감독 표시: 위키데이터 현재 감독 + 확인일을 보여 준다. `content/events` 에 구단 공식 발표로 등록한 감독 교체가 있으면 그것을 우선한다.
- 경기 후 갱신: `event/{gw}/live` 로 그 라운드에 뛴 선수만 골라 element-summary 를 부른다(호출 수 절감).
## 2026-12-05 Phase 2b frontend (분석 연결)

- 분석 결과 → 화면 모양 번역은 `lib/view-models/build-analysis.ts` 한 곳에서만 한다. 화면 컴포넌트는 `lib/analysis` 타입을 직접 쓰지 않고, 해석 문장은 분석 모듈이 만든 것만 옮긴다(새 문장을 만들지 않음).
- 리그 비교군(같은 시즌 `FplSeasonStat` 전체)은 `lib/db/queries/analysis.ts` 의 `getLeagueData()` 가 `'use cache'` + `cacheTag("players")` 로 한 번 읽어 선수 상세·홈·랭킹이 같이 쓴다. 분석 기준일은 현재 시각이 아니라 FPL 스냅숏 시각(정적 생성 유지).
- 분석 결과가 없으면(이번 시즌 FPL 기록 없음) 분석 자리를 "분석 준비 중"(pending)이 아니라 "정보 없음 + 이유"(empty)로 둔다.
- `/value/method`: `docs/valuation.md` 를 새 의존성 없이 작은 마크다운 해석기(`lib/view-models/markdown.ts`)로 블록 → React 글자로만 그린다. HTML 문자열을 만들지 않아 문서 안 HTML 은 글자로 보이고, 링크는 http(s)·사이트 내부 경로만 허용.
- `next.config.ts` `images.remotePatterns`: `upload.wikimedia.org`·`thumb.wikimedia.org` 의 `/wikipedia/commons/**` 만 허용 (사진은 커먼즈만 쓰는 규칙과 같게). 다른 호스트는 이미지 최적화가 400 으로 거절.
- 용어 툴팁 풀이는 `content/glossary/terms.json`(analysis 스키마)을 빌드 때 읽는다(`lib/view-models/terms.ts`). 툴팁 숨김은 `display:none` — `visibility:hidden` 은 모바일에서 화면 끝 툴팁이 가로 넘침을 만들었다.
## 2026-12-05 Phase 1c data

- 시드 범위: 빅4 1군 스쿼드 전원 (사용자 결정). `scripts/config.ts` 의 `SEED_MODE = "all"`. 이전 기준(골키퍼 1 + 필드 상위 4)은 `SEED_MODE = "top"` 으로 남겨 두었다. `MIN_FORWARDS_PER_CLUB` 는 의미가 없어져 지웠다.
- 팀을 떠난 선수 처리 기준: FPL status `u`(이적·임대로 떠남)·`n`(출전 자격 없음)은 1군 스쿼드에서 뺀다. 부상 `i`·징계 `s`·불확실 `d` 는 포함한다. 출전 0분 선수도 포함한다(화면에서 표본 부족·정보 없음 처리). 기준 상수는 `lib/league/squad.ts`(`SQUAD_EXCLUDED_FPL_STATUS`, `isSquadMember`) 한 곳에 두고 시드·화면이 같이 쓴다. 이미 시드된 선수가 팀을 떠나면 지우지 않고 `Player.fplStatus` 만 갱신한다 → 구단 페이지 스쿼드는 `currentClubId` + `isSquadMember(fplStatus)` 로 거른다.
- 새 폴더 `lib/league/`: DB·외부 호출과 무관한 리그 단위 순수 함수(스쿼드 판별, 순위표). `lib/analysis`(선수 분석, analysis 담당)와 섞지 않으려고 따로 둔다.
- 순위표: `lib/league/standings.ts` `computeStandings`. 이미 받은 fixtures(Match) 결과만 쓴다(추가 호출 없음). 확정(finished) 경기만 센다. 순위 기준은 프리미어리그 규정 순서: 승점 → 득실차 → 다득점 → 동률 팀끼리 맞대결 승점 → 맞대결 원정 다득점. 그래도 같으면 규정상 플레이오프라 같은 순위 + `tiedWith`, 표시는 이름순.
- 구단 정보: `ClubProfile` 테이블. 위키데이터 질의 1회(UNION)로 창단(P571)·홈 경기장(P115)·수용 인원(경기장 P1083, 기준 시점 P585 가 가장 늦은 값)·현재 감독(P286)·공식 사이트(P856)를 받고 값마다 QID 를 남긴다. 감독은 종료일이 없거나 미래인 진술만 고른다(끝난 감독을 현재 감독으로 보이지 않게). 폐기 순위 진술은 뺀다. 갱신: seed·weekly. 라벨 OPTIONAL 을 UNION 밖에 두면 전체 라벨을 훑어 시간 초과가 나서 분기 안에 둔다.
- 지난 시즌 기록: `PlayerSeasonHistory` 테이블. element-summary 의 `history_past`(이미 받는 응답, 추가 호출 없음). FPL 이 그 시즌에 집계하지 않은 지표는 0 으로 오므로 null 로 저장한다(`FPL_METRIC_FIRST_SEASON`): xG·xA·xGI·선발 2022/23 부터, 수비 기여 2024/25 부터(FPL 이 소급 제공한 값 그대로), 태클·볼 회수·CBI 2025/26 부터. 프리미어리그 시즌만 있고 그 시즌 소속 구단 정보는 없다.
- `PlayerMatchStat.wasHome·clubId·opponentClubId` 추가(frontend 요청). FPL `was_home` + 경기 홈·원정 구단으로 정하고, `opponent_team` 이 경기 상대와 다르면 비워 둔다. api-football 행은 비어 있다.
- 계약 만료일: `content/contracts/` → `Player.contractUntil`(+ 정밀도·출처·발표일). 구단이 연도만 발표하면 `"2028"` 처럼 쓰고 정밀도 9 로 저장한다(날짜를 지어내지 않는다). 같은 선수가 여러 번이면 발표일이 가장 늦은 항목. 출처 강제는 zod + `Player_contract_check`. Player 테이블은 다른 에이전트가 쓰고 있어 재생성하지 않고 마지막 `ADD COLUMN` 의 열 CHECK 로 걸었다.
- 커리어 사건: `content/events/` → `CareerEvent`(종류 manager_change·injury·suspension·other). 선수 사건은 playerSlug, 구단 사건(감독 교체)은 clubQid. 출처·대상·종료일 순서는 zod + CHECK 두 겹.
- 경기 후 갱신: 스쿼드 인원이 늘어 경기당 element-summary 호출이 구단당 약 25~30회로 늘었다. 팀을 떠난 선수(u·n)는 빼고 부른다. FPL 간격 1.5초 유지.
- 새 npm 의존성 없음.

## 2026-12-05 Phase 4a frontend (구단 페이지·화면 정리)

- 사진: `next.config.ts` `images.unoptimized: true`, `remotePatterns` 제거. 브라우저가 커먼즈 표준 폭 썸네일(120·250·330·500px)을 직접 받는다. 최적화 서버가 여러 페이지 사진을 한꺼번에 받으러 가 upload.wikimedia.org 429 를 받던 문제. 주소는 `lib/view-models/photo.ts` `commonsImageSrc` 가 커먼즈 호스트·`/wikipedia/commons/` 경로만 통과시키고(아니면 이니셜 아바타), 저장된 폭보다 크게 요청하지 않는다. `/_next/image` 는 외부 주소를 받지 않는다.
- 구단 페이지 주소: `Club.slug` 칼럼 대신 `lib/view-models/club-slugs.ts` 의 빅4 상수(slug·약칭·위키데이터 QID). 구단은 QID 로 찾는다(DB id 는 환경마다 다름). 구단 칩 링크는 약칭으로 판단(빅4 약칭은 Club 테이블에 하나씩).
- 구단 칩(`ClubChip`)에 `href` 를 두어 빅4면 구단 페이지 링크. 카드 전체가 링크인 곳(선수 카드)은 `link={false}` 로 링크를 겹치지 않는다.
- 순위표는 `lib/league/standings.ts` `computeStandings` 를 PL 20개 구단·DB 경기 결과로 매 페이지 계산(캐시). "우리 계산 · 공식 순위와 다를 수 있음" 표기(사용자 결정 Q2).
- 스쿼드 "이적생" 배지 기준: 명세(CareerStint·Transfer 날짜) 대신 이번 시즌 `PlayerMatchStat.clubId` 가 이 구단이 아닌 출전 경기가 있는 선수. FPL 시즌 합계에 이전 구단 기록이 실제로 들어 있는 경우와 정확히 같다(유스→1군 계약 분리 같은 오탐이 없음).
- 감독: `content/events` manager_change(구단 공식 발표)가 있으면 그 제목·날짜·출처를, 없으면 위키데이터 현재 감독 + 확인일(사용자 결정). CareerEvent 에 감독 이름 칸이 없어 제목을 그대로 보인다.
- 구단 지표의 리그 순위는 방향을 글자로 적는다("많은 순"·"적은 순"·"어린 순"). 좋고 나쁨 색칠·해석 문장 없음(사용자 결정 Q4).
- `/value` 선수별 추정가치 표: 구단 → 이름 순 정렬(사용자 결정).
- 선수 분석에 지난 시즌(`PlayerSeasonHistory`, source fpl)을 `pastSeasons` 로 넘긴다. null 지표는 그대로. `pastLeague` 는 넘기지 않는다(빅4만이라 기준 왜곡, valuation-dev.md 4장).
- 경기 기록 홈/원정·분석 입력은 경기 당시 소속(`PlayerMatchStat.wasHome`·`clubId`)을 현재 소속보다 우선한다.
- 새 npm 의존성 없음.

## 2026-12-05 화면 용어·금액 표시 사용자 결정

- 화면의 금액은 모두 한화(원)로 보여 준다. €·£·"€1M당" 같은 단위를 쓰지 않는다. 환산은 유럽중앙은행(ECB) 공식 기준환율 고정값(기준일 2026-12-04, 1 EUR = 1,425.57원, 1 EUR = 0.83413 GBP)으로 하고 화면에 "환산 · 기준일"을 표기한다. 계산 내부 통화는 analysis 가 정한다.
- 어려운 외래어 대신 쉬운 우리말: "이슈 아카이브" → "이슈 모음", "가성비 랭킹" → "가성비 순위", "스쿼드" → "선수단". 나머지 후보는 frontend 가 정리하되 xG 등 지표 약어는 그대로 두고 툴팁·지표 사전으로 설명한다.
## 2026-12-05 Phase 4b analysis (금액을 원으로)

- 환율: 유럽중앙은행(ECB) 일일 기준환율 고정값(기준일 2026-12-04, 1 EUR = 1425.57 KRW = 0.83413 GBP). 공식 기관 값이고 무료라서. GBP→EUR 은 1/0.83413(이전 근사치 1.17 대체). 자동 갱신은 하지 않는다(나중에 data 몫).
- 계산은 EUR 그대로, 화면으로 나가는 금액만 원. 공식·상수를 바꾸지 않아 추정가치 버전(v0.1)을 올리지 않는다.
- 금액 반올림: 100억 원 미만 1억 원 단위, 100억 원 이상 10억 원 단위(상대 오차 5% 이하, "약 1,140억 원"처럼 읽기 쉬움). 범위는 "860억~1,430억 원".
- 가성비 단위 "100억 원당 공격포인트": 빅4 이적료가 대체로 수백억~2천억 원이라 값이 0.x~10 사이로 읽기 좋다(1억 원당은 0.00x, 1,000억 원당은 수십으로 튄다).
- 지표 사전 slug `value-per-million` 은 링크가 깨지지 않게 그대로 두고 이름만 "100억 원당 공격포인트"로 바꿨다.
- 새 npm 의존성 없음.

## 2026-12-05 Phase 4c frontend (금액 한화 표시)

- 화면 금액은 `lib/view-models/format.ts` `formatMoneyKrw` 한 곳에서 analysis `toKrw`·`formatKrw` 로 원 표기한다. 화면 쪽 환율 식 없음.
- 구단 발표·언론 보도의 원래 통화 금액은 출처 줄에만 우리말 단위로 남긴다("발표 금액 5,000만 파운드"). 기호·영어 단위(£50M)는 쓰지 않는다.
- 환율을 모르는 통화는 환산하지 않고 "원화 환산 정보 없음" + 원문 금액.
- 커리어 흐름 추정가치 선 y축은 억 원.
- "클린시트" → "무실점 경기".
- e2e `money.spec.ts` 로 전 페이지에 €·£·숫자+M/K 단위가 없는지 검사한다.
- 새 npm 의존성 없음.

## 2026-12-05 구단 엠블럼 사용 사용자 결정

- 사용자가 "무료지만 위험 있음"을 선택: 구단 엠블럼 이미지를 화면에 쓴다. 상표권 위험(삭제 요청 가능성, 수익화 뒤 더 민감)을 설명했고 사용자가 감수하기로 했다. 리그 로고는 여전히 쓰지 않는다.
- 무료 출처만 쓴다. 엠블럼마다 출처 주소·확인일을 기록한다. 삭제 요청이 오면 즉시 내리고 색상 칩으로 되돌릴 수 있게 색상 칩 표시는 남겨 둔다. 수익화 전에 다시 검토한다. CLAUDE.md 3장·13-5·13-6 수정.

## 2026-12-05 가성비 순위 삭제 사용자 결정

- 사용자: "가성비 순위 필요없어 삭제해줘". 가성비 순위 페이지(/value), 상단 메뉴 "가성비 순위", 홈 "가성비 순위 상위 10명"을 없앤다.
- 남기는 것: 선수 상세의 가성비 지표 칸(CLAUDE.md 8장 7번)과 추정가치 계산 방법 페이지(/value/method, 추정가치에서 링크). 사용자가 더 지우라고 하면 그때 지운다.

- 상단 메뉴 순서: 구단 → 선수 → 이슈 모음 → 지표 사전 (사용자 결정). "선수 비교"는 사용자가 순서에 넣지 않아 맨 뒤에 임시로 두고 확인 중.
## 2026-12-05 Phase 4d data (구단 엠블럼 수집)

- 대상: FPL 에 있는 PL 20개 구단(빅4 먼저). 출처 우선순위 ① 위키데이터 P154 → 커먼즈(허용 라이선스·SVG/PNG·엠블럼 모양만) ② 프리미어리그가 FPL 용으로 공개하는 고정 배지 주소 `resources.premierleague.com/premierleague/badges/t{code}.svg` (code = bootstrap-static teams[].code). SVG 가 안전 검사에 걸리면 같은 곳의 PNG(`badges/100/t{code}.png`). HTML 페이지는 받지 않는다.
- 커먼즈 P154 가 가로로 긴 글자 로고(가로·세로 비 1.4 초과)면 엠블럼으로 쓰지 않는다. 작은 칩 자리에서 알아볼 수 없어서. 2026-12-05 기준 P154 는 리버풀 하나(520×199 글자 로고)뿐이라 20개 모두 ② 에서 받았다.
- 저장: 이미지는 `public/crests/{약칭}.svg|png` 에 커밋, 화면은 이 파일만 쓴다(방문자 접속이 외부로 나가지 않음). 원본 기록은 `content/crests/crests.json`(출처 이름·원본 주소·라이선스·저작자·제한·etag/sha1·SHA-256·확인일·받은 날), DB `ClubCrest` 는 그 사본. DB 는 커밋되지 않으므로 기록 파일을 원본으로 삼는다.
- SVG 는 같은 출처(우리 도메인)로 서비스되므로 스크립트·이벤트 속성·외부 참조가 있으면 저장하지 않는다(`svgSafetyProblem`). 고쳐 쓰지 않고 PNG 로 대체한다.
- **한 구단 내리기**: `npm run crests:takedown -- ARS "사유"` 한 줄. 기록의 `enabled` 를 false 로(사유·날짜 남김) 바꾸고 파일·DB 행을 지운다. 화면은 DB 행이 없으면 색상 칩. 바뀐 기록·파일을 커밋한다. 손으로 할 때는 기록의 `enabled: false` + `npm run crests:apply`. 내린 구단은 주간 갱신이 다시 받지 않는다. 테스트(`scripts/lib/crests-repo.test.ts`)가 내린 구단 파일이 남아 있거나 기록 없는 이미지가 있으면 실패한다.
- 갱신: `update-weekly` 에 붙임. 커먼즈는 sha1, 프리미어리그는 etag·Last-Modified 조건부 요청(304)으로 바뀌었을 때만 받는다. 받기에 실패하면 기존 파일·기록을 그대로 둔다. GitHub Actions 는 `contents: read` 라 저장소에 쓸 수 없어 CI 에서는 바뀜만 경고하고(`CI=true` → dryRun) 로컬에서 `npm run crests:sync` 후 커밋한다. 시드는 네트워크 없이 기록 → DB 만 적용.
- 프리미어리그 배지 요청 사이 0.5초 간격, 타임아웃 15초·재시도 3회·User-Agent 는 기존 http 계층과 같다(`fetchBinary`). SourceLog 소스 이름 `premierleague`.
- 새 npm 의존성 없음.
- 2026-12-05 (사용자 결정) 배포 때 GitHub 저장소는 **공개**로 만든다. 자료 갱신 예약 실행(GitHub Actions)을 무료·무제한으로 쓰기 위해서다. 맥을 꺼도 갱신된다. 주의: 지금까지 커밋 작성자 메일이 개인 메일이라 그대로 올리면 공개된다. 올리기 전에 작성자 메일을 GitHub 비공개용 주소(noreply)로 바꾸고 기존 기록도 고친 뒤 올린다(사용자 확인 후). 올리기 전 보안 점검에서 비밀키·개인정보 노출도 함께 확인한다.
- 2026-12-05 (사용자 결정) 서비스 이름을 "플레이어 렌즈(Player Lens)"에서 **터치라인**으로 바꾼다. 화면·문서·코드 표기, 패키지 이름(`touchline`), 외부 요청 User-Agent(`Touchline/0.1`), 프로젝트 폴더(`touchline/`, `touchline-worktrees/`), 에이전트 창 이름까지 모두 바꾼다. 로고는 우리말 "터치라인" 한 줄만 쓴다. 시안 로고의 "PITCHNOTE"는 계속 옛 가칭이다.
- 2026-12-05 (사용자 결정) 다루는 구단을 빅4에서 **빅6**로 넓힌다: 토트넘(TOT)·맨시티(MCI) 1군 스쿼드 전원 + 구단 페이지. 이슈 모음과 선수 비교의 "준비 중"을 실제 화면으로 바꾼다. 이슈는 공식 발표·확인된 사실만, 출처 링크 필수(2·3장 그대로). 디자인 여러 시안: design-shotgun 은 유료 OpenAI 이미지 생성(키 필요)이라 쓰지 않고, 무료 디자인 스킬로 HTML 시안을 만든다.
- 2026-12-05 (사용자 결정) 디자인 시안 4종 가운데 **B 원장형(어두운 데이터 보드)** 을 채택한다(`docs/design/variants/ledger/`). CLAUDE.md 11장 토큰을 이 시안 값으로 바꾼다. 모든 화면(홈·선수·구단·선수 목록·비교·이슈·지표 사전·계산 방법·찾을 수 없음)에 적용한다. 시안이 없는 화면은 같은 규칙으로 확장한다. 대비 4.5:1·터치 44px·"추정치"·"표본 부족"·"정보 없음" 표시는 그대로 지킨다.
- 2026-12-05 (사용자 결정) 서비스 이름 **표기는 영어 "Touchline"** 으로 한다(화면 로고·탭 제목·앱 이름·화면 문장). 로고는 대문자 "TOUCHLINE", 경기장 전광판 느낌의 좁고 굵은 무료 글꼴(Big Shoulders Display, OFL)로 로고에만 쓴다. 읽는 이름은 그대로 "터치라인"이라 뒤 조사(은/이)는 그대로 둔다. 본문·숫자 글꼴은 그대로.
- 2026-12-05 (사용자 요청) 모든 페이지 꼬리의 "데이터 출처" 전체 목록을 빼고 한 줄(데이터 출처·라이선스 링크 + 광고 없음 · 엠블럼 권리 문구)로 줄인다. 전체 목록은 새 페이지 `/sources` 로 옮긴다. 완전히 없애지 않은 이유: 사진 라이선스·엠블럼 권리·위키데이터 출처 표기는 지켜야 하고, 사이트 어디서든 한 번에 찾을 수 있어야 하기 때문.
- 2026-12-05 (사용자 결정) **배팅 광고는 계속 금지, 일반 광고는 나중에 넣는다.** 화면의 "광고 없음" 문구를 "배팅 광고 없음"으로 바꿨다. 광고를 넣을 때는 위치·형식(본문을 가리지 않게)과 개인정보처리방침·쿠키 안내를 다시 확인한다.
- 2026-12-05 (사용자 결정) 문의는 메일 주소 공개 대신 사이트 안 문의 양식으로 받는다. 시안 B "종류 먼저 고르기"(docs/design/variants/contact/b.html)로 만든다.
- 2026-12-05 (사용자 요청) 선수 사진을 한 세트처럼 보이게: 모든 선수 사진에 같은 남색·흑백 톤(.photo-tone)과 얼굴 중심 자르기를 적용한다. 색을 바꿨으므로 선수 화면 사진 설명과 /sources 에 '색 보정'을 적는다(CC BY·BY-SA 변경 표시). 더 나은 사진 고르기(현재 소속팀 사진 우선)는 data 가 커먼즈 API 로 한다.
- 2026-12-05 (사용자 결정) 게시판은 시안 **A 태그 토론판 · B 경기 후 평점 · C 분석 노트 셋 다** 만든다(docs/design/variants/board/). 운영자 페이지는 **시안 A 관제 보드**(admin/a-*). 운영자 로그인은 **비밀번호만**(2단계 인증 안 함) — 대신 틀린 횟수 잠금·자동 로그아웃·처리 기록은 둔다(비용 없는 기본 보호).
- 2026-12-05 (메인 기본값, 사용자에게 알림) 사용자가 답하지 않은 항목은 시안 문서의 추천을 따른다: 읽기는 누구나·쓰기/평점/신고는 회원만, 닉네임만 공개, 만 14세 미만 가입 막음, 처음엔 글자만(사진 첨부 없음). 회원 로그인은 외부 계정 없이 지금 동작하도록 메일+비밀번호로 시작하고, 사용자가 카카오·네이버·구글 개발자 등록을 하면 소셜 로그인을 켠다. 회원을 받으므로 개인정보처리방침·이용약관 초안 페이지를 만들고 공개 전 사용자 확인을 받는다.
- 2026-12-05 (사용자 결정, Phase 7) **문의는 메일 주소를 공개하지 않고 사이트 안 양식(`/contact`)으로 받는다.** 시안 B "종류 먼저 고르기"(`docs/design/variants/contact/b.html`). 저장은 서버 액션 → DB `ContactMessage`(종류·제목·내용·화면 주소·답장 메일·IP 해시·상태·시각). 읽기는 터미널 `npm run contact:list`, 처리 완료는 `npm run contact:done -- <번호>`(답장 메일을 지운다). 운영자 화면은 로그인·보안 범위가 커져서 만들지 않는다. 스팸 막기: zod 길이·형식, 링크 3개까지, 함정 칸, 3초 안 제출 거르기, 같은 출처 10분 3건·하루 전체 200건. IP 는 원문 대신 HMAC-SHA256 해시만(열쇠 `CONTACT_IP_SALT`). 받은 내용은 화면에 다시 그리지 않는다. 새 npm 의존성 없음.
- 2026-12-05 (Phase 7) **문의 알림 메일은 아직 만들지 않는다.** 나중에 붙일 자리만 `.env.example` 에 주석으로 남긴다(`CONTACT_NOTIFY_EMAIL`, `CONTACT_MAIL_API_KEY`, 값은 비움). 붙일 때는 무료 플랜 메일 발송 서비스와 받는 주소(개인 메일 금지)를 사용자에게 먼저 묻는다.
- 2026-12-06 (frontend, 초안) 개인정보처리방침 `/privacy`·이용약관 `/terms` 초안 페이지를 만들었다. 맨 위 "초안 — 공개 전 운영자 확인 필요" 배지, 운영자가 정할 값(책임자 이름, 시행일, 서버·DB 업체, 접속 기록·문의 내용 보관 기간, 탈퇴 회원 글 처리)은 주황 점선 자리 표시로 남겼다. 실명·메일 주소는 넣지 않고 연락은 문의 양식으로 받는다. 검색 노출 막기(noindex)는 하지 않는다. 꼬리 맨 아래 줄에 작은 글씨 링크. 새 의존성 없음.
- 2026-12-05 (data, Phase 8 선수 사진) 위키데이터 대표 사진(P18) 한 장만 쓰던 것을, 커먼즈 선수 카테고리(P373) 파일까지 후보로 모아 **현재 소속 구단·한 사람·최근 사진**을 고르도록 바꾼다. 규칙·점수는 `lib/sources/photoPick.ts` 상수, 공개 문서 `docs/photo-rules.md`. 확신이 없으면 P18 을 유지한다(나빠지지 않게). 사람이 고정하는 파일 `content/photos/overrides.json`(zod 검사). 커먼즈 API 만 쓰고, 상세 정보(extmetadata)는 서버 부담이 커서 0.5초·1초 간격 모두 HTTP 429 를 받았기 때문에 가벼운 목록 → 점수 순 10장만 상세 조회 2단계로, 간격 2.5초. 주간 갱신(`update-weekly`)의 사진 단계를 이것으로 바꿨다. 새 npm 의존성 없음.
- 2026-12-06 (사용자 요청) 선수 사진 회색·남색 톤 필터를 없애고 원래 색으로 보인다(얼굴 중심 자르기는 유지). '색 보정' 표시도 함께 지움. 홈 '오늘 경기'를 '오늘의 프리미어리그 경기'로 바꾸고 경기마다 킥오프 시각(한국 시간)을 작게 표시, 경기 전에는 큰 글자로 'vs'.

## 2026-12-06 Phase 9 data (게시판·운영자 서버)

- 새 의존성 `@node-rs/argon2`: 회원 비밀번호를 argon2id(현재 권장 1순위 방식)로 해시하려고. MIT, 미리 빌드된 파일로 설치 스크립트가 없고 Next.js 서버 외부 패키지 목록에 기본으로 들어 있다. bcrypt 는 72바이트 넘는 비밀번호를 잘라 쓰는 문제가 있어 고르지 않았다.
- 로그인은 Auth.js 없이 **직접 만든다**(세션 표 + httpOnly 쿠키). 메일+비밀번호만 쓰는 지금은 Auth.js 의 이점(소셜 로그인 묶음)이 없고, Auth.js 는 메일+비밀번호(Credentials) 방식에서 DB 세션을 지원하지 않아 결국 세션을 따로 만들어야 하기 때문. 소셜 로그인은 개발자 등록 뒤 `UserAccount` 표에 붙인다(환경 변수 짝이 있을 때만 켜짐, `lib/community/social.ts`).
- 문의 `ContactMessage` 상태를 4단계(새 문의·확인 중·답장함·종결)로 넓히고 운영자 메모 칸을 더했다(운영자 문의 함 시안). 종결 때 답장 메일을 지우는 약속은 그대로.

## 2026-12-06 Phase 9 data 보충 (화면 담당 질문 3가지, 메인 기본값)

- 메인 기본값: 닉네임은 가입 때와 같은 규칙으로 **30일에 1번** 바꿀 수 있다(가입 뒤 첫 변경은 바로). 중복 금지, 바꾼 시각(`User.nicknameChangedAt`) 기록. 글쓰기 정지 중에는 못 바꾼다(정지를 닉네임 바꾸기로 피하지 못하게, data 판단).
- 메인 기본값: 탈퇴는 **비밀번호를 다시 확인**한 뒤 회원 행을 지운다 → 메일·비밀번호 해시·세션 즉시 삭제(개인정보처리방침 "탈퇴 시 바로 삭제"). 비밀번호 확인은 로그인과 같은 15분 5회 잠금을 쓴다(data 판단).
- 메인 기본값: 탈퇴 회원이 쓴 글·댓글·평점은 남기고 글쓴이만 비워 "탈퇴 회원"으로 보인다(SetNull 유지). 이를 위해 평점 `MatchRating.userId`·신고 `Report.reporterId` 도 Cascade → SetNull 로 바꿨다(평점·신고 기록이 사라지지 않게). 공감·근거 판정은 함께 지운다.
- 메인 기본값: 같은 메일로 다시 가입할 수 있다(행을 지우므로 자연히 됨).
- 운영자 공지 글을 `authorId` null 로 구분하던 것을 `Post.byAdmin` 칸으로 바꿨다. 탈퇴로 글쓴이가 빈 회원 글이 "운영자" 글로 보이는 것을 막기 위해.
- 메인 기본값: 엠블럼·선수 사진 "먼저 내리기"는 **DB 에 내림 표시**(`Club.crestTakenDownAt`·사유·처리 운영자, `Photo.takenDownAt`·사유·처리 운영자)로 한다. 배포 뒤 서버가 저장소 파일을 바꿀 수 없을 수 있기 때문. 수집 스크립트는 이 표시를 덮어쓰지 않고(내린 사진은 갱신·삭제 건너뜀), 되돌리기는 운영자만, 모두 처리 기록을 남긴다. 사진은 조회 함수가 null 을 돌려줘 화면 수정 없이 이니셜 아바타가 되고, 엠블럼은 컴포넌트가 `crestPath` 에 내린 목록을 넘기는 작은 화면 수정이 필요하다.
- 메인 기본값: 게시글 목록에 라벨(분석/의견) 걸러 보기와 "내가 쓴 글" 걸러 보기를 더했다(`listPosts` 의 `label`·`mine`).
- 2026-12-06 (사용자 결정) 게시판에서 이적설·루머 이야기를 막지 않는다: 이적설 자동 가림을 끔(lib/community/config.ts RUMOR_HOLD_ENABLED=false), 게시판 규칙·약관 문구에서 이적설 금지를 뺌, 신고 사유 '루머·확인 안 된 이적설'은 '거짓 정보'로 바꿈. 사이트가 직접 쓰는 이슈 모음은 계속 공식 발표·확인된 사실만 다룬다(CLAUDE.md 2장 그대로).
- 2026-12-06 (사용자 결정) 게시판 금지 규칙 정리: "인격 비하"와 "찌라시·근거 없는 소문 배포"는 금지(신고 사유 '찌라시·거짓 소문'), 이적설 이야기 자체는 허용.
- 2026-12-06 (사용자 결정) 경기 후 평점은 출전한 선수 모두 받는다(1분 이상, 전에는 10분 이상). 교체로 짧게 뛰고 결정적인 골을 넣은 선수도 평점을 줄 수 있게.
- 2026-12-06 (사용자 요청) 선수 비교: 선택 상자 대신 이름(한글·영문)·구단으로 찾는 검색 칸, 고르면 바로 비교. 최근 고른 선수·최근 비교 기록은 브라우저 localStorage 에만 저장(서버로 보내지 않음), '기록 지우기' 버튼.
- 2026-12-06 (사용자 요청) 상단·꼬리 메뉴에서 '선수 비교'를 '선수' 바로 옆으로. 이슈 모음은 10개씩 쪽 나누기(1 2 3, 이전·다음, 주소 ?page=). 이슈 건수 늘리기는 data 가 공식 출처를 한 건씩 확인해 등록.
- 2026-12-06 (사용자 요청) 게시판 화면을 채워 볼 예시 글: npm run board:sample (예시 회원 12명·글 22개·댓글 43개, 메일 sample-…@example.invalid). 실제 사건을 지어내지 않고 의견·질문만, 숫자는 근거 카드로. **실제 회원 글이 아니므로 공개 배포 전에 npm run board:sample -- remove 로 반드시 지운다.**
- 2026-12-09 (사용자 결정 "추천대로") 배포용 DB 는 Neon Postgres 대신 **Turso(무료 libSQL, SQLite 문법)** 로 한다. 이유: 스키마·마이그레이션 13개·CHECK 제약 67개·테스트를 그대로 쓰고 연결부만 바꾸면 돼 작업·위험이 작다(Postgres 는 전부 다시 써야 함). `lib/db/client.ts` 는 DATABASE_URL 이 libsql:// 이면 `@prisma/adapter-libsql`, 아니면 로컬 better-sqlite3. 새 의존성: `@prisma/adapter-libsql`·`@libsql/client`(Turso 연결). 마이그레이션은 `npm run db:migrate:remote`(prisma migrate deploy 가 libSQL 주소를 못 읽음), 최초 자료 복사는 `npm run db:copy-data`(회원·글·문의 같은 사용자 자료 표는 복사하지 않음). 데이터 갱신 워크플로 3종은 시크릿 DATABASE_URL·TURSO_AUTH_TOKEN 과 저장소 변수 DATA_PIPELINE_ENABLED=true 일 때만 돈다.
- 2026-12-09 (사용자 결정) GitHub 저장소는 **공개**(yj36226-star/touchline), 올린 브랜치는 main 만. 올리기 전 커밋 기록의 개인 메일을 GitHub 비공개 주소로 바꿨다(기록 다시 쓰기, 모든 커밋 번호 바뀜). 비밀키·개인 메일 검사 결과 없음.
