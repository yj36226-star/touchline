// 규칙 기반 한 줄 해석 템플릿 (CLAUDE.md 9장).
// 모든 해석은 { 문장, 근거 지표[], 확신도 } 구조이고, 표본 부족이면 확신도를 낮추고 문장을 완화한다.
// 선수 인격·사생활 평가 금지: 경기 기록에서 나온 사실만 말한다.
import {
  CREATION_GAP,
  CREATION_MIN_XA,
  FINISHING_GAP,
  FINISHING_MIN_XG,
  PERCENTILE_BANDS,
} from "./config";
import { formatMinutes, formatNumber, formatPercentile, formatSigned, josa } from "./metrics";
import { POSITION_LABEL, keyMetricPercentiles, type MetricPercentile, type PlayerPercentiles } from "./percentiles";
import type { Confidence, Evidence, Insight, SampleInfo, SeasonStatLine } from "./types";

export type Band = "elite" | "high" | "average" | "low" | "poor";

export function percentileBand(p: number): Band {
  if (p >= PERCENTILE_BANDS.elite) return "elite";
  if (p >= PERCENTILE_BANDS.high) return "high";
  if (p > PERCENTILE_BANDS.low) return "average";
  if (p > PERCENTILE_BANDS.poor) return "low";
  return "poor";
}

/**
 * 확신도: 표본 부족 → low, 기준의 2배 미만 출전 → medium, 그 이상 → high.
 * 비교군 부족 등 다른 사유로 낮출 때는 호출자가 cap 으로 상한을 준다.
 */
export function confidenceFor(sample: SampleInfo, cap: Confidence = "high"): Confidence {
  const base: Confidence = sample.lowSample ? "low" : sample.minutes < sample.minMinutes * 2 ? "medium" : "high";
  const order: Confidence[] = ["low", "medium", "high"];
  return order[Math.min(order.indexOf(base), order.indexOf(cap))];
}

export function minutesEvidence(sample: SampleInfo): Evidence {
  return {
    key: "minutes",
    label: "출전시간",
    value: sample.minutes,
    display: formatMinutes(sample.minutes),
    context: `표본 기준 ${formatMinutes(sample.minMinutes)} 이상`,
  };
}

export function metricEvidence(m: MetricPercentile, pp: PlayerPercentiles): Evidence {
  return {
    key: m.key,
    label: m.label,
    value: m.value,
    display: m.display,
    percentile: m.percentile,
    context:
      m.percentile === null
        ? `비교군 ${m.poolSize}명 (비교 불가)`
        : `${pp.pool.description} · 비교군 평균 ${m.poolMeanDisplay} · ${formatPercentile(m.percentile)}`,
  };
}

/**
 * 평가 보류 사유 문장 (출전 0분 / 기준 미만). 평가 대신 이 문장만 보여 준다.
 * @param what 보류하는 대상 (예: "평가", "백분위 해석")
 */
export function withheldReason(pp: PlayerPercentiles, what: string): string {
  const m = pp.sample.minutes;
  if (m <= 0) return `이번 시즌 출전 기록이 없어 ${josa(what, "을/를")} 하지 않는다.`;
  return `출전 ${formatMinutes(m)}은 평가 기준(${formatMinutes(pp.ratingMinMinutes)})에 못 미쳐 ${josa(what, "을/를")} 하지 않는다.`;
}

/** 평가 보류 근거: 출전시간 + 평가 기준 */
export function withheldEvidence(pp: PlayerPercentiles): Evidence {
  return {
    key: "minutes",
    label: "출전시간",
    value: pp.sample.minutes,
    display: formatMinutes(pp.sample.minutes),
    context: `평가 기준 ${formatMinutes(pp.ratingMinMinutes)} 이상 · 표본 기준 ${formatMinutes(pp.sample.minMinutes)} 이상`,
  };
}

function lowSamplePrefix(sample: SampleInfo): string {
  return `출전 ${formatMinutes(sample.minutes)}으로 표본이 적어 단정하기 이르다.`;
}

/** 핵심 지표 카드 한 장의 한 줄 해석 */
export function metricInsight(m: MetricPercentile, pp: PlayerPercentiles): Insight {
  const { sample } = pp;
  const evidence = [metricEvidence(m, pp), minutesEvidence(sample)];
  const id = `metric.${m.key}`;

  if (pp.ratingWithheld) {
    return {
      id: `${id}.withheld`,
      text: withheldReason(pp, "백분위 해석"),
      evidence: [metricEvidence(m, pp), withheldEvidence(pp)],
      confidence: "low",
      tone: "neutral",
      lowSample: true,
    };
  }
  if (m.value === null) {
    return {
      id: `${id}.missing`,
      text: `${m.label} 데이터가 없어 해석하지 않는다.`,
      evidence,
      confidence: "low",
      tone: "neutral",
      lowSample: sample.lowSample,
    };
  }
  if (m.percentile === null) {
    return {
      id: `${id}.no-pool`,
      text: `비교할 같은 포지션 선수가 ${m.poolSize}명뿐이라 백분위를 내지 않았다.`,
      evidence,
      confidence: "low",
      tone: "neutral",
      lowSample: sample.lowSample,
    };
  }

  const band = percentileBand(m.percentile);
  const pct = formatPercentile(m.percentile);
  const better = m.higherIsBetter ? "높다" : "낮다";
  const worse = m.higherIsBetter ? "낮다" : "높다";
  const teamNote = m.teamDependent ? " 팀 수비력의 영향이 큰 지표다." : "";
  const tone = band === "elite" || band === "high" ? "positive" : band === "average" ? "neutral" : "negative";

  let text: string;
  if (sample.lowSample) {
    text = `${lowSamplePrefix(sample)} 지금까지 ${josa(m.label, "은/는")} ${josa(m.display, "으로/로")} 같은 포지션 ${pct} 수준이다.`;
  } else {
    switch (band) {
      case "elite":
        text = `${m.label} ${josa(m.display, "으로/로")} 같은 포지션 ${pct}에 든다. 이 부문 리그 최상위권이다.`;
        break;
      case "high":
        text = `${m.label} ${josa(m.display, "으로/로")} 같은 포지션 평균(${m.poolMeanDisplay})보다 ${better} (${pct}).`;
        break;
      case "average":
        text = `${m.label} ${josa(m.display, "으로/로")} 같은 포지션 평균(${m.poolMeanDisplay})과 비슷하다.`;
        break;
      case "low":
        text = `${m.label} ${josa(m.display, "으로/로")} 같은 포지션 평균(${m.poolMeanDisplay})보다 ${worse} (${pct}).`;
        break;
      case "poor":
        text = `${m.label} ${josa(m.display, "으로/로")} 같은 포지션 ${pct}에 머문다. 이 부문은 뚜렷한 약점이다.`;
        break;
    }
  }

  return {
    id: `${id}.${band}`,
    text: text + teamNote,
    evidence,
    confidence: confidenceFor(sample, m.teamDependent ? "medium" : "high"),
    tone,
    lowSample: sample.lowSample,
  };
}

/** 결정력: 득점 − xG. MID·FWD 이거나 xG 가 충분히 쌓였을 때만 */
export function finishingInsight(player: SeasonStatLine, sample: SampleInfo): Insight | null {
  if (player.xg < FINISHING_MIN_XG) return null;
  const gap = player.goals - player.xg;
  if (Math.abs(gap) < FINISHING_GAP) return null;
  const evidence: Evidence[] = [
    { key: "goals", label: "득점", value: player.goals, display: `${player.goals}골` },
    { key: "xg", label: "xG(기대득점)", value: player.xg, display: formatNumber(player.xg, 2) },
    { key: "goals_minus_xg", label: "득점 − xG", value: gap, display: formatSigned(gap, 2) },
    minutesEvidence(sample),
  ];
  const prefix = sample.lowSample ? `${lowSamplePrefix(sample)} 지금까지는 ` : "";
  if (gap < 0) {
    return {
      id: "finishing.under",
      text: sample.lowSample
        ? `${prefix}득점(${player.goals}골)이 xG(${formatNumber(player.xg, 2)})보다 적어 결정력이 아쉬운 편이다.`
        : `득점(${player.goals}골)이 xG(${formatNumber(player.xg, 2)})보다 ${formatNumber(-gap, 1)}골 적다. 결정력이 약점이다.`,
      evidence,
      confidence: confidenceFor(sample, "medium"),
      tone: "negative",
      lowSample: sample.lowSample,
    };
  }
  return {
    id: "finishing.over",
    text: sample.lowSample
      ? `${prefix}득점(${player.goals}골)이 xG(${formatNumber(player.xg, 2)})보다 많다.`
      : `득점(${player.goals}골)이 xG(${formatNumber(player.xg, 2)})보다 ${formatNumber(gap, 1)}골 많다. 마무리가 좋았지만, 이런 차이는 시즌이 길어지면 줄어드는 경우가 많다.`,
    evidence,
    confidence: confidenceFor(sample, "medium"),
    tone: "positive",
    lowSample: sample.lowSample,
  };
}

/** 도움 − xA: 선수 책임이라기보다 동료 마무리 영향이라 중립 톤으로 말한다 */
export function creationInsight(player: SeasonStatLine, sample: SampleInfo): Insight | null {
  if (player.xa < CREATION_MIN_XA) return null;
  const gap = player.assists - player.xa;
  if (Math.abs(gap) < CREATION_GAP) return null;
  const evidence: Evidence[] = [
    { key: "assists", label: "도움", value: player.assists, display: `${player.assists}개` },
    { key: "xa", label: "xA(기대도움)", value: player.xa, display: formatNumber(player.xa, 2) },
    { key: "assists_minus_xa", label: "도움 − xA", value: gap, display: formatSigned(gap, 2) },
    minutesEvidence(sample),
  ];
  const prefix = sample.lowSample ? `${lowSamplePrefix(sample)} ` : "";
  return {
    id: gap < 0 ? "creation.under" : "creation.over",
    text:
      gap < 0
        ? `${prefix}도움(${player.assists}개)이 xA(${formatNumber(player.xa, 2)})보다 적다. 만든 기회에 비해 동료 마무리가 따라 주지 않았다.`
        : `${prefix}도움(${player.assists}개)이 xA(${formatNumber(player.xa, 2)})보다 많다. 동료의 마무리 덕도 섞여 있다.`,
    evidence,
    confidence: confidenceFor(sample, "medium"),
    tone: "neutral",
    lowSample: sample.lowSample,
  };
}

/**
 * 프로필 헤더 한 줄 요약 (CLAUDE.md 8장 1번).
 * 스카우팅 리포트와 어긋나지 않도록 포지션 분석 지표 전체(카드·방사형 그래프 합집합)에서 고른다.
 */
export function headlineInsight(pp: PlayerPercentiles): Insight {
  const pos = POSITION_LABEL[pp.position];
  const ranked = pp.metrics
    .filter((m): m is MetricPercentile & { percentile: number } => m.percentile !== null)
    .sort((a, b) => b.percentile - a.percentile);
  const evidenceFor = (ms: MetricPercentile[]) => [...ms.map((m) => metricEvidence(m, pp)), minutesEvidence(pp.sample)];

  if (pp.ratingWithheld) {
    return {
      id: pp.sample.minutes <= 0 ? "headline.no-minutes" : "headline.withheld",
      text: withheldReason(pp, "평가"),
      evidence: [withheldEvidence(pp)],
      confidence: "low",
      tone: "neutral",
      lowSample: true,
    };
  }
  if (pp.sample.lowSample) {
    return {
      id: "headline.low-sample",
      text: `출전 ${formatMinutes(pp.sample.minutes)}으로 표본이 적어 아직 평가를 미룬다.`,
      evidence: evidenceFor(ranked.slice(0, 2)),
      confidence: "low",
      tone: "neutral",
      lowSample: true,
    };
  }
  if (ranked.length === 0) {
    return {
      id: "headline.no-data",
      text: "같은 포지션과 비교할 데이터가 부족하다.",
      evidence: [minutesEvidence(pp.sample)],
      confidence: "low",
      tone: "neutral",
      lowSample: false,
    };
  }

  const tops = ranked.filter((m) => m.percentile >= PERCENTILE_BANDS.high).slice(0, 2);
  if (tops.length > 0) {
    const names = tops.map((m) => m.shortLabel).join("·");
    const elite = tops[0].percentile >= PERCENTILE_BANDS.elite;
    return {
      id: elite ? "headline.elite" : "headline.strong",
      text: `${names} 부문에서 같은 포지션 ${elite ? "최상위권" : "상위권"}인 ${pos}.`,
      evidence: evidenceFor(tops),
      confidence: confidenceFor(pp.sample),
      tone: "positive",
      lowSample: false,
    };
  }
  const bottom = ranked[ranked.length - 1];
  if (bottom.percentile > PERCENTILE_BANDS.low) {
    return {
      id: "headline.balanced",
      text: `분석 지표가 모두 같은 포지션 평균권인 ${pos}.`,
      evidence: evidenceFor(keyMetricPercentiles(pp)),
      confidence: confidenceFor(pp.sample),
      tone: "neutral",
      lowSample: false,
    };
  }
  return {
    id: "headline.below",
    text: `뚜렷한 상위권 지표가 없고 ${bottom.shortLabel} 부문은 같은 포지션 평균보다 낮은 ${pos}.`,
    evidence: evidenceFor([bottom]),
    confidence: confidenceFor(pp.sample),
    tone: "negative",
    lowSample: false,
  };
}

export interface PlayerInsights {
  headline: Insight;
  /** 핵심 지표 카드 4개와 같은 순서 */
  keyMetrics: { metric: MetricPercentile; insight: Insight }[];
  /** 결정력·창출 보조 해석 (해당될 때만) */
  extra: Insight[];
}

export function buildInsights(player: SeasonStatLine, pp: PlayerPercentiles): PlayerInsights {
  // 평가 보류 선수에게는 결정력·창출 보조 해석도 붙이지 않는다
  const extra = pp.ratingWithheld
    ? []
    : [finishingInsight(player, pp.sample), creationInsight(player, pp.sample)].filter((i): i is Insight => i !== null);
  return {
    headline: headlineInsight(pp),
    keyMetrics: keyMetricPercentiles(pp).map((metric) => ({ metric, insight: metricInsight(metric, pp) })),
    extra,
  };
}
