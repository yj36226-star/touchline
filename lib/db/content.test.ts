import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadContentFiles } from "../../scripts/lib/importContent";
import {
  careerEventEntrySchema,
  contentKinds,
  contractEntrySchema,
  issueEntrySchema,
  pressValuationEntrySchema,
  transferEntrySchema,
} from "./content";

const ROOT = path.resolve(__dirname, "../../content");

describe("content/ EXAMPLE 파일", () => {
  it.each(Object.keys(contentKinds) as (keyof typeof contentKinds)[])("%s/EXAMPLE.json 은 스키마를 통과하고 example 로 표시돼 있다", async (kind) => {
    const files = await loadContentFiles(ROOT, kind);
    const ex = files.find((f) => f.file.endsWith("EXAMPLE.json"))!;
    expect(ex.example).toBe(true);
    expect(JSON.stringify(ex.entries)).toContain("EXAMPLE");
  });
});

describe("content 스키마: 출처·날짜 강제", () => {
  const t = {
    playerSlug: "cole-palmer",
    date: "2023-09-01",
    fromClubQid: "Q50602",
    toClubQid: "Q9616",
    fee: 47_000_000,
    currency: "EUR",
    type: "PERMANENT",
    sourceUrl: "https://example.com",
    sourceName: "공식",
  };
  it("이적: 출처 URL·날짜 없으면 거부", () => {
    expect(transferEntrySchema.safeParse(t).success).toBe(true);
    expect(transferEntrySchema.safeParse({ ...t, sourceUrl: undefined }).success).toBe(false);
    expect(transferEntrySchema.safeParse({ ...t, date: "2023/09/01" }).success).toBe(false);
    expect(transferEntrySchema.safeParse({ ...t, date: "2026-02-30" }).success).toBe(false); // QA 1번
    expect(transferEntrySchema.safeParse({ ...t, toClubQid: "Chelsea" }).success).toBe(false);
  });
  it("모르는 필드는 거부 (오타로 출처가 빠지는 것 방지)", () => {
    expect(transferEntrySchema.safeParse({ ...t, source_url: "https://x" }).success).toBe(false);
  });
  it("시장가치: 보도 출처 필수, 추정치는 수동 입력 불가", () => {
    const v = { playerSlug: "p", asOf: "2026-11-01", amount: 1, currency: "EUR", sourceUrl: "https://e.com", sourceName: "매체" };
    expect(pressValuationEntrySchema.safeParse(v).success).toBe(true);
    expect(pressValuationEntrySchema.safeParse({ ...v, sourceUrl: undefined }).success).toBe(false);
    expect(pressValuationEntrySchema.safeParse({ ...v, type: "estimate" }).success).toBe(false);
  });
  it("이슈: 출처·상태 필수", () => {
    const i = { playerSlug: "p", date: "2026-01-01", title: "t", summary: "s", status: "closed", outcome: null, sourceUrl: "https://e.com", sourceName: "공식" };
    expect(issueEntrySchema.safeParse(i).success).toBe(true);
    expect(issueEntrySchema.safeParse({ ...i, sourceName: "" }).success).toBe(false);
  });
});

describe("한국어 이름 보정 (content/names/ko.json)", () => {
  it("파일이 스키마를 통과하고 예시 두 명만 있다", async () => {
    const { loadNameOverrides } = await import("../../scripts/lib/importContent");
    const list = await loadNameOverrides(ROOT);
    expect(Object.fromEntries(list.map((e) => [e.playerSlug, e.nameKo]))).toEqual({
      "milos-kerkez": "밀로시 케르케즈",
      "gabriel-magalhaes": "가브리엘 마갈량이스",
    });
  });
  it("한글 없음·중복 slug·모르는 필드는 거부", async () => {
    const { nameOverridesFileSchema } = await import("./content");
    const ok = { entries: [{ playerSlug: "a", nameKo: "가" }] };
    expect(nameOverridesFileSchema.safeParse(ok).success).toBe(true);
    expect(nameOverridesFileSchema.safeParse({ entries: [{ playerSlug: "a", nameKo: "Kerkez" }] }).success).toBe(false);
    expect(nameOverridesFileSchema.safeParse({ entries: [ok.entries[0], ok.entries[0]] }).success).toBe(false);
    expect(nameOverridesFileSchema.safeParse({ entries: [{ playerSlug: "a", nameKo: "가", source: "x" }] }).success).toBe(false);
  });
});

describe("content 스키마 (Phase 1c): 계약 만료일·커리어 사건", () => {
  const c = {
    playerSlug: "cole-palmer",
    contractUntil: "2033",
    announcedDate: "2024-10-01",
    sourceUrl: "https://example.com/contract",
    sourceName: "구단 공식 발표",
  };
  it("계약: 연도만 또는 날짜, 출처 필수", () => {
    expect(contractEntrySchema.safeParse(c).success).toBe(true);
    expect(contractEntrySchema.safeParse({ ...c, contractUntil: "2033-06-30" }).success).toBe(true);
    expect(contractEntrySchema.safeParse({ ...c, contractUntil: "2033-02-30" }).success).toBe(false);
    expect(contractEntrySchema.safeParse({ ...c, contractUntil: "33" }).success).toBe(false);
    expect(contractEntrySchema.safeParse({ ...c, sourceUrl: "" }).success).toBe(false);
    expect(contractEntrySchema.safeParse({ ...c, sourceUrl: "ftp://x" }).success).toBe(false);
    expect(contractEntrySchema.safeParse({ ...c, sourceName: " " }).success).toBe(false);
    expect(contractEntrySchema.safeParse({ ...c, announcedDate: undefined }).success).toBe(false);
    expect(contractEntrySchema.safeParse({ ...c, contractUntil: "2020" }).success).toBe(false); // 발표일보다 앞섬
    expect(contractEntrySchema.safeParse({ ...c, extra: 1 }).success).toBe(false);
  });

  const e = {
    kind: "injury",
    playerSlug: "cole-palmer",
    date: "2026-10-01",
    title: "부상",
    sourceUrl: "https://example.com/injury",
    sourceName: "구단 공식 발표",
  };
  it("사건: 출처 필수, 대상 필수, 감독 교체는 구단 필수", () => {
    expect(careerEventEntrySchema.safeParse(e).success).toBe(true);
    expect(careerEventEntrySchema.safeParse({ ...e, sourceUrl: undefined }).success).toBe(false);
    expect(careerEventEntrySchema.safeParse({ ...e, playerSlug: undefined }).success).toBe(false);
    expect(careerEventEntrySchema.safeParse({ ...e, kind: "manager_change" }).success).toBe(false);
    expect(careerEventEntrySchema.safeParse({ ...e, kind: "manager_change", playerSlug: undefined, clubQid: "Q9616" }).success).toBe(true);
    expect(careerEventEntrySchema.safeParse({ ...e, kind: "rumour" }).success).toBe(false);
    expect(careerEventEntrySchema.safeParse({ ...e, endDate: "2026-09-01" }).success).toBe(false);
    expect(careerEventEntrySchema.safeParse({ ...e, endDate: "2026-11-01" }).success).toBe(true);
    expect(careerEventEntrySchema.safeParse({ ...e, title: "x".repeat(121) }).success).toBe(false);
  });
});
