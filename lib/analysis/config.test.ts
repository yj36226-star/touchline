import { describe, expect, it } from "vitest";
import {
  FORM_METRICS,
  KEY_METRICS,
  MIN_MINUTES_CAP,
  MIN_MINUTES_FLOOR,
  RADAR_METRICS,
  VALUATION_STATUS,
  RATING_MIN_MINUTES_FLOOR,
  VALUATION_PAST,
  minMinutesForPool,
  ratingMinMinutes,
  reportMetrics,
} from "./config";
import { METRICS } from "./metrics";

describe("minMinutesForPool", () => {
  it("시즌 시작 전·초반은 하한 270분", () => {
    expect(minMinutesForPool(0)).toBe(MIN_MINUTES_FLOOR);
    expect(minMinutesForPool(1)).toBe(MIN_MINUTES_FLOOR);
    expect(minMinutesForPool(-3)).toBe(MIN_MINUTES_FLOOR);
  });
  it("13라운드 → 13×90×0.35 = 409.5 → 410분", () => {
    expect(minMinutesForPool(13)).toBe(410);
  });
  it("하한을 처음 넘는 경계 (8라운드 252 → 270, 9라운드 283.5 → 284)", () => {
    expect(minMinutesForPool(8)).toBe(270);
    expect(minMinutesForPool(9)).toBe(284);
  });
  it("시즌 끝과 초과 입력은 38라운드로 자르고 상한을 넘지 않는다", () => {
    expect(minMinutesForPool(38)).toBe(1197);
    expect(minMinutesForPool(50)).toBe(1197);
    expect(minMinutesForPool(38)).toBeLessThanOrEqual(MIN_MINUTES_CAP);
  });
  it("소수 라운드는 내림", () => {
    expect(minMinutesForPool(13.9)).toBe(410);
  });
});

describe("지표 목록", () => {
  it("핵심 지표 카드는 포지션마다 4개", () => {
    for (const keys of Object.values(KEY_METRICS)) expect(keys).toHaveLength(4);
  });
  it("모든 포지션 지표 키는 METRICS 에 정의돼 있다", () => {
    for (const map of [KEY_METRICS, RADAR_METRICS, FORM_METRICS])
      for (const keys of Object.values(map)) for (const k of keys) expect(METRICS[k]).toBeDefined();
  });
  it("리포트 후보는 카드·방사형 그래프 합집합이고 중복이 없다", () => {
    const r = reportMetrics("MID");
    expect(new Set(r).size).toBe(r.length);
    for (const k of [...KEY_METRICS.MID, ...RADAR_METRICS.MID]) expect(r).toContain(k);
  });
  it("추정가치는 사용자 승인 전까지 시안", () => {
    expect(VALUATION_STATUS).toBe("draft");
  });
});

describe("ratingMinMinutes (평가 보류 기준)", () => {
  it("표본 기준의 절반, 최소 180분", () => {
    expect(ratingMinMinutes(0)).toBe(RATING_MIN_MINUTES_FLOOR);
    expect(ratingMinMinutes(13)).toBe(205);
    expect(ratingMinMinutes(38)).toBe(599);
  });
  it("항상 표본 기준 이하", () => {
    for (let gw = 0; gw <= 38; gw++) expect(ratingMinMinutes(gw)).toBeLessThanOrEqual(minMinutesForPool(gw));
  });
});

describe("VALUATION_PAST", () => {
  it("지난 시즌 비중 상한은 1 미만 (이번 시즌 점수가 있으면 항상 섞인다)", () => {
    expect(VALUATION_PAST.maxWeight).toBeLessThan(1);
    expect(VALUATION_PAST.minuteWeight).toBeGreaterThan(0);
  });
});
