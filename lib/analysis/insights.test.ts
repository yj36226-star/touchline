import { describe, expect, it } from "vitest";
import { CTX, pool, statLine } from "./__fixtures__/factories";
import {
  buildInsights,
  confidenceFor,
  creationInsight,
  finishingInsight,
  headlineInsight,
  metricInsight,
  percentileBand,
} from "./insights";
import { computePercentiles, type MetricPercentile } from "./percentiles";
import type { Insight } from "./types";

const league = pool("MID", 20);
const ok = { minutes: 900, minMinutes: 410, lowSample: false };
const low = { minutes: 200, minMinutes: 410, lowSample: true };

function expectEvidence(i: Insight) {
  expect(i.text.length).toBeGreaterThan(0);
  expect(i.evidence.length).toBeGreaterThan(0);
}

describe("percentileBand 경계", () => {
  it.each([
    [100, "elite"],
    [90, "elite"],
    [89, "high"],
    [70, "high"],
    [69, "average"],
    [31, "average"],
    [30, "low"],
    [11, "low"],
    [10, "poor"],
    [0, "poor"],
  ])("%i → %s", (p, band) => expect(percentileBand(p)).toBe(band));
});

describe("confidenceFor", () => {
  it("표본 부족 low / 기준 2배 미만 medium / 그 이상 high", () => {
    expect(confidenceFor(low)).toBe("low");
    expect(confidenceFor({ minutes: 819, minMinutes: 410, lowSample: false })).toBe("medium");
    expect(confidenceFor({ minutes: 820, minMinutes: 410, lowSample: false })).toBe("high");
  });
  it("상한(cap)을 넘지 않는다", () => {
    expect(confidenceFor(ok, "medium")).toBe("medium");
    expect(confidenceFor(low, "high")).toBe("low");
  });
});

describe("metricInsight", () => {
  const top = computePercentiles(league[19], league, CTX);
  const bottom = computePercentiles(league[0], league, CTX);
  const mid = computePercentiles(league[10], league, CTX);
  const pick = (pp: typeof top, key: string) => pp.metrics.find((m) => m.key === key)!;

  it("상위 10%: 최상위권 문장, 긍정, 근거에 백분위·비교군", () => {
    const i = metricInsight(pick(top, "goals_p90"), top);
    expect(i.id).toBe("metric.goals_p90.elite");
    expect(i.text).toContain("최상위권");
    expect(i.tone).toBe("positive");
    expect(i.evidence[0].percentile).toBe(100);
    expect(i.evidence[0].context).toContain("미드필더");
    expectEvidence(i);
  });
  it("하위 10%: 약점 문장, 부정", () => {
    const i = metricInsight(pick(bottom, "goals_p90"), bottom);
    expect(i.id).toBe("metric.goals_p90.poor");
    expect(i.text).toContain("약점");
    expect(i.tone).toBe("negative");
  });
  it("평균권: 중립", () => {
    const i = metricInsight(pick(mid, "goals_p90"), mid);
    expect(i.id).toBe("metric.goals_p90.average");
    expect(i.tone).toBe("neutral");
  });
  it("표본 부족: 단정 표현 없이 완화, 확신도 low", () => {
    const p = statLine({ fplId: 1, minutes: 200, goals: 5 });
    const pp = computePercentiles(p, league, CTX);
    const i = metricInsight(pick(pp, "goals_p90"), pp);
    expect(i.lowSample).toBe(true);
    expect(i.confidence).toBe("low");
    expect(i.text).toContain("단정하기 이르다");
    expect(i.text).not.toContain("최상위권");
    expect(i.text).not.toContain("뚜렷한 약점");
  });
  it("데이터 누락: 해석하지 않음", () => {
    const p = statLine({ fplId: 1, defensiveContribution: null });
    const pp = computePercentiles(p, league, CTX);
    const i = metricInsight(pick(pp, "defcon_p90"), pp);
    expect(i.id).toBe("metric.defcon_p90.missing");
    expect(i.confidence).toBe("low");
    expectEvidence(i);
  });
  it("비교군 부족: 백분위 없이 안내", () => {
    const p = statLine({ fplId: 1 });
    const pp = computePercentiles(p, pool("MID", 3), CTX);
    const i = metricInsight(pick(pp, "goals_p90"), pp);
    expect(i.id).toBe("metric.goals_p90.no-pool");
  });
  it("팀 영향 지표는 단서를 달고 확신도 상한 medium", () => {
    const gks = pool("GK", 20);
    const pp = computePercentiles(statLine({ fplId: 1, position: "GK", minutes: 1170, cleanSheets: 9 }), gks, CTX);
    const i = metricInsight(pick(pp, "clean_sheets_p90") as MetricPercentile, pp);
    expect(i.text).toContain("팀 수비력");
    expect(i.confidence).toBe("medium");
  });
});

describe("finishingInsight", () => {
  it("득점 − xG ≤ −1 → 결정력 약점 (CLAUDE.md 9장 예시)", () => {
    const i = finishingInsight(statLine({ fplId: 1, goals: 2, xg: 3.5 }), ok)!;
    expect(i.id).toBe("finishing.under");
    expect(i.text).toContain("결정력이 약점");
    expect(i.evidence.map((e) => e.key)).toEqual(["goals", "xg", "goals_minus_xg", "minutes"]);
  });
  it("차이 정확히 1.0 은 해석, 0.99 는 해석 안 함", () => {
    expect(finishingInsight(statLine({ fplId: 1, goals: 1, xg: 2 }), ok)).not.toBeNull();
    expect(finishingInsight(statLine({ fplId: 1, goals: 1, xg: 1.99 }), ok)).toBeNull();
  });
  it("xG 가 1.5 미만이면 기회가 적어 해석 안 함", () => {
    expect(finishingInsight(statLine({ fplId: 1, goals: 0, xg: 1.49 }), ok)).toBeNull();
  });
  it("초과 득점은 긍정이지만 평균 회귀 단서를 단다", () => {
    const i = finishingInsight(statLine({ fplId: 1, goals: 6, xg: 3 }), ok)!;
    expect(i.id).toBe("finishing.over");
    expect(i.text).toContain("줄어드는 경우가 많다");
  });
  it("표본 부족이면 완화", () => {
    const i = finishingInsight(statLine({ fplId: 1, goals: 0, xg: 2 }), low)!;
    expect(i.text).toContain("단정하기 이르다");
    expect(i.text).not.toContain("약점이다");
    expect(i.confidence).toBe("low");
  });
});

describe("creationInsight", () => {
  it("도움 < xA → 중립 톤 (동료 마무리 영향)", () => {
    const i = creationInsight(statLine({ fplId: 1, assists: 0, xa: 2 }), ok)!;
    expect(i.id).toBe("creation.under");
    expect(i.tone).toBe("neutral");
  });
  it("도움 > xA", () => {
    expect(creationInsight(statLine({ fplId: 1, assists: 4, xa: 1.7 }), ok)!.id).toBe("creation.over");
  });
  it("xA 부족·차이 작음은 null", () => {
    expect(creationInsight(statLine({ fplId: 1, assists: 3, xa: 1 }), ok)).toBeNull();
    expect(creationInsight(statLine({ fplId: 1, assists: 2, xa: 2.5 }), ok)).toBeNull();
  });
});

describe("headlineInsight", () => {
  it("상위권 지표 2개까지 이름을 댄다", () => {
    const pp = computePercentiles(league[19], league, CTX);
    const h = headlineInsight(pp);
    expect(h.id).toBe("headline.elite");
    expect(h.text).toContain("미드필더");
    expect(h.evidence.length).toBe(3); // 지표 2 + 출전시간
  });
  it("모두 평균권", () => {
    const pp = computePercentiles(league[10], league, CTX);
    expect(headlineInsight(pp).id).toBe("headline.balanced");
  });
  it("하위권", () => {
    const pp = computePercentiles(league[0], league, CTX);
    const h = headlineInsight(pp);
    expect(h.id).toBe("headline.below");
    expect(h.tone).toBe("negative");
  });
  it("표본 부족이면 평가를 미룬다", () => {
    const pp = computePercentiles(statLine({ fplId: 1, minutes: 100 }), league, CTX);
    const h = headlineInsight(pp);
    expect(h.id).toBe("headline.low-sample");
    expect(h.confidence).toBe("low");
  });
  it("비교 데이터가 없으면 그렇게 말한다", () => {
    const pp = computePercentiles(statLine({ fplId: 1 }), [], CTX);
    expect(headlineInsight(pp).id).toBe("headline.no-data");
  });
});

describe("buildInsights", () => {
  it("카드 4개 + 보조 해석, 모든 해석에 근거", () => {
    const p = statLine({ fplId: 1, goals: 1, xg: 4, assists: 5, xa: 2 });
    const pp = computePercentiles(p, league, CTX);
    const r = buildInsights(p, pp);
    expect(r.keyMetrics).toHaveLength(4);
    expect(r.extra.map((i) => i.id)).toEqual(["finishing.under", "creation.over"]);
    for (const i of [r.headline, ...r.keyMetrics.map((k) => k.insight), ...r.extra]) expectEvidence(i);
  });
});
