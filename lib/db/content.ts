// content/ 수동 입력 파일의 zod 스키마 (CLAUDE.md 4·6장).
// - 파일 하나 = { example?, entries: [...] } JSON. 선수는 slug, 구단은 위키데이터 QID 로 가리킨다.
// - 출처 URL 과 날짜가 없으면 검증에서 막힌다 (DB 의 CHECK 제약과 함께 두 겹).
// - example: true 인 파일은 형식 예시일 뿐이라 DB 로 가져오지 않는다.
import { z } from "zod";
import { httpUrl, parseStrictIsoDate } from "./validation";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "선수 slug 형식 (소문자·숫자·하이픈)");
const qid = z.string().regex(/^Q\d+$/, "위키데이터 QID (예: Q9617)");
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "날짜는 YYYY-MM-DD")
  .refine((s) => parseStrictIsoDate(s) !== null, "없는 날짜 (예: 2026-02-30)");
const currency = z.string().regex(/^[A-Z]{3}$/);
const nonEmpty = z.string().trim().min(1);

export const transferEntrySchema = z
  .object({
    playerSlug: slug,
    date: isoDate,
    fromClubQid: qid.nullable(),
    toClubQid: qid.nullable(),
    fee: z.number().nonnegative().nullable(),
    currency: currency.nullable(),
    type: z.enum(["PERMANENT", "LOAN", "FREE"]),
    sourceUrl: httpUrl,
    sourceName: nonEmpty,
  })
  .strict()
  .refine((t) => t.fee === null || t.currency !== null, { message: "이적료가 있으면 통화도 필요합니다", path: ["currency"] });

/** 언론·해외 사이트 보도 시장가치만 수동 입력한다. 추정치(estimate)는 analysis 모듈이 만든다. */
export const pressValuationEntrySchema = z
  .object({
    playerSlug: slug,
    asOf: isoDate,
    amount: z.number().positive(),
    currency,
    sourceUrl: httpUrl,
    sourceName: nonEmpty,
  })
  .strict();

export const issueEntrySchema = z
  .object({
    playerSlug: slug,
    date: isoDate,
    title: nonEmpty.max(120),
    summary: nonEmpty.max(500), // 자체 작성 요약. 기사 본문 복사 금지
    status: z.enum(["ongoing", "closed"]),
    outcome: z.string().trim().max(300).nullable(),
    sourceUrl: httpUrl,
    sourceName: nonEmpty,
  })
  .strict();

function fileSchema<T extends z.ZodType>(entry: T) {
  return z
    .object({
      example: z.boolean().optional(),
      note: z.string().optional(),
      entries: z.array(entry),
    })
    .strict();
}

export const contentKinds = {
  transfers: fileSchema(transferEntrySchema),
  valuations: fileSchema(pressValuationEntrySchema),
  issues: fileSchema(issueEntrySchema),
} as const;
export type ContentKind = keyof typeof contentKinds;
export type TransferEntry = z.infer<typeof transferEntrySchema>;
export type PressValuationEntry = z.infer<typeof pressValuationEntrySchema>;
export type IssueEntry = z.infer<typeof issueEntrySchema>;

// ---- 한국어 이름 보정 (content/names/ko.json) ----
// 2026-12-05 사용자 결정: 위키데이터 한국어 라벨보다 우선 적용. 표기 선택이라 출처 필드 대신 reason.

export const NAME_OVERRIDES_FILE = "names/ko.json";

export const nameOverrideEntrySchema = z
  .object({
    playerSlug: slug,
    nameKo: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/[가-힣]/, "한글 이름이어야 합니다"),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

export const nameOverridesFileSchema = z
  .object({
    note: z.string().optional(),
    entries: z.array(nameOverrideEntrySchema),
  })
  .strict()
  .refine((f) => new Set(f.entries.map((e) => e.playerSlug)).size === f.entries.length, {
    message: "같은 선수(playerSlug)가 두 번 나옵니다",
  });
export type NameOverrideEntry = z.infer<typeof nameOverrideEntrySchema>;
