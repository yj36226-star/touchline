import { describe, expect, it } from "vitest";
import { ageOn, formatDate, formatMoneyKrw, formatOriginalAmount, initialsOf, toDecimalYear } from "./format";

describe("formatDate", () => {
  it("정밀도에 따라 연·월·일로 표시", () => {
    const d = new Date("2019-01-01T00:00:00Z");
    expect(formatDate(d, 9)).toBe("2019년");
    expect(formatDate(new Date("2019-07-01T00:00:00Z"), 10)).toBe("2019.07");
    expect(formatDate(new Date("2019-07-01T00:00:00Z"), 11)).toBe("2019.07.01");
  });
  it("일 정밀도는 한국 시간 기준 (UTC 20시 → 다음 날)", () => {
    expect(formatDate(new Date("2026-11-29T20:00:00Z"))).toBe("2026.11.30");
  });
});

describe("ageOn", () => {
  it("생일 전이면 한 살 적다", () => {
    expect(ageOn(new Date("2000-12-10T00:00:00Z"), new Date("2026-12-05T00:00:00Z"))).toBe(25);
    expect(ageOn(new Date("2000-12-05T00:00:00Z"), new Date("2026-12-05T00:00:00Z"))).toBe(26);
  });
});

describe("formatMoneyKrw", () => {
  it("유로·파운드를 ECB 기준환율로 원 환산 (약, 억 원 단위)", () => {
    // 50,000,000 EUR × 1425.57 = 712.785억 → 10억 단위 "약 710억 원"
    expect(formatMoneyKrw(50_000_000, "EUR")).toEqual({
      text: "약 710억 원",
      fxNote: "환산 · ECB 기준환율 2026-12-04",
      originalText: "5,000만 유로",
    });
    // 50,000,000 GBP ÷ 0.83413 × 1425.57 = 854.5억 → "약 850억 원"
    expect(formatMoneyKrw(50_000_000, "GBP").text).toBe("약 850억 원");
    expect(formatMoneyKrw(5_000_000, "EUR").text).toBe("약 71억 원");
  });
  it("환율을 모르는 통화는 환산하지 않는다", () => {
    expect(formatMoneyKrw(5_000_000, "CHF")).toEqual({ text: "원화 환산 정보 없음", fxNote: null, originalText: "500만 CHF" });
  });
  it("화면 문자열에 €·£·M 단위가 없다", () => {
    for (const c of ["EUR", "GBP"]) {
      const v = formatMoneyKrw(117_500_000, c);
      expect(`${v.text} ${v.originalText}`).not.toMatch(/[€£]|\dM\b/);
    }
  });
});

describe("formatOriginalAmount", () => {
  it("만·억 우리말 단위", () => {
    expect(formatOriginalAmount(117_500_000, "EUR")).toBe("1억 1,750만 유로");
    expect(formatOriginalAmount(100_000_000, "GBP")).toBe("1억 파운드");
    expect(formatOriginalAmount(850_000, "EUR")).toBe("85만 유로");
    expect(formatOriginalAmount(5_000, "EUR")).toBe("5,000 유로");
  });
});

describe("toDecimalYear", () => {
  it("연 정밀도면 연 중간", () => {
    expect(toDecimalYear(new Date("2019-01-01T00:00:00Z"), 9)).toBe(2019.5);
    expect(toDecimalYear(new Date("2019-01-01T00:00:00Z"), 11)).toBe(2019);
  });
});

describe("initialsOf", () => {
  it("첫·마지막 단어 첫 글자, 발음 기호 제거", () => {
    expect(initialsOf("Cole Palmer")).toBe("CP");
    expect(initialsOf("Gabriel Magalhães")).toBe("GM");
    expect(initialsOf("Martin Ødegaard")).toBe("MØ");
    expect(initialsOf("Virgil van Dijk")).toBe("VD");
    expect(initialsOf("Alisson")).toBe("A");
  });
});
