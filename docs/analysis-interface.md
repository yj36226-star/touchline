# 분석 모듈 인터페이스 (frontend 연결용)

모든 export 는 `@/lib/analysis` 하나에서 가져온다. 분석 모듈은 DB·API 를 부르지 않는 순수 함수다.
화면은 `lib/db` 쿼리 결과를 `adapters` 로 바꿔 넣고, 결과 객체를 그대로 그린다.

## 0. 한 번에 쓰기

```ts
import { analyzePlayer, toSeasonStatLine, toMatchLine, toTransferRecord, toSeasonContext } from "@/lib/analysis";

const ctx = toSeasonContext("2026/27", finishedMatches.map((m) => m.gameweek), new Date());
const a = analyzePlayer({
  player: toSeasonStatLine(myFplSeasonStatRow),
  league: allFplSeasonStatRows.map(toSeasonStatLine), // 같은 시즌 리그 전체
  ctx,
  matches: playerMatchStatRowsWithMatch.map((r) => toMatchLine(r, player.currentClubId)),
  transfers: transferRows.map(toTransferRecord),
  birthDate: player.birthDate?.toISOString() ?? null,
  contractEnd: null, // DB 에 아직 없음
  events: [], // 감독 교체·부상 (DB 에 아직 없음)
  pastSeasons: [], // 선수 지난 시즌 합계 PastSeasonLine[] (data PlayerSeasonHistory 병합 후 연결)
  // pastLeague: 지난 시즌 리그 "전체" 합계가 있을 때만. 빅4 선수만이면 넘기지 말 것 (docs/valuation-dev.md 4장)
});
```

`PlayerAnalysis` 필드 → 화면 섹션 (CLAUDE.md 8장)

| 필드 | 타입 | 섹션 |
|---|---|---|
| `insights.headline` | `Insight` | 1. 프로필 헤더 한 줄 요약 |
| `valuation` | `ValuationResult` | 2. 가치 영역 (추정가치) |
| `keyMetrics` + `insights.keyMetrics` | `MetricPercentile[]` + `{ metric, insight }[]` | 3. 핵심 지표 카드 4개 |
| `radar` | `RadarData` | 5. 포지션 맞춤 레이더 |
| `report` | `ScoutingReport` | 6. 스카우팅 리포트 |
| `value` | `ValueMetrics` | 7. 가성비 지표 |
| `recentMatches` | `{ match: MatchLine; comment: Insight }[]` | 9. 최근 5경기 기록표 + 한 줄 코멘트 |
| `form`, `eventSplits` | `FormComparison`, `EventComparison[]` | 맥락 분리 (최근 5경기 vs 시즌, 사건 전후) |
| `insights.extra` | `Insight[]` | 결정력·창출 보조 해석 (해당될 때만) |
| `percentiles` | `PlayerPercentiles` | 전체 지표 백분위·비교군·표본 정보 |

## 1. 공통: 해석 `Insight`

```ts
interface Insight {
  id: string;                 // 템플릿 식별자 (예: "metric.xg_p90.elite")
  text: string;               // 한 줄 해석 (해라체)
  evidence: Evidence[];       // "근거 보기" 펼침 내용. 항상 1개 이상
  confidence: "high" | "medium" | "low";  // 높음·보통·낮음
  tone: "positive" | "negative" | "neutral";
  lowSample: boolean;         // true → "표본 부족" 배지
}
interface Evidence {
  key: string; label: string; value: number | null;
  display: string;            // 화면 표기 그대로 (예: "0.42", "1,060분", "73.0%")
  percentile?: number | null;
  context?: string;           // 예: "미드필더 · 410분 이상 · 117명 · 비교군 평균 0.29 · 상위 12%"
}
```

## 2. 백분위 `computePercentiles(player, league, ctx)` → `PlayerPercentiles`

```ts
{
  fplId, position,
  sample: { minutes, minMinutes, lowSample },      // lowSample → "표본 부족" 배지
  pool: { position, season, minMinutes, size, description },  // description 을 기준 표기에 사용
  poolTooSmall: boolean,
  ratingWithheld: boolean,   // 출전 < ratingMinMinutes (0분 포함) → 모든 percentile null, 평가 문장 없음
  ratingMinMinutes: number,  // 평가 보류 기준 (13라운드 205분)
  metrics: MetricPercentile[],
}
MetricPercentile = {
  key, label, shortLabel, group, higherIsBetter, teamDependent,
  glossarySlug,               // 지표 사전 링크: /glossary#{glossarySlug}
  value: number | null, display: string,          // null → display "정보 없음"
  percentile: number | null,  // 0–100. null → "비교 불가" (ratingWithheld 면 "출전 부족"으로 표시 권장)
  poolSize, poolMean, poolMeanDisplay, poolMeanPercentile,
}
```

- 카드 4개만: `keyMetricPercentiles(pp)` (포지션별 순서 고정, `KEY_METRICS`)
- 표기 도우미: `formatPercentile(p)` → "상위 12%" / "하위 30%" / "비교 불가"
- 화면 기준 표기용 상수: `minMinutesForPool(gw)`, `MIN_POOL_SIZE`, `POSITION_LABEL`

## 3. 레이더 `buildRadar(pp)` → `RadarData`

```ts
{
  position, pool,
  axes: { key, label, shortLabel, glossarySlug,
          playerValue, playerDisplay, playerPercentile,       // 선수 (null → 점 비움)
          poolMean, poolMeanDisplay, poolMeanPercentile }[],  // 비교군 평균선
  strengths: MetricKey[], weaknesses: MetricKey[],
  summary: Insight,           // 강점·약점 요약
  ariaLabel: string,          // 차트 aria-label 로 그대로 사용
  lowSample: boolean,
}
```

축 값은 백분위(0–100). 축 순서는 `RADAR_METRICS[position]`.

## 4. 스카우팅 리포트 `buildScoutingReport(pp, ctx)` → `ScoutingReport`

```ts
{
  strengths: { metric: MetricPercentile; insight: Insight }[],   // 최대 3개 (모자라면 적게)
  weaknesses: { metric: MetricPercentile; insight: Insight }[],  // 최대 2개
  summary: Insight,           // 총평
  notes: string[],            // "백분위 65 이상인 강점이 2개뿐이다." 등. 비어 있지 않으면 리포트 아래에 표시
  basis: { pool, sample, season, gameweeksPlayed, asOf, criteria: string[] },  // "이 판단의 근거" 펼치기
  lowSample: boolean,
}
```

## 5. 추정가치 `estimateValue(input)` → `ValuationResult`

```ts
// 공통
{ kind: "estimate", label: "추정치", version: "v0.1",
  status: "draft" | "approved", statusLabel: "시안" | "확정",
  asOf, methodDoc: "docs/valuation.md" }
// available: true
{ available: true, currency: "EUR", low, mid, high,   // EUR 단위 (계산·정렬·DB용, 화면에 직접 쓰지 않음)
  lowKrw, midKrw, highKrw,                            // 원 (억 원 단위로 반올림)
  display: "540억~1,000억 원", midDisplay: "약 770억 원",
  fxNote: "환산 · ECB 기준환율 2026-12-04", spread,
  factors: { key, label, value, display, defaulted }[],  // "계산 방법" 펼침
  evidence: Evidence[], missingInputs: string[], calcVersion: "v0.1-draft",
  blend: { currentScore: number | null, past: PastSeasonResult, pastWeight, score } }  // 지난 시즌 혼합 내역
// available: false
{ available: false, reason: string }                  // reason 을 "정보 없음" 대신 표시
```

화면 규칙: 항상 `label`("추정치") 배지 + `status === "draft"`면 `statusLabel`("시안") 배지 + `methodDoc` 계산 방법 링크. 중앙값(`mid`)만 단독으로 크게 보여 주지 말고 `display`(범위)를 쓴다. 금액은 원으로만 보여 주고(2026-12-05 사용자 결정) 옆에 `fxNote` 를 단다.

## 6. 가성비 `computeValueMetrics(input)` → `ValueMetrics`

```ts
{
  attackingPoints: number,
  fee: { date, amount, currency, eur, krw, converted, display /* "약 710억 원" */, fxNote, sourceUrl, sourceName } | null,
  pointsPer10BillionKrw: number | null, pointsPer10BillionKrwDisplay: string,   // 100억 원당 공격포인트. null → "정보 없음"
  pointsPerMillion, pointsPerMillionDisplay,   // @deprecated €1M당 (화면 이전 끝나면 삭제)
  feeVsEstimate: { low, high, display, label: "추정치", statusLabel } | null,
  reasons: string[],          // 값이 없는 이유 (예: "최근 이적이 자유 이적이라 …")
  insight: Insight,
}
```

랭킹 페이지(/value): `rankByPointsPer10BillionKrw(rows, 10)` — 값 없음·표본 부족 제외. (`rankByPointsPerMillion` 은 @deprecated, 순서는 같다)

금액 표기 (`money.ts`): `formatKrw(krw, { approx })` "약 1,140억 원", `formatKrwRange(low, high)` "860억~1,430억 원", `formatEurAsKrw(eur)`, `toKrw(amount, currency)`. 반올림: 100억 원 미만 1억 단위, 이상 10억 단위, 0.5억 미만 "1억 원 미만", 1조 이상 "1조 2,350억 원". 상수: `KRW_PER_EUR`, `FX_AS_OF`, `FX_NOTE`, `FX_SOURCE_NAME`, `FX_SOURCE_SHORT`, `FX_SOURCE_URL`, `VALUE_KRW_UNIT`, `VALUE_KRW_UNIT_LABEL`, `VALUE_METRIC_LABEL`.

## 7. 폼 `compareRecentForm(matches, position)` / `compareAroundEvent(matches, position, event)`

```ts
FormComparison = { window, recent: FormSplit, season: FormSplit, deltas: FormDelta[], insight: Insight }
EventComparison = { event: SplitEvent, before: FormSplit, after: FormSplit, deltas: FormDelta[], insight: Insight }
FormSplit = { label, matches, minutes, goals, assists, per90: Partial<Record<MetricKey, number | null>>, lowSample }
FormDelta = { key, label, before, after, diff, direction: "up" | "down" | "flat" | "unknown", improved: boolean | null }
SplitEvent = { date: "YYYY-MM-DD", type: "manager_change" | "injury" | "transfer" | "other", label, sourceUrl? }
```

최근 5경기 표: `recentMatchTable(matches, position)` → 최신순, 결장 포함, `comment: Insight`.

## 8. 지표 사전 `content/glossary/terms.json`

```ts
import terms from "@/content/glossary/terms.json";
import { parseGlossary, type GlossaryTerm } from "@/lib/analysis";
const glossary: GlossaryTerm[] = parseGlossary(terms);
// GlossaryTerm = { slug, term, termEn, short(툴팁), body: string[], example, available, source, related: slug[] }
```

- 툴팁: 지표의 `glossarySlug`로 용어를 찾아 `short` 표시 + `/glossary#{slug}` 링크.
- `available: false` 용어(전진 패스)는 "현재 데이터 미제공" 표시.

## 9. DB 저장 (data 담당)

`estimateToValuationInput(playerId, estimate)` → `lib/db` `createValuation` 입력 (`type: "estimate"`, `calcVersion: "v0.1-draft"`).
