import { describe, expect, it } from "vitest";
import { analyzeRecord } from "./build-analysis";
import { buildAnalysisRow, pickFeatured } from "./rankings";
import { fakeLeague, fakeMatchStat, fakeRecord, fakeSeason } from "./__fixtures__/player";

const league = fakeLeague();
function row(slug: string, opts: Parameters<typeof fakeRecord>[0] = {}) {
  const base = fakeRecord(opts);
  const rec = { ...base, player: { ...base.player, slug } };
  return buildAnalysisRow(rec, analyzeRecord(rec, league));
}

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
