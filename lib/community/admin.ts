// 운영자 처리 (Phase 9, 운영자 시안 A 관제 보드). 모든 함수는 운영자 세션(AdminViewer)이 있어야 한다.
// 처리 사유는 필수이고, 누가·언제·왜가 AuditLog 에 남는다. 지우기는 운영자만 한다.
import { COMMUNITY_LIMITS, SUSPEND_DAYS } from "./config";
import { audit, type Db, type DbOrTx } from "./core";
import type { AdminViewer } from "./adminAuth";
import {
  CONTACT_STATUS_LABELS,
  hiddenReasonLabel,
  type ContactStatusValue,
  type ReportDecision,
} from "./labels";
import { maskEmail, toTextSegments, type TextSegment } from "./render";
import { loadTarget, setTargetStatus, type ModTargetType } from "./reports";
import { fail, FAILURES, ok, type Result } from "./result";
import { adminReasonSchema, reportDecisionSchema } from "./rules";
import { charCount, contactKindLabel } from "../contact/rules";
import { moderateText, similarityKey } from "./moderation";

function parseReason(reason: unknown): Result<string> {
  const r = adminReasonSchema.safeParse(reason);
  if (!r.success)
    return fail("VALIDATION", "처리 사유를 적어 주세요.", {
      reason: r.error.issues[0]?.message ?? "처리 사유를 적어 주세요.",
    });
  return ok(r.data);
}

const pageOf = (page?: number, size = 20) => {
  const p = Math.max(1, Math.floor(page ?? 1));
  return { skip: (p - 1) * size, take: size, page: p };
};

// ── 신고 ──

export interface OpenReportRow {
  target: {
    type: ModTargetType;
    id: number;
    /** 글 제목 또는 본문 앞부분 (운영자 확인용, 120자) */
    excerpt: string;
    board: "board" | "note" | "rating";
    status: "public" | "hidden" | "deleted";
    hiddenReasonLabel: string | null;
    postId: number | null;
  };
  reasons: { reason: string; count: number }[];
  total: number;
  firstReportedAt: Date;
  author: null | {
    userId: number;
    nickname: string;
    joinedAt: Date;
    priorHidden: number;
    suspended: boolean;
  };
}

async function targetDetail(db: DbOrTx, type: ModTargetType, id: number) {
  if (type === "post") {
    const p = await db.post.findUnique({
      where: { id },
      select: {
        title: true,
        kind: true,
        status: true,
        hiddenReason: true,
        authorId: true,
      },
    });
    return (
      p && {
        excerpt: p.title,
        board: p.kind,
        status: p.status,
        hiddenReason: p.hiddenReason,
        authorId: p.authorId,
        postId: id,
      }
    );
  }
  if (type === "comment") {
    const c = await db.comment.findUnique({
      where: { id },
      select: {
        body: true,
        status: true,
        hiddenReason: true,
        authorId: true,
        post: { select: { id: true, kind: true } },
      },
    });
    return (
      c && {
        excerpt: c.body,
        board: c.post.kind,
        status: c.status,
        hiddenReason: c.hiddenReason,
        authorId: c.authorId,
        postId: c.post.id,
      }
    );
  }
  const r = await db.matchRating.findUnique({
    where: { id },
    select: {
      comment: true,
      commentStatus: true,
      commentHiddenReason: true,
      userId: true,
    },
  });
  return (
    r && {
      excerpt: r.comment ?? "",
      board: "rating" as const,
      status: r.commentStatus,
      hiddenReason: r.commentHiddenReason,
      authorId: r.userId,
      postId: null,
    }
  );
}

async function authorInfo(db: DbOrTx, userId: number | null) {
  if (!userId) return null;
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, nickname: true, createdAt: true, status: true },
  });
  if (!u) return null;
  const [posts, comments, ratings] = await Promise.all([
    db.post.count({
      where: { authorId: userId, status: { in: ["hidden", "deleted"] } },
    }),
    db.comment.count({
      where: { authorId: userId, status: { in: ["hidden", "deleted"] } },
    }),
    db.matchRating.count({
      where: { userId, commentStatus: { in: ["hidden", "deleted"] } },
    }),
  ]);
  return {
    userId: u.id,
    nickname: u.nickname,
    joinedAt: u.createdAt,
    priorHidden: posts + comments + ratings,
    suspended: u.status === "suspended",
  };
}

/** 처리할 신고 (대상별로 묶음, 첫 신고가 오래된 순) */
export async function listOpenReports(
  db: DbOrTx,
  admin: AdminViewer | null,
  opts: { page?: number; pageSize?: number } = {},
): Promise<Result<{ items: OpenReportRow[]; total: number }>> {
  if (!admin) return FAILURES.adminRequired();
  const open = await db.report.findMany({
    where: { status: "open" },
    orderBy: { createdAt: "asc" },
    select: { targetType: true, targetId: true, reason: true, createdAt: true },
  });
  const groups = new Map<
    string,
    {
      type: ModTargetType;
      id: number;
      reasons: Map<string, number>;
      total: number;
      first: Date;
    }
  >();
  for (const r of open) {
    const k = `${r.targetType}:${r.targetId}`;
    const g = groups.get(k) ?? {
      type: r.targetType,
      id: r.targetId,
      reasons: new Map(),
      total: 0,
      first: r.createdAt,
    };
    g.reasons.set(r.reason, (g.reasons.get(r.reason) ?? 0) + 1);
    g.total += 1;
    groups.set(k, g);
  }
  const all = [...groups.values()];
  const size = Math.min(COMMUNITY_LIMITS.pageSizeMax, opts.pageSize ?? 20);
  const { skip, take } = pageOf(opts.page, size);
  const items: OpenReportRow[] = [];
  for (const g of all.slice(skip, skip + take)) {
    const d = await targetDetail(db, g.type, g.id);
    if (!d) continue;
    items.push({
      target: {
        type: g.type,
        id: g.id,
        excerpt: Array.from(d.excerpt).slice(0, 120).join(""),
        board: d.board,
        status: d.status,
        hiddenReasonLabel: hiddenReasonLabel(d.hiddenReason),
        postId: d.postId,
      },
      reasons: [...g.reasons.entries()]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count),
      total: g.total,
      firstReportedAt: g.first,
      author: await authorInfo(db, d.authorId),
    });
  }
  return ok({ items, total: all.length });
}

export async function resolveReports(
  db: Db,
  admin: AdminViewer | null,
  input: {
    targetType: ModTargetType;
    targetId: number;
    decision: ReportDecision;
    reason: string;
  },
  opts: { now?: Date } = {},
): Promise<Result<null>> {
  const now = opts.now ?? new Date();
  if (!admin) return FAILURES.adminRequired();
  const reason = parseReason(input.reason);
  if (!reason.ok) return reason;
  const decision = reportDecisionSchema.safeParse(input.decision);
  if (!decision.success)
    return fail("VALIDATION", "처리 방법을 골라 주세요.", {
      decision: "처리 방법을 골라 주세요.",
    });
  if (!["post", "comment", "rating"].includes(input.targetType))
    return fail("VALIDATION", "잘못된 대상입니다.");
  const target = await loadTarget(db, input.targetType, input.targetId);
  if (!target) return FAILURES.notFound("대상");

  await db.$transaction(async (tx) => {
    switch (decision.data) {
      case "keep":
        if (target.status !== "public")
          await setTargetStatus(
            tx,
            input.targetType,
            input.targetId,
            "public",
            null,
          );
        break;
      case "keep_hidden":
        await setTargetStatus(
          tx,
          input.targetType,
          input.targetId,
          "hidden",
          target.status === "hidden" && target.hiddenReason
            ? target.hiddenReason
            : "admin",
        );
        break;
      case "delete":
      case "delete_suspend":
        await setTargetStatus(
          tx,
          input.targetType,
          input.targetId,
          "deleted",
          target.hiddenReason ?? "admin",
        );
        if (decision.data === "delete_suspend" && target.authorId) {
          await tx.user.update({
            where: { id: target.authorId },
            data: {
              status: "suspended",
              suspendedUntil: new Date(
                now.getTime() + SUSPEND_DAYS * 24 * 60 * 60 * 1000,
              ),
            },
          });
        }
        break;
    }
    await tx.report.updateMany({
      where: {
        targetType: input.targetType,
        targetId: input.targetId,
        status: "open",
      },
      data: { status: "resolved", resolvedAt: now },
    });
    await audit(tx, {
      actorType: "admin",
      actorName: admin.name,
      action:
        decision.data === "keep"
          ? "report_keep"
          : decision.data === "keep_hidden"
            ? "report_keep_hidden"
            : decision.data,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: reason.data,
      at: now,
    });
  });
  return ok(null);
}

// ── 게시글 관리 ──

export async function setPostsStatus(
  db: Db,
  admin: AdminViewer | null,
  input: { postIds: number[]; status: "public" | "hidden"; reason: string },
  opts: { now?: Date } = {},
): Promise<Result<{ changed: number }>> {
  const now = opts.now ?? new Date();
  if (!admin) return FAILURES.adminRequired();
  const reason = parseReason(input.reason);
  if (!reason.ok) return reason;
  if (input.status !== "public" && input.status !== "hidden")
    return fail("VALIDATION", "상태를 골라 주세요.");
  const ids = [...new Set(input.postIds)]
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 100);
  const posts = await db.post.findMany({
    where: { id: { in: ids }, status: { not: "deleted" } },
    select: { id: true, status: true },
  });
  let changed = 0;
  await db.$transaction(async (tx) => {
    for (const p of posts) {
      if (p.status === input.status) continue;
      await tx.post.update({
        where: { id: p.id },
        data: {
          status: input.status,
          hiddenReason: input.status === "hidden" ? "admin" : null,
        },
      });
      if (input.status === "public")
        await tx.report.updateMany({
          where: { targetType: "post", targetId: p.id, status: "open" },
          data: { status: "resolved", resolvedAt: now },
        });
      await audit(tx, {
        actorType: "admin",
        actorName: admin.name,
        action: input.status === "hidden" ? "hide" : "unhide",
        targetType: "post",
        targetId: p.id,
        reason: reason.data,
        at: now,
      });
      changed += 1;
    }
  });
  return ok({ changed });
}

export async function setNotice(
  db: Db,
  admin: AdminViewer | null,
  input: { postId: number; pinned: boolean; reason: string },
  opts: { now?: Date } = {},
): Promise<Result<null>> {
  const now = opts.now ?? new Date();
  if (!admin) return FAILURES.adminRequired();
  const reason = parseReason(input.reason);
  if (!reason.ok) return reason;
  const p = await db.post.findUnique({
    where: { id: input.postId },
    select: { status: true },
  });
  if (!p || p.status === "deleted") return FAILURES.notFound();
  await db.post.update({
    where: { id: input.postId },
    data: { isNotice: input.pinned },
  });
  await audit(db, {
    actorType: "admin",
    actorName: admin.name,
    action: input.pinned ? "notice_pin" : "notice_unpin",
    targetType: "post",
    targetId: input.postId,
    reason: reason.data,
    at: now,
  });
  return ok(null);
}

/** 운영자 공지 글 (글쓴이 없음 = 운영자). 공지는 태그 토론판이면 "토론" 분류로 둔다 */
export async function createNoticePost(
  db: Db,
  admin: AdminViewer | null,
  input: { kind: "board" | "note"; title: string; body: string },
  opts: { now?: Date } = {},
): Promise<Result<{ postId: number }>> {
  const now = opts.now ?? new Date();
  if (!admin) return FAILURES.adminRequired();
  const title = (input.title ?? "").trim();
  const body = (input.body ?? "").trim();
  const max =
    input.kind === "note"
      ? COMMUNITY_LIMITS.noteBodyMax
      : COMMUNITY_LIMITS.boardBodyMax;
  const errors: Record<string, string> = {};
  if (
    charCount(title) < COMMUNITY_LIMITS.titleMin ||
    charCount(title) > COMMUNITY_LIMITS.titleMax
  )
    errors.title = `제목은 ${COMMUNITY_LIMITS.titleMin}~${COMMUNITY_LIMITS.titleMax}자로 적어 주세요.`;
  if (charCount(body) === 0 || charCount(body) > max)
    errors.body = `내용은 1~${max.toLocaleString("ko-KR")}자로 적어 주세요.`;
  if (input.kind !== "board" && input.kind !== "note")
    errors.kind = "게시판을 골라 주세요.";
  if (Object.keys(errors).length)
    return fail("VALIDATION", "입력한 내용을 확인해 주세요.", errors);
  const mod = moderateText({ title, body }, "post");
  const post = await db.post.create({
    data: {
      kind: input.kind,
      category: input.kind === "board" ? "discussion" : null,
      title: mod.text.title ?? title,
      body: mod.text.body,
      isNotice: true,
      authorId: null,
      byAdmin: true,
      similarityKey: similarityKey(`${title}\n${body}`),
      createdAt: now,
    },
    select: { id: true },
  });
  await audit(db, {
    actorType: "admin",
    actorName: admin.name,
    action: "notice_create",
    targetType: "post",
    targetId: post.id,
    reason: "공지 작성",
    at: now,
  });
  return ok({ postId: post.id });
}

export interface AdminPostRow {
  id: number;
  kind: "board" | "note";
  title: string;
  isNotice: boolean;
  status: "public" | "hidden" | "deleted";
  hiddenReasonLabel: string | null;
  author: string;
  openReports: number;
  createdAt: Date;
}

export async function listAdminPosts(
  db: DbOrTx,
  admin: AdminViewer | null,
  q: {
    q?: string;
    status?: "public" | "hidden" | "deleted";
    kind?: "board" | "note";
    page?: number;
  } = {},
): Promise<Result<{ items: AdminPostRow[]; total: number }>> {
  if (!admin) return FAILURES.adminRequired();
  const search = q.q?.trim().slice(0, 50);
  const where = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.kind ? { kind: q.kind } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search } },
            { body: { contains: search } },
            { author: { nickname: { contains: search } } },
          ],
        }
      : {}),
  };
  const { skip, take } = pageOf(q.page, 30);
  const [total, rows] = await Promise.all([
    db.post.count({ where }),
    db.post.findMany({
      where,
      orderBy: [{ isNotice: "desc" }, { createdAt: "desc" }],
      skip,
      take,
      select: {
        id: true,
        kind: true,
        title: true,
        isNotice: true,
        status: true,
        hiddenReason: true,
        createdAt: true,
        authorId: true,
        byAdmin: true,
        author: { select: { nickname: true } },
      },
    }),
  ]);
  const ids = rows.map((r) => r.id);
  const reports = ids.length
    ? await db.report.groupBy({
        by: ["targetId"],
        where: { targetType: "post", targetId: { in: ids }, status: "open" },
        _count: { _all: true },
      })
    : [];
  const rc = new Map(reports.map((r) => [r.targetId, r._count._all]));
  return ok({
    total,
    items: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      isNotice: r.isNotice,
      status: r.status,
      hiddenReasonLabel: hiddenReasonLabel(r.hiddenReason),
      author: r.byAdmin ? "운영자" : (r.author?.nickname ?? "탈퇴 회원"),
      openReports: rc.get(r.id) ?? 0,
      createdAt: r.createdAt,
    })),
  });
}

export interface AuditLogRow {
  id: number;
  actorType: string;
  actorName: string;
  action: string;
  targetType: string | null;
  targetId: number | null;
  reason: string | null;
  createdAt: Date;
}

export async function listAuditLog(
  db: DbOrTx,
  admin: AdminViewer | null,
  q: { page?: number; targetType?: string; targetId?: number } = {},
): Promise<Result<AuditLogRow[]>> {
  if (!admin) return FAILURES.adminRequired();
  const { skip, take } = pageOf(q.page, 50);
  const rows = await db.auditLog.findMany({
    where: {
      ...(q.targetType ? { targetType: q.targetType } : {}),
      ...(q.targetId ? { targetId: q.targetId } : {}),
    },
    orderBy: { createdAt: "desc" },
    skip,
    take,
  });
  return ok(rows);
}

// ── 문의 함 ──

export interface AdminContactRow {
  id: number;
  kind: string;
  kindLabel: string;
  subject: string | null;
  status: ContactStatusValue;
  statusLabel: string;
  hasReplyEmail: boolean;
  createdAt: Date;
}

export interface AdminContactView extends AdminContactRow {
  /** 받은 내용 (HTML 로 그리지 않는다) */
  body: string;
  bodySegments: TextSegment[];
  pageUrl: string | null;
  /** 가린 답장 메일 (e•••@example.com). 원문은 돌려주지 않는다 */
  maskedEmail: string | null;
  adminNote: string | null;
  handledAt: Date | null;
  history: AuditLogRow[];
}

const CONTACT_STATUSES = Object.keys(
  CONTACT_STATUS_LABELS,
) as ContactStatusValue[];

function contactRow(r: {
  id: number;
  kind: string;
  subject: string | null;
  status: string;
  replyEmail: string | null;
  createdAt: Date;
}): AdminContactRow {
  const status = r.status as ContactStatusValue;
  return {
    id: r.id,
    kind: r.kind,
    kindLabel: contactKindLabel(r.kind),
    subject: r.subject,
    status,
    statusLabel: CONTACT_STATUS_LABELS[status] ?? r.status,
    hasReplyEmail: r.replyEmail !== null,
    createdAt: r.createdAt,
  };
}

export async function listContacts(
  db: DbOrTx,
  admin: AdminViewer | null,
  q: { status?: ContactStatusValue; kind?: string; page?: number } = {},
): Promise<
  Result<{
    items: AdminContactRow[];
    counts: Record<ContactStatusValue, number>;
    total: number;
  }>
> {
  if (!admin) return FAILURES.adminRequired();
  const where = {
    ...(q.status && CONTACT_STATUSES.includes(q.status)
      ? { status: q.status }
      : {}),
    ...(q.kind
      ? {
          kind: q.kind as
            "error" | "correction" | "takedown" | "partnership" | "other",
        }
      : {}),
  };
  const { skip, take } = pageOf(q.page, 30);
  const [rows, total, grouped] = await Promise.all([
    db.contactMessage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: {
        id: true,
        kind: true,
        subject: true,
        status: true,
        replyEmail: true,
        createdAt: true,
      },
    }),
    db.contactMessage.count({ where }),
    db.contactMessage.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(
    CONTACT_STATUSES.map((s) => [s, 0]),
  ) as Record<ContactStatusValue, number>;
  for (const g of grouped)
    counts[g.status as ContactStatusValue] = g._count._all;
  return ok({ items: rows.map(contactRow), counts, total });
}

export async function getContact(
  db: Db,
  admin: AdminViewer | null,
  id: number,
  opts: { now?: Date } = {},
): Promise<Result<AdminContactView>> {
  if (!admin) return FAILURES.adminRequired();
  const r = await db.contactMessage.findUnique({ where: { id } });
  if (!r) return FAILURES.notFound("문의");
  await audit(db, {
    actorType: "admin",
    actorName: admin.name,
    action: "contact_view",
    targetType: "contact",
    targetId: id,
    at: opts.now,
  });
  const history = await db.auditLog.findMany({
    where: { targetType: "contact", targetId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return ok({
    ...contactRow(r),
    body: r.body,
    bodySegments: toTextSegments(r.body),
    pageUrl: r.pageUrl,
    maskedEmail: maskEmail(r.replyEmail),
    adminNote: r.adminNote,
    handledAt: r.handledAt,
    history,
  });
}

/** 상태·메모 바꾸기. 종결(done)이면 답장 메일을 지운다 (답장에만 쓰고 처리 후 지운다는 약속) */
export async function updateContact(
  db: Db,
  admin: AdminViewer | null,
  input: { id: number; status?: ContactStatusValue; adminNote?: string | null },
  opts: { now?: Date } = {},
): Promise<Result<null>> {
  const now = opts.now ?? new Date();
  if (!admin) return FAILURES.adminRequired();
  if (input.status !== undefined && !CONTACT_STATUSES.includes(input.status))
    return fail("VALIDATION", "상태를 골라 주세요.", {
      status: "상태를 골라 주세요.",
    });
  const note =
    input.adminNote === undefined
      ? undefined
      : input.adminNote === null
        ? null
        : input.adminNote.trim() || null;
  if (note && charCount(note) > COMMUNITY_LIMITS.adminNoteMax)
    return fail(
      "VALIDATION",
      `메모는 ${COMMUNITY_LIMITS.adminNoteMax.toLocaleString("ko-KR")}자 이하로 적어 주세요.`,
      { adminNote: "메모가 너무 깁니다." },
    );
  const r = await db.contactMessage.findUnique({
    where: { id: input.id },
    select: { status: true },
  });
  if (!r) return FAILURES.notFound("문의");
  const data: {
    status?: ContactStatusValue;
    adminNote?: string | null;
    replyEmail?: null;
    handledAt?: Date;
  } = {};
  if (input.status) {
    data.status = input.status;
    if (input.status === "done") {
      data.replyEmail = null;
      data.handledAt = now;
    }
  }
  if (note !== undefined) data.adminNote = note;
  await db.contactMessage.update({ where: { id: input.id }, data });
  const changes = [
    input.status
      ? `상태 ${CONTACT_STATUS_LABELS[r.status as ContactStatusValue] ?? r.status} → ${CONTACT_STATUS_LABELS[input.status]}`
      : null,
    note !== undefined ? "메모 수정" : null,
  ]
    .filter(Boolean)
    .join(", ");
  await audit(db, {
    actorType: "admin",
    actorName: admin.name,
    action: "contact_update",
    targetType: "contact",
    targetId: input.id,
    reason: changes || "변경 없음",
    at: now,
  });
  return ok(null);
}
