import { describe, expect, it } from "vitest";
import { fixture } from "../sources/__fixtures__/load";
import { fplFixtureSchema } from "../sources/fpl";
import { z } from "zod";
import { computeStandings, type StandingsMatch } from "./standings";

const clubs = [
  { id: 1, name: "Arsenal" },
  { id: 2, name: "Chelsea" },
  { id: 3, name: "Liverpool" },
  { id: 4, name: "Man Utd" },
];
const m = (
  home: number,
  away: number,
  hs: number | null,
  as: number | null,
  day: number,
  finished = true,
): StandingsMatch => ({
  homeClubId: home,
  awayClubId: away,
  homeScore: hs,
  awayScore: as,
  finished,
  date: new Date(Date.UTC(2026, 7, day)),
  gameweek: day,
});

describe("computeStandings", () => {
  it("승·무·패, 득실, 승점을 센다", () => {
    const t = computeStandings(clubs, [
      m(1, 2, 2, 0, 1),
      m(3, 4, 1, 1, 1),
      m(2, 3, 0, 3, 2),
    ]);
    const row = (id: number) => t.find((r) => r.clubId === id)!;
    expect(row(1)).toMatchObject({
      played: 1,
      won: 1,
      points: 3,
      goalsFor: 2,
      goalsAgainst: 0,
      goalDifference: 2,
      rank: 2,
    });
    expect(row(3)).toMatchObject({
      played: 2,
      won: 1,
      drawn: 1,
      points: 4,
      rank: 1,
    });
    expect(row(2)).toMatchObject({
      played: 2,
      lost: 2,
      points: 0,
      goalDifference: -5,
      rank: 4,
    });
    expect(row(4)).toMatchObject({ played: 1, drawn: 1, points: 1, rank: 3 });
  });

  it("끝나지 않은 경기·스코어 없는 경기는 세지 않는다", () => {
    const t = computeStandings(clubs, [
      m(1, 2, 2, 0, 1, false),
      m(3, 4, null, null, 1, true),
    ]);
    expect(t.every((r) => r.played === 0)).toBe(true);
    expect(t.map((r) => r.rank)).toEqual([1, 1, 1, 1]); // 전부 완전 동률
  });

  it("목록에 없는 구단이 낀 경기는 무시한다", () => {
    const t = computeStandings(clubs, [m(1, 99, 5, 0, 1)]);
    expect(t.find((r) => r.clubId === 1)!.played).toBe(0);
    expect(t).toHaveLength(4);
  });

  it("승점 같으면 득실차 → 다득점", () => {
    // 1: 3-0 승, 2: 1-0 승 + 상대 패배 / 3: 4-1 승 (득실 3, 다득점 4)
    const t = computeStandings(clubs, [m(1, 4, 3, 0, 1), m(3, 2, 4, 1, 2)]);
    expect(t.slice(0, 2).map((r) => r.clubId)).toEqual([3, 1]); // 득실 같음(3) → 다득점 4 > 3
  });

  it("1~3차 기준이 같으면 맞대결 승점으로 가른다", () => {
    // 1과 2: 각각 1승 1패, 득실·다득점 같게. 맞대결은 2가 이김
    const t = computeStandings(clubs, [
      m(2, 1, 1, 0, 1),
      m(1, 3, 1, 0, 2),
      m(4, 2, 1, 0, 3),
    ]);
    const r1 = t.find((r) => r.clubId === 1)!;
    const r2 = t.find((r) => r.clubId === 2)!;
    expect([r1.points, r1.goalDifference, r1.goalsFor]).toEqual([
      r2.points,
      r2.goalDifference,
      r2.goalsFor,
    ]);
    expect(r2.rank).toBeLessThan(r1.rank);
    expect(r1.tiedWith).toEqual([]);
  });

  it("맞대결 승점도 같으면 맞대결 원정 다득점", () => {
    // 1-2 홈앤어웨이 1-1(2 원정 1골), 2-1 2-2(1 원정 2골) → 1 이 위
    const t = computeStandings(clubs, [m(1, 2, 1, 1, 1), m(2, 1, 2, 2, 2)]);
    expect(t.slice(0, 2).map((r) => r.clubId)).toEqual([1, 2]);
    expect(t[0].rank).toBe(1);
    expect(t[1].rank).toBe(2);
  });

  it("모든 기준이 같으면 같은 순위 + tiedWith, 표시는 이름순", () => {
    // 네 팀 모두 1무 1:1 → 1~3차 같음. 동률 묶음 안 맞대결 승점은 모두 1, 원정 득점은 2·4 가 1골
    const t = computeStandings(clubs, [m(1, 2, 1, 1, 1), m(3, 4, 1, 1, 1)]);
    expect(t.map((r) => r.clubId)).toEqual([2, 4, 1, 3]); // Chelsea < Man Utd, Arsenal < Liverpool
    expect(t.map((r) => r.rank)).toEqual([1, 1, 3, 3]);
    expect(t.find((r) => r.clubId === 2)!.tiedWith).toEqual([4]);
    expect(t.find((r) => r.clubId === 1)!.tiedWith).toEqual([3]);
  });

  it("form: 최근 경기부터 최대 5경기", () => {
    const games = [
      m(1, 2, 1, 0, 1),
      m(1, 3, 0, 0, 2),
      m(4, 1, 2, 0, 3),
      m(1, 2, 3, 1, 4),
      m(3, 1, 0, 1, 5),
      m(1, 4, 0, 1, 6),
    ];
    const t = computeStandings(clubs, games);
    expect(t.find((r) => r.clubId === 1)!.form).toEqual([
      "L",
      "W",
      "W",
      "L",
      "D",
    ]);
    // 입력 순서가 섞여도 날짜순으로 계산
    const shuffled = computeStandings(clubs, [...games].reverse());
    expect(shuffled.find((r) => r.clubId === 1)!.form).toEqual([
      "L",
      "W",
      "W",
      "L",
      "D",
    ]);
  });

  it("upToGameweek·upTo 로 특정 시점 순위표", () => {
    const games = [m(1, 2, 1, 0, 1), m(2, 1, 3, 0, 2)];
    expect(
      computeStandings(clubs, games, { upToGameweek: 1 }).find(
        (r) => r.clubId === 1,
      )!.points,
    ).toBe(3);
    expect(
      computeStandings(clubs, games, {
        upTo: new Date(Date.UTC(2026, 7, 1, 12)),
      }).find((r) => r.clubId === 2)!.points,
    ).toBe(0);
    expect(
      computeStandings(clubs, games).find((r) => r.clubId === 2)!.points,
    ).toBe(3);
  });

  it("FPL fixtures 픽스처로 20개 구단 표를 만든다 (경기 수·승점 합 검증)", () => {
    const fixtures = z
      .array(fplFixtureSchema)
      .parse(fixture("fpl-fixtures.json"));
    const teamIds = [...new Set(fixtures.flatMap((f) => [f.team_h, f.team_a]))];
    const t = computeStandings(
      teamIds.map((id) => ({ id, name: String(id) })),
      fixtures.map((f) => ({
        homeClubId: f.team_h,
        awayClubId: f.team_a,
        homeScore: f.team_h_score,
        awayScore: f.team_a_score,
        finished: f.finished,
        date: f.kickoff_time,
        gameweek: f.event,
      })),
    );
    const done = fixtures.filter((f) => f.finished && f.team_h_score !== null);
    expect(t.reduce((s, r) => s + r.played, 0)).toBe(done.length * 2);
    const draws = done.filter((f) => f.team_h_score === f.team_a_score).length;
    expect(t.reduce((s, r) => s + r.points, 0)).toBe(
      (done.length - draws) * 3 + draws * 2,
    );
    expect(t.reduce((s, r) => s + r.goalDifference, 0)).toBe(0);
    for (let i = 1; i < t.length; i++)
      expect(t[i - 1].points).toBeGreaterThanOrEqual(t[i].points);
  });
});
