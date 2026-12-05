// 같은 포지션 + 최소 출전시간 비교군 안에서의 백분위 (CLAUDE.md 9장).
import { MIN_POOL_SIZE, minMinutesForPool, ratingMinMinutes, reportMetrics, KEY_METRICS, RADAR_METRICS } from "./config";
import { METRICS, formatMetric, formatMinutes, metricValue, seasonTotals } from "./metrics";
import type { MetricGroup, MetricKey, Position, SampleInfo, SeasonContext, SeasonStatLine } from "./types";

export const POSITION_LABEL: Record<Position, string> = {
  GK: "골키퍼",
  DEF: "수비수",
  MID: "미드필더",
  FWD: "공격수",
};

export interface ComparisonPool {
  position: Position;
  season: string;
  minMinutes: number;
  /** 비교 대상 인원 (선수 본인 제외) */
  size: number;
  /** 화면 표기용 (예: "미드필더 · 410분 이상 · 112명") */
  description: string;
}

export interface MetricPercentile {
  key: MetricKey;
  label: string;
  shortLabel: string;
  group: MetricGroup;
  higherIsBetter: boolean;
  teamDependent: boolean;
  glossarySlug: string;
  /** 선수 90분당 값. null = 데이터 없음 또는 출전 0분 */
  value: number | null;
  display: string;
  /** 0–100 정수. null = 값 없음 또는 비교군 부족 */
  percentile: number | null;
  /** 이 지표 값을 가진 비교군 인원 */
  poolSize: number;
  poolMean: number | null;
  poolMeanDisplay: string;
  /** 비교군 평균값이 비교군 안에서 갖는 백분위 (방사형 그래프의 "비교군 평균" 선) */
  poolMeanPercentile: number | null;
}

export interface PlayerPercentiles {
  fplId: number;
  position: Position;
  sample: SampleInfo;
  pool: ComparisonPool;
  /** 비교군 인원이 MIN_POOL_SIZE 미만 */
  poolTooSmall: boolean;
  /**
   * 평가 보류: 출전시간이 ratingMinMinutes 미만(0분 포함).
   * true 면 모든 지표의 percentile 이 null 이고, 해석·리포트·추정가치가 평가 문장을 만들지 않는다.
   * 값(90분당 수치)은 그대로 둔다.
   */
  ratingWithheld: boolean;
  /** 평가 보류 기준 (분) */
  ratingMinMinutes: number;
  metrics: MetricPercentile[];
}

export function sampleInfo(minutes: number, ctx: SeasonContext): SampleInfo {
  const minMinutes = minMinutesForPool(ctx.gameweeksPlayed);
  return { minutes, minMinutes, lowSample: minutes < minMinutes };
}

/**
 * 백분위 순위 (중간 순위 방식): 나보다 나쁜 선수 비율 + 동률의 절반.
 * higherIsBetter=false 면 값이 낮을수록 높은 백분위.
 * 비교 대상이 없으면 null.
 */
export function percentileRank(value: number, others: number[], higherIsBetter = true): number | null {
  if (others.length === 0 || !Number.isFinite(value)) return null;
  let worse = 0;
  let equal = 0;
  for (const o of others) {
    if (o === value) equal += 1;
    else if (higherIsBetter ? o < value : o > value) worse += 1;
  }
  return Math.round(((worse + equal / 2) / others.length) * 100);
}

/** 비교군: 같은 포지션 + 최소 출전시간 이상, 선수 본인 제외 */
export function comparisonPool(
  league: SeasonStatLine[],
  position: Position,
  minMinutes: number,
  excludeFplId?: number,
): SeasonStatLine[] {
  return league.filter((s) => s.position === position && s.minutes >= minMinutes && s.fplId !== excludeFplId);
}

export function describePool(position: Position, minMinutes: number, size: number): string {
  return `${POSITION_LABEL[position]} · ${formatMinutes(minMinutes)} 이상 · ${size}명`;
}

/** 포지션별 분석 지표 전체 (카드·방사형 그래프·리포트 합집합) */
export function positionMetrics(position: Position): MetricKey[] {
  return reportMetrics(position);
}

export function computePercentiles(
  player: SeasonStatLine,
  league: SeasonStatLine[],
  ctx: SeasonContext,
  keys: MetricKey[] = positionMetrics(player.position),
): PlayerPercentiles {
  const sample = sampleInfo(player.minutes, ctx);
  const poolLines = comparisonPool(league, player.position, sample.minMinutes, player.fplId);
  const poolTooSmall = poolLines.length < MIN_POOL_SIZE;
  const ratingMin = ratingMinMinutes(ctx.gameweeksPlayed);
  const ratingWithheld = player.minutes < ratingMin;
  const playerTotals = seasonTotals(player);

  const metrics = keys.map((key): MetricPercentile => {
    const def = METRICS[key];
    const value = metricValue(key, playerTotals);
    const poolValues = poolLines
      .map((s) => metricValue(key, seasonTotals(s)))
      .filter((v): v is number => v !== null);
    const enough = poolValues.length >= MIN_POOL_SIZE;
    const poolMean = poolValues.length > 0 ? poolValues.reduce((a, b) => a + b, 0) / poolValues.length : null;
    return {
      key,
      label: def.label,
      shortLabel: def.shortLabel,
      group: def.group,
      higherIsBetter: def.higherIsBetter,
      teamDependent: def.teamDependent,
      glossarySlug: def.glossarySlug,
      value,
      display: formatMetric(key, value),
      percentile: value !== null && enough && !ratingWithheld ? percentileRank(value, poolValues, def.higherIsBetter) : null,
      poolSize: poolValues.length,
      poolMean,
      poolMeanDisplay: formatMetric(key, poolMean),
      poolMeanPercentile: poolMean !== null && enough ? percentileRank(poolMean, poolValues, def.higherIsBetter) : null,
    };
  });

  return {
    fplId: player.fplId,
    position: player.position,
    sample,
    pool: {
      position: player.position,
      season: ctx.season,
      minMinutes: sample.minMinutes,
      size: poolLines.length,
      description: describePool(player.position, sample.minMinutes, poolLines.length),
    },
    poolTooSmall,
    ratingWithheld,
    ratingMinMinutes: ratingMin,
    metrics,
  };
}

export function pickMetrics(pp: PlayerPercentiles, keys: MetricKey[]): MetricPercentile[] {
  return keys
    .map((k) => pp.metrics.find((m) => m.key === k))
    .filter((m): m is MetricPercentile => m !== undefined);
}

export function keyMetricPercentiles(pp: PlayerPercentiles): MetricPercentile[] {
  return pickMetrics(pp, KEY_METRICS[pp.position]);
}

export function radarMetricPercentiles(pp: PlayerPercentiles): MetricPercentile[] {
  return pickMetrics(pp, RADAR_METRICS[pp.position]);
}
