import { describe, expect, it } from "vitest";
import { fixture } from "../../lib/sources/__fixtures__/load";
import { bootstrapSchema } from "../../lib/sources/fpl";
import { deriveShortName, parseIsoDate, selectSeedTargets, slugify } from "./select";

const boot = bootstrapSchema.parse(fixture("fpl-bootstrap.json"));

describe("시드 대상 선정", () => {
  it("구단별 출전시간 상위 N명 (빅4 × 5 = 20)", () => {
    const { targets, missingClubs } = selectSeedTargets(boot, { clubs: ["ARS", "CHE", "LIV", "MUN"], perClub: 5, excludedStatus: ["u", "n"] });
    expect(missingClubs).toEqual([]);
    expect(targets).toHaveLength(20);
    const ars = targets.filter((t) => t.team === boot.teams.find((x) => x.short_name === "ARS")!.id);
    expect(ars.map((t) => t.minutes)).toEqual([...ars.map((t) => t.minutes)].sort((a, b) => b - a));
  });

  it("출전 0분·이적(u) 선수는 고르지 않는다", () => {
    const { targets } = selectSeedTargets(boot, { clubs: ["ARS", "CHE", "LIV", "MUN"], perClub: 50, excludedStatus: ["u", "n"] });
    expect(targets.every((t) => t.minutes > 0 && t.status !== "u")).toBe(true);
  });

  it("없는 구단은 따로 알려 준다", () => {
    expect(selectSeedTargets(boot, { clubs: ["XXX"], perClub: 5, excludedStatus: [] }).missingClubs).toEqual(["XXX"]);
  });

  it("동률이면 결과가 실행마다 같다", () => {
    const a = selectSeedTargets(boot, { clubs: ["LIV"], perClub: 3, excludedStatus: [] }).targets.map((t) => t.id);
    const b = selectSeedTargets(boot, { clubs: ["LIV"], perClub: 3, excludedStatus: [] }).targets.map((t) => t.id);
    expect(a).toEqual(b);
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
