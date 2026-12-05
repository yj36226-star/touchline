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
const date = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), "날짜 형식 오류");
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
    .regex(/^(CC0 1\.0|CC BY(-SA)? \d\.\d( [A-Z]{2,3})?)$/, "CC0 · CC BY · CC BY-SA 만 허용"),
  licenseUrl: z.string().nullable(),
  fileName: nonEmpty,
  sourcePageUrl: httpUrl.refine((u) => u.startsWith("https://commons.wikimedia.org/"), "커먼즈 원본 페이지만"),
  checkedAt: date,
});
export type PhotoInput = z.infer<typeof photoInputSchema>;
