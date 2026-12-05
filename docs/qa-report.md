# QA 보고서

작성: qa 에이전트. 기준 커밋: `main` 4762ec9 (Phase 1 data 병합).

## QA-PHASE1 (data): 검증 항목 1~3 + data 문서 대조

검증일: 2026-12-05. 범위: CLAUDE.md 13-4 검증 항목 1(데이터 정확성), 2(출처 규칙), 3(사진 규칙), `docs/unmatched.md`, `docs/phase1-data-report.md`.

### 요약

| 심각도 | 건수 |
|---|---|
| 높음 | 0 |
| 중간 | 2 |
| 낮음 | 4 |
| 정보 | 3 |

FPL 수치는 불일치 0건이다. 출처 강제는 정상 경로(zod → DB)에서 모두 작동한다. 다만 **날짜 검증에 구멍이 두 개** 있다. 사진 19건은 허용 라이선스만 쓰고, 링크도 모두 살아 있다.

### 발견 사항

| # | 심각도 | 위치 | 설명 | 재현 방법 | 담당 에이전트 |
|---|---|---|---|---|---|
| 1 | 중간 | `lib/db/content.ts` `isoDate`, `scripts/lib/select.ts:42` `parseIsoDate` | content 파일에 없는 날짜(예: `2026-02-30`)를 넣으면 형식 정규식과 `parseIsoDate` 를 모두 통과한다. 그 뒤 JS Date 가 날짜를 넘겨 **`2026-03-02` 로 오류 없이 저장**된다. `npm run content:check` 도 통과한다. 이적 날짜·이슈 날짜가 조용히 틀어진다. | dev.db 임시 사본에 `content/transfers/*.json` 항목 `"date": "2026-02-30"` 을 넣고 `importContent` 실행 → Transfer.date = `2026-03-02T00:00:00Z`. 권장: 파싱한 Date 를 다시 YYYY-MM-DD 로 바꿔 입력값과 같은지 비교 | data |
| 2 | 중간 | `lib/db/validation.ts:18` (`z.coerce.date()`), `scripts/lib/importContent.ts:55,72,84` (`parseIsoDate(...)!`) | `z.coerce.date()` 가 `null`·`0`·`true` 를 **1970-01-01 로 바꿔 통과**시킨다. 그래서 `createTransfer`·`createValuation`·`createIssue` 에 날짜 `null` 을 넘기면 저장된다. DB 의 NOT NULL 도 값이 있으므로 막지 못한다. "날짜 없으면 저장 불가" 두 겹이 모두 뚫린다. importContent 는 `parseIsoDate` 결과가 null 일 때 `!` 로 그대로 넘긴다. 예: `2025-13-45`. 지금은 그 앞의 Prisma `findFirst` 가 "Argument `date` must not be null" 로 우연히 막고 있다. 오류 메시지도 원인을 알려 주지 않는다. | `transferInputSchema.safeParse({...정상값, date: null})` → success, date = `1970-01-01T00:00:00.000Z`. press Valuation `asOf: null` 도 같다. 권장: `z.coerce.date()` 앞에 null·숫자·불리언을 거부하는 검사를 둔다(문자열·Date 만 허용). importContent 는 null 이면 명확한 오류를 남긴다 | data |
| 3 | 낮음 | 마이그레이션 CHECK (`Transfer_source_check`, `Issue_source_check`, `Valuation_type_check`, `Photo_license_check`) | 둘째 방어선인 CHECK 가 zod 보다 느슨하다. zod 를 거치지 않고 직접 SQL 이나 Prisma 로 넣으면 다음이 저장된다. ① `sourceUrl` = `https://`(호스트 없음), `https:// x y` ② `sourceName` 이 탭·개행뿐(SQLite `trim` 은 공백만 지움) ③ estimate 범위가 음수(`-5 ~ -1`) ④ Photo `license` = `CC BY whatever` ⑤ Photo `fileName` 빈 값 ⑥ enum 컬럼(`Transfer.type`, `Issue.status`)에 임의 문자열(예: `XX`, `rumor`). 이렇게 되면 Prisma 가 읽을 때 오류가 날 수 있다. 정상 경로(`lib/db/writes.ts`)에서는 모두 막힌다. | dev.db 임시 사본에 sqlite3 로 INSERT: 예 `INSERT INTO Transfer (playerId,date,type,sourceUrl,sourceName) VALUES (1,'2025-07-01','PERMANENT','https://','공식');` → 저장됨 | data |
| 4 | 낮음 | Photo: `jeremy-jacquet`, `milos-kerkez`, `bryan-mbeumo` | 라이선스 표기는 규칙에 맞는다. 다만 사람이 확인하기를 권장한다. ① 자케 `Jacquet asse srfc 2425.png`: CC0 자가 선언이고 설명이 파일명뿐이다. 경기 장면 PNG 라서 중계 화면 캡처일 가능성이 있다. CLAUDE.md 3장 "라이선스 미확인 사진 금지"에 걸리는지 확인해야 한다. ② 케르케즈 파일명이 "**Milot** Kerkez" 다. 커먼즈 설명은 "AFC Bournemouth 입단 첫 인터뷰"라서 동일인으로 보인다. 파일명 오타일 가능성이 높다. ③ 케르케즈·음뵈모는 AFC Bournemouth 영상 캡처(CC BY 3.0)다. 커먼즈 라이선스 검토(LicenseReview)를 통과했는지 원본 페이지에서 확인 권장 | 커먼즈 API `prop=imageinfo&iiextmetadatafilter=ImageDescription|Artist|LicenseShortName` 로 3개 파일 조회(2026-12-05 실시간 확인) | data (최종 판단: 사용자) |
| 5 | 낮음 | `lib/sources/fpl.ts` + `scripts/lib/steps.ts` (element-summary 수집) | element-summary 20건을 **간격 없이 연속 호출**했다(캐시 기록 05:28:04.41 ~ 05:28:06.12, 약 1.7초). 100명으로 넓히면 100건이 연속으로 나간다. CLAUDE.md 4장은 "공식 개방 API가 아니므로 요청 최소화"를 요구한다. 캐시가 유효할 때 재실행하면 외부 호출 0회인 것은 확인했다(SourceLog 27건, 05:29:36 이후 없음). | `.cache/http/fpl/*.json` 의 `fetchedAt` 비교 | data |
| 6 | 낮음 | `Player.foot` | 시드 20명 전원이 주발 `null` 이다. data 보고서에 언급이 없다. 8장 프로필 헤더 항목이므로 frontend 는 "정보 없음"을 표시해야 한다. | `sqlite3 prisma/dev.db "select count(*) from Player where foot is null"` → 20 | data (표시: frontend) |
| 7 | 정보 | `docs/phase1-data-report.md` 2행 | "브랜치: `phase-1/data` (main 미병합)" 이라고 적혀 있다. 지금은 main 에 병합됐다(4762ec9). | 파일 확인 | data |
| 8 | 정보 | `Player.nameKo`, `Player.nationality` | 한국어 이름이 언론 표기와 다르다. `gabriel-magalhaes` = "가브리에우 두스 산투스 마갈량이스"(본명 전체), `milos-kerkez` = "케르케즈 밀로시"(헝가리 어순). 국적은 "영국"·"네덜란드 왕국"이다. data 질문 4·5번과 같은 사안이라 결정 대기 중이다. | `select slug,nameKo,nationality from Player` | 메인(사용자 결정) |
| 9 | 정보 | Photo 19건 | 커먼즈 기준으로 CC0 1건을 뺀 18건이 저작자 표기 의무(`AttributionRequired=true`) 대상이다. 화면 캡션에 촬영자·라이선스·원본 링크를 반드시 넣어야 한다. 콜 파머 사진(White House, Public domain)은 규칙대로 제외됐다. 허용 여부는 data 질문 3번으로 결정 대기 중이다. | 커먼즈 API 실시간 조회 | frontend (Phase 2 참고) |

### 통과 항목 (근거)

**1. 데이터 정확성.** 원본은 data 가 남긴 `.cache/http/fpl` 캐시를 썼다(bootstrap·fixtures·element-summary 20건). FPL 추가 호출은 0회다.
- 무작위 10명(시드 20261205): gabriel-magalhaes, florian-wirtz, diogo-dalot, harry-maguire, jeremy-jacquet, levi-colwill, emiliano-martinez, martin-odegaard, david-raya, pedro-neto.
  - 대조 항목: fplCode·포지션·구단·생년월일, 경기별 기록(출전시간·골·도움·xG·xA·카드·`extra` 9개 필드), 경기별 합 = bootstrap 시즌 합계.
  - 결과: **불일치 0**.
- 나머지 10명도 같은 방법으로 대조했다. 불일치 0.
- Match 380경기: fixtures 원본과 홈·원정·라운드·스코어·종료 여부·킥오프 시각 전부 일치.
- FplSeasonStat: 표본이 아니라 **677명 전원**을 bootstrap 과 대조했다. 22개 필드, 불일치 0. 누락 0. 시즌 라벨 `2026/27` 도 맞다(1라운드 2026-08-21).
- 시드 선정: 4개 구단 모두 출전시간 상위 5명과 정확히 일치. 포지션 분포 GK 4 · DEF 7 · MID 8 · FWD 1 (보고서와 일치).

**2. 출처 규칙.** 실제 Transfer·Valuation·Issue 데이터는 0건이라 링크 생존 확인은 해당 없음. 시험은 dev.db **임시 사본**에서만 했다(dev.db 는 수정하지 않음, 시험 후에도 Transfer 0건 확인).
- CHECK 가 막는 것: 출처 URL null·빈 값, 출처 이름 빈 값, 이적료가 있는데 통화 없음, press 의 URL·이름·금액 누락, estimate 의 계산 버전 누락·하한>상한, 정의되지 않은 Valuation type, 기준일 null, 업데이트로 출처를 지우는 경우, Photo 의 Public domain·CC BY-NC·촬영자 공백·커먼즈 외 원본 페이지.
- zod 가 막는 것: URL 누락·`https://`·`javascript:`, 탭뿐인 이름, 음수 범위, 500자 넘는 요약, 허용 외 사진 라이선스.
- content 스키마가 막는 것: URL 누락, 날짜 누락, 모르는 필드.
- 위 2·3번 발견 사항은 예외다.
- EXAMPLE 파일 3개는 `example: true` 이고 "실제 사실이 아니다"라고 적혀 있다. DB 로 가져오지 않는다. `npm run content:check` 는 통과한다.

**3. 사진 규칙.** Photo 19건 전부 촬영자·라이선스·licenseUrl·파일명·원본 페이지 URL 이 있다.
- 라이선스 종류: CC BY-SA 4.0 ×14, CC BY-SA 3.0 AT ×1, CC BY 3.0 ×2, CC BY 2.0 ×1, CC0 1.0 ×1. 허용 범위 밖 라이선스는 0건이다.
- 커먼즈 API 묶음 요청 1회로 실시간 확인했다.
  - 19개 파일 모두 존재한다.
  - 라이선스·촬영자가 DB 와 같다.
  - 원본 페이지 URL 이 같다.
  - imageUrl 은 API thumburl 에서 utm 쿼리만 뺀 값과 같다.
- 이미지 HEAD 표본 2건(thumb.wikimedia.org, upload.wikimedia.org)을 간격을 두고 확인했다. 둘 다 200 이다.

**data 문서 대조.**
- `docs/unmatched.md`: 매칭 실패 0, 대체 매칭 1명(자케 Q124283398), API-Football ID 누락 0, 사진 없음 1명(파머). 모두 DB·캐시와 일치한다.
  - 자케는 reep 행에 `key_opta_numeric` 이 비어 있어 대체 규칙을 탔다. 생년월일 2005-07-13 은 FPL·reep·위키데이터가 모두 같다. API-Football ID 367636 도 reep 와 같다.
  - 나머지 19명의 fplCode·API-Football ID 는 reep 와 모두 일치한다.
- `docs/phase1-data-report.md`: 숫자 주장은 모두 일치한다(선수 20, 사진 19, CareerStint 86, Match 380, PlayerMatchStat 260, FplSeasonStat 677, 구단 67 = FPL 20 + 기타 47).
  - 국가대표 이력 제외도 확인했다.
  - "재실행 시 외부 호출 0회"는 SourceLog 로 확인했다.
  - `npm test` 12개 파일·125개 통과, `npm run lint` 통과, `tsc --noEmit` 통과를 재현했다.
  - 예외: 7번 문구.
- 로컬 파일 `.env.local`·`.cache/`·`prisma/*.db`·`logs/`·`lib/db/generated/` 는 git 제외 확인.

### 검증하지 않은 것

- API-Football 실제 응답: 키가 없어 data 도 픽스처로만 시험했다. 대조할 원본이 없다.
- 위키데이터 소속 이력 86건의 사실 여부: 위키데이터 원본과 DB 가 같은지만 표본으로 봤다(자케). 실제 이력이 맞는지는 범위 밖이다.
- 사진 18건의 이미지 URL 생존: HEAD 는 2건만 직접 확인했다. 나머지는 API 상 파일이 존재하고 URL 이 같은 것으로 대신 확인했다.
