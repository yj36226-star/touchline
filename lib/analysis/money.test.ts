import { describe, expect, it } from "vitest";
import { FX_AS_OF, FX_NOTE, FX_TO_EUR, GBP_PER_EUR, KRW_PER_EUR, VALUE_METRIC_LABEL } from "./config";
import { eurToKrw, formatEurAsKrw, formatKrw, formatKrwRange, roundKrwEok, toKrw } from "./money";

const EOK = 100_000_000;

describe("ECB 기준환율 상수", () => {
  it("2026-12-04 ECB 값 그대로, GBP 는 1/0.83413", () => {
    expect(KRW_PER_EUR).toBe(1425.57);
    expect(GBP_PER_EUR).toBe(0.83413);
    expect(FX_TO_EUR.GBP).toBeCloseTo(1.198854, 6);
    expect(FX_AS_OF).toBe("2026-12-04");
    expect(FX_NOTE).toBe("환산 · ECB 기준환율 2026-12-04");
    expect(VALUE_METRIC_LABEL).toBe("100억 원당 공격포인트");
  });
});

describe("toKrw", () => {
  it("EUR·GBP 는 원으로, 모르는 통화·NaN 은 null", () => {
    expect(toKrw(1_000_000, "EUR")!.krw).toBeCloseTo(1_425_570_000);
    expect(toKrw(1_000_000, "GBP")!.krw).toBeCloseTo((1_000_000 / 0.83413) * 1425.57, 0);
    expect(toKrw(1, "EUR")!.fxNote).toBe(FX_NOTE);
    expect(toKrw(1, "USD")).toBeNull();
    expect(toKrw(NaN, "EUR")).toBeNull();
  });
  it("eurToKrw", () => {
    expect(eurToKrw(2)).toBeCloseTo(2851.14);
  });
});

describe("roundKrwEok (억 원 단위 반올림 규칙)", () => {
  it("100억 원 미만은 1억 원 단위", () => {
    expect(roundKrwEok(7.4 * EOK)).toBe(7);
    expect(roundKrwEok(7.5 * EOK)).toBe(8);
    expect(roundKrwEok(99.4 * EOK)).toBe(99);
  });
  it("100억 원 이상은 10억 원 단위 (99.5억은 100억으로 올라간다)", () => {
    expect(roundKrwEok(99.5 * EOK)).toBe(100);
    expect(roundKrwEok(104.9 * EOK)).toBe(100);
    expect(roundKrwEok(105 * EOK)).toBe(110);
    expect(roundKrwEok(1_137 * EOK)).toBe(1_140);
    expect(roundKrwEok(1_134.9 * EOK)).toBe(1_130);
  });
  it("0.5억 원 미만은 0, 음수·NaN·무한대는 null", () => {
    expect(roundKrwEok(0.49 * EOK)).toBe(0);
    expect(roundKrwEok(0)).toBe(0);
    expect(roundKrwEok(-1)).toBeNull();
    expect(roundKrwEok(NaN)).toBeNull();
    expect(roundKrwEok(Infinity)).toBeNull();
  });
});

describe("formatKrw", () => {
  it("억 원 표기, 천 단위 쉼표, 약", () => {
    expect(formatKrw(1_137 * EOK, { approx: true })).toBe("약 1,140억 원");
    expect(formatKrw(75.2 * EOK)).toBe("75억 원");
    expect(formatKrw(0.3 * EOK)).toBe("1억 원 미만");
    expect(formatKrw(null)).toBe("정보 없음");
    expect(formatKrw(-5)).toBe("정보 없음");
  });
  it("1조 원 이상은 조 + 억", () => {
    expect(formatKrw(12_345 * EOK)).toBe("1조 2,350억 원");
    expect(formatKrw(20_001 * EOK, { approx: true })).toBe("약 2조 원");
  });
  it("formatEurAsKrw: €80M → 1,140.456억 → 약 1,140억 원", () => {
    expect(formatEurAsKrw(80_000_000)).toBe("약 1,140억 원");
  });
});

describe("formatKrwRange", () => {
  it("860억~1,430억 원", () => {
    expect(formatKrwRange(857 * EOK, 1_433 * EOK)).toBe("860억~1,430억 원");
  });
  it("순서가 뒤집혀 들어와도 낮은 값부터", () => {
    expect(formatKrwRange(1_433 * EOK, 857 * EOK)).toBe("860억~1,430억 원");
  });
  it("100억 경계를 걸치면 각자 규칙대로", () => {
    expect(formatKrwRange(43.4 * EOK, 121 * EOK)).toBe("43억~120억 원");
  });
  it("반올림 후 같으면 범위 대신 '약'", () => {
    expect(formatKrwRange(861 * EOK, 864 * EOK)).toBe("약 860억 원");
  });
  it("NaN 이면 정보 없음", () => {
    expect(formatKrwRange(NaN, 10 * EOK)).toBe("정보 없음");
  });
});
