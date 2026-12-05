// 화면 표시용 포맷 함수. 순수 함수만 둔다 (현재 시각을 직접 읽지 않는다).
// 날짜는 한국 시간(Asia/Seoul) 기준으로 표시한다.
import type { PositionCode } from "./player";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function kstParts(date: Date): { y: number; m: number; d: number } {
  const k = new Date(date.getTime() + KST_OFFSET_MS);
  return { y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate() };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 위키데이터 날짜 정밀도에 맞춰 표시한다.
 * 9 = 연("2019년"), 10 = 월("2019.07"), 11 이상·없음 = 일("2019.07.01").
 * 연·월 정밀도 날짜는 UTC 자정으로 저장돼 있어 KST 로 옮기지 않는다.
 */
export function formatDate(date: Date, precision?: number | null): string {
  if (precision === 9) return `${date.getUTCFullYear()}년`;
  if (precision === 10) return `${date.getUTCFullYear()}.${pad(date.getUTCMonth() + 1)}`;
  const { y, m, d } = kstParts(date);
  return `${y}.${pad(m)}.${pad(d)}`;
}

/** 경기표용 짧은 날짜 "11.29" (KST) */
export function formatShortDate(date: Date): string {
  const { m, d } = kstParts(date);
  return `${pad(m)}.${pad(d)}`;
}

/** 차트 x축용 소수 연도. 정밀도가 연이면 연 중간(0.5)에 놓는다. */
export function toDecimalYear(date: Date, precision?: number | null): number {
  const y = date.getUTCFullYear();
  if (precision === 9) return y + 0.5;
  const start = Date.UTC(y, 0, 1);
  const end = Date.UTC(y + 1, 0, 1);
  return y + (date.getTime() - start) / (end - start);
}

/** 기준일 시점의 만 나이 */
export function ageOn(birthDate: Date, asOf: Date): number {
  const b = kstParts(birthDate);
  const a = kstParts(asOf);
  let age = a.y - b.y;
  if (a.m < b.m || (a.m === b.m && a.d < b.d)) age -= 1;
  return age;
}

const CURRENCY_SYMBOL: Record<string, string> = { EUR: "€", GBP: "£", USD: "$" };

/** 금액을 "€12M", "£850K", "€1.25M" 식으로 */
export function formatMoney(amount: number, currency: string | null | undefined): string {
  const sym = CURRENCY_SYMBOL[currency ?? ""] ?? (currency ? `${currency} ` : "");
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `${sym}${trimNumber(m, m >= 100 ? 0 : 2)}M`;
  }
  if (amount >= 1_000) return `${sym}${trimNumber(amount / 1_000, 0)}K`;
  return `${sym}${trimNumber(amount, 0)}`;
}

/** 범위 "€30–38M" (둘 다 백만 단위 이상일 때 단위를 한 번만) */
export function formatMoneyRange(low: number, high: number, currency: string | null | undefined): string {
  if (low >= 1_000_000 && high >= 1_000_000) {
    const sym = CURRENCY_SYMBOL[currency ?? ""] ?? (currency ? `${currency} ` : "");
    return `${sym}${trimNumber(low / 1_000_000, 1)}–${trimNumber(high / 1_000_000, 1)}M`;
  }
  return `${formatMoney(low, currency)}–${formatMoney(high, currency)}`;
}

function trimNumber(n: number, maxFraction: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: maxFraction });
}

export function formatInt(n: number): string {
  return n.toLocaleString("ko-KR");
}

/** 소수 한 자리 (xG 등). null 이면 null */
export function formatDecimal(n: number | null | undefined, digits = 1): string | null {
  if (n === null || n === undefined || Number.isNaN(n)) return null;
  return n.toFixed(digits);
}

export const POSITION_LABEL: Record<PositionCode, string> = {
  GK: "골키퍼",
  DEF: "수비수",
  MID: "미드필더",
  FWD: "공격수",
};

export const FOOT_LABEL: Record<"LEFT" | "RIGHT" | "BOTH", string> = {
  LEFT: "왼발",
  RIGHT: "오른발",
  BOTH: "양발",
};

export const TRANSFER_TYPE_LABEL: Record<"PERMANENT" | "LOAN" | "FREE", string> = {
  PERMANENT: "완전 이적",
  LOAN: "임대",
  FREE: "자유 이적",
};

/**
 * 이니셜 아바타 글자.
 * 영문 이름의 첫 단어·마지막 단어 첫 글자 (예: "Cole Palmer" → "CP", "Gabriel Magalhães" → "GM").
 * 발음 구별 기호는 떼어 낸다.
 */
export function initialsOf(nameEn: string): string {
  const words = nameEn
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[\s-]+/)
    .filter((w) => /^[A-Za-zØøÆæ]/.test(w));
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
