# Phase 4d data 보고: 구단 엠블럼 수집

작성: data 에이전트, 2026-12-05. 브랜치 `phase-4d/data` (main e36c249 기준).

## 결과: 20개 중 20개 확보

| 출처 | 구단 수 | 구단 |
|---|---|---|
| ① 위키데이터 P154 → 커먼즈 | 0 | - |
| ② 프리미어리그 공개 배지 이미지 (SVG) | 20 | ARS, CHE, LIV, MUN (빅4), AVL, BHA, BOU, BRE, COV, CRY, EVE, FUL, HUL, IPS, LEE, MCI, NEW, NFO, SUN, TOT |
| 못 받음 | 0 | - |

- 커먼즈를 못 쓴 이유: 19개 구단은 위키데이터에 P154(로고 이미지)가 없다(PL 구단 엠블럼은 대부분 커먼즈가 아니라 영어 위키백과의 비자유 파일이라 위키데이터에 연결되지 않음). 리버풀만 P154 가 있는데 `Logo Liverpool FC (2024).png`(퍼블릭 도메인, 상표 제한)는 520×199 가로형 글자 로고라 엠블럼 모양 검사에서 뺐다. → 질문 1.
- 20개 모두 SVG 안전 검사(스크립트·이벤트 속성·외부 참조 없음)를 통과해 PNG 대체는 쓰지 않았다. 파일 크기 3~190KB.
- 확인: 두 번째 실행에서 20개 모두 304(바뀌지 않음) → 다시 받지 않음. SourceLog 에 `premierleague` 200 ×20, 304 ×20.
- 실제 DB(워크트리 사본)에서 `crests:takedown -- ARS` → 파일·DB 행 삭제, 기록 원복 + `crests:apply` → 20개 복구까지 확인.

## 만든 것

| 위치 | 내용 |
|---|---|
| `public/crests/*.svg` | 20개 구단 엠블럼 (커밋). 화면은 이 파일만 쓴다 |
| `content/crests/crests.json` | 구단별 출처 이름·원본 주소·라이선스·저작자·제한·etag/sha1·SHA-256·확인일·받은 날·`enabled`(내리기 플래그)·내린 사유 |
| `prisma` `ClubCrest` (+ 마이그레이션 `20261205200000_phase4d_crests`) | 기록의 DB 사본. 행이 있으면 엠블럼, 없으면 색상 칩. CHECK: 원본 주소 http(s), 경로 `/crests/` 아래, 출처 종류 제한, 구단당 1개 |
| `lib/sources/crests.ts` | 배지 주소, 형식 판별(내용 기준), SVG 안전 검사, 엠블럼 모양 검사, 빅4 먼저 정렬 |
| `lib/sources/http.ts` `fetchBinary` | 이미지 받기: 타임아웃·재시도·User-Agent·호출 기록, etag/Last-Modified 조건부 요청, 크기 제한 |
| `lib/sources/wikidata.ts` `clubLogos` | P154 질의 (폐기 순위 제외, 선호 순위 우선) |
| `lib/sources/commons.ts` `crestInfo` | 원본 주소·sha1·크기·MIME·라이선스·Restrictions. 사진과 같은 허용 라이선스, 저작자는 있으면 기록 |
| `scripts/lib/crests.ts`, `scripts/crests.ts` | `npm run crests:sync [-- --force]`, `crests:apply`, `crests:takedown -- 약칭 "사유"` |
| `scripts/update-weekly.ts` | 주 1회 확인에 연결 (CI 에서는 바뀜만 경고) |
| `scripts/seed.ts` | 네트워크 없이 기록 → DB 적용 (`clubCrests` 집계 추가) |
| `scripts/check-content.ts` | 기록 파일 형식 검사 추가 |

## frontend 에게 넘길 것 (메인 경유)

- 구단 엠블럼: `prisma.club` 의 `crest` 관계(`ClubCrest`). `crest` 가 있으면 `<img src={crest.imagePath}>`(로컬 `/crests/ARS.svg`), 없으면 지금 색상 칩. 외부 주소(`imageUrl`)를 `src` 로 쓰지 말 것 — 출처 표기용이다.
- 출처 표기: `sourceName`·`imageUrl`·`checkedAt`(커먼즈면 `license`·`sourcePageUrl`·`author` 도). 지금은 20개 모두 `프리미어리그 공개 구단 배지 이미지 (FPL)`, 라이선스 없음(상표). 푸터의 "데이터 출처 전체 표기"에 한 줄 추가 권장.
- SVG 는 `<img>` 로만 넣는다(인라인 삽입·`<object>` 금지).

## 확인

- `npm run lint` 통과, `npm run typecheck` 통과, `npm test` 41개 파일 648개 통과(실제 API 호출 없음, 픽스처·가짜 HTTP), `npm run content:check` 통과.
- 새 테스트: `lib/sources/crests.test.ts`(29), `scripts/lib/crests.test.ts`(흐름: 우선순위·304·재다운로드·내린 구단·실패 시 유지·sha1 불일치·dryRun·위키데이터 실패·DB 적용·내리기), `scripts/lib/crests-repo.test.ts`(커밋된 기록 ↔ 파일 일치·SVG 안전), `lib/db/checks.test.ts` ClubCrest CHECK.

## 남은 것

- `.env.local` 의 `HTTP_USER_AGENT` 연락처가 아직 `SET_ME` (기존 경고, 위키데이터·커먼즈 정책상 실제 연락처 필요). 작업 중 위키데이터가 연속 질의에 429 를 한 번 돌려줬다(수동 확인 질의 때, 수집 스크립트는 정상).
- 배포 시 `/crests/*.svg` 응답에 보안 헤더(예: `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'`) 권장 — 질문 3.
