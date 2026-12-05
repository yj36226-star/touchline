// 화면 표시용 포맷 함수. 순수 함수만 둔다 (현재 시각을 직접 읽지 않는다).
// 날짜는 한국 시간(Asia/Seoul) 기준으로 표시한다.
import { formatKrw, toKrw } from "@/lib/analysis/money";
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

/** 통화 코드 → 우리말 이름 (발표·보도 원문 금액 표기용) */
const CURRENCY_NAME_KO: Record<string, string> = { EUR: "유로", GBP: "파운드", USD: "달러", KRW: "원" };

/**
 * 원래 통화 금액을 우리말 단위로. 예: 50,000,000 GBP → "5,000만 파운드", 117,500,000 EUR → "1억 1,750만 유로".
 * 화면 본문 값이 아니라 출처 줄의 "발표 금액" 확인용이다 (2026-12-05 사용자 결정: 본문·표 금액은 원만).
 * 1만 미만 자리는 버리지 않고 만 단위로 반올림한다.
 */
export function formatOriginalAmount(amount: number, currency: string | null | undefined): string {
  const unit = CURRENCY_NAME_KO[currency ?? ""] ?? (currency ? currency : "");
  const tail = unit ? ` ${unit}` : "";
  if (!Number.isFinite(amount) || amount < 0) return "정보 없음";
  if (amount < 10_000) return `${Math.round(amount).toLocaleString("ko-KR")}${tail}`;
  const man = Math.round(amount / 10_000);
  const eok = Math.floor(man / 10_000);
  const restMan = man - eok * 10_000;
  const parts: string[] = [];
  if (eok > 0) parts.push(`${eok.toLocaleString("ko-KR")}억`);
  if (restMan > 0) parts.push(`${restMan.toLocaleString("ko-KR")}만`);
  return `${parts.join(" ")}${tail}`;
}

export interface KrwMoneyView {
  /** 원 표기 (예: "약 710억 원"). 환율을 모르는 통화면 "원화 환산 정보 없음" */
  text: string;
  /** 환산 표기 "환산 · ECB 기준환율 2026-12-04". 환산하지 못했으면 null */
  fxNote: string | null;
  /** 원래 통화 금액 (우리말 단위, 예: "5,000만 파운드"). 출처 줄에만 작게 쓴다 */
  originalText: string;
}

/**
 * 금액 → 원 표기. 환산·반올림은 분석 모듈(toKrw·formatKrw)만 쓴다 — 여기서 환율 식을 만들지 않는다.
 * 원래 통화가 원이 아니면 환산이라 "약"을 붙인다.
 */
export function formatMoneyKrw(amount: number, currency: string | null | undefined): KrwMoneyView {
  const originalText = formatOriginalAmount(amount, currency);
  if (currency === "KRW") return { text: formatKrw(amount), fxNote: null, originalText };
  const krw = currency ? toKrw(amount, currency) : null;
  if (!krw) return { text: "원화 환산 정보 없음", fxNote: null, originalText };
  return { text: formatKrw(krw.krw, { approx: true }), fxNote: krw.fxNote, originalText };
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
