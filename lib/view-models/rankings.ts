// 홈 "이번 주 주목할 선수"·"가성비 상위 10명", /value 순위가 받는 선수별 분석 요약. 순수 함수.
// 순위·선정 기준은 화면에 그대로 표기한다. 문장은 분석 모듈이 만든 해석(근거 포함)만 쓴다.
import { FORM_CHANGE_ABS, FX_NOTE, VALUE_METRIC_LABEL, rankByPointsPer10BillionKrw, type PlayerAnalysis } from "@/lib/analysis";
import { buildPlayerSummary } from "./build-player";
import { NO_ANALYSIS_REASON, isoDayText, toInsightView } from "./build-analysis";
import type { Insight, SourceLink } from "./common";
import type { PlayerSummaryView } from "./player";
import type { PlayerDetailRecord } from "./records";

export interface ValueRowView {
  /** 100억 원당 공격포인트. null 이면 reasons 참고 */
  pointsPer10BillionKrw: number | null;
  pointsPer10BillionKrwText: string;
  attackingPoints: number;
  /** 최근 이적료 (원 표기 + 환산 표기) */
  fee: { text: string; fxNote: string; dateText: string; source: SourceLink } | null;
  /** 이적료 대비 추정가치 배율 (추정치) */
  feeVsEstimateText: string | null;
  reasons: string[];
  insight: Insight | null;
}

export interface EstimateRowView {
  /** 범위 표기 (원, 예: "540억~1,000억 원"). 추정하지 않았으면 null */
  rangeText: string | null;
  /** 정렬용 중앙값 (EUR). 화면에 단독으로 보여 주지 않는다 */
  mid: number | null;
  missingInputs: string[];
  /** 추정하지 않은 이유 */
  reason: string | null;
  isDraft: boolean;
}

export interface FormRowView {
  insight: Insight;
  /** 최근 5경기가 시즌 평균보다 좋아졌다고 분석이 판단했는가 (form.up) */
  improved: boolean;
  /** 좋아진 폭 (시즌 값 대비 비율, 주목 선수 정렬용) */
  score: number | null;
}

export interface PlayerAnalysisRow {
  player: PlayerSummaryView;
  /** 이번 시즌 출전시간. 기록 없으면 null */
  minutes: number | null;
  lowSample: boolean;
  analyzed: boolean;
  value: ValueRowView;
  estimate: EstimateRowView;
  form: FormRowView | null;
}

export function buildAnalysisRow(rec: PlayerDetailRecord, a: PlayerAnalysis | null): PlayerAnalysisRow {
  const player = buildPlayerSummary(rec.player);
  if (!a) {
    return {
      player,
      minutes: rec.season?.minutes ?? null,
      lowSample: true,
      analyzed: false,
      value: {
        pointsPer10BillionKrw: null,
        pointsPer10BillionKrwText: "정보 없음",
        attackingPoints: 0,
        fee: null,
        feeVsEstimateText: null,
        reasons: [NO_ANALYSIS_REASON],
        insight: null,
      },
      estimate: { rangeText: null, mid: null, missingInputs: [], reason: NO_ANALYSIS_REASON, isDraft: true },
      form: null,
    };
  }

  const v = a.value;
  const val = a.valuation;
  const improvedDeltas = a.form.deltas.filter((d) => d.improved === true && d.before !== null && d.after !== null);
  const score =
    a.form.insight.id === "form.up" && improvedDeltas.length > 0
      ? Math.max(...improvedDeltas.map((d) => Math.abs((d.after as number) - (d.before as number)) / Math.max(Math.abs(d.before as number), FORM_CHANGE_ABS)))
      : null;

  return {
    player,
    minutes: a.percentiles.sample.minutes,
    lowSample: a.percentiles.sample.lowSample,
    analyzed: true,
    value: {
      pointsPer10BillionKrw: v.pointsPer10BillionKrw,
      pointsPer10BillionKrwText: v.pointsPer10BillionKrwDisplay,
      attackingPoints: v.attackingPoints,
      fee: v.fee ? { text: v.fee.display, fxNote: v.fee.fxNote, dateText: isoDayText(v.fee.date), source: { url: v.fee.sourceUrl, name: v.fee.sourceName } } : null,
      feeVsEstimateText: v.feeVsEstimate ? v.feeVsEstimate.display : null,
      reasons: v.reasons,
      insight: toInsightView(v.insight),
    },
    estimate: val.available
      ? { rangeText: val.display, mid: val.mid, missingInputs: val.missingInputs, reason: null, isDraft: val.status === "draft" }
      : { rangeText: null, mid: null, missingInputs: [], reason: val.reason, isDraft: val.status === "draft" },
    form: { insight: toInsightView(a.form.insight), improved: a.form.insight.id === "form.up", score },
  };
}

/** 주목할 선수 선정 기준 (화면에 그대로 표기) */
export const FEATURED_CRITERIA =
  "최근 5경기(출전 경기 기준) 90분당 기록이 시즌 평균보다 뚜렷이 좋아진 선수 중 좋아진 폭이 큰 순. 최근 5경기 출전이 적거나(표본 부족) 시즌 기록이 없는 선수는 뺍니다.";

/** 이번 주 주목할 선수: 최근 폼이 오른 선수 (분석의 form.up 판정) 중 오른 폭이 큰 순 */
export function pickFeatured(rows: PlayerAnalysisRow[], limit = 4): (PlayerAnalysisRow & { form: FormRowView })[] {
  return rows
    .filter((r): r is PlayerAnalysisRow & { form: FormRowView } => r.form !== null && r.form.improved && !r.form.insight.lowSample)
    .sort((a, b) => (b.form.score ?? 0) - (a.form.score ?? 0))
    .slice(0, limit);
}

/** 가성비 순위 기준 (화면에 그대로 표기) */
export const VALUE_RANK_CRITERIA = `${VALUE_METRIC_LABEL} = 이번 시즌 공격포인트(득점 + 도움) ÷ (가장 최근 완전 이적의 이적료 ÷ 100억 원). 출처가 확인된 이적료만 쓰고, 임대·자유 이적·비공개 이적료와 표본 부족 선수는 순위에서 뺍니다. 유로·파운드 이적료는 원으로 환산합니다(${FX_NOTE}).`;

/** 가성비 순위 (분석 모듈 rankByPointsPer10BillionKrw: 값 없음·표본 부족 제외) */
export function rankValue(rows: PlayerAnalysisRow[], limit = Number.POSITIVE_INFINITY): (PlayerAnalysisRow & { rank: number })[] {
  const bySlug = new Map(rows.map((r) => [r.player.slug, r]));
  const ranked = rankByPointsPer10BillionKrw(
    rows.map((r) => ({ key: r.player.slug, pointsPer10BillionKrw: r.value.pointsPer10BillionKrw, lowSample: r.lowSample })),
    Number.isFinite(limit) ? limit : rows.length,
  );
  return ranked.flatMap((x) => {
    const row = bySlug.get(x.key);
    return row ? [{ ...row, rank: x.rank }] : [];
  });
}

/** 순위에서 빠진 선수와 이유 */
export function excludedFromValueRank(rows: PlayerAnalysisRow[]): { row: PlayerAnalysisRow; reason: string }[] {
  const inRank = new Set(rankValue(rows).map((r) => r.player.slug));
  return rows
    .filter((r) => !inRank.has(r.player.slug))
    .map((r) => ({
      row: r,
      reason: r.value.pointsPer10BillionKrw !== null && r.lowSample ? "표본 부족 (출전시간이 비교 기준보다 적음)" : (r.value.reasons[0] ?? "정보 없음"),
    }));
}

/**
 * 선수별 추정가치 (추정치·시안). 구단 → 이름 순 (사용자 결정 2026-12-05).
 * 추정값 순으로 줄 세우면 가성비 순위 페이지 안에서 추정가치 순위처럼 읽히기 때문이다.
 */
export function estimateRows(rows: PlayerAnalysisRow[]): PlayerAnalysisRow[] {
  const clubName = (r: PlayerAnalysisRow) => r.player.club?.nameKo ?? "\uffff";
  const name = (r: PlayerAnalysisRow) => r.player.nameKo ?? r.player.nameEn;
  return rows.slice().sort((a, b) => clubName(a).localeCompare(clubName(b), "ko") || name(a).localeCompare(name(b), "ko"));
}
