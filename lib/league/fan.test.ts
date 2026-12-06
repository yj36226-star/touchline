import { describe, expect, it } from "vitest";
import {
  buildFanBoard,
  canVote,
  countVotes,
  fanPercents,
  majorityPick,
  resultOf,
  type FanMatch,
  type FanVote,
} from "./fan";

const m = (
  id: number,
  gw: number,
  hs: number | null,
  as: number | null,
): FanMatch => ({
  id,
  gameweek: gw,
  date: new Date(Date.UTC(2026, 8, id)),
  homeScore: hs,
  awayScore: as,
});
// 결과: 1 홈승, 2 무, 3 원정승, 4 홈승 / 5 아직 안 끝남
const matches = [
  m(1, 1, 2, 0),
  m(2, 1, 1, 1),
  m(3, 1, 0, 1),
  m(4, 2, 3, 1),
  m(5, 2, null, null),
];
const v = (
  userId: number,
  nickname: string,
  matchId: number,
  pick: "H" | "D" | "A",
): FanVote => ({ userId, nickname, matchId, pick });
const model = (id: number) =>
  (({ 1: "H", 2: "H", 3: "H", 4: "H", 5: "H" }) as const)[id as 1] ?? null;

describe("집계 기본", () => {
  it("결과·비율·다수", () => {
    expect(resultOf(matches[0])).toBe("H");
    expect(resultOf(matches[4])).toBeNull();
    const c = countVotes([{ pick: "H" }, { pick: "H" }, { pick: "D" }]);
    expect(c).toEqual({ H: 2, D: 1, A: 0, total: 3 });
    const p = fanPercents(c)!;
    expect(p.home + p.draw + p.away).toBe(100);
    expect(majorityPick(c)).toBe("H");
    expect(majorityPick(countVotes([{ pick: "H" }, { pick: "A" }]))).toBeNull();
    expect(fanPercents(countVotes([]))).toBeNull();
  });
  it("킥오프 전·점수 없음일 때만 투표", () => {
    const now = new Date(Date.UTC(2026, 8, 3));
    expect(canVote(matches[3], now)).toBe(false);
    expect(
      canVote({ date: new Date(Date.UTC(2026, 8, 9)), homeScore: null }, now),
    ).toBe(true);
    expect(
      canVote({ date: new Date(Date.UTC(2026, 8, 9)), homeScore: 1 }, now),
    ).toBe(false);
  });
});

describe("buildFanBoard", () => {
  const votes: FanVote[] = [
    v(1, "가", 1, "H"),
    v(1, "가", 2, "D"),
    v(1, "가", 3, "A"),
    v(1, "가", 4, "H"), // 4/4, 모델 2/4 → 격파
    v(2, "나", 1, "H"),
    v(2, "나", 2, "H"),
    v(2, "나", 3, "H"),
    v(2, "나", 4, "H"), // 2/4, 모델 2/4 → 동률
    v(3, "다", 1, "A"),
    v(3, "다", 2, "A"),
    v(3, "다", 3, "H"),
    v(3, "다", 4, "A"), // 0/4 → 모델에 뒤짐
    v(1, "가", 5, "H"), // 안 끝난 경기는 센 안 함
  ];
  it("시즌: 표본 10경기 미만은 순위에서 빠지고, 정보는 all 에 남는다", () => {
    const b = buildFanBoard({
      matches,
      votes,
      modelPick: model,
      gameweek: null,
    });
    expect(b.rows).toHaveLength(0);
    expect(b.all.get(1)!.total).toBe(4);
    expect(b.all.get(1)!.vs).toBe("beat");
    expect(b.all.get(2)!.vs).toBe("tie");
    expect(b.all.get(3)!.vs).toBe("behind");
  });
  it("라운드: 3경기 이상이면 오르고 적중률 순", () => {
    const b = buildFanBoard({ matches, votes, modelPick: model, gameweek: 1 });
    expect(b.rows.map((r) => r.nickname)).toEqual(["가", "나", "다"]);
    expect(b.rows[0]).toMatchObject({ hits: 3, total: 3, streak: 3 });
    expect(b.modelHits).toBe(1);
    expect(b.modelTotal).toBe(3);
  });
  it("연속 적중은 가장 최근 경기부터 센다", () => {
    const b = buildFanBoard({
      matches,
      votes: [
        v(9, "라", 1, "H"),
        v(9, "라", 2, "A"),
        v(9, "라", 3, "A"),
        v(9, "라", 4, "H"),
      ],
      modelPick: model,
      gameweek: null,
    });
    expect(b.all.get(9)!.streak).toBe(1 + 1); // 4번(홈승 적중), 3번(원정승 적중), 2번 빗나감에서 끊김
  });
});
