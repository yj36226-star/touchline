// 신고 (Phase 9). 사유 6가지. 서로 다른 회원 3명이 신고하면 자동 가림, 개인정보 노출 신고는 1건이면 즉시 가림.
// 신고한 사람은 글쓴이·다른 회원에게 알려지지 않는다 (어떤 화면 함수도 신고자를 돌려주지 않는다).
// 자동 가림은 가림까지만. 지우기는 운영자만 (admin.ts).
import { REPORT_DAILY_MAX, SYSTEM_ACTOR_NAME } from "./config";
import { audit, isUniqueViolation, type Db, type DbOrTx } from "./core";
import type { Viewer } from "./auth";
import { shouldAutoHide } from "./moderation";
import { fail, FAILURES, ok, type Result } from "./result";
import { fieldErrorsOf, reportInputSchema, type ReportInput } from "./rules";

export type ModTargetType = "post" | "comment" | "rating";

export interface TargetState {
  authorId: number | null;
  /** 공개 · 가림 · 지움 (평점은 한 줄 평 상태) */
  status: "public" | "hidden" | "deleted";
  hiddenReason: string | null;
}

/** 신고·처리 대상의 지금 상태. 평점은 한 줄 평이 있어야 대상이 된다 */
export async function loadTarget(
  db: DbOrTx,
  type: ModTargetType,
  id: number,
): Promise<TargetState | null> {
  if (type === "post") {
    const p = await db.post.findUnique({
      where: { id },
      select: { authorId: true, status: true, hiddenReason: true },
    });
    return p;
  }
  if (type === "comment") {
    const c = await db.comment.findUnique({
      where: { id },
      select: { authorId: true, status: true, hiddenReason: true },
    });
    return c;
  }
  const r = await db.matchRating.findUnique({
    where: { id },
    select: {
      userId: true,
      comment: true,
      commentStatus: true,
      commentHiddenReason: true,
    },
  });
  if (!r || r.comment === null) return null;
  return {
    authorId: r.userId,
    status: r.commentStatus,
    hiddenReason: r.commentHiddenReason,
  };
}

/** 대상 상태 바꾸기 (가림·되살림·지움). 평점은 한 줄 평만 바꾸고 점수는 남긴다 */
export async function setTargetStatus(
  db: DbOrTx,
  type: ModTargetType,
  id: number,
  status: "public" | "hidden" | "deleted",
  hiddenReason: string | null,
): Promise<void> {
  const reason = status === "public" ? null : hiddenReason;
  if (type === "post")
    await db.post.update({
      where: { id },
      data: { status, hiddenReason: reason },
    });
  else if (type === "comment")
    await db.comment.update({
      where: { id },
      data: { status, hiddenReason: reason },
    });
  else
    await db.matchRating.update({
      where: { id },
      data: { commentStatus: status, commentHiddenReason: reason },
    });
}

export async function submitReport(
  db: Db,
  viewer: Viewer | null,
  input: ReportInput,
  opts: { now?: Date } = {},
): Promise<Result<{ reportId: number; autoHidden: boolean }>> {
  const now = opts.now ?? new Date();
  // 신고는 글쓰기 정지 중인 회원도 할 수 있다 (피해 신고를 막지 않게)
  if (!viewer) return FAILURES.unauthenticated();
  const parsed = reportInputSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      "VALIDATION",
      "신고 내용을 확인해 주세요.",
      fieldErrorsOf(parsed.error),
    );
  const v = parsed.data;

  const target = await loadTarget(db, v.targetType, v.targetId);
  if (!target || target.status === "deleted")
    return FAILURES.notFound("신고할 대상");
  if (target.authorId === viewer.id)
    return FAILURES.forbidden("내 글은 신고할 수 없습니다.");

  const today = await db.report.count({
    where: {
      reporterId: viewer.id,
      createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    },
  });
  if (today >= REPORT_DAILY_MAX)
    return fail(
      "RATE_LIMITED",
      "오늘은 신고를 더 받을 수 없습니다. 급한 일이면 문의하기로 알려 주세요.",
    );

  let reportId: number;
  try {
    const r = await db.report.create({
      data: {
        targetType: v.targetType,
        targetId: v.targetId,
        reporterId: viewer.id,
        reason: v.reason,
        detail: v.detail || null,
        createdAt: now,
      },
      select: { id: true },
    });
    reportId = r.id;
  } catch (err) {
    if (isUniqueViolation(err))
      return fail(
        "ALREADY_REPORTED",
        "이미 신고한 글입니다. 운영자가 확인합니다.",
      );
    throw err;
  }

  let autoHidden = false;
  if (target.status === "public") {
    const open = await db.report.findMany({
      where: { targetType: v.targetType, targetId: v.targetId, status: "open" },
      select: { reporterId: true, reason: true },
    });
    const hide = shouldAutoHide(open);
    if (hide) {
      await setTargetStatus(db, v.targetType, v.targetId, "hidden", hide);
      await audit(db, {
        actorType: "system",
        actorName: SYSTEM_ACTOR_NAME,
        action:
          hide === "personal_info_report"
            ? "auto_hide_personal_info"
            : "auto_hide_reports",
        targetType: v.targetType,
        targetId: v.targetId,
        reason:
          hide === "personal_info_report"
            ? "개인정보 노출 신고 1건"
            : `신고 ${open.length}건`,
        at: now,
      });
      autoHidden = true;
    }
  }
  return ok({ reportId, autoHidden });
}
