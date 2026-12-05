// 문의 양식 규칙 (Phase 7). 화면(미리 알려 주기)과 서버 액션(진짜 검사)이 같은 규칙을 쓴다.
// 이 파일은 순수 함수만 둔다: DB·환경 변수·node 전용 모듈 금지 (클라이언트 번들에도 들어간다).
// IP 해시·저장은 lib/contact/store.ts (서버 전용).
import { z } from "zod";

export const CONTACT_KINDS = [
  { value: "error", label: "오류 제보", desc: "화면이 깨지거나 숫자가 이상해요" },
  { value: "correction", label: "데이터 정정", desc: "생년월일·포지션·이적 기록이 틀려요" },
  { value: "takedown", label: "삭제 요청", desc: "엠블럼·사진 권리자 요청" },
  { value: "partnership", label: "제휴", desc: "협업·광고 문의" },
  { value: "other", label: "기타", desc: "그 밖의 의견" },
] as const;

export type ContactKind = (typeof CONTACT_KINDS)[number]["value"];
const KIND_VALUES = CONTACT_KINDS.map((k) => k.value) as [ContactKind, ...ContactKind[]];

export function contactKindLabel(kind: string): string {
  return CONTACT_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

export function isContactKind(v: unknown): v is ContactKind {
  return typeof v === "string" && (KIND_VALUES as string[]).includes(v);
}

export const CONTACT_LIMITS = {
  bodyMin: 5,
  bodyMax: 2000,
  subjectMax: 100,
  pageUrlMax: 300,
  emailMax: 254,
  /** 제목+내용 안의 링크(http://, https://, www.) 최대 개수. 광고 도배 거르기 */
  maxLinks: 3,
  /** 화면을 연 뒤 이보다 빨리 보내면 자동 프로그램으로 본다 */
  minFillMs: 3_000,
  /** 화면을 연 지 너무 오래된 제출(하루 넘음)은 다시 열어 보내게 한다 */
  maxFillMs: 24 * 60 * 60 * 1000,
  /** 같은 출처(IP 해시)에서 이 시간 안에 */
  sourceWindowMs: 10 * 60 * 1000,
  /** 이만큼까지만 받는다 */
  sourceMax: 3,
  /** 사이트 전체 하루 접수 상한 (DB 가 쓰레기로 차지 않게) */
  globalDayMax: 200,
} as const;

/** 함정 칸(사람에게는 안 보임) 이름. 자동 프로그램이 채우면 저장하지 않는다 */
export const HONEYPOT_FIELD = "website";
/** 화면을 연 시각(ms). 너무 빠른 제출 거르기용 */
export const STARTED_AT_FIELD = "startedAt";

// 줄바꿈·탭 말고 보이지 않는 제어 문자 (터미널 조작 문자 등)
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩]/;

export function hasControlChars(text: string): boolean {
  return CONTROL_CHARS.test(text);
}

export function countLinks(text: string): number {
  return (text.match(/https?:\/\/|www\./gi) ?? []).length;
}

/** 글자 수: 화면 표시와 서버 검사가 같게 (이모지 등은 코드 포인트 기준) */
export function charCount(text: string): number {
  return Array.from(text).length;
}

const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : v))
    .pipe(z.string().max(max, tooLong).optional())
    .optional();

/** 문제가 있는 화면 주소: 우리 사이트 경로(/players/...) 또는 http(s) 주소만 */
function isAllowedPageUrl(v: string): boolean {
  if (/^\/(?!\/)[^\s]*$/.test(v)) return true;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export const contactSchema = z
  .object({
    kind: z.enum(KIND_VALUES, { error: "문의 종류를 골라 주세요." }),
    subject: optionalText(CONTACT_LIMITS.subjectMax, `제목은 ${CONTACT_LIMITS.subjectMax}자 이하로 적어 주세요.`),
    pageUrl: optionalText(CONTACT_LIMITS.pageUrlMax, `주소는 ${CONTACT_LIMITS.pageUrlMax}자 이하로 적어 주세요.`).refine(
      (v) => v === undefined || isAllowedPageUrl(v),
      "주소는 https:// 로 시작하는 주소나 /players/… 같은 경로로 적어 주세요.",
    ),
    body: z
      .string({ error: "내용을 적어 주세요." })
      .trim()
      .refine((v) => v.length > 0, "내용을 적어 주세요.")
      .refine((v) => v.length === 0 || charCount(v) >= CONTACT_LIMITS.bodyMin, `내용을 ${CONTACT_LIMITS.bodyMin}자 이상 적어 주세요.`)
      .refine((v) => charCount(v) <= CONTACT_LIMITS.bodyMax, `내용은 ${CONTACT_LIMITS.bodyMax.toLocaleString("ko-KR")}자 이하로 적어 주세요.`),
    replyEmail: optionalText(CONTACT_LIMITS.emailMax, "메일 주소가 너무 깁니다.").refine(
      (v) => v === undefined || z.email().safeParse(v).success,
      "메일 주소 형식을 확인해 주세요. (예: you@example.com)",
    ),
  })
  .superRefine((v, ctx) => {
    const all = [v.subject, v.body, v.pageUrl, v.replyEmail].filter((x): x is string => typeof x === "string");
    if (all.some(hasControlChars)) {
      ctx.addIssue({ code: "custom", path: ["body"], message: "보이지 않는 특수 문자가 들어 있습니다. 지우고 다시 보내 주세요." });
    }
    if (countLinks(`${v.subject ?? ""}\n${v.body}`) > CONTACT_LIMITS.maxLinks) {
      ctx.addIssue({ code: "custom", path: ["body"], message: `링크는 ${CONTACT_LIMITS.maxLinks}개까지만 적을 수 있습니다.` });
    }
  });

export type ContactInput = z.infer<typeof contactSchema>;
export type ContactField = "kind" | "subject" | "pageUrl" | "body" | "replyEmail";
export type ContactFieldErrors = Partial<Record<ContactField, string>>;

export type ContactParse = { ok: true; data: ContactInput } | { ok: false; errors: ContactFieldErrors };

/** 폼 값 → 검증. 칸마다 첫 번째 오류 문장 하나 */
export function parseContact(raw: Record<string, unknown>): ContactParse {
  const r = contactSchema.safeParse(raw);
  if (r.success) return { ok: true, data: r.data };
  const errors: ContactFieldErrors = {};
  for (const issue of r.error.issues) {
    const key = issue.path[0] as ContactField | undefined;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export type TimingCheck = "ok" | "missing" | "too_fast" | "stale";

/** 화면을 연 시각과 보낸 시각 비교. 시계가 이상한(미래) 값도 too_fast 로 본다 */
export function checkTiming(startedAtRaw: unknown, now: number): TimingCheck {
  const startedAt = typeof startedAtRaw === "string" && /^\d{1,16}$/.test(startedAtRaw) ? Number(startedAtRaw) : NaN;
  if (!Number.isFinite(startedAt) || startedAt <= 0) return "missing";
  const elapsed = now - startedAt;
  if (elapsed < CONTACT_LIMITS.minFillMs) return "too_fast";
  if (elapsed > CONTACT_LIMITS.maxFillMs) return "stale";
  return "ok";
}

export function isHoneypotFilled(v: unknown): boolean {
  return typeof v === "string" && v.trim() !== "";
}

export type RateDecision = "ok" | "source_limit" | "global_limit";

export function decideRate(recentFromSource: number, todayTotal: number): RateDecision {
  if (recentFromSource >= CONTACT_LIMITS.sourceMax) return "source_limit";
  if (todayTotal >= CONTACT_LIMITS.globalDayMax) return "global_limit";
  return "ok";
}

/** 터미널에 찍기 전에 제어 문자를 보이는 기호로 바꾼다 (contact:list). 받은 내용을 그대로 터미널에 보내지 않는다 */
export function safeForTerminal(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩]/g, "�");
}
