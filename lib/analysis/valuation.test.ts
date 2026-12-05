import { describe, expect, it } from "vitest";
import { CTX, pool, statLine } from "./__fixtures__/factories";
import { VALUATION_SPREAD } from "./config";
import { computePercentiles } from "./percentiles";
import {
  ageFactor,
  ageOn,
  contractFactor,
  estimateValue,
  feeAnchorWeight,
  latestPaidTransfer,
  performanceFactor,
  playingTimeFactor,
  roundToStep,
  type ValuationEstimate,
} from "./valuation";
import type { TransferRecord } from "./types";

const league = pool("MID", 20);
const player = { ...league[15], fplId: 1, minutes: 1170 };
const pp = computePercentiles(player, league, CTX);
const base = { player, percentiles: pp, ctx: CTX, birthDate: "2000-01-01" };

const fee = (o: Partial<TransferRecord> = {}): TransferRecord => ({
  date: "2025-07-01",
  fee: 50_000_000,
  currency: "EUR",
  type: "PERMANENT",
  sourceUrl: "https://example.com/EXAMPLE",
  sourceName: "EXAMPLE 구단 발표",
  ...o,
});

function est(input: Partial<Parameters<typeof estimateValue>[0]> = {}): ValuationEstimate {
  const r = estimateValue({ ...base, ...input });
  if (!r.available) throw new Error(r.reason);
  return r;
}

describe("ageOn", () => {
  it("생일 전날·당일 경계", () => {
    expect(ageOn("2000-12-06", "2026-12-05")).toBe(25);
    expect(ageOn("2000-12-05", "2026-12-05")).toBe(26);
    expect(ageOn("2000-12-05T00:00:00.000+00:00", "2026-12-05")).toBe(26);
  });
  it("누락·형식 오류는 null", () => {
    expect(ageOn(null, "2026-12-05")).toBeNull();
    expect(ageOn("unknown", "2026-12-05")).toBeNull();
  });
});

describe("계수 표", () => {
  it("나이 경계 (21 / 22, 28 / 29, 33+)", () => {
    expect(ageFactor(21)).toBe(1.35);
    expect(ageFactor(22)).toBe(1.25);
    expect(ageFactor(28)).toBe(1.0);
    expect(ageFactor(29)).toBe(0.8);
    expect(ageFactor(40)).toBe(0.4);
  });
  it("계약 잔여 경계", () => {
    expect(contractFactor(3)).toBe(1.0);
    expect(contractFactor(2.99)).toBe(0.9);
    expect(contractFactor(1)).toBe(0.75);
    expect(contractFactor(0.5)).toBe(0.55);
    expect(contractFactor(-1)).toBe(0.55);
  });
  it("성과 계수: 0 → 0.4, 100 → 2.2, 범위 밖은 자른다", () => {
    expect(performanceFactor(0)).toBeCloseTo(0.4);
    expect(performanceFactor(100)).toBeCloseTo(2.2);
    expect(performanceFactor(150)).toBeCloseTo(2.2);
    expect(performanceFactor(50)).toBeGreaterThan(1);
  });
  it("출전 계수: 출전 비율 80% 이상이면 1.0, 0분이면 0.5", () => {
    expect(playingTimeFactor(936, 13)).toBeCloseTo(1); // 1170 × 0.8
    expect(playingTimeFactor(0, 13)).toBeCloseTo(0.5);
    expect(playingTimeFactor(100, 0)).toBeCloseTo(0.5);
  });
  it("이적료 앵커 가중치: 2년 이내 50%, 4년 이내 30%, 이후 0", () => {
    expect(feeAnchorWeight(0)).toBe(0.5);
    expect(feeAnchorWeight(2)).toBe(0.5);
    expect(feeAnchorWeight(3)).toBe(0.3);
    expect(feeAnchorWeight(4.1)).toBe(0);
    expect(feeAnchorWeight(-1)).toBe(0);
  });
  it("0.5 단위 반올림", () => {
    expect(roundToStep(12.24)).toBe(12);
    expect(roundToStep(12.26)).toBe(12.5);
  });
});

describe("estimateValue", () => {
  it("범위 + 추정치 라벨 + 시안 상태 + 계산 버전", () => {
    const r = est();
    expect(r.kind).toBe("estimate");
    expect(r.label).toBe("추정치");
    expect(r.status).toBe("draft");
    expect(r.statusLabel).toBe("시안");
    expect(r.calcVersion).toBe("v0-draft");
    expect(r.low).toBeLessThanOrEqual(r.mid);
    expect(r.mid).toBeLessThanOrEqual(r.high);
    expect(r.low).toBeGreaterThan(0);
    expect(r.display).toMatch(/^€[\d.,]+M – €[\d.,]+M$/);
    expect(r.methodDoc).toBe("docs/valuation.md");
    expect(r.factors.map((f) => f.key)).toEqual(["base", "performance", "playing_time", "age", "contract", "fee_anchor"]);
  });

  it("공식 그대로: 기본값 × 성과 × 출전 × 나이 × 계약", () => {
    const r = est();
    const product = r.factors.slice(0, 5).reduce((a, f) => a * f.value, 1);
    expect(r.mid / 1_000_000).toBeCloseTo(roundToStep(product), 5);
  });

  it("누락 입력은 기록하고 범위를 넓힌다", () => {
    const full = est({ contractEnd: "2030-06-30", transfers: [fee()] });
    const none = est({ birthDate: null });
    expect(full.missingInputs).toEqual([]);
    expect(full.spread).toBeCloseTo(VALUATION_SPREAD.base);
    expect(none.missingInputs).toEqual(["나이", "계약기간", "최근 이적료"]);
    expect(none.spread).toBeCloseTo(
      VALUATION_SPREAD.base + VALUATION_SPREAD.noAge + VALUATION_SPREAD.noContract + VALUATION_SPREAD.noFeeAnchor,
    );
    expect(none.factors.find((f) => f.key === "age")!.defaulted).toBe(true);
  });

  it("표본 부족이면 범위를 더 넓히되 최대치를 넘지 않는다", () => {
    const lowP = { ...player, minutes: 200 };
    const r = est({ player: lowP, percentiles: computePercentiles(lowP, league, CTX), birthDate: null });
    expect(r.spread).toBeLessThanOrEqual(VALUATION_SPREAD.max);
    expect(r.spread).toBe(VALUATION_SPREAD.max);
  });

  it("최근 이적료가 있으면 중앙값을 이적료 쪽으로 당긴다", () => {
    const without = est({ contractEnd: "2030-06-30" });
    const withHigh = est({ contractEnd: "2030-06-30", transfers: [fee({ fee: 200_000_000 })] });
    expect(withHigh.mid).toBeGreaterThan(without.mid);
    expect(withHigh.evidence.some((e) => e.key === "transfer_fee")).toBe(true);
  });

  it("GBP 이적료는 환산해서 반영하고 라벨에 환산 표시", () => {
    const r = est({ transfers: [fee({ currency: "GBP" })] });
    expect(r.factors.find((f) => f.key === "fee_anchor")!.label).toContain("환산");
  });

  it("4년 넘은 이적료·임대·자유·비공개 이적료는 앵커로 쓰지 않는다", () => {
    expect(est({ transfers: [fee({ date: "2020-01-01" })] }).missingInputs).toContain("최근 이적료");
    expect(latestPaidTransfer([fee({ type: "LOAN" }), fee({ type: "FREE", fee: 0 }), fee({ fee: null })], CTX.asOf)).toBeNull();
    expect(latestPaidTransfer([fee({ date: "2027-01-01" })], CTX.asOf)).toBeNull(); // 기준일 이후
  });

  it("환율 없는 통화는 앵커로 쓰지 않는다", () => {
    expect(est({ transfers: [fee({ currency: "USD" })] }).missingInputs).toContain("최근 이적료");
  });

  it("나이가 많을수록 낮다", () => {
    expect(est({ birthDate: "1992-01-01" }).mid).toBeLessThan(est({ birthDate: "2004-01-01" }).mid);
  });

  it("출전 기록 없음 → 추정 안 함 (사유 포함)", () => {
    const zero = { ...player, minutes: 0 };
    const r = estimateValue({ ...base, player: zero, percentiles: computePercentiles(zero, league, CTX) });
    expect(r.available).toBe(false);
    if (!r.available) {
      expect(r.reason).toContain("출전");
      expect(r.label).toBe("추정치");
    }
  });

  it("비교 백분위 없음 → 추정 안 함", () => {
    const r = estimateValue({ ...base, percentiles: computePercentiles(player, [], CTX) });
    expect(r.available).toBe(false);
  });

  it("하한은 0 이하로 내려가지 않는다", () => {
    const weak = statLine({ fplId: 2, minutes: 420 });
    const r = est({ player: weak, percentiles: computePercentiles(weak, league, CTX), birthDate: "1985-01-01" });
    expect(r.low).toBeGreaterThan(0);
  });
});
