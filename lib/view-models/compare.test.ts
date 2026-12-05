// 선수 비교 보기 모델. 가상 선수·가상 리그(실제 기록 아님)로 경계값을 확인한다.
import { describe, expect, it } from "vitest";
import type { SeasonStatLine } from "@/lib/analysis";
import type { LeagueData } from "./build-analysis";
import { betterSide, buildComparePage, compareHref, readSlug } from "./compare";
import type { PlayerRecord } from "./records";

const CLUB = { id: 1, nameKo: "가상 구단", nameEn: "Fake FC", shortName: "ARS", color: "#C00" };

function player(slug: string, fplId: number | null, position: PlayerRecord["position"], nameKo = slug): PlayerRecord {
  return {
    id: fplId ?? 9999,
    slug,
    nameKo,
    nameEn: slug,
    birthDate: null,
    nationality: null,
    nationalTeam: null,
    fplId,
    position,
    positionDetail: null,
    foot: null,
    currentClubId: 1,
    currentClub: CLUB,
    photo: null,
  };
}

function line(fplId: number, position: SeasonStatLine["position"], minutes: number, goals: number, xg = goals): SeasonStatLine {
  return {
    fplId,
    position,
    minutes,
    starts: Math.floor(minutes / 90),
    goals,
    assists: 1,
    xg,
    xa: 1,
    xgi: xg + 1,
    yellowCards: 0,
    redCards: 0,
    cleanSheets: 2,
    goalsConceded: 10,
    saves: position === "GK" ? 30 : 0,
    tackles: 10,
    recoveries: 20,
    clearancesBlocksInterceptions: 10,
    defensiveContribution: 30,
  };
}

// 미드필더 비교군 14명 + 골키퍼 1명
const pool: SeasonStatLine[] = Array.from({ length: 14 }, (_, i) => line(100 + i, "MID", 900, i % 5));
const LEAGUE: LeagueData = {
  season: "2099/00",
  league: [...pool, line(1, "MID", 1000, 6), line(2, "MID", 1000, 2), line(3, "MID", 30, 1), line(4, "GK", 1000, 0)],
  ctx: { season: "2099/00", gameweeksPlayed: 13, asOf: "2099-12-01" },
};
const PLAYERS = [
  player("mid-a", 1, "MID", "가상 미드필더 갑"),
  player("mid-b", 2, "MID", "가상 미드필더 을"),
  player("mid-low", 3, "MID", "가상 미드필더 병"),
  player("gk", 4, "GK", "가상 골키퍼"),
  player("no-fpl", null, "MID", "가상 미드필더 정"),
];

const page = (a: string | null, b: string | null, league: LeagueData | null = LEAGUE) => buildComparePage({ players: PLAYERS, league, a, b });

describe("주소 처리", () => {
  it("readSlug: 배열이면 첫 값, 빈 값·너무 긴 값은 버린다", () => {
    expect(readSlug(["x", "y"])).toBe("x");
    expect(readSlug("  ")).toBeNull();
    expect(readSlug("a".repeat(101))).toBeNull();
    expect(readSlug(undefined)).toBeNull();
  });
  it("compareHref: a·b 유지", () => {
    expect(compareHref("x", "y")).toBe("/compare?a=x&b=y");
    expect(compareHref(null, "y")).toBe("/compare?b=y");
    expect(compareHref(null, null)).toBe("/compare");
  });
});

describe("선수 비교 보기 모델", () => {
  it("아무도 고르지 않으면 빈 안내", () => {
    expect(page(null, null).result.kind).toBe("empty");
  });

  it("같은 포지션 두 선수: 지표마다 두 수치·백분위·우세, 기준 표기", () => {
    const r = page("mid-a", "mid-b").result;
    if (r.kind !== "ready") throw new Error(r.kind);
    expect(r.positionLabel).toBe("미드필더");
    const goals = r.metrics.find((m) => m.key === "goals_p90")!;
    expect(goals.a.valueText).toBe("0.54");
    expect(goals.b.valueText).toBe("0.18");
    expect(goals.a.percentileText).toMatch(/^같은 포지션 (상위|하위) \d+%$/);
    expect(goals.better).toBe("a");
    expect(goals.betterText).toBe("가상 미드필더 갑 우세");
    // 같은 값이면 "같음"
    const assists = r.metrics.find((m) => m.key === "assists_p90")!;
    expect(assists.better).toBe("same");
    expect(r.radar?.axes.length).toBe(6);
    expect(r.basis.join(" ")).toContain("410분");
    expect(r.basis.join(" ")).toContain("90분당");
    expect(r.caution).toBeNull();
  });

  it("두 번째 목록은 첫 번째 선수와 같은 포지션만", () => {
    const p = page("mid-a", null).picker;
    const slugs = p.bGroups.flatMap((g) => g.options.map((o) => o.slug));
    expect(slugs).not.toContain("gk");
    expect(p.bFilterNote).toContain("미드필더");
    expect(p.aGroups.flatMap((g) => g.options.map((o) => o.slug))).toContain("gk");
  });

  it("다른 포지션이면 이유와 같은 포지션 선수 안내", () => {
    const r = page("mid-a", "gk").result;
    if (r.kind !== "notice") throw new Error(r.kind);
    expect(r.title).toBe("포지션이 달라 비교하지 않습니다");
    expect(r.message).toContain("미드필더");
    expect(r.message).toContain("골키퍼");
    expect(r.suggestions.every((s) => s.href.startsWith("/compare?a=mid-a&b="))).toBe(true);
    expect(r.suggestions.map((s) => s.href)).not.toContain("/compare?a=mid-a&b=gk");
  });

  it("출전 극소 선수: 백분위·우세 표시 보류, 주의 문구", () => {
    const r = page("mid-a", "mid-low").result;
    if (r.kind !== "ready") throw new Error(r.kind);
    expect(r.b.ratingWithheld).toBe(true);
    expect(r.b.lowSample).toBe(true);
    expect(r.metrics.every((m) => m.better === null)).toBe(true);
    expect(r.metrics[0].b.percentileText).toBe("평가 보류 (출전 부족)");
    expect(r.caution).toContain("가상 미드필더 병은");
  });

  it("한 명만, 같은 선수, 없는 선수, 기록 없는 선수", () => {
    expect(page("mid-a", null).result).toMatchObject({ kind: "notice", title: "비교할 선수를 한 명 더 골라 주세요" });
    expect(page(null, "mid-b").result).toMatchObject({ kind: "notice" });
    expect(page("mid-a", "mid-a").result).toMatchObject({ kind: "notice", title: "같은 선수를 두 번 골랐습니다" });
    expect(page("nope", "mid-a").result).toMatchObject({ kind: "notice", title: "선수를 찾을 수 없습니다" });
    expect(page("mid-a", "no-fpl").result).toMatchObject({ kind: "notice", title: "비교할 기록이 없습니다" });
    expect(page("mid-a", "mid-b", null).result).toMatchObject({ kind: "notice", title: "비교할 기록이 없습니다" });
  });
});

describe("betterSide", () => {
  const m = (value: number | null, display: string, higherIsBetter = true) =>
    ({ value, display, higherIsBetter }) as Parameters<typeof betterSide>[0];
  it("낮을수록 좋은 지표는 작은 쪽이 우세", () => {
    expect(betterSide(m(1.2, "1.20", false), m(0.8, "0.80", false), { a: false, b: false }).better).toBe("b");
  });
  it("값이 없으면 비교하지 않음", () => {
    expect(betterSide(m(null, "정보 없음"), m(1, "1.00"), { a: false, b: false }).better).toBeNull();
  });
});
