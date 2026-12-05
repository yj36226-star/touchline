import { describe, expect, it } from "vitest";
import { ageOn, formatDate, formatMoney, formatMoneyRange, initialsOf, toDecimalYear } from "./format";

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

describe("formatMoney", () => {
  it("단위와 통화 기호", () => {
    expect(formatMoney(12_000_000, "EUR")).toBe("€12M");
    expect(formatMoney(1_250_000, "GBP")).toBe("£1.25M");
    expect(formatMoney(850_000, "EUR")).toBe("€850K");
    expect(formatMoney(100_000_000, "EUR")).toBe("€100M");
    expect(formatMoney(5_000_000, "CHF")).toBe("CHF 5M");
  });
  it("범위", () => {
    expect(formatMoneyRange(30_000_000, 38_500_000, "EUR")).toBe("€30–38.5M");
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
