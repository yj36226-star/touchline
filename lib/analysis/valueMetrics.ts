// 가성비 지표 (CLAUDE.md 8장 7번): 100억 원당 공격포인트, 이적료 대비 추정가치.
// 2026-12-05 사용자 결정: 화면 금액은 원. 계산은 EUR → 원 환산(ECB 기준환율, config.ts) 후 한다.
import { FX_AS_OF, FX_NOTE, FX_TO_EUR, KRW_PER_EUR, VALUE_KRW_UNIT, VALUE_KRW_UNIT_LABEL } from "./config";
import { formatNumber } from "./metrics";
import { formatKrw, toKrw } from "./money";
import type { Evidence, Insight, SampleInfo, SeasonStatLine, TransferRecord } from "./types";
import { VALUATION_LABEL, type ValuationResult } from "./valuation";

export interface EurAmount {
  eur: number;
  /** 원래 통화가 EUR 이 아니라 고정 환율로 환산했는지 ("환산" 표시) */
  converted: boolean;
  fxAsOf: string | null;
}

export function toEur(amount: number, currency: string, fx: Record<string, number> = FX_TO_EUR): EurAmount | null {
  const rate = fx[currency];
  if (rate === undefined || !Number.isFinite(amount)) return null;
  return { eur: amount * rate, converted: currency !== "EUR", fxAsOf: currency !== "EUR" ? FX_AS_OF : null };
}

/** 가성비 계산 기준 이적: 가장 최근의 완전·자유 이적 (임대 제외) */
export function latestSigning(transfers: TransferRecord[], asOf: string): TransferRecord | null {
  return (
    transfers
      .filter((t) => (t.type === "PERMANENT" || t.type === "FREE") && t.date <= asOf)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
  );
}

export interface FeeInfo {
  date: string;
  /** 원래 통화 금액 (DB 값 그대로). 화면에 직접 쓰지 않는다 */
  amount: number;
  currency: string;
  eur: number;
  /** 원 환산 (반올림 전) */
  krw: number;
  /** 원래 통화가 EUR 이 아니었는지 (EUR 이어도 원으로 환산하므로 화면에는 항상 fxNote 를 단다) */
  converted: boolean;
  /** 화면 표기 (원). 예: "약 713억 원" */
  display: string;
  /** 환산 표기. "환산 · ECB 기준환율 2026-12-04" */
  fxNote: string;
  sourceUrl: string;
  sourceName: string;
}

export interface ValueMetrics {
  /** 이번 시즌 득점 + 도움 */
  attackingPoints: number;
  fee: FeeInfo | null;
  /** 100억 원당 공격포인트. null 이면 reason 참고 */
  pointsPer10BillionKrw: number | null;
  /** 예: "1.40". 값이 없으면 "정보 없음" */
  pointsPer10BillionKrwDisplay: string;
  /**
   * @deprecated €1M당 공격포인트 (옛 단위). 화면이 pointsPer10BillionKrw 로 옮기면 지운다.
   * 순서는 pointsPer10BillionKrw 와 같다.
   */
  pointsPerMillion: number | null;
  /** @deprecated pointsPer10BillionKrwDisplay 를 쓴다 */
  pointsPerMillionDisplay: string;
  /** 이적료 대비 추정가치 배율 (추정치 기반이라 "추정치" 라벨 필수) */
  feeVsEstimate: {
    low: number;
    high: number;
    display: string;
    label: typeof VALUATION_LABEL;
    statusLabel: string;
  } | null;
  /** 값이 없는 이유 ("정보 없음" 대신 보여 줄 설명) */
  reasons: string[];
  insight: Insight;
}

export interface ValueMetricsInput {
  player: SeasonStatLine;
  sample: SampleInfo;
  transfers: TransferRecord[];
  estimate?: ValuationResult | null;
  asOf: string;
  fx?: Record<string, number>;
  krwPerEur?: number;
}

export function computeValueMetrics(input: ValueMetricsInput): ValueMetrics {
  const { player, sample } = input;
  const attackingPoints = player.goals + player.assists;
  const reasons: string[] = [];
  const signing = latestSigning(input.transfers, input.asOf);

  let fee: FeeInfo | null = null;
  if (!signing) reasons.push("등록된 이적 기록이 없다.");
  else if (signing.type === "FREE") reasons.push("최근 이적이 자유 이적이라 이적료 기준 지표가 없다.");
  else if (signing.fee === null || signing.currency === null) reasons.push("최근 이적료가 공개되지 않았다.");
  else if (signing.fee === 0) reasons.push("최근 이적료가 0이라 나눌 수 없다.");
  else {
    const eur = toEur(signing.fee, signing.currency, input.fx);
    const krw = toKrw(signing.fee, signing.currency, input.fx, input.krwPerEur ?? KRW_PER_EUR);
    if (!eur || !krw) reasons.push(`${signing.currency} 환율 정보가 없어 계산하지 않았다.`);
    else
      fee = {
        date: signing.date,
        amount: signing.fee,
        currency: signing.currency,
        eur: eur.eur,
        krw: krw.krw,
        converted: eur.converted,
        display: formatKrw(krw.krw, { approx: true }),
        fxNote: FX_NOTE,
        sourceUrl: signing.sourceUrl,
        sourceName: signing.sourceName,
      };
  }

  const pointsPer10BillionKrw = fee ? attackingPoints / (fee.krw / VALUE_KRW_UNIT) : null;
  const pointsPerMillion = fee ? attackingPoints / (fee.eur / 1_000_000) : null;

  let feeVsEstimate: ValueMetrics["feeVsEstimate"] = null;
  const est = input.estimate;
  if (fee && est && est.available) {
    const low = est.low / fee.eur;
    const high = est.high / fee.eur;
    feeVsEstimate = {
      low,
      high,
      display: `이적료의 ${formatNumber(low, 1)}–${formatNumber(high, 1)}배`,
      label: VALUATION_LABEL,
      statusLabel: est.statusLabel,
    };
  } else if (fee && est && !est.available) {
    reasons.push(`추정가치를 내지 않아 이적료 대비 배율이 없다 (${est.reason})`);
  }

  const evidence: Evidence[] = [
    { key: "goals", label: "득점", value: player.goals, display: `${player.goals}` },
    { key: "assists", label: "도움", value: player.assists, display: `${player.assists}` },
  ];
  if (fee)
    evidence.push({
      key: "transfer_fee",
      label: "최근 이적료",
      // 원 (환산, 반올림 전)
      value: fee.krw,
      display: fee.display,
      context: `${fee.date} · ${fee.fxNote} · ${fee.sourceName} · ${fee.sourceUrl}`,
    });

  let insight: Insight;
  if (pointsPer10BillionKrw === null) {
    insight = {
      id: "value.unavailable",
      text: `가성비 지표를 계산할 수 없다. ${reasons[0] ?? ""}`.trim(),
      evidence,
      confidence: "low",
      tone: "neutral",
      lowSample: sample.lowSample,
    };
  } else {
    insight = {
      id: sample.lowSample ? "value.ppm.low-sample" : "value.ppm",
      text: `${sample.lowSample ? "표본이 적어 참고용이다. " : ""}이번 시즌 공격포인트 ${attackingPoints}개, 이적료 ${VALUE_KRW_UNIT_LABEL}당 ${formatNumber(pointsPer10BillionKrw, 2)}개다.`,
      evidence,
      confidence: sample.lowSample ? "low" : "medium",
      tone: "neutral",
      lowSample: sample.lowSample,
    };
  }

  return {
    attackingPoints,
    fee,
    pointsPer10BillionKrw,
    pointsPer10BillionKrwDisplay: pointsPer10BillionKrw === null ? "정보 없음" : formatNumber(pointsPer10BillionKrw, 2),
    pointsPerMillion,
    pointsPerMillionDisplay: pointsPerMillion === null ? "정보 없음" : formatNumber(pointsPerMillion, 2),
    feeVsEstimate,
    reasons,
    insight,
  };
}

export interface ValueRankRowKrw {
  key: string;
  pointsPer10BillionKrw: number | null;
  lowSample: boolean;
}

/** 가성비 랭킹: 값이 없거나 표본 부족인 선수는 빼고 100억 원당 공격포인트 내림차순 */
export function rankByPointsPer10BillionKrw<T extends ValueRankRowKrw>(rows: T[], limit = 10): (T & { rank: number })[] {
  return rows
    .filter((r): r is T & { pointsPer10BillionKrw: number } => r.pointsPer10BillionKrw !== null && !r.lowSample)
    .sort((a, b) => b.pointsPer10BillionKrw - a.pointsPer10BillionKrw)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** @deprecated rankByPointsPer10BillionKrw 를 쓴다 (순서는 같다) */
export interface ValueRankRow {
  key: string;
  pointsPerMillion: number | null;
  lowSample: boolean;
}

/** @deprecated rankByPointsPer10BillionKrw 를 쓴다 (순서는 같다) */
export function rankByPointsPerMillion<T extends ValueRankRow>(rows: T[], limit = 10): (T & { rank: number })[] {
  return rows
    .filter((r): r is T & { pointsPerMillion: number } => r.pointsPerMillion !== null && !r.lowSample)
    .sort((a, b) => b.pointsPerMillion - a.pointsPerMillion)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
