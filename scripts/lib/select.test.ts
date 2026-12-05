import { describe, expect, it } from "vitest";
import { fixture } from "../../lib/sources/__fixtures__/load";
import { bootstrapSchema } from "../../lib/sources/fpl";
import { SEED_TARGET_CLUBS } from "../config";
import { deriveShortName, parseIsoDate, selectSeedTargets, slugify } from "./select";

const boot = bootstrapSchema.parse(fixture("fpl-bootstrap.json"));

const opts = (over: Partial<Parameters<typeof selectSeedTargets>[1]> = {}) => ({
  mode: "top" as "all" | "top",
  clubs: [...SEED_TARGET_CLUBS] as string[],
  goalkeepers: 1,
  outfield: 4,
  excludedStatus: ["u", "n"],
  ...over,
});
const teamId = (s: string) => boot.teams.find((x) => x.short_name === s)!.id;

describe("시드 대상 선정: all 모드 (빅6 1군 스쿼드 전원)", () => {
  it("팀을 떠난 선수(u·n)를 뺀 구단 선수 전원, 출전 0분 포함", () => {
    const { targets, excluded, shortages } = selectSeedTargets(boot, opts({ mode: "all" }));
    expect(shortages).toEqual([]);
    for (const c of SEED_TARGET_CLUBS) {
      const all = boot.elements.filter((e) => e.team === teamId(c));
      const squad = all.filter((e) => !["u", "n"].includes(e.status));
      expect(targets.filter((t) => t.team === teamId(c)).map((t) => t.id).sort()).toEqual(squad.map((e) => e.id).sort());
    }
    expect(targets.every((t) => !["u", "n"].includes(t.status))).toBe(true);
    expect(excluded.every((t) => ["u", "n"].includes(t.status))).toBe(true);
    expect(targets.length + excluded.length).toBe(boot.elements.filter((e) => SEED_TARGET_CLUBS.map(teamId).includes(e.team)).length);
  });

  it("시드 대상은 빅6 (토트넘·맨시티 포함), 떠난 선수(u)는 빠진다", () => {
    expect([...SEED_TARGET_CLUBS]).toEqual(["ARS", "CHE", "LIV", "MCI", "MUN", "TOT"]);
    const { targets, excluded } = selectSeedTargets(boot, opts({ mode: "all" }));
    for (const c of ["TOT", "MCI"]) expect(targets.some((t) => t.team === teamId(c))).toBe(true);
    expect(excluded.map((e) => e.web_name)).toEqual(expect.arrayContaining(["Vicario", "Rodrigo"]));
  });

  it("출전 0분 선수도 고른다 (합성 데이터)", () => {
    const team = boot.teams.find((t) => t.short_name === "CHE")!;
    const base = boot.elements.find((e) => e.team === team.id)!;
    const el = (id: number, element_type: number, minutes: number, status = "a") => ({ ...base, id, element_type, minutes, status, starts: 0 });
    const synthetic = { teams: [team], elements: [el(1, 3, 0), el(2, 1, 900), el(3, 2, 0, "i"), el(4, 4, 90, "u"), el(5, 3, 500, "n")] };
    const r = selectSeedTargets(synthetic, opts({ mode: "all", clubs: ["CHE"] }));
    expect(r.targets.map((t) => t.id)).toEqual([2, 1, 3]); // 골키퍼 먼저, 그다음 출전시간 순 (동률은 id 순)
    expect(r.excluded.map((t) => t.id).sort()).toEqual([4, 5]);
  });
});

describe("시드 대상 선정: top 모드 (골키퍼 1 + 필드 상위 4)", () => {
  it("빅6 × 5 = 30명, 구단별 골키퍼 정확히 1명", () => {
    const { targets, missingClubs, shortages } = selectSeedTargets(boot, opts());
    expect(missingClubs).toEqual([]);
    expect(shortages).toEqual([]);
    expect(targets).toHaveLength(30);
    for (const c of SEED_TARGET_CLUBS) {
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

  it("출전 0분·이적(u) 선수는 고르지 않는다", () => {
    const { targets } = selectSeedTargets(boot, opts({ goalkeepers: 5, outfield: 50 }));
    expect(targets.every((t) => t.minutes > 0 && t.status !== "u")).toBe(true);
  });

  it("인원이 모자라면 부족분을 알려 준다", () => {
    const r = selectSeedTargets(boot, opts({ clubs: ["ARS"], goalkeepers: 50 }));
    expect(r.shortages.some((s) => s.club === "ARS" && s.kind === "GK")).toBe(true);
  });
});

describe("공통", () => {
  it("없는 구단은 따로 알려 준다", () => {
    expect(selectSeedTargets(boot, opts({ clubs: ["XXX"] })).missingClubs).toEqual(["XXX"]);
  });

  it("실행마다 같은 결과", () => {
    for (const mode of ["all", "top"] as const) {
      expect(selectSeedTargets(boot, opts({ mode })).targets.map((t) => t.id)).toEqual(
        selectSeedTargets(boot, opts({ mode })).targets.map((t) => t.id),
      );
    }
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
