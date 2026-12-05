// 가성비 지표 (CLAUDE.md 8장 7번): €1M당 공격포인트, 이적료 대비 추정가치.
import { FX_AS_OF, FX_TO_EUR } from "./config";
import { formatEurM, formatNumber } from "./metrics";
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
  amount: number;
  currency: string;
  eur: number;
  converted: boolean;
  display: string;
  sourceUrl: string;
  sourceName: string;
}

export interface ValueMetrics {
  /** 이번 시즌 득점 + 도움 */
  attackingPoints: number;
  fee: FeeInfo | null;
  /** €1M당 공격포인트. null 이면 reason 참고 */
  pointsPerMillion: number | null;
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
    if (!eur) reasons.push(`${signing.currency} 환율 정보가 없어 계산하지 않았다.`);
    else
      fee = {
        date: signing.date,
        amount: signing.fee,
        currency: signing.currency,
        eur: eur.eur,
        converted: eur.converted,
        display: `${formatEurM(eur.eur)}${eur.converted ? ` (${signing.currency} 환산, ${eur.fxAsOf} 환율)` : ""}`,
        sourceUrl: signing.sourceUrl,
        sourceName: signing.sourceName,
      };
  }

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
      value: fee.eur,
      display: fee.display,
      context: `${fee.date} · ${fee.sourceName} · ${fee.sourceUrl}`,
    });

  let insight: Insight;
  if (pointsPerMillion === null) {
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
      text: `${sample.lowSample ? "표본이 적어 참고용이다. " : ""}이번 시즌 공격포인트 ${attackingPoints}개, 이적료 €1M당 ${formatNumber(pointsPerMillion, 2)}개다.`,
      evidence,
      confidence: sample.lowSample ? "low" : "medium",
      tone: "neutral",
      lowSample: sample.lowSample,
    };
  }

  return {
    attackingPoints,
    fee,
    pointsPerMillion,
    pointsPerMillionDisplay: pointsPerMillion === null ? "정보 없음" : formatNumber(pointsPerMillion, 2),
    feeVsEstimate,
    reasons,
    insight,
  };
}

export interface ValueRankRow {
  key: string;
  pointsPerMillion: number | null;
  lowSample: boolean;
}

/** 가성비 랭킹: 값이 없거나 표본 부족인 선수는 빼고 €1M당 공격포인트 내림차순 */
export function rankByPointsPerMillion<T extends ValueRankRow>(rows: T[], limit = 10): (T & { rank: number })[] {
  return rows
    .filter((r): r is T & { pointsPerMillion: number } => r.pointsPerMillion !== null && !r.lowSample)
    .sort((a, b) => b.pointsPerMillion - a.pointsPerMillion)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
