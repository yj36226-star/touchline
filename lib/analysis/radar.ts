// 포지션 맞춤 방사형 그래프: 선수 vs 비교군 평균 (CLAUDE.md 8장 5번).
// 축 값은 백분위(0–100). 원래 수치는 표기용으로 함께 넘긴다.
import { PERCENTILE_BANDS } from "./config";
import { confidenceFor, metricEvidence, minutesEvidence, withheldEvidence, withheldReason } from "./insights";
import { formatPercentile, josa } from "./metrics";
import { radarMetricPercentiles, type ComparisonPool, type MetricPercentile, type PlayerPercentiles } from "./percentiles";
import type { Insight, MetricKey, Position } from "./types";

export interface RadarAxis {
  key: MetricKey;
  label: string;
  shortLabel: string;
  glossarySlug: string;
  playerValue: number | null;
  playerDisplay: string;
  /** null = 데이터 없음 또는 비교군 부족 (축은 그리되 점은 비운다) */
  playerPercentile: number | null;
  poolMean: number | null;
  poolMeanDisplay: string;
  poolMeanPercentile: number | null;
}

export interface RadarData {
  position: Position;
  pool: ComparisonPool;
  axes: RadarAxis[];
  strengths: MetricKey[];
  weaknesses: MetricKey[];
  summary: Insight;
  /** 스크린리더용 차트 설명 */
  ariaLabel: string;
  lowSample: boolean;
}

function toAxis(m: MetricPercentile): RadarAxis {
  return {
    key: m.key,
    label: m.label,
    shortLabel: m.shortLabel,
    glossarySlug: m.glossarySlug,
    playerValue: m.value,
    playerDisplay: m.display,
    playerPercentile: m.percentile,
    poolMean: m.poolMean,
    poolMeanDisplay: m.poolMeanDisplay,
    poolMeanPercentile: m.poolMeanPercentile,
  };
}

export function buildRadar(pp: PlayerPercentiles): RadarData {
  const metrics = radarMetricPercentiles(pp);
  const ranked = metrics.filter((m): m is MetricPercentile & { percentile: number } => m.percentile !== null);
  const strengths = ranked
    .filter((m) => m.percentile >= PERCENTILE_BANDS.high)
    .sort((a, b) => b.percentile - a.percentile)
    .slice(0, 2);
  const weaknesses = ranked
    .filter((m) => m.percentile <= PERCENTILE_BANDS.low)
    .sort((a, b) => a.percentile - b.percentile)
    .slice(0, 2);

  const names = (ms: MetricPercentile[]) => ms.map((m) => m.shortLabel).join("·");
  let text: string;
  let id: string;
  if (pp.ratingWithheld) {
    id = "radar.withheld";
    text = withheldReason(pp, "방사형 그래프 해석");
  } else if (ranked.length === 0) {
    id = "radar.no-data";
    text = "비교할 데이터가 부족해 방사형 그래프를 해석하지 않는다.";
  } else if (strengths.length > 0 && weaknesses.length > 0) {
    id = "radar.mixed";
    text = `방사형 그래프 기준 강점은 ${names(strengths)}, 약점은 ${josa(names(weaknesses), "이다/다")}.`;
  } else if (strengths.length > 0) {
    id = "radar.strengths";
    text = `방사형 그래프 기준 ${josa(names(strengths), "이/가")} 강점이고, 평균에 크게 못 미치는 축은 없다.`;
  } else if (weaknesses.length > 0) {
    id = "radar.weaknesses";
    text = `방사형 그래프 기준 뚜렷한 강점 축은 없고 ${josa(names(weaknesses), "이/가")} 약점이다.`;
  } else {
    id = "radar.balanced";
    text = "방사형 그래프 모든 축이 같은 포지션 평균권이다.";
  }
  if (pp.sample.lowSample && ranked.length > 0) {
    text = `표본이 적어 참고용이다. ${text}`;
  }

  const ariaParts = metrics.map((m) => `${m.shortLabel} ${m.display} (${formatPercentile(m.percentile)})`);
  return {
    position: pp.position,
    pool: pp.pool,
    axes: metrics.map(toAxis),
    strengths: strengths.map((m) => m.key),
    weaknesses: weaknesses.map((m) => m.key),
    summary: {
      id,
      text,
      evidence: pp.ratingWithheld
        ? [withheldEvidence(pp)]
        : [...[...strengths, ...weaknesses].map((m) => metricEvidence(m, pp)), minutesEvidence(pp.sample)],
      confidence: ranked.length === 0 ? "low" : confidenceFor(pp.sample),
      tone: "neutral",
      lowSample: pp.sample.lowSample,
    },
    ariaLabel: `포지션 맞춤 방사형 그래프. 비교군 ${pp.pool.description}. ${ariaParts.join(", ")}.`,
    lowSample: pp.sample.lowSample,
  };
}
