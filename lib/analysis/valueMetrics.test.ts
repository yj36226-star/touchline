import { describe, expect, it } from "vitest";
import { CTX, statLine } from "./__fixtures__/factories";
import type { TransferRecord } from "./types";
import type { ValuationResult } from "./valuation";
import { computeValueMetrics, latestSigning, rankByPointsPer10BillionKrw, rankByPointsPerMillion, toEur } from "./valueMetrics";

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
  it("100억 원당 공격포인트 = (득점 + 도움) ÷ (이적료 원 환산 ÷ 100억)", () => {
    const v = run([t()]);
    expect(v.attackingPoints).toBe(10);
    // €50M × 1425.57 = 712.785억 원 → 10 ÷ 7.12785 = 1.403
    expect(v.fee?.krw).toBeCloseTo(71_278_500_000, -3);
    expect(v.pointsPer10BillionKrw).toBeCloseTo(1.403, 3);
    expect(v.pointsPer10BillionKrwDisplay).toBe("1.40");
    expect(v.insight.text).toBe("이번 시즌 공격포인트 10개, 이적료 100억 원당 1.40개다.");
    expect(v.insight.text).not.toMatch(/[€£]|1M/);
    expect(v.insight.evidence.some((e) => e.key === "transfer_fee")).toBe(true);
    expect(v.fee?.sourceUrl).toBe("https://example.com/EXAMPLE");
    // 옛 단위는 화면 이전 기간에만 남긴다
    expect(v.pointsPerMillion).toBeCloseTo(0.2);
  });
  it("이적료 표기는 원 + 환산 표기 (EUR 도 환산)", () => {
    const v = run([t()]);
    expect(v.fee?.display).toBe("약 710억 원");
    expect(v.fee?.fxNote).toBe("환산 · ECB 기준환율 2026-12-04");
    const ev = v.insight.evidence.find((e) => e.key === "transfer_fee")!;
    expect(ev.display).toBe("약 710억 원");
    expect(ev.context).toContain("환산 · ECB 기준환율 2026-12-04");
  });
  it("이적 기록 없음 → 정보 없음 + 사유", () => {
    const v = run([]);
    expect(v.pointsPer10BillionKrw).toBeNull();
    expect(v.pointsPer10BillionKrwDisplay).toBe("정보 없음");
    expect(v.pointsPerMillion).toBeNull();
    expect(v.reasons[0]).toContain("이적 기록이 없다");
    expect(v.insight.id).toBe("value.unavailable");
  });
  it("자유 이적·비공개·0 이적료", () => {
    expect(run([t({ type: "FREE", fee: null })]).reasons[0]).toContain("자유 이적");
    expect(run([t({ fee: null, currency: null })]).reasons[0]).toContain("공개되지 않았다");
    expect(run([t({ fee: 0 })]).reasons[0]).toContain("0");
  });
  it("GBP 이적료는 ECB 환율로 EUR 거쳐 원 환산", () => {
    // £50M ÷ 0.83413 = €59.94M × 1425.57 = 854.5억 원 → 850억 원
    const f = run([t({ currency: "GBP" })]).fee!;
    expect(f.converted).toBe(true);
    expect(f.display).toBe("약 850억 원");
    expect(f.eur).toBeCloseTo(50_000_000 / 0.83413, 0);
  });
  it("환율을 모르는 통화는 계산하지 않고 사유", () => {
    const v = run([t({ currency: "USD" })]);
    expect(v.fee).toBeNull();
    expect(v.reasons[0]).toContain("USD 환율 정보가 없어");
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
      lowKrw: 57_000_000_000,
      midKrw: 71_000_000_000,
      highKrw: 86_000_000_000,
      display: "570억~860억 원",
      midDisplay: "약 710억 원",
      fxNote: "환산 · ECB 기준환율 2026-12-04",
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

describe("rankByPointsPer10BillionKrw", () => {
  it("값 없음·표본 부족 제외, 내림차순, 순위 부여, 개수 제한", () => {
    const rows = [
      { key: "a", pointsPer10BillionKrw: 0.7, lowSample: false },
      { key: "b", pointsPer10BillionKrw: null, lowSample: false },
      { key: "c", pointsPer10BillionKrw: 6.3, lowSample: true },
      { key: "d", pointsPer10BillionKrw: 3.5, lowSample: false },
      { key: "e", pointsPer10BillionKrw: 2.1, lowSample: false },
    ];
    expect(rankByPointsPer10BillionKrw(rows, 2).map((x) => [x.key, x.rank])).toEqual([
      ["d", 1],
      ["e", 2],
    ]);
  });
});
