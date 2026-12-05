import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { glossaryFileSchema, parseGlossary } from "./glossary";
import { METRICS } from "./metrics";

const file = path.resolve(__dirname, "../../content/glossary/terms.json");
const json: unknown = JSON.parse(fs.readFileSync(file, "utf8"));

describe("content/glossary/terms.json", () => {
  const terms = parseGlossary(json);

  it("스키마 검증 통과", () => {
    expect(terms.length).toBeGreaterThan(0);
  });

  it("분석 지표의 glossarySlug 가 모두 사전에 있다", () => {
    const slugs = new Set(terms.map((t) => t.slug));
    for (const def of Object.values(METRICS)) expect(slugs, def.key).toContain(def.glossarySlug);
  });

  it("지시문 필수 용어: xG, xA, 전진 패스, 90분당 수치, 백분위", () => {
    const slugs = terms.map((t) => t.slug);
    expect(slugs).toEqual(expect.arrayContaining(["xg", "xa", "progressive-pass", "per-90", "percentile"]));
  });

  it("데이터가 없는 용어는 available=false 로 표시", () => {
    expect(terms.find((t) => t.slug === "progressive-pass")!.available).toBe(false);
  });
});

describe("glossaryFileSchema", () => {
  const term = {
    slug: "a",
    term: "가",
    termEn: null,
    short: "짧은 풀이",
    body: ["본문"],
    example: null,
    available: true,
    source: null,
    related: [],
  };
  it("slug 중복을 막는다", () => {
    expect(glossaryFileSchema.safeParse({ terms: [term, term] }).success).toBe(false);
  });
  it("없는 용어를 가리키는 related 를 막는다", () => {
    expect(glossaryFileSchema.safeParse({ terms: [{ ...term, related: ["missing"] }] }).success).toBe(false);
  });
  it("툴팁(short)은 80자 이하, 본문은 비면 안 된다", () => {
    expect(glossaryFileSchema.safeParse({ terms: [{ ...term, short: "가".repeat(81) }] }).success).toBe(false);
    expect(glossaryFileSchema.safeParse({ terms: [{ ...term, body: [] }] }).success).toBe(false);
  });
  it("모르는 필드를 막는다", () => {
    expect(glossaryFileSchema.safeParse({ terms: [{ ...term, extra: 1 }] }).success).toBe(false);
  });
});
