// 플레이어 렌즈 추정가치 v0.1 (CLAUDE.md 9장). v0 + 지난 시즌 혼합. 공식은 docs/valuation.md 에 공개한다.
// - 결과는 항상 범위(하한–상한)이고 "추정치" 라벨을 단다. 실제 시세처럼 보이게 하지 않는다.
// - 사용자 승인 전까지 VALUATION_STATUS = "draft" → 화면에 "시안" 표시.
import {
  FX_NOTE,
  FX_TO_EUR,
  MINUTES_PER_MATCH,
  VALUATION_AGE_TABLE,
  VALUATION_CONTRACT_TABLE,
  VALUATION_FEE_ANCHOR,
  VALUATION_PERF,
  VALUATION_POSITION_BASE_EUR_M,
  VALUATION_ROUND_EUR_M,
  VALUATION_SPREAD,
  VALUATION_STATUS,
  VALUATION_TIME,
  VALUATION_VERSION,
} from "./config";
import { formatMinutes, formatNumber } from "./metrics";
import { eurToKrw, formatEurAsKrw, formatKrw, formatKrwRange, roundKrwEok } from "./money";
import { pastSeasonWeight, scorePastSeason, type PastSeasonResult } from "./pastSeason";
import { keyMetricPercentiles, type PlayerPercentiles } from "./percentiles";
import type { Evidence, PastSeasonLine, SeasonContext, SeasonStatLine, TransferRecord } from "./types";

export const VALUATION_LABEL = "추정치";
export const VALUATION_STATUS_LABEL: Record<"draft" | "approved", string> = { draft: "시안", approved: "확정" };
/** 계산 방법 문서 (화면의 "계산 방법" 링크 대상) */
export const VALUATION_METHOD_DOC = "docs/valuation.md";
/** 이번 시즌 출전 0분 → 추정하지 않음 (사용자 결정 A1) */
export const NO_MINUTES_REASON = "이번 시즌 출전 기록이 없어 추정하지 않는다.";
export const NO_MINUTES_WITH_PAST_REASON =
  "이번 시즌 출전 기록이 없어 추정하지 않는다. 지난 시즌 기록만으로는 추정하지 않는다.";

export interface ValuationFactor {
  key: "base" | "performance" | "past_season" | "playing_time" | "age" | "contract" | "fee_anchor";
  label: string;
  value: number;
  display: string;
  /** 정보가 없어 기본값을 썼는지 */
  defaulted: boolean;
}

interface ValuationCommon {
  kind: "estimate";
  label: typeof VALUATION_LABEL;
  version: string;
  status: "draft" | "approved";
  statusLabel: string;
  asOf: string;
  methodDoc: string;
}

export interface ValuationEstimate extends ValuationCommon {
  available: true;
  /** low·mid·high 의 통화. 계산·정렬·DB 저장용이며 화면에 직접 보여 주지 않는다 */
  currency: "EUR";
  /** EUR 단위 (€M 아님) */
  low: number;
  mid: number;
  high: number;
  /** 화면용 원 금액 (억 원 단위로 반올림한 원 값) */
  lowKrw: number;
  midKrw: number;
  highKrw: number;
  /** 화면 표기 (원). 예: "860억~1,430억 원" */
  display: string;
  /** 중앙값 표기 (원). 예: "약 1,140억 원" */
  midDisplay: string;
  /** 환산 표기. "환산 · ECB 기준환율 2026-12-04" */
  fxNote: string;
  /** 중앙값 대비 ± 비율 */
  spread: number;
  factors: ValuationFactor[];
  evidence: Evidence[];
  missingInputs: string[];
  /** DB Valuation.calcVersion 에 넣을 값 (시안이면 "-draft" 가 붙는다) */
  calcVersion: string;
  /** 성과 점수 혼합 내역 (이번 시즌 + 지난 시즌) */
  blend: ValuationBlend;
}

export interface ValuationBlend {
  /** 이번 시즌 핵심 지표 백분위 평균. null = 평가 보류(출전 극소)라 쓰지 않음 */
  currentScore: number | null;
  /** 지난 시즌 반영 결과 (쓰지 않았으면 사유) */
  past: PastSeasonResult;
  /** 지난 시즌 비중 0–1 */
  pastWeight: number;
  /** 혼합 백분위 평균 = 성과 계수 입력 */
  score: number;
}

export interface ValuationUnavailable extends ValuationCommon {
  available: false;
  reason: string;
}

export type ValuationResult = ValuationEstimate | ValuationUnavailable;

export interface ValuationInput {
  player: SeasonStatLine;
  percentiles: PlayerPercentiles;
  ctx: SeasonContext;
  /** YYYY-MM-DD 또는 ISO. 없으면 null */
  birthDate: string | null;
  /** 계약 만료일. 현재 DB 에 없음 → null */
  contractEnd?: string | null;
  transfers?: TransferRecord[];
  fx?: Record<string, number>;
  /** 선수의 지난 시즌들 프리미어리그 합계 (바로 앞 시즌만 쓴다). 없으면 이번 시즌만 */
  pastSeasons?: PastSeasonLine[];
  /** 이번 시즌 리그 전체 (지난 시즌 값을 대입할 비교군). analyzePlayer 가 넘긴다 */
  league?: SeasonStatLine[];
  /** 지난 시즌 리그 전체 (있으면 지난 시즌 비교군으로 우선 사용) */
  pastLeague?: SeasonStatLine[];
}

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export function yearsBetween(fromIso: string, toIso: string): number | null {
  const a = Date.parse(fromIso.slice(0, 10));
  const b = Date.parse(toIso.slice(0, 10));
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return (b - a) / YEAR_MS;
}

/** 만 나이 */
export function ageOn(birthDate: string | null, asOf: string): number | null {
  if (!birthDate) return null;
  const b = birthDate.slice(0, 10);
  const [by, bm, bd] = b.split("-").map(Number);
  const [ay, am, ad] = asOf.slice(0, 10).split("-").map(Number);
  if ([by, bm, bd, ay, am, ad].some((n) => !Number.isFinite(n))) return null;
  let age = ay - by;
  if (am < bm || (am === bm && ad < bd)) age -= 1;
  return age;
}

export function performanceFactor(score: number): number {
  const s = Math.min(100, Math.max(0, score)) / 100;
  return VALUATION_PERF.min + VALUATION_PERF.span * Math.pow(s, VALUATION_PERF.exp);
}

export function playingTimeFactor(minutes: number, gameweeksPlayed: number): number {
  const available = gameweeksPlayed * MINUTES_PER_MATCH;
  if (available <= 0) return VALUATION_TIME.min;
  const share = Math.min(1, minutes / available / VALUATION_TIME.fullShare);
  return VALUATION_TIME.min + (1 - VALUATION_TIME.min) * share;
}

export function ageFactor(age: number): number {
  for (const [maxAge, factor] of VALUATION_AGE_TABLE) if (age <= maxAge) return factor;
  return VALUATION_AGE_TABLE[VALUATION_AGE_TABLE.length - 1][1];
}

export function contractFactor(yearsLeft: number): number {
  for (const [minYears, factor] of VALUATION_CONTRACT_TABLE) if (yearsLeft >= minYears) return factor;
  return VALUATION_CONTRACT_TABLE[VALUATION_CONTRACT_TABLE.length - 1][1];
}

export function feeAnchorWeight(yearsSince: number): number {
  if (yearsSince < 0) return 0;
  for (const [maxYears, weight] of VALUATION_FEE_ANCHOR) if (yearsSince <= maxYears) return weight;
  return 0;
}

export function roundToStep(valueEurM: number, step = VALUATION_ROUND_EUR_M): number {
  return Math.round(valueEurM / step) * step;
}

/** 이적료 앵커로 쓸 이적: 이적료가 공개된 가장 최근 완전 이적 */
export function latestPaidTransfer(transfers: TransferRecord[], asOf: string): TransferRecord | null {
  return (
    transfers
      .filter((t) => t.type === "PERMANENT" && t.fee !== null && t.fee > 0 && t.currency !== null && t.date <= asOf)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
  );
}

export function estimateValue(input: ValuationInput): ValuationResult {
  const { player, percentiles, ctx } = input;
  const fx = input.fx ?? FX_TO_EUR;
  const common: ValuationCommon = {
    kind: "estimate",
    label: VALUATION_LABEL,
    version: VALUATION_VERSION,
    status: VALUATION_STATUS,
    statusLabel: VALUATION_STATUS_LABEL[VALUATION_STATUS],
    asOf: ctx.asOf,
    methodDoc: VALUATION_METHOD_DOC,
  };

  // 사용자 결정 (2026-12-05 A1): 이번 시즌 0분이면 지난 시즌 기록이 있어도 추정하지 않는다.
  // 뛰지 않는 이유(부상·전력 외)를 공개 데이터로 알 수 없어서다. NaN·음수도 같은 처리.
  if (!(player.minutes > 0)) {
    const hasPast = (input.pastSeasons ?? []).some((s) => s.minutes > 0);
    return { ...common, available: false, reason: hasPast ? NO_MINUTES_WITH_PAST_REASON : NO_MINUTES_REASON };
  }
  // 평가 보류(출전 극소)면 percentile 이 모두 null → 이번 시즌 점수 없음
  const cardPercentiles = keyMetricPercentiles(percentiles)
    .map((m) => m.percentile)
    .filter((p): p is number => p !== null);
  const currentScore =
    cardPercentiles.length > 0 ? cardPercentiles.reduce((a, b) => a + b, 0) / cardPercentiles.length : null;
  const past = scorePastSeason({
    fplId: player.fplId,
    position: player.position,
    currentSeason: ctx.season,
    gameweeksPlayed: ctx.gameweeksPlayed,
    pastSeasons: input.pastSeasons,
    league: input.league,
    pastLeague: input.pastLeague,
  });
  if (currentScore === null && !past.used) {
    const why = percentiles.ratingWithheld
      ? `이번 시즌 출전 ${formatMinutes(player.minutes)}은 평가 기준(${formatMinutes(percentiles.ratingMinMinutes)})에 못 미치고`
      : "같은 포지션 비교 백분위가 없고";
    return { ...common, available: false, reason: `${why} 반영할 지난 시즌 기록도 없어 추정하지 않는다 (${past.reason}).` };
  }
  const pastWeight = past.used ? pastSeasonWeight(player.minutes, past.past.minutes, currentScore !== null) : 0;
  const score = (1 - pastWeight) * (currentScore ?? 0) + (past.used ? pastWeight * past.past.score : 0);

  const missingInputs: string[] = [];
  const factors: ValuationFactor[] = [];

  const base = VALUATION_POSITION_BASE_EUR_M[player.position];
  factors.push({ key: "base", label: "포지션 기본값", value: base, display: formatEurAsKrw(base * 1_000_000), defaulted: false });

  const perf = performanceFactor(score);
  const pct = (w: number) => `${Math.round(w * 100)}%`;
  const scoreParts: string[] = [];
  if (currentScore !== null) scoreParts.push(`이번 시즌 ${Math.round(currentScore)} × ${pct(1 - pastWeight)}`);
  if (past.used) scoreParts.push(`지난 시즌 ${Math.round(past.past.score)} × ${pct(pastWeight)}`);
  factors.push({
    key: "performance",
    label: `성과 계수 (핵심 지표 백분위 평균 ${Math.round(score)}${past.used ? ` = ${scoreParts.join(" + ")}` : ""})`,
    value: perf,
    display: `×${formatNumber(perf, 2)}`,
    defaulted: false,
  });
  if (!past.used) missingInputs.push("지난 시즌 기록");
  factors.push({
    key: "past_season",
    label: past.used
      ? `지난 시즌(${past.past.season}) 반영 ${pct(pastWeight)} (출전 ${formatMinutes(past.past.minutes)}${currentScore === null ? ", 이번 시즌 출전이 적어 지난 시즌만 사용" : ""})`
      : `지난 시즌 반영 없음 (${past.reason})`,
    value: pastWeight,
    display: pct(pastWeight),
    defaulted: !past.used,
  });

  const time = playingTimeFactor(player.minutes, ctx.gameweeksPlayed);
  factors.push({
    key: "playing_time",
    label: "출전 계수",
    value: time,
    display: `×${formatNumber(time, 2)}`,
    defaulted: false,
  });

  const age = ageOn(input.birthDate, ctx.asOf);
  const ageF = age === null ? 1 : ageFactor(age);
  if (age === null) missingInputs.push("나이");
  factors.push({
    key: "age",
    label: age === null ? "나이 계수 (생년월일 정보 없음)" : `나이 계수 (만 ${age}세)`,
    value: ageF,
    display: `×${formatNumber(ageF, 2)}`,
    defaulted: age === null,
  });

  const yearsLeft = input.contractEnd ? yearsBetween(ctx.asOf, input.contractEnd) : null;
  const contractF = yearsLeft === null ? 1 : contractFactor(yearsLeft);
  if (yearsLeft === null) missingInputs.push("계약기간");
  factors.push({
    key: "contract",
    label: yearsLeft === null ? "계약 계수 (계약기간 정보 없음)" : `계약 계수 (잔여 ${formatNumber(yearsLeft, 1)}년)`,
    value: contractF,
    display: `×${formatNumber(contractF, 2)}`,
    defaulted: yearsLeft === null,
  });

  const modelEurM = base * perf * time * ageF * contractF;

  // 최근 이적료 앵커
  const anchor = latestPaidTransfer(input.transfers ?? [], ctx.asOf);
  let anchorWeight = 0;
  let anchorEurM: number | null = null;
  if (anchor && anchor.currency && fx[anchor.currency] !== undefined && anchor.fee !== null) {
    const since = yearsBetween(anchor.date, ctx.asOf);
    anchorWeight = since === null ? 0 : feeAnchorWeight(since);
    anchorEurM = (anchor.fee * fx[anchor.currency]) / 1_000_000;
  }
  if (anchorWeight === 0) missingInputs.push("최근 이적료");
  factors.push({
    key: "fee_anchor",
    label:
      anchorWeight > 0 && anchor && anchorEurM !== null
        ? `최근 이적료 반영 ${Math.round(anchorWeight * 100)}% (${anchor.date}, ${formatEurAsKrw(anchorEurM * 1_000_000)}, ${FX_NOTE})`
        : "최근 이적료 반영 없음 (4년 이내 공개 이적료 없음)",
    value: anchorWeight,
    display: `${Math.round(anchorWeight * 100)}%`,
    defaulted: anchorWeight === 0,
  });

  const midEurM = anchorEurM !== null && anchorWeight > 0 ? (1 - anchorWeight) * modelEurM + anchorWeight * anchorEurM : modelEurM;

  let spread: number = VALUATION_SPREAD.base;
  if (percentiles.sample.lowSample)
    spread += past.used ? VALUATION_SPREAD.lowSampleWithPast : VALUATION_SPREAD.lowSample;
  if (!past.used) spread += VALUATION_SPREAD.noPastSeason;
  if (yearsLeft === null) spread += VALUATION_SPREAD.noContract;
  if (age === null) spread += VALUATION_SPREAD.noAge;
  if (anchorWeight === 0) spread += VALUATION_SPREAD.noFeeAnchor;
  spread = Math.min(VALUATION_SPREAD.max, spread);

  const lowM = Math.max(VALUATION_ROUND_EUR_M, roundToStep(midEurM * (1 - spread)));
  const highM = Math.max(lowM, roundToStep(midEurM * (1 + spread)));
  const midM = roundToStep(midEurM);
  // 화면용 원 금액: €0.5M 반올림을 거치지 않은 값에서 바로 억 원 단위로 반올림한다 (이중 반올림 방지)
  const toKrwRounded = (eurM: number) => (roundKrwEok(eurToKrw(eurM * 1_000_000)) ?? 0) * 100_000_000;
  const lowKrw = toKrwRounded(Math.max(VALUATION_ROUND_EUR_M, midEurM * (1 - spread)));
  const highKrw = Math.max(lowKrw, toKrwRounded(midEurM * (1 + spread)));
  const midKrw = Math.min(highKrw, Math.max(lowKrw, toKrwRounded(midEurM)));

  const evidence: Evidence[] = [
    {
      key: "key_metric_percentile_mean",
      label: past.used ? "핵심 지표 백분위 평균 (지난 시즌 혼합)" : "핵심 지표 백분위 평균",
      value: Math.round(score),
      display: `${Math.round(score)}`,
      context: past.used ? scoreParts.join(" + ") : percentiles.pool.description,
    },
    {
      key: "minutes",
      label: "출전시간",
      value: player.minutes,
      display: formatMinutes(player.minutes),
      context: `${ctx.gameweeksPlayed}라운드 중`,
    },
    { key: "goals", label: "득점", value: player.goals, display: `${player.goals}` },
    { key: "assists", label: "도움", value: player.assists, display: `${player.assists}` },
    { key: "xgi", label: "xGI", value: player.xg + player.xa, display: formatNumber(player.xg + player.xa, 2) },
  ];
  if (past.used && currentScore !== null)
    evidence.push({
      key: "current_key_metric_percentile_mean",
      label: "이번 시즌 핵심 지표 백분위 평균",
      value: Math.round(currentScore),
      display: `${Math.round(currentScore)}`,
      context: percentiles.pool.description,
    });
  if (past.used) {
    evidence.push(
      {
        key: "past_key_metric_percentile_mean",
        label: `지난 시즌(${past.past.season}) 핵심 지표 백분위 평균`,
        value: Math.round(past.past.score),
        display: `${Math.round(past.past.score)}`,
        context: past.past.poolDescription,
      },
      {
        key: "past_minutes",
        label: `지난 시즌(${past.past.season}) 출전시간`,
        value: past.past.minutes,
        display: formatMinutes(past.past.minutes),
      },
      ...past.past.metrics.map(
        (m): Evidence => ({
          key: `past_${m.key}`,
          label: `지난 시즌 ${m.label}`,
          value: m.value,
          display: m.display,
          percentile: m.percentile,
          context: m.percentile === null ? "그 시즌 미집계 또는 비교 불가" : past.past.poolDescription,
        }),
      ),
    );
  }
  if (age !== null) evidence.push({ key: "age", label: "나이", value: age, display: `만 ${age}세` });
  if (anchor && anchorWeight > 0 && anchorEurM !== null)
    evidence.push({
      key: "transfer_fee",
      label: "최근 이적료",
      // 원 (환산, 반올림 전)
      value: eurToKrw(anchorEurM * 1_000_000),
      display: formatEurAsKrw(anchorEurM * 1_000_000),
      context: `${anchor.date} · ${FX_NOTE} · ${anchor.sourceName} · ${anchor.sourceUrl}`,
    });

  return {
    ...common,
    available: true,
    currency: "EUR",
    low: lowM * 1_000_000,
    mid: midM * 1_000_000,
    high: highM * 1_000_000,
    lowKrw,
    midKrw,
    highKrw,
    display: formatKrwRange(lowKrw, highKrw),
    midDisplay: formatKrw(midKrw, { approx: true }),
    fxNote: FX_NOTE,
    spread,
    factors,
    evidence,
    missingInputs,
    calcVersion: VALUATION_STATUS === "draft" ? `${VALUATION_VERSION}-draft` : VALUATION_VERSION,
    blend: { currentScore, past, pastWeight, score },
  };
}
