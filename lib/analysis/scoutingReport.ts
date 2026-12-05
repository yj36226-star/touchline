// 스카우팅 리포트: 강점 3개 / 약점 2개 / 총평 (CLAUDE.md 8장 6번).
// 모든 항목은 근거 지표가 연결된 Insight 이다. 조건에 맞는 지표가 모자라면 억지로 채우지 않는다.
import {
  REPORT_MAX_PER_GROUP,
  REPORT_STRENGTH_COUNT,
  REPORT_WEAKNESS_COUNT,
  STRENGTH_MIN_PERCENTILE,
  WEAKNESS_MAX_PERCENTILE,
  reportMetrics,
} from "./config";
import { confidenceFor, metricEvidence, metricInsight, minutesEvidence, withheldEvidence, withheldReason } from "./insights";
import { formatMinutes, josa } from "./metrics";
import { POSITION_LABEL, pickMetrics, type ComparisonPool, type MetricPercentile, type PlayerPercentiles } from "./percentiles";
import type { Insight, MetricGroup, SampleInfo, SeasonContext } from "./types";

export interface ReportItem {
  metric: MetricPercentile;
  insight: Insight;
}

export interface ScoutingReport {
  strengths: ReportItem[];
  weaknesses: ReportItem[];
  /** 총평 */
  summary: Insight;
  /** 리포트 한계 안내 (예: "기준을 넘는 강점이 2개뿐") */
  notes: string[];
  /** "이 판단의 근거" 펼치기 */
  basis: {
    pool: ComparisonPool;
    sample: SampleInfo;
    season: string;
    gameweeksPlayed: number;
    asOf: string;
    criteria: string[];
  };
  lowSample: boolean;
}

type Ranked = MetricPercentile & { percentile: number };

/** 묶음당 최대 개수를 지키며 위에서부터 count 개 고른다 */
function pickDiverse(sorted: Ranked[], count: number): Ranked[] {
  const perGroup = new Map<MetricGroup, number>();
  const picked: Ranked[] = [];
  for (const m of sorted) {
    if (picked.length >= count) break;
    const n = perGroup.get(m.group) ?? 0;
    if (n >= REPORT_MAX_PER_GROUP) continue;
    perGroup.set(m.group, n + 1);
    picked.push(m);
  }
  return picked;
}

export function buildScoutingReport(pp: PlayerPercentiles, ctx: SeasonContext): ScoutingReport {
  const candidates = pickMetrics(pp, reportMetrics(pp.position)).filter((m): m is Ranked => m.percentile !== null);

  const strengths = pickDiverse(
    candidates.filter((m) => m.percentile >= STRENGTH_MIN_PERCENTILE).sort((a, b) => b.percentile - a.percentile),
    REPORT_STRENGTH_COUNT,
  );
  const strengthKeys = new Set(strengths.map((m) => m.key));
  const weaknesses = pickDiverse(
    candidates
      .filter((m) => m.percentile <= WEAKNESS_MAX_PERCENTILE && !strengthKeys.has(m.key))
      .sort((a, b) => a.percentile - b.percentile),
    REPORT_WEAKNESS_COUNT,
  );

  const notes: string[] = [];
  if (pp.ratingWithheld) notes.push(withheldReason(pp, "강점·약점 선정"));
  else if (candidates.length === 0) notes.push("비교할 수 있는 지표가 없어 강점·약점을 고르지 않았다.");
  else {
    const shortfall = (kind: string, n: number, rule: string) =>
      n === 0 ? `${rule}인 ${kind}이 없다.` : `${rule}인 ${kind}이 ${n}개뿐이다.`;
    if (strengths.length < REPORT_STRENGTH_COUNT)
      notes.push(shortfall("강점", strengths.length, `백분위 ${STRENGTH_MIN_PERCENTILE} 이상`));
    if (weaknesses.length < REPORT_WEAKNESS_COUNT)
      notes.push(shortfall("약점", weaknesses.length, `백분위 ${WEAKNESS_MAX_PERCENTILE} 이하`));
  }
  if (pp.sample.lowSample && !pp.ratingWithheld) notes.push("표본 부족: 출전이 쌓이면 결과가 크게 바뀔 수 있다.");

  const pos = POSITION_LABEL[pp.position];
  const names = (ms: MetricPercentile[]) => ms.map((m) => m.shortLabel).join("·");
  let text: string;
  let id: string;
  if (pp.ratingWithheld) {
    id = "summary.withheld";
    text = withheldReason(pp, "총평");
  } else if (candidates.length === 0) {
    id = "summary.no-data";
    text = "비교할 데이터가 부족해 총평을 미룬다.";
  } else if (strengths.length > 0 && weaknesses.length > 0) {
    id = "summary.mixed";
    text = `같은 포지션 ${pos}와 비교하면 ${josa(names(strengths), "이/가")} 강점이고 ${josa(names(weaknesses), "이/가")} 약점이다.`;
  } else if (strengths.length > 0) {
    id = "summary.strengths";
    text = `같은 포지션 ${pos}와 비교하면 ${josa(names(strengths), "이/가")} 강점이고, 뚜렷한 약점은 보이지 않는다.`;
  } else if (weaknesses.length > 0) {
    id = "summary.weaknesses";
    text = `같은 포지션 ${pos}와 비교해 뚜렷한 강점은 보이지 않고 ${josa(names(weaknesses), "이/가")} 약점이다.`;
  } else {
    id = "summary.balanced";
    text = `같은 포지션 ${pos}와 비교해 모든 지표가 평균권이다.`;
  }
  if (pp.sample.lowSample && !pp.ratingWithheld) {
    id = `${id}.low-sample`;
    text = `출전 ${formatMinutes(pp.sample.minutes)}으로 표본이 적어 참고용이다. ${text}`;
  }

  const picked = [...strengths, ...weaknesses];
  return {
    strengths: strengths.map((metric) => ({ metric, insight: metricInsight(metric, pp) })),
    weaknesses: weaknesses.map((metric) => ({ metric, insight: metricInsight(metric, pp) })),
    summary: {
      id,
      text,
      evidence: pp.ratingWithheld
        ? [withheldEvidence(pp)]
        : [...picked.map((m) => metricEvidence(m, pp)), minutesEvidence(pp.sample)],
      confidence: candidates.length === 0 ? "low" : confidenceFor(pp.sample),
      tone: "neutral",
      lowSample: pp.sample.lowSample,
    },
    notes,
    basis: {
      pool: pp.pool,
      sample: pp.sample,
      season: ctx.season,
      gameweeksPlayed: ctx.gameweeksPlayed,
      asOf: ctx.asOf,
      criteria: [
        `비교군: ${pp.pool.description} (선수 본인 제외)`,
        `기간: ${ctx.season} 시즌 ${ctx.gameweeksPlayed}라운드까지 (기준일 ${ctx.asOf})`,
        "모든 수치는 90분당 환산값",
        `평가 기준: 출전 ${formatMinutes(pp.ratingMinMinutes)} 미만이면 백분위·강점·약점을 내지 않음`,
        `강점: 같은 포지션 백분위 ${STRENGTH_MIN_PERCENTILE} 이상 / 약점: ${WEAKNESS_MAX_PERCENTILE} 이하`,
        `같은 묶음(득점·창출·수비·골키핑) 지표는 최대 ${REPORT_MAX_PER_GROUP}개까지`,
        "데이터 출처: FPL 공개 데이터",
      ],
    },
    lowSample: pp.sample.lowSample,
  };
}
