import { describe, expect, it } from "vitest";
import { fixture } from "../../lib/sources/__fixtures__/load";
import { bootstrapSchema } from "../../lib/sources/fpl";
import { deriveShortName, parseIsoDate, selectSeedTargets, slugify } from "./select";

const boot = bootstrapSchema.parse(fixture("fpl-bootstrap.json"));

const opts = (over: Partial<Parameters<typeof selectSeedTargets>[1]> = {}) => ({
  clubs: ["ARS", "CHE", "LIV", "MUN"],
  goalkeepers: 1,
  outfield: 4,
  minForwards: 0,
  excludedStatus: ["u", "n"],
  ...over,
});
const teamId = (s: string) => boot.teams.find((x) => x.short_name === s)!.id;

describe("시드 대상 선정: 골키퍼 1 + 필드 상위 4", () => {
  it("빅4 × 5 = 20명, 구단별 골키퍼 정확히 1명", () => {
    const { targets, missingClubs, shortages } = selectSeedTargets(boot, opts());
    expect(missingClubs).toEqual([]);
    expect(shortages).toEqual([]);
    expect(targets).toHaveLength(20);
    for (const c of ["ARS", "CHE", "LIV", "MUN"]) {
      const mine = targets.filter((t) => t.team === teamId(c));
      expect(mine.filter((t) => t.element_type === 1)).toHaveLength(1);
      expect(mine.filter((t) => t.element_type !== 1)).toHaveLength(4);
    }
  });

  it("필드 4명은 골키퍼를 뺀 출전시간 상위 4명", () => {
    const { targets } = selectSeedTargets(boot, opts({ clubs: ["ARS"] }));
    const expected = boot.elements
      .filter((e) => e.team === teamId("ARS") && e.element_type !== 1 && e.minutes > 0 && !["u", "n"].includes(e.status))
      .sort((a, b) => b.minutes - a.minutes || b.starts - a.starts || a.id - b.id)
      .slice(0, 4)
      .map((e) => e.id);
    expect(targets.filter((t) => t.element_type !== 1).map((t) => t.id)).toEqual(expected);
  });

  it("최소 공격수 수: 부족하면 출전시간이 가장 적은 비공격수를 공격수로 바꾼다", () => {
    const team = boot.teams.find((t) => t.short_name === "CHE")!;
    const base = boot.elements.find((e) => e.team === team.id)!;
    const el = (id: number, element_type: number, minutes: number) => ({ ...base, id, element_type, minutes, status: "a", starts: 0 });
    const synthetic = {
      teams: [team],
      elements: [el(1, 1, 900), el(2, 3, 900), el(3, 3, 800), el(4, 2, 700), el(5, 2, 600), el(6, 4, 300), el(7, 4, 200)],
    };
    const off = selectSeedTargets(synthetic, opts({ clubs: ["CHE"] })).targets.map((t) => t.id);
    expect(off).toEqual([1, 2, 3, 4, 5]); // 최소 공격수 0: 공격수 없음
    const on = selectSeedTargets(synthetic, opts({ clubs: ["CHE"], minForwards: 1 })).targets.map((t) => t.id);
    expect(on).toEqual([1, 2, 3, 4, 6]); // 출전시간이 가장 적은 비공격수(5) → 최상위 공격수(6)
    const two = selectSeedTargets(synthetic, opts({ clubs: ["CHE"], minForwards: 2 })).targets.map((t) => t.id);
    expect(two).toEqual([1, 2, 3, 6, 7]);
  });

  it("공격수가 아예 없으면 부족분을 알려 준다", () => {
    const noFwd = { teams: boot.teams, elements: boot.elements.filter((e) => e.element_type !== 4) };
    const r = selectSeedTargets(noFwd, opts({ clubs: ["ARS"], minForwards: 1 }));
    expect(r.shortages).toContainEqual({ club: "ARS", kind: "FWD", wanted: 1, got: 0 });
  });

  it("출전 0분·이적(u) 선수는 고르지 않는다", () => {
    const { targets } = selectSeedTargets(boot, opts({ goalkeepers: 5, outfield: 50 }));
    expect(targets.every((t) => t.minutes > 0 && t.status !== "u")).toBe(true);
  });

  it("없는 구단은 따로 알려 준다", () => {
    expect(selectSeedTargets(boot, opts({ clubs: ["XXX"] })).missingClubs).toEqual(["XXX"]);
  });

  it("실행마다 같은 결과", () => {
    expect(selectSeedTargets(boot, opts()).targets.map((t) => t.id)).toEqual(selectSeedTargets(boot, opts()).targets.map((t) => t.id));
  });
});

describe("보조 함수", () => {
  it("slug", () => {
    expect(slugify("Martin Ødegaard")).toBe("martin-odegaard");
    expect(slugify("Gabriel Magalhães")).toBe("gabriel-magalhaes");
    expect(slugify("!!!")).toBe("player");
  });
  it("날짜", () => {
    expect(parseIsoDate("1995-09-15")?.toISOString()).toBe("1995-09-15T00:00:00.000Z");
    expect(parseIsoDate(null)).toBeNull();
    expect(parseIsoDate("15/09/1995")).toBeNull();
  });
  it("약칭", () => {
    expect(deriveShortName("Real Madrid Club de Fútbol")).toBe("RM");
    expect(deriveShortName("SBV Vitesse")).toBe("SV");
    expect(deriveShortName("Strømsgodset TF")).toBe("ST");
  });
});

describe("parseIsoDate (QA 1번)", () => {
  it("없는 날짜는 null", () => {
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("2025-13-01")).toBeNull();
    expect(parseIsoDate("2024-02-29")?.toISOString()).toBe("2024-02-29T00:00:00.000Z");
  });
});
