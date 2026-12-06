// 게시판 규칙 엔진 (Phase 9). 순수 함수만: DB·환경 변수 없음 (글쓰기 화면 미리 알림에도 쓴다).
// 시안 규칙(docs/design/variants/board-admin.md "세 형식 공통 규칙"):
//  1. 이적설 낱말 → 경고. 공식 발표 링크가 없으면 올리되 운영자 확인 전까지 가림
//  2. 배팅 사이트 주소 → 저장 거절
//  3. 전화번호·메일 모양 → ●●● 로 바꿔 저장
//  4. 10분에 비슷한 글 3개 제한 → similarityKey·similarity 로 posts.ts 가 DB 와 함께 검사
//  5. 신고 3건 자동 가림·개인정보 신고 1건 즉시 가림 → reports.ts (shouldAutoHide)
//  6. 자동 검사는 가림까지만. 지우기는 운영자만 (admin.ts)
import {
  BETTING_HOST_PATTERNS,
  GAMBLING_WORDS,
  MASK,
  OFFICIAL_DOMAINS,
  REPORT_AUTO_HIDE_COUNT,
  REPORT_IMMEDIATE_REASONS,
  SIMILARITY_KEY_LENGTH,
  TRANSFER_RUMOR_WORDS,
  RUMOR_HOLD_ENABLED,
} from "./config";

// ── 주소 찾기 ──

/** http(s) 주소 */
const URL_RE = /https?:\/\/[^\s<>"'`]+/gi;
/** 프로토콜 없는 도메인 (예: abc-toto.com, www.site.kr). 숫자만 있는 것(1.5 같은 수치)은 걸리지 않게 끝은 글자 TLD */
const BARE_DOMAIN_RE =
  /(?:^|[^a-z0-9@.\-가-힣])((?:[a-z0-9가-힣](?:[a-z0-9가-힣-]{0,61}[a-z0-9가-힣])?\.)+(?:[a-z]{2,12}|한국|닷컴))(?=$|[^a-z0-9가-힣-])/gi;

export function hostOf(url: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `http://${url}`);
    return u.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

/** 글 안의 주소(호스트) 목록. http(s) 주소 + 프로토콜 없는 도메인 */
export function extractHosts(text: string): string[] {
  const hosts = new Set<string>();
  for (const m of text.matchAll(URL_RE)) {
    const h = hostOf(m[0]);
    if (h) hosts.add(h);
  }
  const withoutUrls = text.replace(URL_RE, " ");
  for (const m of withoutUrls.matchAll(BARE_DOMAIN_RE)) {
    const h = hostOf(m[1]);
    if (h) hosts.add(h);
  }
  return [...hosts];
}

export function isOfficialHost(host: string): boolean {
  const h = host.toLowerCase();
  return OFFICIAL_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}

/** 공식 도메인의 https/http 주소인지 (공식 출처 링크 칸 검사) */
export function isOfficialUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url.trim())) return false;
  const h = hostOf(url.trim());
  return h !== null && isOfficialHost(h);
}

export function isBettingHost(host: string): boolean {
  const h = host.toLowerCase();
  return BETTING_HOST_PATTERNS.some((p) => h.includes(p));
}

// ── 낱말 ──

function lower(text: string): string {
  return text.toLowerCase();
}

/** 이적설로 보이는 낱말 (찾은 것만, 중복 없이) */
export function findRumorWords(text: string): string[] {
  const t = lower(text);
  return TRANSFER_RUMOR_WORDS.filter((w) => t.includes(w));
}

export function findGamblingWords(text: string): string[] {
  const t = lower(text);
  return GAMBLING_WORDS.filter((w) => t.includes(w));
}

// ── 개인정보 가림 ──

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const PHONE_RES = [
  // +82 10-1234-5678, +82-2-123-4567
  /\+\s?82[\s.-]?0?\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4}(?!\d)/g,
  // 010-1234-5678, 010 1234 5678, 01012345678, 011·016·017·018·019
  /(?<!\d)01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}(?!\d)/g,
  // 02-123-4567, 031-123-4567, 070-1234-5678 (구분 기호 필수: 숫자만 이어진 기록 값과 헷갈리지 않게)
  /(?<!\d)0\d{1,2}[\s.-]\d{3,4}[\s.-]\d{4}(?!\d)/g,
];

export function maskPersonalInfo(text: string): {
  text: string;
  masked: boolean;
} {
  let out = text.replace(EMAIL_RE, MASK);
  for (const re of PHONE_RES) out = out.replace(re, MASK);
  return { text: out, masked: out !== text };
}

/** 전화번호·메일 모양이 있는지 (닉네임 검사 등) */
export function hasPersonalInfo(text: string): boolean {
  return maskPersonalInfo(text).masked;
}

// ── 비슷한 글 ──

/** 비교용 정규화: 소문자, 글자·숫자만, 앞 500자 */
export function similarityKey(text: string): string {
  return lower(text)
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .slice(0, SIMILARITY_KEY_LENGTH);
}

function bigrams(key: string): Set<string> {
  const chars = Array.from(key);
  const out = new Set<string>();
  if (chars.length === 1) out.add(chars[0]);
  for (let i = 0; i + 1 < chars.length; i++) out.add(chars[i] + chars[i + 1]);
  return out;
}

/** 두 글자 묶음 자카드 유사도 0~1. 둘 다 비면 1 */
export function similarity(keyA: string, keyB: string): number {
  if (keyA === keyB) return 1;
  const a = bigrams(keyA);
  const b = bigrams(keyB);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const g of a) if (b.has(g)) inter += 1;
  return inter / (a.size + b.size - inter);
}

// ── 묶어서 검사 ──

export type ModerationKind = "post" | "comment" | "rating";

export interface ModerationWarning {
  kind: "transfer_rumor" | "personal_info_masked";
  message: string;
  words?: string[];
}

export interface ModerationResult {
  /** 저장하지 않는다 */
  blocked: null | { code: "BETTING_LINK"; message: string };
  /** 개인정보를 가린 글 (저장은 이 값으로) */
  text: { title?: string; body: string };
  maskedPersonalInfo: boolean;
  warnings: ModerationWarning[];
  /** 올리되 운영자 확인 전까지 가림 */
  hold: null | "transfer_rumor_unverified";
}

export interface ModerationInput {
  title?: string;
  body: string;
  /** 공식 출처 링크 칸 (분석 노트·글쓰기). 공식 도메인이 아닌 것은 rules.ts 가 먼저 거른다 */
  officialLinks?: string[];
}

export const BETTING_MESSAGE =
  "배팅 사이트 주소는 올릴 수 없습니다. 주소를 지우고 다시 올려 주세요.";
export const RUMOR_MESSAGE =
  "이적설로 보이는 말이 있어요. 공식 발표 링크를 붙이거나 이 문장을 지워 주세요. 그대로 올리면 운영자 확인 전까지 가려집니다.";
export const MASKED_MESSAGE =
  "전화번호·메일 모양 글자는 ●●● 로 가려서 저장합니다.";

export function moderateText(
  input: ModerationInput,
  kind: ModerationKind,
): ModerationResult {
  const all = [input.title ?? "", input.body].join("\n");
  const hosts = extractHosts(all);

  // 2) 배팅 주소: 막기 (개인정보 가림보다 먼저 — 가림 뒤에는 주소가 바뀔 수 있다)
  const bettingHost = hosts.some(isBettingHost);
  const gamblingWithLink =
    hosts.length > 0 && findGamblingWords(all).length > 0;
  const blocked =
    bettingHost || gamblingWithLink
      ? { code: "BETTING_LINK" as const, message: BETTING_MESSAGE }
      : null;

  // 3) 개인정보 가림
  const title =
    input.title === undefined ? undefined : maskPersonalInfo(input.title);
  const body = maskPersonalInfo(input.body);
  const maskedPersonalInfo = Boolean(title?.masked) || body.masked;

  const warnings: ModerationWarning[] = [];
  // 1) 이적설
  const rumorWords = RUMOR_HOLD_ENABLED ? findRumorWords(all) : [];
  let hold: ModerationResult["hold"] = null;
  if (rumorWords.length > 0) {
    warnings.push({
      kind: "transfer_rumor",
      message: RUMOR_MESSAGE,
      words: rumorWords,
    });
    const officialInText = hosts.some(isOfficialHost);
    const officialInField = (input.officialLinks ?? []).some(isOfficialUrl);
    // 한 줄 평에는 링크 칸이 없고, 짧아서 공식 링크를 붙일 수도 없다 → 이적설이면 가림
    if (kind === "rating" || !(officialInText || officialInField))
      hold = "transfer_rumor_unverified";
  }
  if (maskedPersonalInfo)
    warnings.push({ kind: "personal_info_masked", message: MASKED_MESSAGE });

  return {
    blocked,
    text:
      title === undefined
        ? { body: body.text }
        : { title: title.text, body: body.text },
    maskedPersonalInfo,
    warnings,
    hold,
  };
}

// ── 신고 자동 가림 ──

/**
 * 열린 신고 목록 → 자동으로 가릴지.
 * 서로 다른 신고자 3명 이상이면 reports_threshold, 개인정보 노출 신고가 1건이라도 있으면 personal_info_report.
 */
export function shouldAutoHide(
  openReports: { reporterId: number | null; reason: string }[],
): null | "reports_threshold" | "personal_info_report" {
  if (
    openReports.some((r) =>
      (REPORT_IMMEDIATE_REASONS as readonly string[]).includes(r.reason),
    )
  )
    return "personal_info_report";
  // 탈퇴한 신고자(null)는 서로 다른 사람으로 센다 (한 사람 한 번은 신고 때 이미 막았다)
  const reporters = new Set(
    openReports.map((r, i) => r.reporterId ?? `gone:${i}`),
  );
  if (reporters.size >= REPORT_AUTO_HIDE_COUNT) return "reports_threshold";
  return null;
}
