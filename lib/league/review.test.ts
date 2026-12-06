import { describe, expect, it } from "vitest";
import { predictMatch, type PredMatch } from "./prediction";
import { actualOutcome, reviewMatch, type TeamMatchData } from "./review";

const day = (n: number) => new Date(Date.UTC(2026, 7, 1 + n));
const g = (
  n: number,
  h: number,
  a: number,
  hs: number,
  as: number,
): PredMatch => ({
  date: day(n),
  homeClubId: h,
  awayClubId: a,
  homeScore: hs,
  awayScore: as,
  finished: true,
});
const ms: PredMatch[] = [];
for (let r = 0; r < 4; r++) {
  const b = r * 8;
  ms.push(
    g(b, 1, 2, 3, 1),
    g(b + 1, 3, 4, 2, 0),
    g(b + 2, 2, 1, 1, 2),
    g(b + 3, 4, 3, 0, 2),
  );
  ms.push(
    g(b + 4, 1, 4, 4, 0),
    g(b + 5, 4, 1, 0, 3),
    g(b + 6, 2, 3, 1, 1),
    g(b + 7, 3, 2, 1, 1),
  );
}
const pred = predictMatch(1, 4, ms, day(100))!;
const none: TeamMatchData = { xg: null, shots: null, redCards: 0 };

describe("actualOutcome", () => {
  it("승·무·패", () => {
    expect(actualOutcome(2, 1)).toBe("H");
    expect(actualOutcome(1, 1)).toBe("D");
    expect(actualOutcome(0, 3)).toBe("A");
  });
});

describe("reviewMatch", () => {
  const base = {
    pred,
    homeName: "가",
    awayName: "나",
    seasonDrawRate: 0.25,
    home: none,
    away: none,
  };
  it("맞힌 경기는 hit, 이유가 비지 않는다", () => {
    const r = reviewMatch({ ...base, homeScore: 2, awayScore: 0 });
    expect(r.hit).toBe(true);
    expect(r.reasons.length).toBeGreaterThan(0);
    expect(r.unchecked).toContain("확인하지 못했습니다");
  });
  it("약팀이 이기면 빗나감 + 낮은 확률 사유", () => {
    const r = reviewMatch({ ...base, homeScore: 0, awayScore: 1 });
    expect(r.hit).toBe(false);
    expect(r.actualProb).toBeLessThan(20);
    expect(r.reasons[0]).toContain("드문 결과");
  });
  it("무승부 빗나감에는 무승부 비율 설명", () => {
    const r = reviewMatch({ ...base, homeScore: 1, awayScore: 1 });
    expect(r.reasons.join(" ")).toContain("무승부는 모델이 가장 맞히기 어려운");
    expect(r.reasons.join(" ")).toContain("25%");
  });
  it("xG 대비 득점·퇴장·큰 점수 차를 숫자와 함께 적는다", () => {
    const r = reviewMatch({
      ...base,
      homeScore: 0,
      awayScore: 4,
      home: { xg: 2.6, shots: 14, redCards: 1 },
      away: { xg: 1.5, shots: 6, redCards: 0 },
    });
    const t = r.reasons.join(" ");
    expect(t).toContain("퇴장이 1명");
    expect(t).toContain("기대 득점 2.6");
    expect(t).toContain("4골 차 대승부");
  });
});
