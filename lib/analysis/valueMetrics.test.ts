import { describe, expect, it } from "vitest";
import { CTX, statLine } from "./__fixtures__/factories";
import type { TransferRecord } from "./types";
import type { ValuationResult } from "./valuation";
import { computeValueMetrics, latestSigning, rankByPointsPerMillion, toEur } from "./valueMetrics";

const ok = { minutes: 900, minMinutes: 410, lowSample: false };
const player = statLine({ fplId: 1, goals: 6, assists: 4 });
const t = (o: Partial<TransferRecord> = {}): TransferRecord => ({
  date: "2025-07-01",
  fee: 50_000_000,
  currency: "EUR",
  type: "PERMANENT",
  sourceUrl: "https://example.com/EXAMPLE",
  sourceName: "EXAMPLE 구단 발표",
  ...o,
});
const run = (transfers: TransferRecord[], estimate: ValuationResult | null = null, sample = ok) =>
  computeValueMetrics({ player, sample, transfers, estimate, asOf: CTX.asOf });

describe("toEur", () => {
  it("EUR 은 그대로, GBP 는 환산 표시, 모르는 통화는 null", () => {
    expect(toEur(10, "EUR")).toEqual({ eur: 10, converted: false, fxAsOf: null });
    const g = toEur(10, "GBP")!;
    expect(g.converted).toBe(true);
    expect(g.eur).toBeGreaterThan(10);
    expect(toEur(10, "USD")).toBeNull();
  });
});

describe("latestSigning", () => {
  it("임대는 빼고 가장 최근 완전·자유 이적", () => {
    const s = latestSigning([t({ date: "2023-01-01" }), t({ date: "2025-01-01", type: "LOAN" })], CTX.asOf);
    expect(s?.date).toBe("2023-01-01");
  });
});

describe("computeValueMetrics", () => {
  it("€1M당 공격포인트 = (득점 + 도움) ÷ 이적료(€M)", () => {
    const v = run([t()]);
    expect(v.attackingPoints).toBe(10);
    expect(v.pointsPerMillion).toBeCloseTo(0.2);
    expect(v.pointsPerMillionDisplay).toBe("0.20");
    expect(v.insight.evidence.some((e) => e.key === "transfer_fee")).toBe(true);
    expect(v.fee?.sourceUrl).toBe("https://example.com/EXAMPLE");
  });
  it("이적 기록 없음 → 정보 없음 + 사유", () => {
    const v = run([]);
    expect(v.pointsPerMillion).toBeNull();
    expect(v.pointsPerMillionDisplay).toBe("정보 없음");
    expect(v.reasons[0]).toContain("이적 기록이 없다");
    expect(v.insight.id).toBe("value.unavailable");
  });
  it("자유 이적·비공개·0 이적료", () => {
    expect(run([t({ type: "FREE", fee: null })]).reasons[0]).toContain("자유 이적");
    expect(run([t({ fee: null, currency: null })]).reasons[0]).toContain("공개되지 않았다");
    expect(run([t({ fee: 0 })]).reasons[0]).toContain("0");
  });
  it("GBP 이적료는 환산 표시", () => {
    expect(run([t({ currency: "GBP" })]).fee?.display).toContain("GBP 환산");
  });
  it("이적료 대비 추정가치는 추정치 라벨과 함께", () => {
    const estimate = {
      kind: "estimate",
      label: "추정치",
      version: "v0",
      status: "draft",
      statusLabel: "시안",
      asOf: CTX.asOf,
      methodDoc: "docs/valuation.md",
      available: true,
      currency: "EUR",
      low: 40_000_000,
      mid: 50_000_000,
      high: 60_000_000,
      display: "€40M – €60M",
      spread: 0.2,
      factors: [],
      evidence: [],
      missingInputs: [],
      calcVersion: "v0.1-draft",
      blend: {
        currentScore: 60,
        past: { used: false, season: "2025/26", minutes: null, reason: "지난 시즌(2025/26) 프리미어리그 기록 없음" },
        pastWeight: 0,
        score: 60,
      },
    } satisfies ValuationResult;
    const v = run([t()], estimate);
    expect(v.feeVsEstimate).toMatchObject({ low: 0.8, high: 1.2, label: "추정치", statusLabel: "시안" });
    expect(v.feeVsEstimate?.display).toBe("이적료의 0.8–1.2배");
  });
  it("추정가치를 못 냈으면 배율 대신 사유", () => {
    const v = run([t()], {
      kind: "estimate",
      label: "추정치",
      version: "v0",
      status: "draft",
      statusLabel: "시안",
      asOf: CTX.asOf,
      methodDoc: "docs/valuation.md",
      available: false,
      reason: "출전 기록 없음",
    });
    expect(v.feeVsEstimate).toBeNull();
    expect(v.reasons.join(" ")).toContain("출전 기록 없음");
  });
  it("표본 부족이면 참고용 문구와 확신도 low", () => {
    const v = run([t()], null, { minutes: 100, minMinutes: 410, lowSample: true });
    expect(v.insight.text).toContain("참고용");
    expect(v.insight.confidence).toBe("low");
  });
});

describe("rankByPointsPerMillion", () => {
  it("값 없음·표본 부족 제외, 내림차순, 순위 부여, 개수 제한", () => {
    const rows = [
      { key: "a", pointsPerMillion: 0.1, lowSample: false },
      { key: "b", pointsPerMillion: null, lowSample: false },
      { key: "c", pointsPerMillion: 0.9, lowSample: true },
      { key: "d", pointsPerMillion: 0.5, lowSample: false },
      { key: "e", pointsPerMillion: 0.3, lowSample: false },
    ];
    const r = rankByPointsPerMillion(rows, 2);
    expect(r.map((x) => [x.key, x.rank])).toEqual([
      ["d", 1],
      ["e", 2],
    ]);
  });
});
