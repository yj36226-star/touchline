import { describe, expect, it } from "vitest";
import { fixturePath } from "./__fixtures__/load";
import { findPeopleByOptaNumeric, findPeopleByWikidata, findTeamApiFootballIds, parseCsvRecord } from "./reep";

describe("CSV 파서", () => {
  it("따옴표·쉼표·이스케이프", () => {
    expect(parseCsvRecord('a,"b, c","d ""e"""')).toEqual(["a", "b, c", 'd "e"']);
    expect(parseCsvRecord('a,"unterminated')).toBeNull();
    expect(parseCsvRecord("")).toEqual([""]);
  });
});

describe("reep people.csv (픽스처)", () => {
  it("FPL code(= key_opta_numeric)로 찾는다", async () => {
    const m = await findPeopleByOptaNumeric(fixturePath("reep-people.csv"), new Set([244851, 111, 222, 333, 999]));
    expect(m.get(244851)?.[0]).toMatchObject({ wikidataQid: "Q99760796", apiFootballId: 152982, dateOfBirth: "2002-05-06" });
    expect(m.get(111)?.[0].name).toBe('"Quoted, Name"');
    expect(m.get(222)).toHaveLength(2); // 중복은 모두 돌려준다
    expect(m.get(333)?.[0].wikidataQid).toBeNull();
    expect(m.has(999)).toBe(false);
  });

  it("위키데이터 QID 로 찾는다", async () => {
    const m = await findPeopleByWikidata(fixturePath("reep-people.csv"), new Set(["Q99760796"]));
    expect(m.get("Q99760796")?.[0].apiFootballId).toBe(152982);
  });

  it("팀 ID: 값이 하나일 때만", async () => {
    const m = await findTeamApiFootballIds(fixturePath("reep-teams.csv"), new Set(["Q9617", "Q9616", "Q1130849"]));
    expect(m.get("Q9617")).toBe(42);
    expect(m.has("Q9616")).toBe(false); // 49 와 4900 충돌
    expect(m.has("Q1130849")).toBe(false); // 값 없음
  });

  it("열이 빠지면 형식 변경으로 에러", async () => {
    await expect(findTeamApiFootballIds(fixturePath("reep-people.csv"), new Set(["Q1"]))).resolves.toBeInstanceOf(Map);
    await expect(findPeopleByOptaNumeric(fixturePath("reep-teams.csv"), new Set([1]))).rejects.toThrow("형식이 바뀌었습니다");
  });
});
