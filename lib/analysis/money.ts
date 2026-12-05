// 금액 원화 표기 (2026-12-05 사용자 결정: 화면의 모든 금액은 한화(원)로).
// 계산 내부는 EUR 로 하고, 화면으로 나가는 문자열만 여기서 원으로 만든다.
// 반올림 규칙 (config.ts KRW_ROUND_*):
//   100억 원 미만 → 1억 원 단위, 100억 원 이상 → 10억 원 단위, 0.5억 원 미만 → "1억 원 미만".
//   1조 원 이상은 "1조 2,340억 원"처럼 조를 앞에 쓴다.
import {
  FX_AS_OF,
  FX_NOTE,
  FX_TO_EUR,
  KRW_EOK,
  KRW_PER_EUR,
  KRW_ROUND_COARSE_EOK,
  KRW_ROUND_FINE_BELOW_EOK,
  KRW_ROUND_FINE_EOK,
} from "./config";

/** EUR 금액 → 원 (반올림 없음) */
export function eurToKrw(eur: number, krwPerEur: number = KRW_PER_EUR): number {
  return eur * krwPerEur;
}

export interface KrwAmount {
  /** 원 (반올림 없음) */
  krw: number;
  /** 원래 통화 → EUR → 원 으로 환산했다 (EUR 도 원으로 바꾸므로 항상 true) */
  converted: true;
  /** 환율 기준일 */
  fxAsOf: string;
  /** 화면 표기 "환산 · ECB 기준환율 2026-12-04" */
  fxNote: string;
}

/** 통화 금액 → 원. 환율을 모르는 통화면 null */
export function toKrw(
  amount: number,
  currency: string,
  fx: Record<string, number> = FX_TO_EUR,
  krwPerEur: number = KRW_PER_EUR,
): KrwAmount | null {
  const rate = fx[currency];
  if (rate === undefined || !Number.isFinite(amount)) return null;
  return { krw: amount * rate * krwPerEur, converted: true, fxAsOf: FX_AS_OF, fxNote: FX_NOTE };
}

/**
 * 원 → 억 원 단위 반올림 값 (억 원 수).
 * 0.5억 원 미만은 0 (표기는 "1억 원 미만"), 음수·NaN 은 null.
 */
export function roundKrwEok(krw: number): number | null {
  if (!Number.isFinite(krw) || krw < 0) return null;
  const eok = krw / KRW_EOK;
  const fine = Math.round(eok / KRW_ROUND_FINE_EOK) * KRW_ROUND_FINE_EOK;
  if (fine < KRW_ROUND_FINE_BELOW_EOK) return fine;
  return Math.round(eok / KRW_ROUND_COARSE_EOK) * KRW_ROUND_COARSE_EOK;
}

/** 억 원 수 → "1,140억" / "1조 2,340억" / "2조" (단위 "원" 없음) */
function eokText(eok: number): string {
  const jo = Math.floor(eok / 10_000);
  const rest = eok - jo * 10_000;
  if (jo === 0) return `${rest.toLocaleString("ko-KR")}억`;
  return rest === 0 ? `${jo}조` : `${jo}조 ${rest.toLocaleString("ko-KR")}억`;
}

/**
 * 원 금액 표기. 예: "약 1,140억 원", "75억 원", "1억 원 미만". 값이 없으면 "정보 없음".
 * approx = true 면 앞에 "약" (환산·추정 금액).
 */
export function formatKrw(krw: number | null, opts: { approx?: boolean } = {}): string {
  if (krw === null) return "정보 없음";
  const eok = roundKrwEok(krw);
  if (eok === null) return "정보 없음";
  if (eok === 0) return "1억 원 미만";
  return `${opts.approx ? "약 " : ""}${eokText(eok)} 원`;
}

/** 원 범위 표기. 예: "860억~1,430억 원". 반올림 후 같으면 "약 860억 원" */
export function formatKrwRange(lowKrw: number, highKrw: number): string {
  const lo = roundKrwEok(Math.min(lowKrw, highKrw));
  const hi = roundKrwEok(Math.max(lowKrw, highKrw));
  if (lo === null || hi === null) return "정보 없음";
  if (lo === hi) return formatKrw(Math.min(lowKrw, highKrw), { approx: true });
  const loText = lo === 0 ? "1억 미만" : eokText(lo);
  return `${loText}~${eokText(hi)} 원`;
}

/** EUR 금액 → 원 표기 (환산이므로 "약") */
export function formatEurAsKrw(eur: number): string {
  return formatKrw(eurToKrw(eur), { approx: true });
}
