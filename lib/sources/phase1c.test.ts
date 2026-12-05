// Phase 1c: history_past 파싱, 구단 정보(위키데이터) 파싱. 실제 API 대신 저장된 응답 픽스처를 쓴다.
import { describe, expect, it } from "vitest";
import { fixture } from "./__fixtures__/load";
import { elementSummarySchema, FPL_METRIC_FIRST_SEASON, seasonAtLeast } from "./fpl";
import { buildClubProfileQuery, parseClubProfiles } from "./wikidata";

describe("FPL history_past", () => {
  it("지난 시즌 합계를 파싱한다 (xG 문자열 → 숫자)", () => {
    const s = elementSummarySchema.parse(fixture("fpl-element-summary-past.json"));
    expect(s.history_past.length).toBe(11);
    const last = s.history_past.at(-1)!;
    expect(last.season_name).toBe("2025/26");
    expect(typeof last.expected_goals).toBe("number");
    expect(last.element_code).toBeGreaterThan(0);
  });

  it("history_past 가 없는 응답도 받는다 (빈 배열)", () => {
    expect(elementSummarySchema.parse({ history: [] }).history_past).toEqual([]);
  });

  it("시즌 비교", () => {
    expect(seasonAtLeast("2022/23", FPL_METRIC_FIRST_SEASON.expected)).toBe(true);
    expect(seasonAtLeast("2021/22", FPL_METRIC_FIRST_SEASON.expected)).toBe(false);
    expect(seasonAtLeast("2025/26", FPL_METRIC_FIRST_SEASON.defensiveDetail)).toBe(true);
  });
});

describe("위키데이터 구단 정보", () => {
  const asOf = new Date("2026-12-05T00:00:00Z");
  const profiles = parseClubProfiles(fixture("wikidata-club-profiles.json"), asOf);

  it("빅4 구단 모두 창단·경기장·감독·사이트가 있다 (2026-12-05 응답)", () => {
    expect([...profiles.keys()].sort()).toEqual(["Q1130849", "Q18656", "Q9616", "Q9617"]);
    const ars = profiles.get("Q9617")!;
    expect(ars.founded).toEqual({ date: new Date("1886-01-01T00:00:00Z"), precision: 9 }); // 연 정밀도 유지
    expect(ars.stadium).toMatchObject({ qid: "Q163995", nameEn: "Emirates Stadium" });
    expect(ars.stadium!.capacity).toBeGreaterThan(50000);
    expect(ars.headCoach?.qid).toMatch(/^Q\d+$/);
    expect(ars.officialWebsite).toMatch(/^https?:\/\//);
  });

  it("종료일이 지난 감독은 현재 감독으로 고르지 않는다", () => {
    const b = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { value: x }]));
    const club = "http://www.wikidata.org/entity/Q1";
    const normal = "http://wikiba.se/ontology#NormalRank";
    const data = {
      results: {
        bindings: [
          b({ club, kind: "coach", item: "http://www.wikidata.org/entity/Q10", labelEn: "Old", time: "2020-01-01T00:00:00Z", prec: "11", end: "2025-06-30T00:00:00Z", rank: normal }),
          b({ club, kind: "coach", item: "http://www.wikidata.org/entity/Q11", labelEn: "Ended later", time: "2025-07-01T00:00:00Z", prec: "11", end: "2026-11-01T00:00:00Z", rank: normal }),
        ],
      },
    };
    expect(parseClubProfiles(data, asOf).get("Q1")!.headCoach).toBeNull();
    data.results.bindings.push(
      b({ club, kind: "coach", item: "http://www.wikidata.org/entity/Q12", labelEn: "Current", time: "2026-11-02T00:00:00Z", prec: "11", rank: normal }),
    );
    expect(parseClubProfiles(data, asOf).get("Q1")!.headCoach).toMatchObject({ qid: "Q12", nameEn: "Current" });
  });

  it("경기장 수용 인원은 지금 경기장 것만, 기준 시점이 가장 늦은 값", () => {
    const b = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { value: x }]));
    const club = "http://www.wikidata.org/entity/Q1";
    const normal = "http://wikiba.se/ontology#NormalRank";
    const venue = "http://www.wikidata.org/entity/Q50";
    const data = {
      results: {
        bindings: [
          b({ club, kind: "venue", item: venue, labelEn: "Ground", rank: normal }),
          b({ club, kind: "capacity", item: venue, num: "40000", time: "2010-01-01T00:00:00Z", rank: normal }),
          b({ club, kind: "capacity", item: venue, num: "42000", time: "2020-01-01T00:00:00Z", rank: normal }),
          b({ club, kind: "capacity", item: "http://www.wikidata.org/entity/Q51", num: "90000", rank: normal }),
        ],
      },
    };
    expect(parseClubProfiles(data, asOf).get("Q1")!.stadium).toEqual({ qid: "Q50", nameEn: "Ground", nameKo: null, capacity: 42000 });
    expect(parseClubProfiles(data, asOf).get("Q1")!.founded).toBeNull();
  });

  it("질의: QID 검증, 라벨 OPTIONAL 은 ?item 분기 안에만", () => {
    expect(() => buildClubProfileQuery(["Q1", "x"])).toThrow();
    const q = buildClubProfileQuery(["Q9617"]);
    expect(q).toContain("wd:Q9617");
    // 마지막 UNION 분기(website) 뒤에는 라벨 OPTIONAL 이 없어야 한다 (전체 라벨 스캔 → 시간 초과 방지)
    expect(q.slice(q.lastIndexOf('BIND("website"'))).not.toContain("rdfs:label");
  });
});
