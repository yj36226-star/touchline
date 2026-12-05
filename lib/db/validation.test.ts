import { describe, expect, it } from "vitest";
import { issueInputSchema, photoInputSchema, transferInputSchema, valuationInputSchema } from "./validation";

const transfer = {
  playerId: 1,
  fromClubId: null,
  toClubId: 2,
  date: "2025-07-01",
  fee: 50_000_000,
  currency: "EUR",
  type: "PERMANENT",
  sourceUrl: "https://example.com/official",
  sourceName: "구단 공식 발표",
};

describe("Transfer: 출처 필수", () => {
  it("정상", () => expect(transferInputSchema.parse(transfer).date).toBeInstanceOf(Date));
  it.each([
    ["출처 URL 없음", { sourceUrl: undefined }],
    ["빈 URL", { sourceUrl: "  " }],
    ["http(s) 아님", { sourceUrl: "javascript:alert(1)" }],
    ["출처 이름 없음", { sourceName: "" }],
    ["날짜 없음", { date: "not-a-date" }],
    ["이적료만 있고 통화 없음", { currency: null }],
  ])("%s → 거부", (_n, over) => {
    expect(transferInputSchema.safeParse({ ...transfer, ...over }).success).toBe(false);
  });
  it("이적료 비공개(null)는 허용", () => {
    expect(transferInputSchema.safeParse({ ...transfer, fee: null, currency: null }).success).toBe(true);
  });
});

describe("Valuation: press → 출처, estimate → 계산 버전·범위", () => {
  const press = { playerId: 1, type: "press", amount: 1e7, asOf: "2026-11-01", sourceUrl: "https://example.com/r", sourceName: "매체" };
  const est = { playerId: 1, type: "estimate", amountLow: 1e7, amountHigh: 2e7, asOf: "2026-11-01", calcVersion: "v0" };
  it("정상", () => {
    expect(valuationInputSchema.safeParse(press).success).toBe(true);
    expect(valuationInputSchema.safeParse(est).success).toBe(true);
  });
  it.each([
    ["press 출처 URL 없음", { ...press, sourceUrl: undefined }],
    ["press 출처 이름 없음", { ...press, sourceName: " " }],
    ["press 금액 없음", { ...press, amount: undefined }],
    ["estimate 계산 버전 없음", { ...est, calcVersion: undefined }],
    ["estimate 하한 > 상한", { ...est, amountLow: 3e7 }],
    ["estimate 범위 없음", { ...est, amountHigh: undefined }],
    ["알 수 없는 유형", { ...press, type: "rumor" }],
  ])("%s → 거부", (_n, input) => {
    expect(valuationInputSchema.safeParse(input).success).toBe(false);
  });
});

describe("Issue", () => {
  const issue = { playerId: 1, date: "2026-01-01", title: "t", summary: "s", status: "ongoing", sourceUrl: "https://e.com", sourceName: "공식" };
  it("정상 (결과는 선택)", () => expect(issueInputSchema.parse(issue).outcome).toBeNull());
  it("출처 없으면 거부", () => expect(issueInputSchema.safeParse({ ...issue, sourceUrl: "" }).success).toBe(false));
  it("요약이 너무 길면 거부 (기사 복사 방지)", () =>
    expect(issueInputSchema.safeParse({ ...issue, summary: "가".repeat(501) }).success).toBe(false));
  it("상태는 ongoing / closed", () => expect(issueInputSchema.safeParse({ ...issue, status: "rumor" }).success).toBe(false));
});

describe("Photo", () => {
  const photo = {
    playerId: 1,
    imageUrl: "https://upload.wikimedia.org/a.jpg",
    author: "Ailura",
    license: "CC BY-SA 3.0 AT",
    licenseUrl: null,
    fileName: "a.jpg",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:a.jpg",
    checkedAt: new Date(),
  };
  it("정상", () => expect(photoInputSchema.safeParse(photo).success).toBe(true));
  it.each([
    ["NC 라이선스", { license: "CC BY-NC 2.0" }],
    ["퍼블릭 도메인", { license: "Public domain" }],
    ["촬영자 없음", { author: "" }],
    ["커먼즈 밖 원본", { sourcePageUrl: "https://example.com/a" }],
  ])("%s → 거부", (_n, over) => {
    expect(photoInputSchema.safeParse({ ...photo, ...over }).success).toBe(false);
  });
});
