# 추정가치 개발 메모 (비공개)

> 공개용 설명은 `docs/valuation.md` (화면 `/value/method` 가 그대로 보여 준다). 이 파일은 개발자용이라 화면에 나오지 않는다.
> 공개 문서에는 파일 경로·코드 이름·시드 계산 표를 넣지 않는다. 공식을 바꾸면 두 파일을 함께 고친다.

## 1. 상태 플래그

- `VALUATION_STATUS = "draft"` (`lib/analysis/config.ts`) → 결과 `status: "draft"`, `statusLabel: "시안"`, `calcVersion: "v0.1-draft"`.
- 사용자 승인되면 `"approved"` 로 바꾸고 `docs/valuation.md` 맨 위 안내문·버전 기록도 고친다. 테스트 `config.test.ts` "추정가치는 사용자 승인 전까지 시안" 도 함께 바꾼다.
- `VALUATION_VERSION = "v0.1"`. 공식이 바뀌면 올린다 (DB `Valuation.calcVersion` 으로 이력이 구분된다).

## 2. 코드 위치

| 내용 | 파일 |
|---|---|
| 계산 | `lib/analysis/valuation.ts` (`estimateValue`) |
| 지난 시즌 점수·비중 | `lib/analysis/pastSeason.ts` (`scorePastSeason`, `pastSeasonWeight`, `previousSeason`) |
| 상수 | `lib/analysis/config.ts` — `VALUATION_*`, `VALUATION_PAST`, `FX_TO_EUR`, `ratingMinMinutes` |
| 테스트 | `valuation.test.ts`, `pastSeason.test.ts`, `backup.test.ts` |
| DB 저장 변환 | `lib/analysis/adapters.ts` `estimateToValuationInput` (`type "estimate"`, `calcVersion`) |
| 공개 페이지 | `app/value/method/page.tsx` ← `lib/db/queries/valuation-doc.ts` ← `docs/valuation.md` |

공개 문서 ↔ 상수 대응:

| 공개 문서 | 상수 |
|---|---|
| 2-1 포지션 기본값 | `VALUATION_POSITION_BASE_EUR_M` |
| 2-2 지난 시즌 비중 (0.5, 최대 80%, 900분, 지표 2개) | `VALUATION_PAST = { minuteWeight, maxWeight, minMinutes, minMetrics }` |
| 2-3 성과 계수 | `VALUATION_PERF` |
| 2-4 출전 계수 | `VALUATION_TIME` |
| 2-5 나이 | `VALUATION_AGE_TABLE` |
| 2-6 계약 | `VALUATION_CONTRACT_TABLE` |
| 2-7 이적료 | `VALUATION_FEE_ANCHOR`, `FX_TO_EUR`, `FX_AS_OF` |
| 2-8 범위 폭 | `VALUATION_SPREAD` (`lowSample`, `lowSampleWithPast`, `noPastSeason` …) |
| 4장 평가 기준 | `ratingMinMinutes()` = max(`RATING_MIN_MINUTES_FLOOR` 180, 표본 기준 × `RATING_MIN_RATIO` 0.5) |

## 3. 결과 모양 (v0.1 추가분)

- `factors[]` 키 순서: `base`, `performance`, `past_season`, `playing_time`, `age`, `contract`, `fee_anchor`. `past_season` 은 곱셈 계수가 아니라 비중(0–1)이다. 화면은 `display`("56%")만 쓴다.
- `blend: { currentScore, past, pastWeight, score }`
  - `currentScore: null` = 이번 시즌 평가 보류(출전 극소)라 지난 시즌만 썼다.
  - `past.used === false` 면 `past.reason` 에 사유 (예: "지난 시즌(2025/26) 프리미어리그 기록 없음").
- `evidence[]` 추가 키: `current_key_metric_percentile_mean`, `past_key_metric_percentile_mean`, `past_minutes`, `past_<지표 키>` (지난 시즌 지표별 값·백분위).
- `missingInputs[]` 에 `"지난 시즌 기록"` 이 들어갈 수 있다.
- 평가 보류(`PlayerPercentiles.ratingWithheld`)인데 지난 시즌도 없으면 `available: false`.
- 이번 시즌 0분(`!(minutes > 0)`, NaN·음수 포함)이면 `pastSeasons` 가 있어도 `available: false` (사용자 결정 2026-12-05 A1). 사유 상수:
  - `NO_MINUTES_REASON` = "이번 시즌 출전 기록이 없어 추정하지 않는다."
  - `NO_MINUTES_WITH_PAST_REASON` = 위 문장 + "지난 시즌 기록만으로는 추정하지 않는다." (`pastSeasons` 에 출전 > 0 시즌이 있을 때)
- 1분 이상 ~ 평가 기준 미만 + 지난 시즌 900분 이상 → 지난 시즌만으로 추정(`blend.currentScore: null`, `pastWeight: 1`). 경계 테스트: `valuation.test.ts` "이번 시즌 출전 0분 경계".

## 4. 입력 연결 (data 테이블 병합 후 메인이 지시)

`analyzePlayer({ ..., pastSeasons, pastLeague })`:

- `pastSeasons: PastSeasonLine[]` ← data `PlayerSeasonHistory` 행 (선수별, `source = "fpl"`). 필드 이름이 같다 (`minutes`, `starts`, `goals`, `assists`, `xg`, `xa`, `xgi`, `cleanSheets`, `goalsConceded`, `saves`, `yellowCards`, `redCards`, `tackles`, `recoveries`, `clearancesBlocksInterceptions`, `defensiveContribution`). FPL 이 그 시즌에 집계하지 않은 지표는 null 그대로 넘긴다 (0 으로 바꾸지 말 것).
- `pastLeague?: SeasonStatLine[]` ← 지난 시즌 리그 전체 합계. 지금 data 는 대상 선수(빅4)의 `history_past` 만 저장하므로 리그 전체가 아니다. **빅4 선수만으로 비교군을 만들면 비교 기준이 높아져 점수가 낮게 나온다.** 리그 전체(약 600명)가 없으면 넘기지 말 것 → 이번 시즌 비교군에 대입한다.
- `league` 는 이미 넘기는 이번 시즌 리그 전체를 그대로 쓴다 (`analyzePlayer` 가 자동으로 넘김).
- 시즌 문자열은 `"2025/26"` 형식이어야 `previousSeason()` 이 찾는다.

## 5. 현재 시드 20명 계산 결과 (v0.1, 추정치·시안)

기준: 2026/27 시즌 13라운드, 2026-12-05 FPL 스냅숏 (`prisma/dev.db`). 이 브랜치 DB 에는 지난 시즌 기록이 없어 **20명 모두 지난 시즌 비중 0%**, 계약기간·이적료도 없어 폭이 ±35% (v0 ±30% + 지난 시즌 없음 5%). 가운데 값은 v0 와 같다.

| 선수 | 포지션 | 나이 | 출전 | 성과 점수 | 성과 | 지난 시즌 | 출전 | 나이 | 폭 | 추정 범위 (시안) |
|---|---|---|---|---|---|---|---|---|---|---|
| gabriel-magalhaes | DEF | 28 | 1,170분 | 76 | ×1.59 | 0% | ×1.00 | ×1.00 | ±35% | €31M – €64.5M |
| david-raya | GK | 31 | 1,149분 | 90 | ×1.94 | 0% | ×1.00 | ×0.60 | ±35% | €11.5M – €23.5M |
| martin-odegaard | MID | 27 | 1,060분 | 65 | ×1.35 | 0% | ×1.00 | ×1.00 | ±35% | €35M – €73M |
| declan-rice | MID | 27 | 941분 | 56 | ×1.15 | 0% | ×1.00 | ×1.00 | ±35% | €30M – €62M |
| kai-havertz | FWD | 27 | 916분 | 50 | ×1.04 | 0% | ×0.99 | ×1.00 | ±35% | €30M – €62.5M |
| morgan-rogers | MID | 24 | 1,150분 | 66 | ×1.35 | 0% | ×1.00 | ×1.10 | ±35% | €38.5M – €80.5M |
| cole-palmer | MID | 24 | 1,148분 | 51 | ×1.05 | 0% | ×1.00 | ×1.10 | ±35% | €30M – €62M |
| levi-colwill | DEF | 23 | 960분 | 39 | ×0.83 | 0% | ×1.00 | ×1.25 | ±35% | €20M – €42M |
| pedro-neto | MID | 26 | 944분 | 63 | ×1.30 | 0% | ×1.00 | ×1.10 | ±35% | €37M – €77M |
| emiliano-martinez | GK | 34 | 794분 | 38 | ×0.81 | 0% | ×0.92 | ×0.40 | ±35% | €3M – €6M |
| alisson-becker | GK | 34 | 1,170분 | 70 | ×1.44 | 0% | ×1.00 | ×0.40 | ±35% | €5.5M – €11.5M |
| virgil-van-dijk | DEF | 35 | 1,170분 | 68 | ×1.41 | 0% | ×1.00 | ×0.40 | ±35% | €11M – €23M |
| jeremy-jacquet | DEF | 21 | 1,132분 | 64 | ×1.32 | 0% | ×1.00 | ×1.35 | ±35% | €35M – €72.5M |
| florian-wirtz | MID | 23 | 1,059분 | 73 | ×1.51 | 0% | ×1.00 | ×1.25 | ±35% | €49M – €102M |
| milos-kerkez | DEF | 23 | 1,029분 | 36 | ×0.78 | 0% | ×1.00 | ×1.25 | ±35% | €19M – €39.5M |
| senne-lammens | GK | 24 | 1,170분 | 10 | ×0.46 | 0% | ×1.00 | ×1.10 | ±35% | €5M – €10M |
| bruno-fernandes | MID | 32 | 1,080분 | 74 | ×1.53 | 0% | ×1.00 | ×0.60 | ±35% | €24M – €49.5M |
| harry-maguire | DEF | 33 | 1,013분 | 44 | ×0.93 | 0% | ×1.00 | ×0.40 | ±35% | €7M – €15M |
| bryan-mbeumo | MID | 27 | 1,003분 | 67 | ×1.38 | 0% | ×1.00 | ×1.00 | ±35% | €36M – €74.5M |
| diogo-dalot | DEF | 27 | 907분 | 33 | ×0.73 | 0% | ×0.98 | ×1.00 | ±35% | €14M – €29M |

## 6. 개발 기록

| 버전 | 날짜 | 변경 |
|---|---|---|
| v0.1 | 2026-12-05 | Phase 4a: 사용자 결정 A1(0분 선수 추정 안 함) 코드·문서 확정, `NO_MINUTES_*_REASON` 상수, NaN·음수 출전 방어, 경계 테스트. A2(섞는 비율) 현재 값 유지 → `VALUATION_PAST` 변경 없음. 공식 변화 없어 버전 그대로. |
| v0.1 | 2026-12-05 | 사용자 결정(지난 시즌 섞기) 반영. `pastSeason.ts` 추가, `VALUATION_PAST`, 범위 폭 `lowSampleWithPast`·`noPastSeason`, 평가 보류(`ratingMinMinutes`) 선수는 지난 시즌만 사용. 공개 문서와 개발 메모 분리 (frontend 질문 A1). |
| v0 | 2026-12-05 | 최초 공식 (analysis 에이전트 초안) |
