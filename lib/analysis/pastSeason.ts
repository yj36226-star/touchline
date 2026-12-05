// 지난 시즌 성과 점수 (추정가치 v0.1 혼합용, docs/valuation.md 2-2).
// 지난 시즌 90분당 핵심 지표를 같은 포지션 비교군 안에서 백분위로 바꿔 평균한다.
// 비교군: 지난 시즌 리그 전체(pastLeague)가 충분하면 그것, 아니면 이번 시즌 비교군에 대입한다.
import { KEY_METRICS, MIN_POOL_SIZE, SEASON_GAMEWEEKS, VALUATION_PAST, minMinutesForPool } from "./config";
import { METRICS, formatMetric, formatMinutes, metricValue, seasonTotals } from "./metrics";
import { POSITION_LABEL, comparisonPool, percentileRank } from "./percentiles";
import type { MetricKey, PastSeasonLine, Position, SeasonStatLine } from "./types";

/** "2026/27" → "2025/26". 형식이 다르면 null */
export function previousSeason(season: string): string | null {
  const m = /^(\d{4})\/(\d{2})$/.exec(season.trim());
  if (!m) return null;
  const start = Number(m[1]) - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
}

export interface PastMetricScore {
  key: MetricKey;
  label: string;
  value: number | null;
  display: string;
  /** null = 값 없음(그 시즌 미집계) 또는 비교 값 부족 */
  percentile: number | null;
}

export interface PastSeasonScore {
  season: string;
  minutes: number;
  /** 핵심 지표 백분위 평균 (0–100) */
  score: number;
  metrics: PastMetricScore[];
  /** "past" = 지난 시즌 리그 비교군, "current" = 이번 시즌 비교군에 대입 */
  poolSource: "past" | "current";
  poolDescription: string;
}

export type PastSeasonResult =
  | { used: true; past: PastSeasonScore }
  | { used: false; season: string | null; minutes: number | null; reason: string };

export interface ScorePastSeasonInput {
  fplId: number;
  position: Position;
  currentSeason: string;
  /** 이번 시즌 치른 라운드 (대입용 비교군 기준) */
  gameweeksPlayed: number;
  pastSeasons?: PastSeasonLine[];
  /** 이번 시즌 리그 전체 (대입용 비교군) */
  league?: SeasonStatLine[];
  /** 지난 시즌 리그 전체 (있으면 우선). position 은 현재 포지션으로 채운다 */
  pastLeague?: SeasonStatLine[];
}

export function scorePastSeason(input: ScorePastSeasonInput): PastSeasonResult {
  const season = previousSeason(input.currentSeason);
  const line = season ? (input.pastSeasons ?? []).find((p) => p.season === season) : undefined;
  if (!season || !line) {
    return {
      used: false,
      season,
      minutes: null,
      reason: season ? `지난 시즌(${season}) 프리미어리그 기록 없음` : "지난 시즌을 정할 수 없음",
    };
  }
  if (line.minutes < VALUATION_PAST.minMinutes) {
    return {
      used: false,
      season,
      minutes: line.minutes,
      reason: `지난 시즌(${season}) 출전 ${formatMinutes(line.minutes)}으로 기준 ${formatMinutes(VALUATION_PAST.minMinutes)} 미만`,
    };
  }

  const pastMin = minMinutesForPool(SEASON_GAMEWEEKS);
  const pastPool = comparisonPool(input.pastLeague ?? [], input.position, pastMin, input.fplId);
  const currentMin = minMinutesForPool(input.gameweeksPlayed);
  const currentPool = comparisonPool(input.league ?? [], input.position, currentMin, input.fplId);
  const usePast = pastPool.length >= MIN_POOL_SIZE;
  const pool = usePast ? pastPool : currentPool;
  if (pool.length < MIN_POOL_SIZE) {
    return { used: false, season, minutes: line.minutes, reason: `지난 시즌(${season}) 비교군 부족` };
  }
  const pos = POSITION_LABEL[input.position];
  const poolDescription = usePast
    ? `지난 시즌(${season}) ${pos} · ${formatMinutes(pastMin)} 이상 · ${pool.length}명`
    : `이번 시즌 비교군에 대입 · ${pos} · ${formatMinutes(currentMin)} 이상 · ${pool.length}명`;

  const totals = seasonTotals(line);
  const metrics = KEY_METRICS[input.position].map((key): PastMetricScore => {
    const def = METRICS[key];
    const value = metricValue(key, totals);
    const poolValues = pool.map((s) => metricValue(key, seasonTotals(s))).filter((v): v is number => v !== null);
    return {
      key,
      label: def.label,
      value,
      display: formatMetric(key, value),
      percentile:
        value !== null && poolValues.length >= MIN_POOL_SIZE ? percentileRank(value, poolValues, def.higherIsBetter) : null,
    };
  });
  const ps = metrics.map((m) => m.percentile).filter((p): p is number => p !== null);
  if (ps.length < VALUATION_PAST.minMetrics) {
    return {
      used: false,
      season,
      minutes: line.minutes,
      reason: `지난 시즌(${season}) 핵심 지표가 ${ps.length}개만 집계돼 기준 ${VALUATION_PAST.minMetrics}개 미만`,
    };
  }
  return {
    used: true,
    past: {
      season,
      minutes: line.minutes,
      score: ps.reduce((a, b) => a + b, 0) / ps.length,
      metrics,
      poolSource: usePast ? "past" : "current",
      poolDescription,
    },
  };
}

/**
 * 지난 시즌 비중 (0–1).
 * @param currentRated 이번 시즌 성과 점수가 있는지 (false 면 지난 시즌만 쓴다 → 1)
 */
export function pastSeasonWeight(currentMinutes: number, pastMinutes: number, currentRated: boolean): number {
  if (!currentRated) return 1;
  const p = VALUATION_PAST.minuteWeight * Math.max(0, pastMinutes);
  const c = Math.max(0, currentMinutes);
  if (p + c <= 0) return 0;
  return Math.min(VALUATION_PAST.maxWeight, p / (p + c));
}
