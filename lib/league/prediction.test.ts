import { describe, expect, it } from "vitest";
import {
  backtest,
  outcomeOf,
  predictMatch,
  type PredMatch,
} from "./prediction";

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

// 가상 리그: 1번 구단은 늘 크게 이기고, 4번 구단은 늘 크게 진다 (구단 1~4)
function league(): PredMatch[] {
  const ms: PredMatch[] = [];
  let n = 0;
  for (let round = 0; round < 4; round++) {
    ms.push(
      g(n++, 1, 2, 3, 1),
      g(n++, 3, 4, 2, 0),
      g(n++, 2, 1, 1, 2),
      g(n++, 4, 3, 0, 2),
    );
    ms.push(
      g(n++, 1, 4, 4, 0),
      g(n++, 4, 1, 0, 3),
      g(n++, 2, 3, 1, 1),
      g(n++, 3, 2, 1, 1),
    );
  }
  return ms;
}

describe("predictMatch", () => {
  const ms = league();
  const future = day(100);
  it("확률 세 값은 정수이고 합이 100", () => {
    const p = predictMatch(1, 4, ms, future)!;
    expect(p.homeWin + p.draw + p.awayWin).toBe(100);
    for (const v of [p.homeWin, p.draw, p.awayWin])
      expect(Number.isInteger(v)).toBe(true);
  });
  it("강한 홈 구단이 약한 원정 구단을 만나면 홈 승이 가장 높다", () => {
    const p = predictMatch(1, 4, ms, future)!;
    expect(outcomeOf(p)).toBe("H");
    expect(p.homeWin).toBeGreaterThan(p.awayWin * 3);
    expect(p.expectedHomeGoals).toBeGreaterThan(p.expectedAwayGoals);
  });
  it("같은 두 구단이라도 홈·원정이 바뀌면 결과가 바뀐다 (홈 이점)", () => {
    const a = predictMatch(2, 3, ms, future)!;
    const b = predictMatch(3, 2, ms, future)!;
    expect(a.homeWin).not.toBe(b.homeWin);
  });
  it("쓸 경기가 10 미만이면 null", () => {
    expect(predictMatch(1, 2, ms.slice(0, 5), future)).toBeNull();
  });
  it("킥오프 이후 경기는 쓰지 않는다 (미래 정보 차단)", () => {
    const early = predictMatch(1, 4, ms, day(14))!;
    const all = predictMatch(1, 4, ms, future)!;
    expect(early.home.games).toBeLessThan(all.home.games);
  });
  it("가장 가능성 큰 점수와 최근 5경기 흐름을 돌려준다", () => {
    const p = predictMatch(1, 4, ms, future)!;
    expect(p.likelyScore.home).toBeGreaterThan(p.likelyScore.away);
    expect(p.home.last5.length).toBeLessThanOrEqual(5);
  });
});

describe("backtest", () => {
  it("지난 경기를 되짚어 적중 비율을 센다", () => {
    const b = backtest(league(), day(200));
    expect(b.games).toBeGreaterThan(5);
    expect(b.hitRate).not.toBeNull();
    expect(b.hitRate!).toBeGreaterThan(0.5);
  });
});
