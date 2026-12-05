import { describe, expect, it } from "vitest";
import { CTX, pool, statLine } from "./__fixtures__/factories";
import { MIN_POOL_SIZE, VALUATION_PAST } from "./config";
import { pastSeasonWeight, previousSeason, scorePastSeason } from "./pastSeason";
import type { PastSeasonLine } from "./types";

const league = pool("MID", 20);

/** pool 의 i 번째 선수와 같은 90분당 수준 */
function past(o: Partial<PastSeasonLine> = {}, i = 15, minutes = 3000): PastSeasonLine {
  const k = minutes / 900;
  return {
    season: "2025/26",
    minutes,
    starts: 30,
    goals: i * k,
    assists: i * k,
    xg: i * k,
    xa: i * k,
    xgi: 2 * i * k,
    yellowCards: 0,
    redCards: 0,
    cleanSheets: 0,
    goalsConceded: 0,
    saves: 0,
    tackles: i * 2 * k,
    recoveries: i * 5 * k,
    clearancesBlocksInterceptions: i * 3 * k,
    defensiveContribution: i * 10 * k,
    ...o,
  };
}

const base = { fplId: 1, position: "MID" as const, currentSeason: CTX.season, gameweeksPlayed: CTX.gameweeksPlayed, league };

describe("previousSeason", () => {
  it("바로 앞 시즌 (세기 경계 포함)", () => {
    expect(previousSeason("2026/27")).toBe("2025/26");
    expect(previousSeason("2000/01")).toBe("1999/00");
    expect(previousSeason("2001/02")).toBe("2000/01");
  });
  it("형식이 다르면 null", () => {
    expect(previousSeason("2026-27")).toBeNull();
    expect(previousSeason("")).toBeNull();
  });
});

describe("scorePastSeason", () => {
  it("지난 시즌 기록이 없으면 쓰지 않고 사유를 남긴다", () => {
    const r = scorePastSeason({ ...base });
    expect(r.used).toBe(false);
    if (!r.used) expect(r.reason).toContain("2025/26");
  });
  it("바로 앞 시즌만 쓴다 (2년 전 시즌은 무시)", () => {
    expect(scorePastSeason({ ...base, pastSeasons: [past({ season: "2024/25" })] }).used).toBe(false);
  });
  it("출전 기준 경계: 899분은 제외, 900분은 사용", () => {
    const under = scorePastSeason({ ...base, pastSeasons: [past({}, 15, VALUATION_PAST.minMinutes - 1)] });
    expect(under.used).toBe(false);
    if (!under.used) expect(under.reason).toContain("900분");
    expect(scorePastSeason({ ...base, pastSeasons: [past({}, 15, VALUATION_PAST.minMinutes)] }).used).toBe(true);
  });
  it("지난 시즌 리그가 없으면 이번 시즌 비교군에 대입한다", () => {
    const r = scorePastSeason({ ...base, pastSeasons: [past()] });
    expect(r.used).toBe(true);
    if (r.used) {
      expect(r.past.poolSource).toBe("current");
      expect(r.past.poolDescription).toContain("이번 시즌 비교군에 대입");
      // pool 15번째 수준 → 상위권 백분위
      expect(r.past.score).toBeGreaterThan(60);
    }
  });
  it("지난 시즌 리그가 충분하면 그 비교군을 쓰고, 모자라면 이번 시즌 비교군으로 돌아간다", () => {
    const pastLeague = pool("MID", MIN_POOL_SIZE, 5000, 3000);
    const r = scorePastSeason({ ...base, pastSeasons: [past()], pastLeague });
    expect(r.used && r.past.poolSource).toBe("past");
    const small = scorePastSeason({ ...base, pastSeasons: [past()], pastLeague: pastLeague.slice(0, MIN_POOL_SIZE - 1) });
    expect(small.used && small.past.poolSource).toBe("current");
  });
  it("두 비교군 모두 부족하면 쓰지 않는다", () => {
    const r = scorePastSeason({ ...base, league: league.slice(0, 3), pastSeasons: [past()] });
    expect(r.used).toBe(false);
    if (!r.used) expect(r.reason).toContain("비교군 부족");
  });
  it("그 시즌에 집계되지 않은 지표(null)는 0 으로 보지 않고 빼며, 남은 지표가 2개 미만이면 쓰지 않는다", () => {
    // MID 핵심 지표: xGI·xA·득점·수비 기여 → xG·xA·수비 기여 null 이면 득점 1개만 남는다
    const old = past({ xg: null, xa: null, xgi: null, defensiveContribution: null });
    const r = scorePastSeason({ ...base, pastSeasons: [old] });
    expect(r.used).toBe(false);
    // 수비 기여만 null 이면 3개로 계산
    const r2 = scorePastSeason({ ...base, pastSeasons: [past({ defensiveContribution: null })] });
    expect(r2.used).toBe(true);
    if (r2.used) expect(r2.past.metrics.filter((m) => m.percentile !== null)).toHaveLength(3);
  });
  it("비교군에서 선수 본인은 뺀다", () => {
    const me = statLine({ fplId: 1, position: "MID", minutes: 1170 });
    const r = scorePastSeason({ ...base, league: [...league, me], pastSeasons: [past()] });
    expect(r.used && r.past.poolDescription).toContain(`${league.length}명`);
  });
});

describe("pastSeasonWeight", () => {
  it("지난 시즌 1분 = 이번 시즌 0.5분: 시즌이 진행될수록 비중이 줄어든다", () => {
    expect(pastSeasonWeight(1170, 3000, true)).toBeCloseTo(1500 / 2670, 5);
    expect(pastSeasonWeight(3420, 3000, true)).toBeCloseTo(1500 / 4920, 5);
    expect(pastSeasonWeight(3420, 3000, true)).toBeLessThan(pastSeasonWeight(1170, 3000, true));
  });
  it("최대 비중을 넘지 않는다", () => {
    expect(pastSeasonWeight(205, 3400, true)).toBe(VALUATION_PAST.maxWeight);
  });
  it("이번 시즌 점수가 없으면 지난 시즌만 (100%), 둘 다 0분이면 0", () => {
    expect(pastSeasonWeight(100, 3000, false)).toBe(1);
    expect(pastSeasonWeight(0, 0, true)).toBe(0);
  });
});
