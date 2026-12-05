// 분석 결과(lib/analysis PlayerAnalysis) → 선수 상세 화면 조각 변환. 순수 함수.
// 분석 모듈은 DB 를 모르고, 화면 컴포넌트는 분석 모듈 내부 구조를 모른다. 둘 사이 번역만 여기서 한다.
// 근거(evidence)는 분석이 만든 그대로 옮긴다. 이 파일에서 새 해석 문장을 만들지 않는다 (CLAUDE.md 9장).
import {
  KEY_METRICS,
  METRICS,
  VALUATION_STATUS,
  KRW_EOK,
  analyzePlayer,
  formatMinutes,
  formatPercentile,
  toKrw,
  toMatchLine,
  toSeasonStatLine,
  toTransferRecord,
  type Evidence as AnalysisEvidence,
  type Insight as AnalysisInsight,
  type PlayerAnalysis,
  type Position,
  type SeasonContext,
  type SeasonStatLine,
} from "@/lib/analysis";
import { empty, ready, type Analysis, type EvidenceItem, type Insight } from "./common";
import { POSITION_LABEL, toDecimalYear } from "./format";
import type {
  EstimatedValueView,
  KeyMetricView,
  RadarView,
  SampleView,
  ScoutingReportView,
  ValueMetricsView,
  ValuePointView,
} from "./player";
import type { PlayerDetailRecord, ValuationRecord } from "./records";

/** 추정가치 계산 방법 공개 페이지 (docs/valuation.md 렌더링) */
export const ESTIMATE_METHOD_URL = "/value/method";

/** 분석 결과가 없을 때(이번 시즌 FPL 기록 없음) 각 자리에 보여 줄 이유 */
export const NO_ANALYSIS_REASON = "이번 시즌 FPL 기록이 없어 분석하지 않았습니다.";

/** 리그 비교군: 같은 시즌 FplSeasonStat 전체 + 시즌 진행 상황. 캐시에서 한 번 읽어 모든 선수가 같이 쓴다 */
export interface LeagueData {
  season: string;
  league: SeasonStatLine[];
  ctx: SeasonContext;
}

/** DB 원자료 + 리그 비교군 → 분석. 이번 시즌 기록이 없으면 null (화면은 "정보 없음") */
export function analyzeRecord(rec: PlayerDetailRecord, league: LeagueData | null): PlayerAnalysis | null {
  if (!league || !rec.season || rec.season.season !== league.season) return null;
  return analyzePlayer({
    player: toSeasonStatLine(rec.season),
    league: league.league,
    ctx: league.ctx,
    // 경기 당시 소속(data 의 PlayerMatchStat.clubId)이 있으면 그것으로 홈/원정·상대를 판단한다 (시즌 중 이적생 대비)
    matches: rec.matchStats.map((s) => toMatchLine(s, s.clubId ?? rec.player.currentClubId)),
    transfers: rec.transfers.map(toTransferRecord),
    birthDate: rec.player.birthDate ? rec.player.birthDate.toISOString() : null,
    contractEnd: null, // DB 에 아직 없음 (docs/valuation.md 5장 3번)
    events: [], // 감독 교체·부상 사건 데이터 없음
    // 지난 시즌 기록 (docs/valuation-dev.md 4장). null 지표는 그대로 넘긴다.
    // pastLeague 는 넘기지 않는다: 빅4 선수만 있어 비교 기준이 높아진다 → 분석이 이번 시즌 비교군에 대입한다.
    pastSeasons: rec.pastSeasons ?? [],
  });
}

// ── 공통 번역 ────────────────────────────────────────────────

export function toEvidenceView(e: AnalysisEvidence): EvidenceItem {
  return e.context ? { metric: e.key, label: e.label, value: e.display, context: e.context } : { metric: e.key, label: e.label, value: e.display };
}

export function toInsightView(i: AnalysisInsight): Insight {
  return {
    text: i.text,
    confidence: i.confidence,
    lowSample: i.lowSample,
    evidence: i.evidence.map(toEvidenceView),
  };
}

/** "YYYY-MM-DD" → "YYYY.MM.DD" (시간대 변환 없이 날짜 그대로) */
export function isoDayText(iso: string): string {
  return iso.slice(0, 10).replaceAll("-", ".");
}

// ── 섹션별 ──────────────────────────────────────────────────

export function buildSample(rec: PlayerDetailRecord, a: PlayerAnalysis | null): SampleView {
  const base = { season: rec.season?.season ?? null, minutes: rec.season?.minutes ?? null };
  if (!a) return { ...base, insufficient: null };
  const s = a.percentiles.sample;
  return {
    ...base,
    insufficient: s.lowSample,
    thresholdLabel: `출전 ${formatMinutes(s.minMinutes)} 미만이면 표본 부족`,
    poolText: a.percentiles.pool.description,
  };
}

export function buildKeyMetricViews(position: Position, a: PlayerAnalysis | null): KeyMetricView[] {
  if (!a) {
    return KEY_METRICS[position].map((key) => ({
      key,
      label: METRICS[key].label,
      termKey: METRICS[key].glossarySlug,
      valueText: null,
      percentile: empty(NO_ANALYSIS_REASON),
      insight: empty(NO_ANALYSIS_REASON),
    }));
  }
  const pool = a.percentiles.pool;
  return a.insights.keyMetrics.map(({ metric: m, insight }) => ({
    key: m.key,
    label: m.label,
    termKey: m.glossarySlug,
    valueText: m.value === null ? null : m.display,
    detail: m.poolMean !== null ? `비교군 평균 ${m.poolMeanDisplay}` : undefined,
    percentile:
      m.percentile !== null
        ? ready({ percentile: m.percentile, label: `같은 포지션 ${formatPercentile(m.percentile)}`, cohort: pool.description })
        : empty(percentileEmptyReason(a, m.value === null)),
    insight: ready(toInsightView(insight)),
  }));
}

/** 백분위가 없을 때 이유. 평가 보류(출전 극소)면 기준 출전시간을 함께 적는다 (analysis 질문 C5) */
export function percentileEmptyReason(a: PlayerAnalysis, noValue: boolean): string {
  const pp = a.percentiles;
  if (pp.ratingWithheld) return `출전 부족 (평가 기준 ${formatMinutes(pp.ratingMinMinutes)})`;
  if (noValue) return "기록 없음";
  if (pp.poolTooSmall) return `비교군 부족 (${pp.pool.size}명)`;
  return "비교 불가";
}

export function buildRadarView(a: PlayerAnalysis | null, playerName: string): Analysis<RadarView> {
  if (!a) return empty(NO_ANALYSIS_REASON);
  const r = a.radar;
  if (r.axes.every((x) => x.playerPercentile === null)) {
    return empty(`비교할 수 있는 지표가 없습니다. ${toInsightView(r.summary).text}`);
  }
  return ready({
    title: `${POSITION_LABEL[r.position]} 맞춤 지표`,
    playerLabel: playerName,
    cohortLabel: `비교군 평균 (${r.pool.description})`,
    axes: r.axes.map((x) => ({
      key: x.key,
      label: x.shortLabel,
      player: x.playerPercentile,
      cohort: x.poolMeanPercentile,
      playerDisplay: x.playerDisplay,
      cohortDisplay: x.poolMeanDisplay,
    })),
    summary: toInsightView(r.summary),
    strengthLabels: r.strengths.map((k) => METRICS[k].shortLabel),
    weaknessLabels: r.weaknesses.map((k) => METRICS[k].shortLabel),
    ariaLabel: r.ariaLabel,
  });
}

export function buildScoutingView(a: PlayerAnalysis | null): Analysis<ScoutingReportView> {
  if (!a) return empty(NO_ANALYSIS_REASON);
  const rep = a.report;
  const b = rep.basis;
  return ready({
    strengths: rep.strengths.map((i) => toInsightView(i.insight)),
    weaknesses: rep.weaknesses.map((i) => toInsightView(i.insight)),
    overall: toInsightView(rep.summary),
    notes: rep.notes,
    basis: [
      `비교군: ${b.pool.description} (${b.season} 시즌)`,
      `출전시간: ${formatMinutes(b.sample.minutes)} (표본 기준 ${formatMinutes(b.sample.minMinutes)} 이상)`,
      `기준일: ${isoDayText(b.asOf)} · ${b.gameweeksPlayed}라운드까지`,
      ...b.criteria,
    ],
  });
}

export function buildValueMetricsView(a: PlayerAnalysis | null): Analysis<ValueMetricsView> {
  if (!a) return empty(NO_ANALYSIS_REASON);
  const v = a.value;
  const evidence = v.insight.evidence.map(toEvidenceView);
  const feeEvidence = evidence.filter((e) => e.metric === "transfer_fee");
  const val = a.valuation;
  return ready({
    pointsPer10BillionKrw:
      v.pointsPer10BillionKrw !== null && v.fee
        ? { valueText: v.pointsPer10BillionKrwDisplay, context: `공격포인트 ${v.attackingPoints}개 ÷ 이적료 ${v.fee.display} (${v.fee.fxNote})`, evidence }
        : null,
    estimateVsFee:
      v.feeVsEstimate && val.available
        ? {
            valueText: v.feeVsEstimate.display,
            context: `${v.feeVsEstimate.label} · ${v.feeVsEstimate.statusLabel} 기준`,
            evidence: [
              ...feeEvidence,
              { metric: "estimate", label: `추정가치 (${val.label} · ${val.statusLabel})`, value: val.display, context: `${isoDayText(val.asOf)} 기준` },
            ],
          }
        : null,
    verdict: toInsightView(v.insight),
    reasons: v.reasons,
  });
}

export function buildEstimateView(a: PlayerAnalysis | null): Analysis<EstimatedValueView> {
  if (!a) return empty(NO_ANALYSIS_REASON);
  const val = a.valuation;
  if (!val.available) return empty(val.reason);
  return ready({
    rangeText: val.display,
    fxNote: val.fxNote,
    asOfText: isoDayText(val.asOf),
    calcVersion: val.calcVersion,
    isDraft: val.status === "draft",
    methodUrl: ESTIMATE_METHOD_URL,
    inputsSummary:
      val.missingInputs.length > 0
        ? `${ESTIMATE_INPUTS_TEXT} · 빠진 입력: ${val.missingInputs.join("·")} (그만큼 범위를 넓힘)`
        : ESTIMATE_INPUTS_TEXT,
    factors: [
      ...val.factors.map((f) => ({
        metric: f.key,
        label: f.label,
        value: f.display,
        ...factorContext(f),
      })),
      ...val.evidence.map(toEvidenceView),
    ],
  });
}

/** 추정가치 입력 기본 문구 (빠진 입력이 없을 때) */
export const ESTIMATE_INPUTS_TEXT = "나이·출전시간·성과(이번 시즌 + 지난 시즌)·계약기간·최근 이적료로 계산";

/**
 * 계수 옆 보조 설명. 지난 시즌(past_season)은 곱하는 계수가 아니라 성과 점수를 섞는 비중이라
 * 다른 "×1.35" 계수와 헷갈리지 않게 적는다 (analysis 질문 C6).
 */
function factorContext(f: { key: string; defaulted: boolean }): { context?: string } {
  if (f.key === "past_season") {
    return { context: f.defaulted ? "비중 0% · 성과 점수를 이번 시즌 기록만으로 계산" : "곱하는 계수가 아니라 성과 점수에 섞은 지난 시즌 비중" };
  }
  return f.defaulted ? { context: "정보 없음 → 기본값 사용" } : {};
}

/** 승인 플래그: 분석 결과가 있으면 그 상태, 없으면 config 의 VALUATION_STATUS */
export function estimateIsDraft(a: PlayerAnalysis | null): boolean {
  return (a?.valuation.status ?? VALUATION_STATUS) === "draft";
}

/** 경기 id → 한 줄 코멘트 */
export function matchComments(a: PlayerAnalysis | null): Map<number, Insight> {
  return new Map((a?.recentMatches ?? []).map((r) => [r.match.matchId, toInsightView(r.comment)]));
}

/**
 * 추정가치 선: DB 에 저장된 추정치(Valuation type "estimate") 이력. 점이 2개 이상일 때만 선으로 그린다.
 * (지금 화면의 추정가치는 매번 계산하는 값이라 이력은 data 가 저장해야 쌓인다)
 */
export function buildValueLine(valuations: ValuationRecord[]): Analysis<ValuePointView[]> {
  const points = valuations
    .filter((v) => v.type === "estimate" && v.amount !== null && v.calcVersion)
    .sort((a, b) => a.asOf.getTime() - b.asOf.getTime())
    .flatMap((v) => {
      // 원래 통화(대개 EUR) → 원. 환율을 모르는 통화 점은 선에서 뺀다
      const krw = toKrw(v.amount as number, v.currency);
      return krw ? [{ year: toDecimalYear(v.asOf), valueEok: krw.krw / KRW_EOK }] : [];
    });
  return points.length >= 2 ? ready(points) : empty("추정가치 기록이 2개 이상 쌓이면 변화를 선으로 표시합니다.");
}
