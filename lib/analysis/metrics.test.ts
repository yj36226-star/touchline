import { describe, expect, it } from "vitest";
import { matches, statLine } from "./__fixtures__/factories";
import {
  formatEurM,
  formatMetric,
  formatNumber,
  formatPercentile,
  formatSigned,
  josa,
  matchTotals,
  metricValue,
  per90,
  seasonTotals,
} from "./metrics";

describe("per90", () => {
  it("90분당 환산", () => {
    expect(per90(3, 270)).toBeCloseTo(1);
  });
  it("출전 0분·음수·null·NaN 은 null", () => {
    expect(per90(3, 0)).toBeNull();
    expect(per90(3, -10)).toBeNull();
    expect(per90(null, 90)).toBeNull();
    expect(per90(Number.NaN, 90)).toBeNull();
  });
});

describe("metricValue", () => {
  it("xGI = xG + xA (90분당)", () => {
    const t = seasonTotals(statLine({ fplId: 1, minutes: 180, xg: 1, xa: 1 }));
    expect(metricValue("xgi_p90", t)).toBeCloseTo(1);
  });
  it("결정력 = (득점 − xG) 90분당", () => {
    const t = seasonTotals(statLine({ fplId: 1, minutes: 90, goals: 1, xg: 1.5 }));
    expect(metricValue("finishing_p90", t)).toBeCloseTo(-0.5);
  });
  it("데이터 누락 지표는 null", () => {
    const t = seasonTotals(statLine({ fplId: 1, tackles: null }));
    expect(metricValue("tackles_p90", t)).toBeNull();
  });
  it("선방률 = 선방 ÷ (선방 + 실점) × 100, 슈팅을 안 받았으면 null", () => {
    expect(metricValue("save_pct", seasonTotals(statLine({ fplId: 1, saves: 3, goalsConceded: 1 })))).toBeCloseTo(75);
    expect(metricValue("save_pct", seasonTotals(statLine({ fplId: 1, saves: 0, goalsConceded: 0 })))).toBeNull();
  });
  it("출전 0분이면 비율 지표도 null", () => {
    expect(metricValue("save_pct", seasonTotals(statLine({ fplId: 1, minutes: 0, saves: 3, goalsConceded: 1 })))).toBeNull();
  });
});

describe("matchTotals", () => {
  it("합산하고, 한 경기라도 값이 없으면 그 지표는 null", () => {
    const ms = matches(3, (i) => ({ goals: 1, xg: i === 1 ? null : 0.5 }));
    const t = matchTotals(ms);
    expect(t.minutes).toBe(270);
    expect(t.goals).toBe(3);
    expect(t.xg).toBeNull();
  });
  it("빈 목록은 0분", () => {
    expect(matchTotals([]).minutes).toBe(0);
  });
});

describe("표기", () => {
  it("formatNumber: null 은 정보 없음, −0 방지", () => {
    expect(formatNumber(null)).toBe("정보 없음");
    expect(formatNumber(-0.001, 2)).toBe("0.00");
  });
  it("formatMetric: 단위 붙이기", () => {
    expect(formatMetric("save_pct", 73)).toBe("73.0%");
    expect(formatMetric("save_pct", null)).toBe("정보 없음");
  });
  it("formatSigned", () => {
    expect(formatSigned(1.234, 1)).toBe("+1.2");
    expect(formatSigned(-1.25, 2)).toBe("−1.25");
    expect(formatSigned(0, 1)).toBe("0.0");
  });
  it("formatPercentile 경계", () => {
    expect(formatPercentile(null)).toBe("비교 불가");
    expect(formatPercentile(50)).toBe("상위 50%");
    expect(formatPercentile(90)).toBe("상위 10%");
    expect(formatPercentile(100)).toBe("상위 1%");
    expect(formatPercentile(49)).toBe("하위 49%");
    expect(formatPercentile(0)).toBe("하위 1%");
  });
  it("formatEurM", () => {
    expect(formatEurM(45_500_000)).toBe("€45.5M");
    expect(formatEurM(60_000_000)).toBe("€60M");
  });
});

describe("josa", () => {
  it("한글 받침", () => {
    expect(josa("득점", "은/는")).toBe("득점은");
    expect(josa("수비 기여", "은/는")).toBe("수비 기여는");
    expect(josa("수비 기여", "이다/다")).toBe("수비 기여다");
    expect(josa("선방", "이다/다")).toBe("선방이다");
  });
  it("ㄹ 받침 + 으로/로", () => {
    expect(josa("결정력", "으로/로")).toBe("결정력으로");
    expect(josa("볼", "으로/로")).toBe("볼로");
  });
  it("숫자: 읽는 소리 기준", () => {
    expect(josa("0.50", "으로/로")).toBe("0.50으로");
    expect(josa("0.42", "으로/로")).toBe("0.42로");
    expect(josa("1.1", "으로/로")).toBe("1.1로");
    expect(josa("3", "은/는")).toBe("3은");
  });
  it("괄호 풀이는 괄호 앞 글자 기준, 영문 약어", () => {
    expect(josa("90분당 xGI(기대 공격포인트)", "은/는")).toBe("90분당 xGI(기대 공격포인트)는");
    expect(josa("90분당 xG(기대득점)", "이/가")).toBe("90분당 xG(기대득점)가");
    expect(josa("73.0%", "으로/로")).toBe("73.0%로");
  });
});
