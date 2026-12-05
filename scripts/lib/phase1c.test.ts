// Phase 1c: 경기별 기록의 팀 판별, 지난 시즌 합계 변환, 계약 만료일 값
import { describe, expect, it } from "vitest";
import { fixture } from "../../lib/sources/__fixtures__/load";
import { elementSummarySchema } from "../../lib/sources/fpl";
import { contractUntilValue } from "./importContent";
import { matchStatTeams, seasonHistoryRow } from "./steps";

describe("matchStatTeams", () => {
  const clubIdByFpl = new Map([
    [1, 101],
    [7, 107],
  ]);
  const match = { homeClubId: 101, awayClubId: 107 };
  it("홈 경기면 홈 팀으로, 상대는 원정 팀", () => {
    expect(matchStatTeams({ was_home: true, opponent_team: 7 }, match, clubIdByFpl)).toEqual({ clubId: 101, opponentClubId: 107 });
  });
  it("원정 경기면 원정 팀으로", () => {
    expect(matchStatTeams({ was_home: false, opponent_team: 1 }, match, clubIdByFpl)).toEqual({ clubId: 107, opponentClubId: 101 });
  });
  it("상대 팀이 경기 정보와 다르면 null (지어내지 않음)", () => {
    expect(matchStatTeams({ was_home: true, opponent_team: 1 }, match, clubIdByFpl)).toBeNull();
    expect(matchStatTeams({ was_home: true, opponent_team: 99 }, match, clubIdByFpl)).toBeNull();
  });
});

describe("seasonHistoryRow: FPL 이 집계하지 않은 지표는 0 대신 null", () => {
  const past = elementSummarySchema.parse(fixture("fpl-element-summary-past.json")).history_past;
  const row = (season: string) => seasonHistoryRow(past.find((h) => h.season_name === season)!);

  it("2021/22: xG·xA·선발·수비 지표 모두 null, 골·출전시간은 그대로", () => {
    const r = row("2021/22");
    expect(r.xg).toBeNull();
    expect(r.xa).toBeNull();
    expect(r.xgi).toBeNull();
    expect(r.starts).toBeNull();
    expect(r.defensiveContribution).toBeNull();
    expect(r.tackles).toBeNull();
    expect(r.minutes).toBeGreaterThan(0);
    expect(r.goals).toBeTypeOf("number");
  });

  it("2022/23~2023/24: xG·선발 있음, 수비 지표 null", () => {
    const r = row("2023/24");
    expect(r.xg).toBeTypeOf("number");
    expect(r.starts).toBeGreaterThan(0);
    expect(r.defensiveContribution).toBeNull();
    expect(r.recoveries).toBeNull();
  });

  it("2024/25: 수비 기여 있음, 태클·볼 회수·CBI null", () => {
    const r = row("2024/25");
    expect(r.defensiveContribution).toBeTypeOf("number");
    expect(r.tackles).toBeNull();
    expect(r.clearancesBlocksInterceptions).toBeNull();
  });

  it("2025/26: 모든 지표", () => {
    const r = row("2025/26");
    expect(r.tackles).toBeTypeOf("number");
    expect(r.recoveries).toBeTypeOf("number");
    expect(r.season).toBe("2025/26");
    expect(r.source).toBe("fpl");
  });
});

describe("contractUntilValue", () => {
  it("연도만 발표 → 정밀도 9 (날짜를 지어내지 않는다)", () => {
    expect(contractUntilValue("2028")).toEqual({ date: new Date("2028-01-01T00:00:00Z"), precision: 9 });
  });
  it("날짜 발표 → 정밀도 11", () => {
    expect(contractUntilValue("2028-06-30")).toEqual({ date: new Date("2028-06-30T00:00:00Z"), precision: 11 });
  });
  it("없는 날짜는 오류", () => {
    expect(() => contractUntilValue("2028-02-30")).toThrow();
  });
});
