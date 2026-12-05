// DB 저장 전 zod 검증 (출처 강제 두 겹 중 첫째. 둘째는 마이그레이션 CHECK 제약).
// CLAUDE.md 2·3장: 이적료·언론 보도 시장가치·이슈는 출처 URL 과 날짜 없이 저장 불가.
import { z } from "zod";

export const httpUrl = z
  .string()
  .trim()
  .refine((u) => {
    try {
      const url = new URL(u);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "http(s) 출처 URL 이 필요합니다");

const nonEmpty = z.string().trim().min(1, "비어 있으면 안 됩니다");
const currency = z.string().regex(/^[A-Z]{3}$/, "통화는 EUR·GBP 같은 3글자 코드");
/** "YYYY-MM-DD" 가 실제로 있는 날짜인지 (2026-02-30 처럼 넘어가는 날짜 거부). 맞으면 UTC 자정 Date. */
export function parseStrictIsoDate(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10) === s ? d : null;
}

/**
 * 날짜: 문자열 또는 Date 만 받는다. null·숫자·불리언은 거부한다 (z.coerce.date 는 null 을 1970-01-01 로 통과시킴, QA 2번).
 * 문자열은 YYYY-MM-DD(실제 있는 날짜) 또는 ISO 8601 날짜시각만.
 */
export const strictDate = z.union([z.string(), z.date()]).transform((v, ctx) => {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) {
      ctx.addIssue({ code: "custom", message: "유효하지 않은 Date" });
      return z.NEVER;
    }
    return v;
  }
  const s = v.trim();
  const dateOnly = parseStrictIsoDate(s);
  if (dateOnly) return dateOnly;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/);
  const d = m && parseStrictIsoDate(m[1]) ? new Date(s) : null;
  if (!d || Number.isNaN(d.getTime())) {
    ctx.addIssue({ code: "custom", message: `날짜 형식 오류 또는 없는 날짜: ${s}` });
    return z.NEVER;
  }
  return d;
});
const date = strictDate;
const id = z.number().int().positive();

export const transferInputSchema = z
  .object({
    playerId: id,
    fromClubId: id.nullable(),
    toClubId: id.nullable(),
    date,
    fee: z.number().nonnegative().nullable(), // null = 비공개·정보 없음
    currency: currency.nullable(),
    type: z.enum(["PERMANENT", "LOAN", "FREE"]),
    sourceUrl: httpUrl,
    sourceName: nonEmpty,
  })
  .refine((t) => t.fee === null || t.currency !== null, { message: "이적료가 있으면 통화도 필요합니다", path: ["currency"] });
export type TransferInput = z.infer<typeof transferInputSchema>;

const valuationBase = {
  playerId: id,
  asOf: date,
  currency: currency.default("EUR"),
};

export const pressValuationSchema = z.object({
  ...valuationBase,
  type: z.literal("press"),
  amount: z.number().positive(),
  sourceUrl: httpUrl,
  sourceName: nonEmpty,
});

export const estimateValuationSchema = z
  .object({
    ...valuationBase,
    type: z.literal("estimate"),
    amount: z.number().positive().nullable().default(null), // 범위 중앙값 (선택)
    amountLow: z.number().nonnegative(),
    amountHigh: z.number().nonnegative(),
    calcVersion: nonEmpty,
  })
  .refine((v) => v.amountLow <= v.amountHigh, { message: "하한이 상한보다 클 수 없습니다", path: ["amountLow"] });

export const valuationInputSchema = z.discriminatedUnion("type", [pressValuationSchema, estimateValuationSchema]);
export type ValuationInput = z.infer<typeof valuationInputSchema>;

export const issueInputSchema = z.object({
  playerId: id,
  date,
  title: nonEmpty.max(120),
  // 자체 작성 요약. 기사 본문 복사 금지 (CLAUDE.md 3장) → 길이를 짧게 제한한다.
  summary: nonEmpty.max(500),
  status: z.enum(["ongoing", "closed"]),
  outcome: z.string().trim().max(300).nullable().default(null),
  sourceUrl: httpUrl,
  sourceName: nonEmpty,
});
export type IssueInput = z.infer<typeof issueInputSchema>;

export const photoInputSchema = z.object({
  playerId: id,
  imageUrl: httpUrl.refine((u) => u.startsWith("https://"), "https 이미지 URL 만"),
  author: nonEmpty,
  license: z
    .string()
    .regex(/^(CC0 1\.0|Public domain|CC BY(-SA)? \d\.\d( [A-Z]{2,3})?)$/, "CC0 · CC BY · CC BY-SA · 퍼블릭 도메인만 허용"),
  licenseUrl: z.string().nullable(),
  fileName: nonEmpty,
  sourcePageUrl: httpUrl.refine((u) => u.startsWith("https://commons.wikimedia.org/"), "커먼즈 원본 페이지만"),
  checkedAt: date,
});
export type PhotoInput = z.infer<typeof photoInputSchema>;

// ---- Phase 1c: 계약 만료일 · 커리어 사건 (출처 필수, DB CHECK 와 두 겹) ----

export const contractInputSchema = z.object({
  playerId: id,
  contractUntil: date,
  /** 9 = 연도만 발표, 11 = 날짜까지 발표 */
  contractUntilPrecision: z.union([z.literal(9), z.literal(11)]),
  contractAnnouncedAt: date,
  contractSourceUrl: httpUrl,
  contractSourceName: nonEmpty,
});
export type ContractInput = z.infer<typeof contractInputSchema>;

export const careerEventInputSchema = z
  .object({
    playerId: id.nullable(),
    clubId: id.nullable(),
    kind: z.enum(["manager_change", "injury", "suspension", "other"]),
    date,
    endDate: date.nullable().default(null),
    title: nonEmpty.max(120),
    summary: z.string().trim().min(1).max(500).nullable().default(null),
    sourceUrl: httpUrl,
    sourceName: nonEmpty,
  })
  .refine((e) => e.playerId !== null || e.clubId !== null, { message: "선수 또는 구단 중 하나는 필요합니다" })
  .refine((e) => e.kind !== "manager_change" || e.clubId !== null, { message: "감독 교체는 구단이 필요합니다", path: ["clubId"] })
  .refine((e) => !e.endDate || e.endDate.getTime() >= e.date.getTime(), { message: "종료일이 시작일보다 앞설 수 없습니다", path: ["endDate"] });
export type CareerEventInput = z.infer<typeof careerEventInputSchema>;
