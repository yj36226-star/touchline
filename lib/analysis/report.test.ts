// 방사형 그래프 + 스카우팅 리포트
import { describe, expect, it } from "vitest";
import { CTX, pool, statLine } from "./__fixtures__/factories";
import { REPORT_MAX_PER_GROUP, RADAR_METRICS } from "./config";
import { computePercentiles } from "./percentiles";
import { buildRadar } from "./radar";
import { buildScoutingReport } from "./scoutingReport";

const league = pool("MID", 20);

/** 공격은 최상위, 수비는 최하위인 미드필더 */
const attacker = statLine({
  fplId: 1,
  goals: 19,
  assists: 19,
  xg: 19,
  xa: 19,
  defensiveContribution: 0,
  recoveries: 0,
  tackles: 0,
  clearancesBlocksInterceptions: 0,
});

describe("buildRadar", () => {
  it("포지션 축 순서, 강점·약점 각 최대 2개, 접근성 라벨", () => {
    const r = buildRadar(computePercentiles(attacker, league, CTX));
    expect(r.axes.map((a) => a.key)).toEqual(RADAR_METRICS.MID);
    expect(r.strengths.length).toBeLessThanOrEqual(2);
    expect(r.weaknesses).toEqual(expect.arrayContaining(["defcon_p90", "recoveries_p90"]));
    expect(r.summary.id).toBe("radar.mixed");
    expect(r.summary.text).toMatch(/약점은 .+다\.$/);
    expect(r.ariaLabel).toContain("방사형 그래프");
    expect(r.summary.evidence.length).toBeGreaterThan(0);
  });
  it("평균권 선수", () => {
    expect(buildRadar(computePercentiles(league[10], league, CTX)).summary.id).toBe("radar.balanced");
  });
  it("데이터 없음: 축은 남기고 해석하지 않음", () => {
    const r = buildRadar(computePercentiles(statLine({ fplId: 1 }), [], CTX));
    expect(r.axes).toHaveLength(RADAR_METRICS.MID.length);
    expect(r.axes.every((a) => a.playerPercentile === null)).toBe(true);
    expect(r.summary.id).toBe("radar.no-data");
    expect(r.summary.confidence).toBe("low");
  });
  it("표본 부족이면 참고용 문구", () => {
    const r = buildRadar(computePercentiles({ ...attacker, minutes: 300 }, league, CTX));
    expect(r.lowSample).toBe(true);
    expect(r.summary.text.startsWith("표본이 적어 참고용이다.")).toBe(true);
  });
});

describe("buildScoutingReport", () => {
  it("강점 ≤3, 약점 ≤2, 묶음당 최대 2개, 모든 항목에 근거", () => {
    const rep = buildScoutingReport(computePercentiles(attacker, league, CTX), CTX);
    expect(rep.strengths.length).toBeLessThanOrEqual(3);
    expect(rep.weaknesses.length).toBeLessThanOrEqual(2);
    expect(rep.strengths.length).toBe(3);
    expect(rep.weaknesses.length).toBe(2);
    const groups = new Map<string, number>();
    for (const s of rep.strengths) groups.set(s.metric.group, (groups.get(s.metric.group) ?? 0) + 1);
    for (const n of groups.values()) expect(n).toBeLessThanOrEqual(REPORT_MAX_PER_GROUP);
    for (const item of [...rep.strengths, ...rep.weaknesses]) expect(item.insight.evidence.length).toBeGreaterThan(0);
    expect(rep.summary.id).toBe("summary.mixed");
    expect(rep.summary.evidence.length).toBe(6); // 5개 항목 + 출전시간
  });
  it("강점과 약점에 같은 지표가 동시에 들어가지 않는다", () => {
    const rep = buildScoutingReport(computePercentiles(attacker, league, CTX), CTX);
    const s = new Set(rep.strengths.map((i) => i.metric.key));
    for (const w of rep.weaknesses) expect(s.has(w.metric.key)).toBe(false);
  });
  it("기준을 넘는 항목이 모자라면 억지로 채우지 않고 안내", () => {
    const rep = buildScoutingReport(computePercentiles(league[10], league, CTX), CTX);
    expect(rep.strengths).toHaveLength(0);
    expect(rep.weaknesses).toHaveLength(0);
    expect(rep.summary.id).toBe("summary.balanced");
    expect(rep.notes.join(" ")).toContain("강점이 없다");
  });
  it("근거 펼치기: 비교군·기간·기준", () => {
    const rep = buildScoutingReport(computePercentiles(attacker, league, CTX), CTX);
    expect(rep.basis.pool.minMinutes).toBe(410);
    expect(rep.basis.gameweeksPlayed).toBe(13);
    expect(rep.basis.criteria.join("\n")).toContain("90분당");
  });
  it("표본 부족: 참고용 안내 + 확신도 low", () => {
    const rep = buildScoutingReport(computePercentiles({ ...attacker, minutes: 300 }, league, CTX), CTX);
    expect(rep.lowSample).toBe(true);
    expect(rep.summary.id).toMatch(/\.low-sample$/);
    expect(rep.summary.confidence).toBe("low");
    expect(rep.notes.join(" ")).toContain("표본 부족");
  });
  it("데이터 없음", () => {
    const rep = buildScoutingReport(computePercentiles(statLine({ fplId: 1 }), [], CTX), CTX);
    expect(rep.summary.id).toBe("summary.no-data");
    expect(rep.strengths).toHaveLength(0);
  });
});
