import { describe, expect, it } from "vitest";
import { CTX, matches, pool } from "./__fixtures__/factories";
import {
  estimateToValuationInput,
  parseMatchExtra,
  toMatchLine,
  toSeasonContext,
  toTransferRecord,
  type PlayerMatchStatRow,
} from "./adapters";
import { analyzePlayer } from "./index";

const row = (o: Partial<PlayerMatchStatRow> = {}): PlayerMatchStatRow => ({
  matchId: 7,
  minutes: 90,
  goals: 1,
  assists: 0,
  shots: null,
  xg: 0.4,
  xa: 0.1,
  yellowCards: 0,
  redCards: 0,
  extra: JSON.stringify({ starts: 1, cleanSheets: 1, goalsConceded: 0, saves: 2, defensiveContribution: 11 }),
  match: {
    date: new Date("2026-11-30T15:00:00.000Z"),
    gameweek: 13,
    homeClubId: 1,
    awayClubId: 2,
    homeScore: 2,
    awayScore: 0,
    homeClub: { shortName: "ARS" },
    awayClub: { shortName: "CHE" },
  },
  ...o,
});

describe("toMatchLine", () => {
  it("홈 경기: 상대·스코어·extra 필드", () => {
    const m = toMatchLine(row(), 1);
    expect(m).toMatchObject({
      home: true,
      opponent: "CHE",
      teamScore: 2,
      opponentScore: 0,
      starts: 1,
      cleanSheet: true,
      defensiveContribution: 11,
      date: "2026-11-30T15:00:00.000Z",
    });
  });
  it("원정 경기", () => {
    expect(toMatchLine(row(), 2)).toMatchObject({ home: false, opponent: "ARS", teamScore: 0, opponentScore: 2 });
  });
  it("소속 구단을 모르면 홈/원정·상대·스코어 null", () => {
    expect(toMatchLine(row(), null)).toMatchObject({ home: null, opponent: null, teamScore: null });
  });
  it("extra 가 없거나 깨졌으면 해당 필드 null", () => {
    expect(toMatchLine(row({ extra: null }), 1).saves).toBeNull();
    expect(toMatchLine(row({ extra: "{not json" }), 1).cleanSheet).toBeNull();
    expect(parseMatchExtra("[1,2]")).toEqual({});
    expect(toMatchLine(row({ extra: JSON.stringify({ saves: "3" }) }), 1).saves).toBeNull();
  });
});

describe("기타 변환", () => {
  it("toTransferRecord: 날짜를 YYYY-MM-DD 로", () => {
    expect(
      toTransferRecord({
        date: new Date("2025-07-01T00:00:00.000Z"),
        fee: 1,
        currency: "EUR",
        type: "PERMANENT",
        sourceUrl: "https://example.com",
        sourceName: "x",
      }).date,
    ).toBe("2025-07-01");
  });
  it("toSeasonContext: 끝난 라운드 최댓값, 없으면 0", () => {
    expect(toSeasonContext("2026/27", [1, 13, null, 12], new Date("2026-12-05T03:00:00Z"))).toEqual(CTX);
    expect(toSeasonContext("2026/27", [], "2026-08-01").gameweeksPlayed).toBe(0);
  });
});

describe("analyzePlayer (통합)", () => {
  it("모든 섹션을 만들고 DB 저장 입력으로 바꿀 수 있다", () => {
    const league = pool("MID", 20);
    const player = { ...league[15], fplId: 1, minutes: 1100 };
    const a = analyzePlayer({ player, league, ctx: CTX, matches: matches(12, () => ({ goals: 1 })), birthDate: "2001-03-03" });
    expect(a.keyMetrics).toHaveLength(4);
    expect(a.recentMatches).toHaveLength(5);
    expect(a.eventSplits).toEqual([]);
    expect(a.valuation.available).toBe(true);
    if (a.valuation.available) {
      const input = estimateToValuationInput(42, a.valuation);
      expect(input).toMatchObject({ playerId: 42, type: "estimate", calcVersion: "v0.1-draft" });
      expect(input.amountLow).toBeLessThanOrEqual(input.amountHigh);
    }
    expect(a.value.pointsPerMillion).toBeNull();
  });
});
