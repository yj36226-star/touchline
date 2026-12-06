// 게시판 서버 함수 결과 모양 (Phase 9). 함수는 던지지 않고 Result 를 돌려준다.

export const COMMUNITY_ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "SUSPENDED",
  "VALIDATION",
  "CONSENT_REQUIRED",
  "DUPLICATE_EMAIL",
  "DUPLICATE_NICKNAME",
  "NICKNAME_COOLDOWN",
  "INVALID_CREDENTIALS",
  "LOCKED",
  "ADMIN_DISABLED",
  "ADMIN_REQUIRED",
  "RATE_LIMITED",
  "SIMILAR_CONTENT",
  "BETTING_LINK",
  "TAG_LIMIT",
  "TAG_INVALID",
  "EVIDENCE_INVALID",
  "RATING_CLOSED",
  "PLAYER_NOT_ELIGIBLE",
  "ALREADY_REPORTED",
  "NOT_FOUND",
] as const;
export type CommunityErrorCode = (typeof COMMUNITY_ERROR_CODES)[number];

export type Failure = {
  ok: false;
  code: CommunityErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
};
export type Result<T> = { ok: true; data: T } | Failure;

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });

export function fail(
  code: CommunityErrorCode,
  message: string,
  fieldErrors?: Record<string, string>,
): Failure {
  return fieldErrors
    ? { ok: false, code, message, fieldErrors }
    : { ok: false, code, message };
}

/** 자주 쓰는 실패 문장 */
export const FAILURES = {
  unauthenticated: () => fail("UNAUTHENTICATED", "로그인이 필요합니다."),
  adminRequired: () =>
    fail(
      "ADMIN_REQUIRED",
      "운영자 로그인이 필요합니다. 30분 동안 아무것도 하지 않으면 자동으로 로그아웃됩니다.",
    ),
  notFound: (what = "글") =>
    fail("NOT_FOUND", `${what}을(를) 찾을 수 없습니다.`),
  forbidden: (msg = "권한이 없습니다.") => fail("FORBIDDEN", msg),
} as const;
