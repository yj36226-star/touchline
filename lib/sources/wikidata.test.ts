import { describe, expect, it } from "vitest";
import { fixture } from "./__fixtures__/load";
import {
  assertQids,
  buildCandidatesQuery,
  buildDetailsQuery,
  commonsFileName,
  footFromLabels,
  parseCandidates,
  parseCareer,
  parseDetails,
  parseWikidataTime,
  positionLabelKo,
} from "./wikidata";

describe("위키데이터 파싱 (픽스처)", () => {
  it("선수 상세: 이름·국적·포지션·사진 파일명", () => {
    const d = parseDetails(fixture("wikidata-details.json"));
    const ode = d.get("Q16902219")!;
    expect(ode.labelKo).toBe("마르틴 외데가르드");
    expect(ode.birthDate?.toISOString().slice(0, 10)).toBe("1998-12-17");
    expect(ode.nationalities.map((n) => n.ko)).toContain("노르웨이");
    expect(ode.imageFile).toMatch(/\.jpg$/);
    const palmer = d.get("Q99760796")!;
    // 같은 선수가 여러 줄(포지션 2개)로 와도 한 명으로 합친다
    expect(palmer.positions.length).toBeGreaterThanOrEqual(2);
  });

  it("소속 이력: 임대·국가대표 구분, 날짜 정밀도", () => {
    const c = parseCareer(fixture("wikidata-career.json"));
    const ode = c.get("Q16902219")!;
    const clubs = ode.filter((x) => !x.isNationalTeam);
    expect(clubs.some((x) => x.clubQid === "Q9617" && !x.isLoan && x.end === null)).toBe(true); // 아스널 현재 소속
    expect(clubs.filter((x) => x.isLoan).length).toBeGreaterThanOrEqual(3);
    expect(ode.some((x) => x.isNationalTeam)).toBe(true);
    const strom = clubs.find((x) => x.clubEn?.startsWith("Strømsgodset"))!;
    expect(strom.start?.precision).toBe(9); // 연 단위 정밀도
    // 시작일 순 정렬
    const starts = ode.map((x) => x.start?.date.getTime() ?? 0);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it("생년월일 후보", () => {
    const list = parseCandidates(fixture("wikidata-candidates.json"));
    const jacquet = list.find((x) => x.qid === "Q124283398")!;
    expect(jacquet.birthDate).toBe("2005-07-13");
    expect(jacquet.clubQids).toContain("Q1130849");
  });
});

describe("위키데이터 보조 함수", () => {
  it("QID 형식이 아니면 질의를 만들지 않는다 (SPARQL 주입 방지)", () => {
    expect(() => assertQids(["Q1", "Q2 } DELETE {"])).toThrow();
    expect(() => buildDetailsQuery(["wd:Q1"])).toThrow();
    expect(() => buildCandidatesQuery(["2005-07-13\"^^x"])).toThrow();
  });

  it("날짜 정밀도", () => {
    expect(parseWikidataTime("2014-01-01T00:00:00Z", "9")?.precision).toBe(9);
    expect(parseWikidataTime("1900-01-01T00:00:00Z", "7")).toBeNull();
    expect(parseWikidataTime(undefined, "11")).toBeNull();
  });

  it("주발", () => {
    expect(footFromLabels(["left-footedness"])).toBe("LEFT");
    expect(footFromLabels(["right-footedness", "left-footedness"])).toBe("BOTH");
    expect(footFromLabels([])).toBeNull();
  });

  it("커먼즈 파일명 추출", () => {
    expect(commonsFileName("http://commons.wikimedia.org/wiki/Special:FilePath/A%20B%20(c).jpg")).toBe("A B (c).jpg");
    expect(commonsFileName("https://example.com/x.jpg")).toBeNull();
  });

  it("포지션 한국어", () => {
    expect(positionLabelKo({ en: "attacking midfielder", ko: null })).toBe("공격형 미드필더");
    expect(positionLabelKo({ en: "unknown role", ko: "알수없음" })).toBe("알수없음");
    expect(positionLabelKo({ en: "unknown role", ko: null })).toBe("unknown role");
  });
});

describe("커먼즈 카테고리 P373 (Phase 8)", () => {
  it("질의에 P373 과 QID 가 들어간다", async () => {
    const { buildCommonsCategoryQuery } = await import("./wikidata");
    const q = buildCommonsCategoryQuery(["Q1", "Q2"]);
    expect(q).toContain("wdt:P373");
    expect(q).toContain("wd:Q1 wd:Q2");
    expect(() => buildCommonsCategoryQuery(["Q1; DROP"])).toThrow();
  });

  it("값이 여러 개면 이름 순 첫 값", async () => {
    const { parseCommonsCategories } = await import("./wikidata");
    const { fixture: fx } = await import("./__fixtures__/load");
    const m = parseCommonsCategories(fx("wikidata-commons-categories.json"));
    expect(m.get("Q56682390")).toBe("Bukayo Saka");
    expect(m.get("Q1000")).toBe("Alpha Player");
  });
});
