// 분석 모듈 공개 진입점. 화면(frontend)은 여기서 import 한다. 결과 모양은 docs/analysis-interface.md.
import { compareAroundEvent, compareRecentForm, recentMatchTable, type EventComparison, type FormComparison } from "./form";
import { buildInsights, type PlayerInsights } from "./insights";
import { computePercentiles, keyMetricPercentiles, type MetricPercentile, type PlayerPercentiles } from "./percentiles";
import { buildRadar, type RadarData } from "./radar";
import { buildScoutingReport, type ScoutingReport } from "./scoutingReport";
import type { Insight, MatchLine, PastSeasonLine, SeasonContext, SeasonStatLine, SplitEvent, TransferRecord } from "./types";
import { estimateValue, type ValuationResult } from "./valuation";
import { computeValueMetrics, type ValueMetrics } from "./valueMetrics";

export * from "./types";
export * from "./config";
export * from "./metrics";
export * from "./percentiles";
export * from "./insights";
export * from "./radar";
export * from "./scoutingReport";
export * from "./form";
export * from "./valuation";
export * from "./pastSeason";
export * from "./valueMetrics";
export * from "./money";
export * from "./adapters";
export * from "./glossary";

export interface AnalyzePlayerInput {
  /** 선수 시즌 합계 (리그 전체 목록 안에 같은 fplId 가 있어도 된다. 비교군에서 자동 제외) */
  player: SeasonStatLine;
  /** 리그 전체 시즌 합계 (FplSeasonStat, 같은 시즌) */
  league: SeasonStatLine[];
  ctx: SeasonContext;
  /** 선수 경기별 기록 (순서 무관) */
  matches: MatchLine[];
  transfers?: TransferRecord[];
  birthDate: string | null;
  contractEnd?: string | null;
  /** 감독 교체·부상 등 경기력 비교 기준 사건 */
  events?: SplitEvent[];
  /** 선수의 지난 시즌 프리미어리그 합계 (PlayerSeasonHistory). 추정가치 성과 계수에 섞는다 */
  pastSeasons?: PastSeasonLine[];
  /** 지난 시즌 리그 전체 합계 (있으면 지난 시즌 비교군. 없으면 이번 시즌 비교군에 대입) */
  pastLeague?: SeasonStatLine[];
}

export interface PlayerAnalysis {
  percentiles: PlayerPercentiles;
  /** 핵심 지표 카드 4개 (insights.keyMetrics 와 같은 순서) */
  keyMetrics: MetricPercentile[];
  insights: PlayerInsights;
  radar: RadarData;
  report: ScoutingReport;
  form: FormComparison;
  eventSplits: EventComparison[];
  recentMatches: { match: MatchLine; comment: Insight }[];
  valuation: ValuationResult;
  value: ValueMetrics;
}

export function analyzePlayer(input: AnalyzePlayerInput): PlayerAnalysis {
  const { player, league, ctx, matches } = input;
  const transfers = input.transfers ?? [];
  const percentiles = computePercentiles(player, league, ctx);
  const valuation = estimateValue({
    player,
    percentiles,
    ctx,
    birthDate: input.birthDate,
    contractEnd: input.contractEnd ?? null,
    transfers,
    pastSeasons: input.pastSeasons,
    league,
    pastLeague: input.pastLeague,
  });
  return {
    percentiles,
    keyMetrics: keyMetricPercentiles(percentiles),
    insights: buildInsights(player, percentiles),
    radar: buildRadar(percentiles),
    report: buildScoutingReport(percentiles, ctx),
    form: compareRecentForm(matches, player.position),
    eventSplits: (input.events ?? []).map((e) => compareAroundEvent(matches, player.position, e)),
    recentMatches: recentMatchTable(matches, player.position),
    valuation,
    value: computeValueMetrics({ player, sample: percentiles.sample, transfers, estimate: valuation, asOf: ctx.asOf }),
  };
}
