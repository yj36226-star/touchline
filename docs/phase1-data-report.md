# Phase 1 data 보고서

브랜치: `phase-1/data` → main 병합됨(4762ec9). 작성: data 에이전트, 2026-12-05. 후속 작업은 `docs/phase1b-data-report.md`.

## 시드 결과 (`npm run seed`, 빈 DB 에서 한 번에 성공)

| 항목 | 값 |
|---|---|
| 시즌 | 2026/27 |
| 시드 선수 | **20명** (빅4 × 출전시간 상위 5명) |
| 위키데이터 매칭 | 20명 (reep 연결 19 + 대체 규칙 1: 제레미 자케) |
| **매칭 실패** | **0명** (`docs/unmatched.md`) |
| API-Football 선수 ID 연결 | 20명 (reep 기준. 키가 없어 API 로는 미검증) |
| **사진 확보** | **19 / 20명** (콜 파머: "Public domain" 표기라 규칙상 거부 → 이니셜 아바타) |
| 소속 이력(CareerStint) | 86건 (국가대표 제외, 임대 구분, 날짜 정밀도 포함) |
| 경기(Match) | 380경기 (시즌 전체 일정·결과) |
| 선수 경기별 기록(FPL) | 260행 |
| 리그 전체 시즌 합계(FplSeasonStat) | 677명 (백분위 비교군용) |
| 구단 | 67개 (FPL 20 + 커리어 이력 해외 구단 47) |

검증: 시드 선수 20명 전원의 FPL 시즌 합계(출전시간·골·xG)와 경기별 기록 합이 일치. 캐시가 유효하면 재실행 시 외부 호출 0회 (SourceLog 확인).
확인 명령 결과: `npm run lint` 통과, `npm run typecheck` 통과, `npm test` 12개 파일·125개 테스트 통과, `npm run seed` 성공.

## 된 것

1. **DB 스키마** (마이그레이션 3개, `docs/decisions.md` 기록)
   - `FplSeasonStat`: bootstrap-static(추가 호출 없음)의 리그 전체 선수 시즌 합계. `(season, position, minutes)` 인덱스 → analysis 의 "같은 포지션 + 최소 출전시간" 백분위용.
   - `Player.fplCode`·`positionDetail`, `Club.apiFootballTeamId`, `Match.apiFootballFixtureId`, `CareerStint` 날짜 정밀도·출처, `Photo.licenseUrl`·`fileName`.
   - 출처 강제 두 겹: CHECK 제약(Transfer·Valuation·Issue·Photo) + zod(`lib/db/validation.ts`, `lib/db/writes.ts`). Valuation: press → 출처 URL·이름·금액, estimate → 계산 버전·범위(하한 ≤ 상한). 테스트 중 **SQLite CHECK 가 NULL 을 통과시키는 버그를 찾아 수정**함.
2. **소스 클라이언트** (`lib/sources/`): 공통 `http.ts`(파일 캐시·타임아웃·재시도·Retry-After·User-Agent·SourceLog 기록), `fpl.ts`(bootstrap·element-summary·fixtures·event live), `wikidata.ts`(상세·P54 이력·생년월일 후보, QID 형식 검사로 SPARQL 주입 차단), `commons.ts`(CC0·CC BY·CC BY-SA 만 통과, 촬영자 없으면 거부), `apiFootball.ts`(하루 100회 중 90회 상한, UTC 기준, 우선순위 큐, 200+errors 처리, 429 는 재시도 대신 예산 초과로 처리), `reep.ts`(공개 CSV), `matching.ts`, `clubs.ts`(20개 구단 한국어 이름·색상 칩·위키데이터 QID).
3. **선수 ID 매칭**: FPL code = reep `key_opta_numeric` → 위키데이터·API-Football. 실패 시 위키데이터 생년월일 + 이름 + 구단. 실패·대체 매칭·사진 없음 목록을 `docs/unmatched.md` 로 출력.
4. **시드** (`scripts/seed.ts`, 기준 상수 `scripts/config.ts`): 대상 구단·구단별 인원 상수화 → 20개 구단으로 넓히면 약 100명.
5. **content/**: zod 스키마(`lib/db/content.ts`, 모르는 필드 거부), EXAMPLE 파일 3개(`example: true`, DB 로 가져오지 않음), 가져오기(`scripts/lib/importContent.ts`), 형식 검사 `npm run content:check`(CI 에 추가).
6. **갱신 스크립트 + cron**: `update:daily`(bootstrap·일정·시즌 합계·새 대상 시드), `update:after-match`(새로 끝난 경기만 대상 선수 element-summary 재조회, 갱신 slug 출력), `update:weekly`(위키데이터·커먼즈 재확인, 매칭 재실행). 워크플로 3개는 `DATA_PIPELINE_ENABLED` 변수로 꺼 둠(권한 `contents: read`, 시크릿은 env 로만 전달, HTTP 캐시 보존).
7. **테스트**: 실제 응답을 줄인 픽스처(FPL·위키데이터·커먼즈·reep) + API-Football 은 문서 형식 기준 손으로 만든 픽스처. 실제 API 호출 없음.
8. 실행 로그: `logs/<스크립트>-<시각>.json` (git 제외), 경고·실패 포함.

## 남은 것

- **API-Football 실제 동작**: 키가 없어 모듈·예산·큐·파싱은 픽스처 테스트만 됨. 키를 넣고 `npm run seed` 를 다시 돌리면 빅4 경기 목록(4회) + 끝난 경기별 선수 기록을 예산 안에서 채운다.
- **User-Agent 연락처**: 아직 `SET_ME` (실행 때마다 경고 로그).
- **배포 DB**: Prisma 어댑터가 better-sqlite3 고정. Postgres 전환 후 cron 워크플로를 켠다.
- **ISR 재생성 연결**: `update:after-match` 가 갱신된 선수 slug 를 출력·로그로 남기지만 페이지 재생성 호출은 frontend 단계.
- 수동 입력(이적료·언론 보도 시장가치·이슈) 실제 데이터 0건: 사용자가 출처와 함께 직접 등록해야 함.
- 위키데이터 데이터 품질: 국적이 시민권 기준(영국·네덜란드 왕국), 일부 한국어 이름 어순이 언론 표기와 다름.

## 메인에게 질문

`docs/phase1-data-questions.md` 참고 (7개). 요약:
1. User-Agent 연락처 값 (사용자 결정, 위키데이터 429 경험)
2. API-Football 무료 플랜이 현재 시즌을 막을 경우 대안
3. "Public domain" 표기 사진 허용 여부
4. 국적을 대표팀 기준으로 따로 둘지
5. 한국어 이름 수동 보정 파일을 둘지
6. 시드 선정을 포지션 균형으로 바꿀지 (지금 GK 4 · DEF 7 · MID 8 · FWD 1)
7. 배포 DB(Postgres) 전환 시점

## 다른 에이전트가 쓸 인터페이스

- 리그 전체 비교군: `prisma.fplSeasonStat.findMany({ where: { season, position, minutes: { gte: 기준 } } })` (출전시간 기준은 analysis 의 `config.ts`).
- 선수 경기별 기록: `PlayerMatchStat` (source `fpl`: 출전시간·골·도움·xG·xA·카드, `extra` JSON 에 선발·선방·태클·회복·CBI·수비 기여·보너스).
- 소속 이력 날짜 표시: `startPrecision`/`endPrecision` 9 = 연, 10 = 월, 11 = 일. 연 정밀도면 "2019년" 처럼만 표시할 것.
- 사진: `Photo` 가 없으면 이니셜 아바타. 있으면 `author`·`license`(+`licenseUrl`)·`sourcePageUrl` 캡션 필수.
- 저장 함수: 이적·시장가치·이슈·사진은 반드시 `lib/db/writes.ts` 를 거친다.
