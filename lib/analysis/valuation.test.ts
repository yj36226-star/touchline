import { describe, expect, it } from "vitest";
import { CTX, pool, statLine } from "./__fixtures__/factories";
import { VALUATION_PAST, VALUATION_SPREAD, ratingMinMinutes } from "./config";
import { computePercentiles } from "./percentiles";
import {
  ageFactor,
  ageOn,
  contractFactor,
  estimateValue,
  feeAnchorWeight,
  latestPaidTransfer,
  NO_MINUTES_REASON,
  NO_MINUTES_WITH_PAST_REASON,
  performanceFactor,
  playingTimeFactor,
  roundToStep,
  type ValuationEstimate,
} from "./valuation";
import type { PastSeasonLine, TransferRecord } from "./types";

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

/** 지난 시즌 합계 (pool 의 i 번째 선수와 같은 90분당 수준, 3,000분) */
const past = (o: Partial<PastSeasonLine> = {}, i = 15): PastSeasonLine => ({
  season: "2025/26",
  minutes: 3000,
  starts: 33,
  goals: (i * 3000) / 900,
  assists: (i * 3000) / 900,
  xg: (i * 3000) / 900,
  xa: (i * 3000) / 900,
  xgi: (2 * i * 3000) / 900,
  yellowCards: 0,
  redCards: 0,
  cleanSheets: 0,
  goalsConceded: 0,
  saves: 0,
  tackles: (i * 2 * 3000) / 900,
  recoveries: (i * 5 * 3000) / 900,
  clearancesBlocksInterceptions: (i * 3 * 3000) / 900,
  defensiveContribution: (i * 10 * 3000) / 900,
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
    expect(r.calcVersion).toBe("v0.1-draft");
    expect(r.version).toBe("v0.1");
    expect(r.low).toBeLessThanOrEqual(r.mid);
    expect(r.mid).toBeLessThanOrEqual(r.high);
    expect(r.low).toBeGreaterThan(0);
    // 화면 표기는 원 ("860억~1,430억 원"), 유로 기호 없음
    expect(r.display).toMatch(/^[\d,]+억~[\d,]+억 원$/);
    expect(r.midDisplay).toMatch(/^약 [\d,]+억 원$/);
    expect(r.fxNote).toBe("환산 · ECB 기준환율 2026-12-04");
    expect(r.lowKrw).toBeLessThanOrEqual(r.midKrw);
    expect(r.midKrw).toBeLessThanOrEqual(r.highKrw);
    for (const f of r.factors) expect(`${f.label} ${f.display}`).not.toMatch(/[€£]|\dM\b/);
    for (const e of r.evidence) expect(e.display).not.toMatch(/[€£]/);
    expect(r.methodDoc).toBe("docs/valuation.md");
    expect(r.factors.map((f) => f.key)).toEqual(["base", "performance", "past_season", "playing_time", "age", "contract", "fee_anchor"]);
  });

  it("공식 그대로: 기본값 × 성과 × 출전 × 나이 × 계약", () => {
    const r = est();
    const product = r.factors
      .filter((f) => ["base", "performance", "playing_time", "age", "contract"].includes(f.key))
      .reduce((a, f) => a * f.value, 1);
    expect(r.mid / 1_000_000).toBeCloseTo(roundToStep(product), 5);
  });

  it("누락 입력은 기록하고 범위를 넓힌다", () => {
    const full = est({ contractEnd: "2030-06-30", transfers: [fee()], pastSeasons: [past()], league });
    const none = est({ birthDate: null });
    expect(full.missingInputs).toEqual([]);
    expect(full.spread).toBeCloseTo(VALUATION_SPREAD.base);
    expect(none.missingInputs).toEqual(["지난 시즌 기록", "나이", "계약기간", "최근 이적료"]);
    expect(none.spread).toBeCloseTo(
      VALUATION_SPREAD.base +
        VALUATION_SPREAD.noPastSeason +
        VALUATION_SPREAD.noAge +
        VALUATION_SPREAD.noContract +
        VALUATION_SPREAD.noFeeAnchor,
    );
    expect(none.factors.find((f) => f.key === "age")!.defaulted).toBe(true);
  });

  it("표본 부족이면 범위를 더 넓히되 최대치를 넘지 않는다", () => {
    const lowP = { ...player, minutes: 300 };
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
    expect(r.factors.find((f) => f.key === "fee_anchor")!.label).toContain("ECB 기준환율 2026-12-04");
    const ev = r.evidence.find((e) => e.key === "transfer_fee")!;
    expect(ev.display).toMatch(/^약 [\d,]+억 원$/);
    expect(ev.context).toContain("환산 · ECB 기준환율 2026-12-04");
  });

  it("화면용 원 금액은 EUR 범위와 맞고(반올림 차이 10억 원 이내) 포지션 기본값도 원으로", () => {
    const r = est({ transfers: [fee()] });
    const krw = (eur: number) => eur * 1425.57;
    expect(Math.abs(r.lowKrw - krw(r.low))).toBeLessThan(10_000_000_000);
    expect(Math.abs(r.highKrw - krw(r.high))).toBeLessThan(10_000_000_000);
    // 억 원 단위로 반올림된 값
    expect(r.lowKrw % 100_000_000).toBe(0);
    expect(r.highKrw % 100_000_000).toBe(0);
    // FWD 기본값 €45M × 1425.57 = 641.5억 → 약 640억 원
    expect(est({ player: { ...player, position: "FWD" } }).factors[0].display).toBe("약 640억 원");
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

  it("평가 보류(출전 극소) + 지난 시즌 없음 → 추정 안 함, 사유에 평가 기준", () => {
    const tiny = { ...player, minutes: 12, goals: 1 };
    const r = estimateValue({ ...base, player: tiny, percentiles: computePercentiles(tiny, league, CTX), league });
    expect(r.available).toBe(false);
    if (!r.available) expect(r.reason).toContain("평가 기준");
  });

  it("하한은 0 이하로 내려가지 않는다", () => {
    const weak = statLine({ fplId: 2, minutes: 420 });
    const r = est({ player: weak, percentiles: computePercentiles(weak, league, CTX), birthDate: "1985-01-01" });
    expect(r.low).toBeGreaterThan(0);
  });
});

describe("지난 시즌 혼합 (v0.1)", () => {
  const weakNow = { ...league[3], fplId: 1, minutes: 1170 };
  const weakPp = computePercentiles(weakNow, league, CTX);
  const withPast = (o: Partial<Parameters<typeof estimateValue>[0]> = {}) =>
    est({ player: weakNow, percentiles: weakPp, league, ...o });

  it("지난 시즌이 좋으면 중앙값이 오르고, 혼합 점수는 두 시즌 사이다", () => {
    const now = withPast();
    const mixed = withPast({ pastSeasons: [past({}, 19)] });
    expect(mixed.mid).toBeGreaterThan(now.mid);
    expect(mixed.blend.past.used).toBe(true);
    if (mixed.blend.past.used) {
      expect(mixed.blend.score).toBeGreaterThan(mixed.blend.currentScore!);
      expect(mixed.blend.score).toBeLessThan(mixed.blend.past.past.score);
    }
    expect(mixed.blend.pastWeight).toBeCloseTo(1500 / (1500 + 1170), 5);
  });

  it("지난 시즌 반영은 계수·근거에 드러난다", () => {
    const r = withPast({ pastSeasons: [past({}, 19)] });
    const f = r.factors.find((x) => x.key === "past_season")!;
    expect(f.defaulted).toBe(false);
    expect(f.label).toContain("2025/26");
    expect(r.factors.find((x) => x.key === "performance")!.label).toContain("지난 시즌");
    const keys = r.evidence.map((e) => e.key);
    expect(keys).toEqual(
      expect.arrayContaining(["current_key_metric_percentile_mean", "past_key_metric_percentile_mean", "past_minutes"]),
    );
    expect(r.missingInputs).not.toContain("지난 시즌 기록");
  });

  it("지난 시즌이 없으면 이번 시즌만 쓰고 범위를 넓힌다", () => {
    const r = withPast();
    expect(r.blend.pastWeight).toBe(0);
    expect(r.factors.find((x) => x.key === "past_season")!.defaulted).toBe(true);
    expect(r.missingInputs).toContain("지난 시즌 기록");
    const mixed = withPast({ pastSeasons: [past({}, 3)] });
    expect(r.spread - mixed.spread).toBeCloseTo(VALUATION_SPREAD.noPastSeason, 5);
  });

  it("이번 시즌 표본 부족을 지난 시즌이 보완하면 범위 확대가 줄어든다", () => {
    const lowP = { ...player, minutes: 300 };
    const lowPp = computePercentiles(lowP, league, CTX);
    const alone = est({ player: lowP, percentiles: lowPp, league, contractEnd: "2030-06-30", transfers: [fee()] });
    const helped = est({
      player: lowP,
      percentiles: lowPp,
      league,
      contractEnd: "2030-06-30",
      transfers: [fee()],
      pastSeasons: [past()],
    });
    expect(alone.spread).toBeCloseTo(VALUATION_SPREAD.base + VALUATION_SPREAD.lowSample + VALUATION_SPREAD.noPastSeason, 5);
    expect(helped.spread).toBeCloseTo(VALUATION_SPREAD.base + VALUATION_SPREAD.lowSampleWithPast, 5);
  });

  it("이번 시즌 평가 보류(출전 극소)면 지난 시즌만 쓴다", () => {
    const tiny = { ...player, minutes: 100 };
    const r = est({ player: tiny, percentiles: computePercentiles(tiny, league, CTX), league, pastSeasons: [past()] });
    expect(r.blend.currentScore).toBeNull();
    expect(r.blend.pastWeight).toBe(1);
    expect(r.factors.find((x) => x.key === "past_season")!.label).toContain("지난 시즌만");
    // 출전 계수는 이번 시즌 출전 비율 그대로 (역할 축소 반영)
    expect(r.factors.find((x) => x.key === "playing_time")!.value).toBeLessThan(0.6);
  });

  it("이번 시즌 0분이면 지난 시즌이 있어도 추정하지 않는다", () => {
    const zero = { ...player, minutes: 0 };
    const r = estimateValue({
      ...base,
      player: zero,
      percentiles: computePercentiles(zero, league, CTX),
      league,
      pastSeasons: [past()],
    });
    expect(r.available).toBe(false);
  });
});

describe("이번 시즌 출전 0분 경계 (사용자 결정 A1)", () => {
  const RATING_MIN = ratingMinMinutes(CTX.gameweeksPlayed); // 13라운드 → 205분
  const run = (minutes: number, pastSeasons?: PastSeasonLine[]) => {
    const p = { ...player, minutes, goals: minutes > 0 ? 1 : 0 };
    return estimateValue({ ...base, player: p, percentiles: computePercentiles(p, league, CTX), league, pastSeasons });
  };

  it("0분 + 지난 시즌 주전 → 추정하지 않고, 지난 시즌만으로는 추정하지 않는다고 밝힌다", () => {
    const r = run(0, [past()]);
    expect(r.available).toBe(false);
    if (!r.available) {
      expect(r.reason).toBe(NO_MINUTES_WITH_PAST_REASON);
      expect(r.label).toBe("추정치");
      expect(r.statusLabel).toBe("시안");
    }
  });

  it("0분 + 지난 시즌 없음 → 추정하지 않음 (기본 사유)", () => {
    for (const ps of [undefined, [], [past({ minutes: 0 })]]) {
      const r = run(0, ps);
      expect(r.available).toBe(false);
      if (!r.available) expect(r.reason).toBe(NO_MINUTES_REASON);
    }
  });

  it("NaN·음수 출전시간도 0분과 같이 추정하지 않는다", () => {
    for (const m of [Number.NaN, -1]) expect(run(m, [past()]).available).toBe(false);
  });

  it("1분 + 지난 시즌 주전 → 지난 시즌만으로 추정 (출전 계수는 바닥 근처)", () => {
    const r = run(1, [past()]);
    expect(r.available).toBe(true);
    if (r.available) {
      expect(r.blend.currentScore).toBeNull();
      expect(r.blend.pastWeight).toBe(1);
      expect(r.factors.find((f) => f.key === "playing_time")!.value).toBeLessThan(0.51);
      expect(r.low).toBeLessThanOrEqual(r.mid);
      expect(r.mid).toBeLessThanOrEqual(r.high);
    }
  });

  it("1분 + 지난 시즌 없음 → 추정하지 않음 (평가 기준 사유)", () => {
    const r = run(1);
    expect(r.available).toBe(false);
    if (!r.available) expect(r.reason).toContain(`평가 기준(${RATING_MIN}분)`);
  });

  it("평가 기준 직전(204분): 지난 시즌 있으면 지난 시즌만, 없으면 추정 안 함", () => {
    const withPast = run(RATING_MIN - 1, [past()]);
    expect(withPast.available).toBe(true);
    if (withPast.available) {
      expect(withPast.blend.currentScore).toBeNull();
      expect(withPast.blend.pastWeight).toBe(1);
    }
    expect(run(RATING_MIN - 1).available).toBe(false);
  });

  it("평가 기준 직후(205분): 이번 시즌 점수를 쓰고, 지난 시즌 비중은 최대 80%", () => {
    const withPast = run(RATING_MIN, [past()]);
    expect(withPast.available).toBe(true);
    if (withPast.available) {
      expect(withPast.blend.currentScore).not.toBeNull();
      expect(withPast.blend.pastWeight).toBeCloseTo(VALUATION_PAST.maxWeight, 5); // 1500 / (1500 + 205) > 80%
    }
    const alone = run(RATING_MIN);
    expect(alone.available).toBe(true);
    if (alone.available) {
      expect(alone.blend.pastWeight).toBe(0);
      expect(alone.missingInputs).toContain("지난 시즌 기록");
    }
  });

  it("지난 시즌 900분 미만은 없는 것과 같다 (평가 보류면 추정 안 함)", () => {
    expect(run(RATING_MIN - 1, [past({ minutes: 899 })]).available).toBe(false);
    expect(run(RATING_MIN - 1, [past({ minutes: 900 })]).available).toBe(true);
  });
});
