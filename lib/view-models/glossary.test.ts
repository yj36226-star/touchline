import { describe, expect, it } from "vitest";
import { parseGlossaryJson, parseGlossaryMarkdown } from "./glossary";

describe("parseGlossaryJson", () => {
  it("entries 배열 형식", () => {
    const out = parseGlossaryJson(
      "metrics.json",
      JSON.stringify({ entries: [{ key: "xg", term: "xG", termKo: "기대득점", short: "요약", body: "문단1\n\n문단2" }] }),
    );
    expect(out).toEqual([{ key: "xg", term: "xG", termKo: "기대득점", short: "요약", paragraphs: ["문단1", "문단2"] }]);
  });
  it("항목 하나 형식은 파일 이름을 키로", () => {
    const out = parseGlossaryJson("xa.json", JSON.stringify({ term: "xA", summary: "요약" }));
    expect(out[0]).toMatchObject({ key: "xa", term: "xA", short: "요약", paragraphs: [] });
  });
  it("형식이 틀리면 빈 배열", () => {
    expect(parseGlossaryJson("bad.json", JSON.stringify({ foo: 1 }))).toEqual([]);
  });
});

describe("parseGlossaryMarkdown", () => {
  it("첫 제목이 용어, 나머지가 문단. HTML 은 그대로 문자열", () => {
    const e = parseGlossaryMarkdown("per-90.md", "---\nx: 1\n---\n# 90분당 수치\n\n첫 문단\n이어짐\n\n## 소제목\n\n<b>굵게</b>");
    expect(e).toEqual({
      key: "per-90",
      term: "90분당 수치",
      short: "첫 문단 이어짐",
      paragraphs: ["첫 문단 이어짐", "소제목", "<b>굵게</b>"],
    });
  });
  it("제목 없으면 null", () => {
    expect(parseGlossaryMarkdown("a.md", "본문만")).toBeNull();
  });
});
