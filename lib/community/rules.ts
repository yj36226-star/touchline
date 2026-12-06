// 게시판 입력 검사 (Phase 9). 화면(미리 알림)과 서버(진짜 검사)가 같은 규칙을 쓴다.
// 순수: DB·환경 변수·node 전용 모듈 금지.
import { z } from "zod";
import { charCount, hasControlChars } from "../contact/rules";
import { COMMUNITY_LIMITS as L } from "./config";
import { BOARD_CATEGORIES, REPORT_DECISIONS, REPORT_REASONS } from "./labels";
import {
  hasPersonalInfo,
  isOfficialUrl,
  moderateText,
  type ModerationInput,
} from "./moderation";

export { charCount };

const CATEGORY_VALUES = BOARD_CATEGORIES.map((c) => c.value) as [
  string,
  ...string[],
];
const REASON_VALUES = REPORT_REASONS.map((r) => r.value) as [
  (typeof REPORT_REASONS)[number]["value"],
  ...(typeof REPORT_REASONS)[number]["value"][],
];
const DECISION_VALUES = REPORT_DECISIONS.map((d) => d.value) as [
  (typeof REPORT_DECISIONS)[number]["value"],
  ...(typeof REPORT_DECISIONS)[number]["value"][],
];

/** 닉네임으로 쓸 수 없는 말 (운영자·서비스로 오해할 수 있는 것) */
export const RESERVED_NICKNAMES = [
  "운영자",
  "관리자",
  "운영",
  "터치라인",
  "touchline",
  "admin",
  "administrator",
  "system",
  "자동규칙",
];

const noControl = (v: string) => !hasControlChars(v);
const CONTROL_MSG =
  "보이지 않는 특수 문자가 들어 있습니다. 지우고 다시 적어 주세요.";

const textField = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label}을(를) 적어 주세요.` })
    .trim()
    .refine(
      (v) => charCount(v) >= min,
      min <= 1
        ? `${label}을(를) 적어 주세요.`
        : `${label}은(는) ${min}자 이상 적어 주세요.`,
    )
    .refine(
      (v) => charCount(v) <= max,
      `${label}은(는) ${max.toLocaleString("ko-KR")}자 이하로 적어 주세요.`,
    )
    .refine(noControl, CONTROL_MSG);

const mustBeTrue = (msg: string) => z.literal(true, { error: msg });

// ── 회원 ──

export const emailSchema = z
  .string({ error: "메일 주소를 적어 주세요." })
  .trim()
  .toLowerCase()
  .max(L.emailMax, "메일 주소가 너무 깁니다.")
  .pipe(z.email("메일 주소 형식을 확인해 주세요. (예: you@example.com)"));

export const nicknameSchema = z
  .string({ error: "닉네임을 적어 주세요." })
  .trim()
  .refine(
    (v) => charCount(v) >= L.nicknameMin && charCount(v) <= L.nicknameMax,
    `닉네임은 ${L.nicknameMin}~${L.nicknameMax}자로 적어 주세요.`,
  )
  .refine(
    (v) => /^[\p{Script=Hangul}A-Za-z0-9_]+$/u.test(v),
    "닉네임은 한글·영문·숫자·밑줄(_)만 쓸 수 있습니다.",
  )
  .refine(
    (v) => !hasPersonalInfo(v) && !/\d{6,}/.test(v),
    "닉네임에 전화번호·메일처럼 보이는 글자는 쓸 수 없습니다.",
  )
  .refine(
    (v) => !RESERVED_NICKNAMES.some((r) => v.toLowerCase().includes(r)),
    "운영자·서비스 이름으로 오해할 수 있는 닉네임은 쓸 수 없습니다.",
  );

export const passwordSchema = z
  .string({ error: "비밀번호를 적어 주세요." })
  .refine(
    (v) => charCount(v) >= L.passwordMin,
    `비밀번호는 ${L.passwordMin}자 이상으로 정해 주세요.`,
  )
  .refine(
    (v) => charCount(v) <= L.passwordMax,
    `비밀번호는 ${L.passwordMax}자 이하로 정해 주세요.`,
  );

export const signUpSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    nickname: nicknameSchema,
    ageOver14: mustBeTrue("만 14세 이상만 가입할 수 있습니다."),
    agreeTerms: mustBeTrue("이용약관에 동의해 주세요."),
    agreePrivacy: mustBeTrue("개인정보 수집·이용에 동의해 주세요."),
  })
  .refine((v) => v.password.toLowerCase() !== v.email, {
    path: ["password"],
    message: "비밀번호를 메일 주소와 다르게 정해 주세요.",
  });
export type SignUpInput = z.input<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: "비밀번호를 적어 주세요." })
    .min(1, "비밀번호를 적어 주세요.")
    .max(L.passwordMax * 4),
});
export type SignInInput = z.input<typeof signInSchema>;

// ── 글·댓글 ──

export const tagRefSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("player"),
      playerId: z.number().int().positive(),
    })
    .strict(),
  z
    .object({ type: z.literal("club"), clubId: z.number().int().positive() })
    .strict(),
]);
export type TagRef = z.infer<typeof tagRefSchema>;

/**
 * 근거 카드 고르기: 선수와 지표만 받는다. 숫자 칸(value·percentile 등)을 보내면 strict 라서 거절된다.
 * 숫자는 서버가 터치라인 DB 에서 계산해 채운다 (evidence.ts) — 사용자가 숫자를 꾸밀 수 없게.
 */
export const evidencePickSchema = z
  .object({
    playerId: z.number().int().positive(),
    metricKey: z.string().min(1).max(40),
  })
  .strict();
export type EvidencePick = z.infer<typeof evidencePickSchema>;

const officialLinksSchema = z
  .array(z.string().trim().max(500))
  .max(
    L.officialLinksMax,
    `공식 출처 링크는 ${L.officialLinksMax}개까지 붙일 수 있습니다.`,
  )
  .refine(
    (links) => links.every(isOfficialUrl),
    "공식 출처 링크는 구단·리그·대회 공식 사이트 주소(https://…)만 붙일 수 있습니다.",
  );

export const postInputSchema = z
  .object({
    kind: z.enum(["board", "note"]),
    category: z
      .enum(CATEGORY_VALUES as [string, ...string[]])
      .optional()
      .nullable(),
    title: textField(L.titleMin, L.titleMax, "제목"),
    body: z.string({ error: "내용을 적어 주세요." }).trim(),
    tags: z.array(tagRefSchema).default([]),
    evidence: z.array(evidencePickSchema).default([]),
    officialLinks: officialLinksSchema.default([]),
    agreeRules: mustBeTrue("게시판 규칙을 읽고 확인해 주세요."),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.kind === "board" && !v.category)
      ctx.addIssue({
        code: "custom",
        path: ["category"],
        message: "분류를 골라 주세요.",
      });
    if (v.kind === "note" && v.category)
      ctx.addIssue({
        code: "custom",
        path: ["category"],
        message: "분석 노트는 분류가 없습니다.",
      });
    const max = v.kind === "note" ? L.noteBodyMax : L.boardBodyMax;
    const n = charCount(v.body);
    if (n === 0)
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "내용을 적어 주세요.",
      });
    else if (n > max)
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: `내용은 ${max.toLocaleString("ko-KR")}자 이하로 적어 주세요.`,
      });
    if (hasControlChars(v.body))
      ctx.addIssue({ code: "custom", path: ["body"], message: CONTROL_MSG });
    if (v.tags.length > L.tagsMax)
      ctx.addIssue({
        code: "custom",
        path: ["tags"],
        message: `태그는 ${L.tagsMax}개까지 붙일 수 있습니다.`,
      });
    if (v.evidence.length > L.evidencePerPost)
      ctx.addIssue({
        code: "custom",
        path: ["evidence"],
        message: `근거 카드는 ${L.evidencePerPost}개까지 붙일 수 있습니다.`,
      });
  });
export type PostInput = z.input<typeof postInputSchema>;
export type ParsedPostInput = z.output<typeof postInputSchema>;

export const commentInputSchema = z
  .object({
    postId: z.number().int().positive(),
    parentId: z.number().int().positive().optional().nullable(),
    body: textField(1, L.commentMax, "댓글"),
    evidence: z
      .array(evidencePickSchema)
      .max(
        L.evidencePerComment,
        `댓글에는 근거 카드를 ${L.evidencePerComment}개까지 붙일 수 있습니다.`,
      )
      .default([]),
  })
  .strict();
export type CommentInput = z.input<typeof commentInputSchema>;

// ── 평점 ──

export const ratingsInputSchema = z
  .object({
    matchId: z.number().int().positive(),
    ratings: z
      .array(
        z
          .object({
            playerId: z.number().int().positive(),
            score: z
              .number({ error: "1~10 사이 점수를 골라 주세요." })
              .int()
              .min(1, "1~10 사이 점수를 골라 주세요.")
              .max(10, "1~10 사이 점수를 골라 주세요."),
            comment: z
              .string()
              .trim()
              .transform((v) => (v === "" ? undefined : v))
              .pipe(
                z
                  .string()
                  .refine(
                    (v) => charCount(v) <= L.ratingCommentMax,
                    `한 줄 평은 ${L.ratingCommentMax}자 이하로 적어 주세요.`,
                  )
                  .refine(noControl, CONTROL_MSG)
                  .optional(),
              )
              .optional(),
          })
          .strict(),
      )
      .min(1, "평점을 하나 이상 매겨 주세요.")
      .max(40),
  })
  .strict()
  .refine(
    (v) => new Set(v.ratings.map((r) => r.playerId)).size === v.ratings.length,
    { path: ["ratings"], message: "같은 선수를 두 번 매길 수 없습니다." },
  );
export type RatingsInput = z.input<typeof ratingsInputSchema>;

// ── 신고 ──

export const reportInputSchema = z
  .object({
    targetType: z.enum(["post", "comment", "rating"]),
    targetId: z.number().int().positive(),
    reason: z.enum(REASON_VALUES, { error: "신고 사유를 골라 주세요." }),
    detail: z
      .string()
      .trim()
      .max(
        L.reportDetailMax,
        `사유는 ${L.reportDetailMax}자 이하로 적어 주세요.`,
      )
      .refine(noControl, CONTROL_MSG)
      .optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.reason !== "other" || (v.detail !== undefined && v.detail.length > 0),
    { path: ["detail"], message: "기타 사유를 적어 주세요." },
  );
export type ReportInput = z.input<typeof reportInputSchema>;

// ── 운영자 ──

export const adminReasonSchema = textField(
  L.adminReasonMin,
  L.adminReasonMax,
  "처리 사유",
);
export const reportDecisionSchema = z.enum(DECISION_VALUES);

// ── 칸별 오류로 바꾸기 ──

export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** 글쓰기 화면 "올리기 전에 확인" 칸 미리 그리기 (서버도 같은 함수로 다시 검사한다) */
export function previewModeration(input: ModerationInput) {
  return moderateText(input, "post");
}
