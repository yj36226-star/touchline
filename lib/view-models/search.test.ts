import { describe, expect, it } from "vitest";
import { groupByClub, searchPlayers } from "./search";
import type { PlayerSummaryView } from "./player";

const mk = (slug: string, nameKo: string | null, nameEn: string, club: string | null): PlayerSummaryView => ({
  slug,
  nameKo,
  nameEn,
  initials: "XX",
  club: club ? { nameKo: club, shortName: club, color: "#000" } : null,
  positionLabel: "미드필더",
  photoUrl: null,
});

const players = [
  mk("test-one", "가상 하나", "Tëst Øne", "A"),
  mk("test-two", "가상 둘", "Test Two", "B"),
  mk("test-three", null, "Third Person", null),
];

describe("searchPlayers", () => {
  it("빈 검색어는 전체", () => {
    expect(searchPlayers(players, "  ")).toHaveLength(3);
    expect(searchPlayers(players, undefined)).toHaveLength(3);
  });
  it("한글 이름, 띄어쓰기 무시", () => {
    expect(searchPlayers(players, "가상하나").map((p) => p.slug)).toEqual(["test-one"]);
  });
  it("영문은 발음 기호·대소문자 무시", () => {
    expect(searchPlayers(players, "test one").map((p) => p.slug)).toEqual(["test-one"]);
    expect(searchPlayers(players, "THIRD").map((p) => p.slug)).toEqual(["test-three"]);
  });
  it("결과 없음", () => {
    expect(searchPlayers(players, "없는선수")).toEqual([]);
  });
});

describe("groupByClub", () => {
  it("구단 없는 선수는 마지막 묶음", () => {
    const groups = groupByClub([players[2], players[0], players[1]]);
    expect(groups.map((g) => g.club?.nameKo ?? null)).toEqual(["A", "B", null]);
  });
});
