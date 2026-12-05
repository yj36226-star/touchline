import { describe, expect, it } from "vitest";
import { CTX, pool, statLine } from "./__fixtures__/factories";
import { MIN_POOL_SIZE } from "./config";
import { comparisonPool, computePercentiles, keyMetricPercentiles, percentileRank, sampleInfo } from "./percentiles";

describe("percentileRank", () => {
  it("나보다 나쁜 비율 + 동률의 절반", () => {
    expect(percentileRank(5, [1, 2, 3, 4])).toBe(100);
    expect(percentileRank(0, [1, 2, 3, 4])).toBe(0);
    expect(percentileRank(2, [1, 2, 3, 4])).toBe(38); // (1 + 0.5) / 4
    expect(percentileRank(3, [3, 3, 3, 3])).toBe(50);
  });
  it("낮을수록 좋은 지표는 뒤집는다", () => {
    expect(percentileRank(0, [1, 2, 3, 4], false)).toBe(100);
    expect(percentileRank(5, [1, 2, 3, 4], false)).toBe(0);
  });
  it("비교 대상 없음·NaN 은 null", () => {
    expect(percentileRank(1, [])).toBeNull();
    expect(percentileRank(Number.NaN, [1, 2])).toBeNull();
  });
});

describe("comparisonPool", () => {
  const league = [
    statLine({ fplId: 1, position: "MID", minutes: 410 }),
    statLine({ fplId: 2, position: "MID", minutes: 409 }),
    statLine({ fplId: 3, position: "FWD", minutes: 900 }),
    statLine({ fplId: 4, position: "MID", minutes: 900 }),
  ];
  it("같은 포지션 + 최소 출전시간 이상(경계 포함), 본인 제외", () => {
    expect(comparisonPool(league, "MID", 410, 4).map((s) => s.fplId)).toEqual([1]);
    expect(comparisonPool(league, "MID", 410).map((s) => s.fplId)).toEqual([1, 4]);
  });
});

describe("sampleInfo", () => {
  it("기준 미만이면 표본 부족, 기준과 같으면 충분", () => {
    expect(sampleInfo(409, CTX).lowSample).toBe(true);
    expect(sampleInfo(410, CTX).lowSample).toBe(false);
    expect(sampleInfo(410, CTX).minMinutes).toBe(410);
  });
});

describe("computePercentiles", () => {
  const league = pool("MID", 20);

  it("최상위 선수는 높은 백분위, 비교군 설명을 단다", () => {
    const top = league[19];
    const pp = computePercentiles(top, league, CTX);
    const goals = pp.metrics.find((m) => m.key === "goals_p90")!;
    expect(goals.value).toBeCloseTo(1.9);
    expect(goals.percentile).toBe(100); // 본인 제외 19명 모두보다 높다
    expect(pp.pool.size).toBe(19);
    expect(pp.pool.description).toBe("미드필더 · 410분 이상 · 19명");
    expect(pp.poolTooSmall).toBe(false);
  });

  it("다른 포지션·출전 부족 선수는 비교군에서 빠진다", () => {
    const extra = [statLine({ fplId: 1, position: "FWD", goals: 100 }), statLine({ fplId: 2, minutes: 100, goals: 100 })];
    const pp = computePercentiles(league[0], [...league, ...extra], CTX);
    expect(pp.pool.size).toBe(19);
  });

  it("표본 부족 선수도 백분위는 내되 lowSample 표시", () => {
    const p = statLine({ fplId: 1, minutes: 300, goals: 1 });
    const pp = computePercentiles(p, league, CTX);
    expect(pp.sample.lowSample).toBe(true);
    expect(pp.metrics.find((m) => m.key === "goals_p90")!.percentile).not.toBeNull();
  });

  it("비교군이 MIN_POOL_SIZE 미만이면 백분위 null", () => {
    const small = pool("FWD", MIN_POOL_SIZE - 1);
    const p = statLine({ fplId: 1, position: "FWD", goals: 5 });
    const pp = computePercentiles(p, [...small, p], CTX);
    expect(pp.poolTooSmall).toBe(true);
    expect(pp.metrics.every((m) => m.percentile === null)).toBe(true);
  });

  it("비교군 크기 경계: 정확히 MIN_POOL_SIZE 면 계산", () => {
    const exact = pool("FWD", MIN_POOL_SIZE);
    const p = statLine({ fplId: 1, position: "FWD", goals: 5 });
    expect(computePercentiles(p, exact, CTX).poolTooSmall).toBe(false);
  });

  it("데이터 누락 지표는 값·백분위 null, 표기는 정보 없음", () => {
    const p = statLine({ fplId: 1, position: "DEF", tackles: null });
    const pp = computePercentiles(p, pool("DEF", 20), CTX);
    const t = pp.metrics.find((m) => m.key === "tackles_p90")!;
    expect(t.value).toBeNull();
    expect(t.percentile).toBeNull();
    expect(t.display).toBe("정보 없음");
  });

  it("출전 0분 선수는 모든 값 null", () => {
    const pp = computePercentiles(statLine({ fplId: 1, minutes: 0 }), league, CTX);
    expect(pp.metrics.every((m) => m.value === null && m.percentile === null)).toBe(true);
    expect(pp.sample.lowSample).toBe(true);
  });

  it("비교군 평균과 평균의 백분위를 준다 (방사형 그래프 비교선)", () => {
    const pp = computePercentiles(league[10], league, CTX);
    const g = pp.metrics.find((m) => m.key === "goals_p90")!;
    expect(g.poolMean).toBeGreaterThan(0);
    expect(g.poolMeanPercentile).toBeGreaterThanOrEqual(40);
    expect(g.poolMeanPercentile).toBeLessThanOrEqual(60);
  });

  it("핵심 지표 카드 4개를 config 순서대로", () => {
    const pp = computePercentiles(league[10], league, CTX);
    expect(keyMetricPercentiles(pp).map((m) => m.key)).toEqual(["xgi_p90", "xa_p90", "goals_p90", "defcon_p90"]);
  });

  it("낮을수록 좋은 실점 지표: 덜 실점한 골키퍼가 높은 백분위", () => {
    const gks = pool("GK", 20);
    const best = statLine({ fplId: 1, position: "GK", goalsConceded: 0, saves: 10 });
    const pp = computePercentiles(best, gks, CTX);
    expect(pp.metrics.find((m) => m.key === "goals_conceded_p90")!.percentile).toBe(100);
  });
});
