# Phase 1b data 보고서

브랜치: `phase-1b/data` (main 미병합). 작성: data 에이전트, 2026-12-05. 기준: main 35809ee.

## 시드 결과 (`npm run seed`)

| 항목 | 값 |
|---|---|
| 시드 선수 | 20명 (빅4 × 골키퍼 1 + 필드 출전시간 상위 4) |
| **포지션 분포** | **GK 4 · DEF 7 · MID 8 · FWD 1** |
| **사진** | **20 / 20명** (콜 파머 퍼블릭 도메인 사진 추가: "The White House") |
| 사진 라이선스 | CC BY-SA 4.0 ×14, CC BY 3.0 ×2, CC BY-SA 3.0 AT ×1, CC BY 2.0 ×1, CC0 1.0 ×1, Public domain ×1 |
| 대표팀 기준 국적 | 19명 (제레미 자케는 성인 대표 경력 없음 → null, 화면은 시민권 "프랑스" 로 대체) |
| 한국어 이름 보정 | 2건 적용 (밀로시 케르케즈, 가브리엘 마갈량이스) |
| 매칭 실패 | 0명 |
| 주발 | 20명 모두 null (아래 B6) |

새 기준으로 고른 20명은 Phase 1 의 20명과 같다(4개 구단 모두 출전시간 상위 5명 안에 골키퍼가 정확히 1명이었음). 그래서 포지션 분포도 그대로다. `MIN_FORWARDS_PER_CLUB` 를 1 로 바꾸면(현재 캐시 데이터로 계산) 공격수가 없는 3개 구단에서 네투 → 주앙 페드루(첼시), 케르케즈 → 이사크(리버풀), 달로 → 지르크제이(맨유)로 바뀐다. 아스널은 하베르츠가 있어 그대로.
외부 호출: 이번 시드는 모두 캐시 적중(새 호출 0회). 이번 작업에서 새로 한 호출은 커먼즈 API 2회(사진 3건 검토 상태 조사)뿐이다.
확인: `npm run lint` 통과, `npm run typecheck` 통과, `npm test` 12개 파일·144개 테스트 통과, `npm run seed` 성공.

## 된 것

### A. 사용자 결정 반영
1. **퍼블릭 도메인 사진 허용**: `lib/sources/commons.ts`(정규화 "Public domain"), zod(`photoInputSchema`), CHECK(`Photo_license_check`) 함께 수정. 촬영자(또는 출처 기관)·원본 링크·파일명 필수는 그대로. 콜 파머 사진 확보.
2. **대표팀 국적**: `Player.nationalTeam`(한국어 국가명)·`nationalTeamQid` 추가. 위키데이터 P54 성인 국가대표팀에서 추출(연령별·올림픽·B팀 제외, 여러 개면 가장 최근). 예: 데클런 라이스 = 아일랜드 → 잉글랜드 순서라 "잉글랜드". 시민권 `nationality` 는 그대로.
3. **한국어 이름 보정**: `content/names/ko.json` + zod 스키마(`lib/db/content.ts`), 위키데이터 라벨 뒤에 적용. `npm run content:check` 도 검사.
4. **시드 기준**: `scripts/config.ts` 의 `GOALKEEPERS_PER_CLUB = 1`, `OUTFIELD_PER_CLUB = 4`, `MIN_FORWARDS_PER_CLUB = 0`. 부족하면 로그 경고.

### B. QA 지적 수정 (`docs/qa-report.md` 번호)
1. **없는 날짜**: `parseStrictIsoDate` 가 파싱 후 왕복 비교로 `2026-02-30` 등을 거부. content 스키마·`parseIsoDate` 모두 적용.
2. **null·0·true 날짜**: `z.coerce.date()` 를 문자열·Date 만 받는 `strictDate` 로 교체. importContent 는 날짜가 null 이면 "date 날짜가 없거나 잘못됨: null" 오류를 남긴다.
3. **CHECK 강화** (마이그레이션 `20261205130000_phase1b_data`): QA 가 적은 ①~⑥ 모두 막음 + 테스트. 모든 CHECK 를 `coalesce((...), FALSE)` 로 감싸 NULL 통과 방지. SQLite·Postgres 공통 문법만 사용. 범위 밖: Player·CareerStint enum 컬럼 CHECK(다른 에이전트 작업 중인 테이블 재생성 회피).
4. **사진 3건**: 지우지 않음. 커먼즈 API 조사 결과는 아래 표.
5. **연속 호출**: FPL 실제 호출 사이 1.5초, 위키데이터 2초 간격(`createThrottle`). 캐시 적중은 기다리지 않음. 100명 첫 시드는 element-summary 만 약 2.5분.
6. **주발**: 채울 수 있는 허용 공개 데이터가 없어 null 유지. 근거: 위키데이터 P552(handedness) 값이 시드 20명 QID 질의 결과 0건, FPL bootstrap·element-summary 에 주발 필드 없음, reep people.csv 에 주발 열 없음. API-Football 은 키가 없어 확인 못 함.
7. `docs/phase1-data-report.md` 의 "main 미병합" 을 "main 병합됨(4762ec9)" 으로 고침.

### 사진 3건 라이선스 검토 상태 (커먼즈 API, 2026-12-05 조회)

조회: `prop=imageinfo|categories|templates|revisions` (파일 설명 위키텍스트·틀·분류). 판단은 하지 않고 사실만 적는다.

| 선수 | 파일 | 표기 라이선스 | 저작자·출처 | 라이선스 검토 기록 | 기타 사실 |
|---|---|---|---|---|---|
| 제레미 자케 | `Jacquet asse srfc 2425.png` | CC0 (`{{self|cc-zero}}`) | 업로더 Paté kroute 본인 저작(`{{own}}`), 2025-02-11 업로드 | **없음** (LicenseReview 류 틀·분류 없음) | 설명은 "jacquet asse srfc 2425" 뿐. 분류 "AS Saint-Étienne v Stade rennais FC, 8 February 2025", "Self-published work". 촬영일 2025-02-08 |
| 브라이언 음뵈모 | `Bryan Mbeumo 00-02-31.18.png` | CC BY 3.0 (`{{YouTube CC-BY}}`) | 저작자 AFC Bournemouth, 출처 유튜브 영상(yJCJ1ZfXv20), 2026-03-20 업로드(Akonnchiroll) | **없음** (`{{YouTubeReview}}` 없음, "reviewed licenses" 분류 없음) | 설명: "Manchester United 4–4 Bournemouth at Old Trafford (Premier League Matchweek 16, December 15, 2025)" → 리그 경기 영상 장면 |
| 밀로시 케르케즈 | `Milot Kerkez (cropped).png` | CC BY 3.0 (`{{youtube}}`) | 저작자 AFC Bournemouth, 출처 유튜브 영상(fU0ZiKm3vTk, 입단 인터뷰), 2025-11-23 업로드(FMSky) | 잘라낸 파일: **없음**. 원본 `Milot Kerkez.png`: **있음** — `{{YouTubeReview|date=2023-07-22|reviewer=Dudek1337}}`, 분류 "Files from external sources with reviewed licenses" | 잘라낸 파일은 원본에서 추출(`{{Extracted from}}`). 파일명 "Milot" 은 원본 파일명을 그대로 이어받은 것. 커먼즈 분류는 "Milos Kerkez" |

## 남은 것

- 사진 3건 최종 판단(사용자), 주발 수동 입력 여부, User-Agent 연락처 → `docs/phase1b-data-questions.md`.
- API-Football: 키 받은 뒤 현재 시즌 조회 가능 여부 확인 (사용자 결정대로 대기).
- Player·CareerStint enum 컬럼 CHECK: Postgres 전환(Phase 4) 때 마이그레이션을 새로 만들면서 함께 넣는 것을 제안.
- 배포 DB 전환: Phase 4 (사용자 결정).

## 메인에게 질문

`docs/phase1b-data-questions.md` (3개): ① 사진 3건 유지 여부 ② 주발 수동 입력 여부 ③ User-Agent 연락처.

## 다른 에이전트에게 알릴 변경 (추가만, 기존 필드 변경·삭제 없음)

- `Player.nationalTeam` (화면 국적 표기 1순위, null 이면 `nationality`), `Player.nationalTeamQid`.
- `Photo.license` 에 `"Public domain"` 값이 올 수 있다. `licenseUrl` 은 null 일 수 있다(캡션은 촬영자·라이선스·원본 링크).
- `Player.nameKo` 는 보정 파일이 이긴다(`content/names/ko.json`).
- `lib/db/validation.ts` 에 `strictDate`·`parseStrictIsoDate` 추가. 날짜에 null·숫자를 넘기면 이제 검증 오류.
