import { describe, expect, it } from "vitest";
import { analyzeRecord } from "./build-analysis";
import { buildAnalysisRow, estimateRows, excludedFromValueRank, pickFeatured, rankValue } from "./rankings";
import { fakeLeague, fakeMatchStat, fakeRecord, fakeSeason } from "./__fixtures__/player";

const league = fakeLeague();
const transfer = (fee: number | null, type: "PERMANENT" | "LOAN" | "FREE" = "PERMANENT") => ({
  date: new Date("2025-07-01T00:00:00Z"),
  fee,
  currency: fee === null ? null : "EUR",
  type,
  sourceUrl: "https://example.org/fake",
  sourceName: "가상 구단 발표",
  fromClub: null,
  toClub: null,
});

function row(slug: string, opts: Parameters<typeof fakeRecord>[0] = {}) {
  const base = fakeRecord(opts);
  const rec = { ...base, player: { ...base.player, slug } };
  return buildAnalysisRow(rec, analyzeRecord(rec, league));
}

describe("가성비 순위", () => {
  it("이적료가 있는 선수만 €1M당 공격포인트 내림차순, 나머지는 이유와 함께 제외", () => {
    const rows = [
      row("a", { season: fakeSeason({ goals: 5, assists: 5 }), transfers: [transfer(20_000_000)] }), // 0.5
      row("b", { season: fakeSeason({ goals: 5, assists: 5 }), transfers: [transfer(10_000_000)] }), // 1.0
      row("c", { season: fakeSeason(), transfers: [transfer(null)] }),
      row("d", { season: fakeSeason({ minutes: 100 }), transfers: [transfer(5_000_000)] }), // 표본 부족
      row("e"), // 시즌 기록 없음
    ];
    expect(rankValue(rows).map((r) => [r.player.slug, r.rank])).toEqual([
      ["b", 1],
      ["a", 2],
    ]);
    const ex = excludedFromValueRank(rows);
    expect(ex.map((e) => e.row.player.slug)).toEqual(["c", "d", "e"]);
    expect(ex.find((e) => e.row.player.slug === "d")?.reason).toContain("표본 부족");
    expect(ex.every((e) => e.reason.length > 0)).toBe(true);
  });
});

describe("주목할 선수", () => {
  it("최근 5경기가 시즌보다 좋아진 선수만 고른다", () => {
    const m = (d: string, xg: number) => fakeMatchStat({ date: d, home: true, ours: 1, theirs: 0, xg, xa: xg / 2 });
    const rising = [m("2026-08-01", 0), m("2026-08-08", 0), m("2026-08-15", 0), m("2026-08-22", 0), m("2026-08-29", 0), m("2026-09-05", 0), m("2026-09-12", 0), m("2026-09-19", 0)]
      .concat([m("2026-10-01", 1), m("2026-10-08", 1), m("2026-10-15", 1), m("2026-10-22", 1), m("2026-10-29", 1)])
      .reverse();
    const flat = Array.from({ length: 13 }, (_, i) => m(`2026-${String(8 + Math.floor(i / 4)).padStart(2, "0")}-${String(1 + (i % 4) * 7).padStart(2, "0")}`, 0.3)).reverse();
    const rows = [row("rising", { season: fakeSeason(), matchStats: rising }), row("flat", { season: fakeSeason(), matchStats: flat }), row("none")];
    const featured = pickFeatured(rows);
    expect(featured.map((r) => r.player.slug)).toEqual(["rising"]);
    expect(featured[0].form.insight.evidence.length).toBeGreaterThan(0);
  });
});

describe("선수별 추정가치 표", () => {
  it("추정값 순이 아니라 구단 → 이름 순 (순위처럼 읽히지 않게)", () => {
    const mk = (slug: string, nameKo: string, club: string, minutes: number) => {
      const base = fakeRecord({ season: fakeSeason({ minutes }) });
      const currentClub = { ...base.player.currentClub!, nameKo: club };
      return row(slug, { ...base, player: { ...base.player, nameKo, currentClub } });
    };
    const rows = [mk("c", "다", "나 구단", 1200), mk("a", "가", "나 구단", 500), mk("b", "나", "가 구단", 900)];
    expect(estimateRows(rows).map((r) => r.player.slug)).toEqual(["b", "a", "c"]);
  });
});
