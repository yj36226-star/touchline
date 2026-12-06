// 운영자 대시보드 집계 (Phase 9, 운영자 시안 A 관제 보드 첫 화면).
// 새 문의 · 처리할 신고 · 오늘 새 글/댓글/평점 · 데이터 갱신 상태(SourceLog) · API-Football 예산 7일 · 이슈 등록 현황.
import {
  API_FOOTBALL_DAILY_LIMIT,
  budgetCap,
  utcDayStart,
} from "../sources/apiFootball";
import { kstDayStart, type DbOrTx } from "./core";
import type { AdminViewer } from "./adminAuth";
import {
  listContacts,
  listOpenReports,
  type AdminContactRow,
  type OpenReportRow,
} from "./admin";
import { FAILURES, ok, type Result } from "./result";

export interface DataSourceStatus {
  source: string;
  lastCallAt: Date;
  lastStatus: number;
  /** 마지막 호출이 성공(2xx·304)인지 */
  ok: boolean;
  failures24h: number;
  lastFailure: null | { endpoint: string; status: number; at: Date };
}

export interface AdminDashboard {
  contacts: {
    newCount: number;
    reviewingCount: number;
    oldestNewAt: Date | null;
    latest: AdminContactRow[];
  };
  reports: { openTargets: number; autoHidden: number; latest: OpenReportRow[] };
  today: {
    posts: number;
    comments: number;
    ratings: number;
    yesterday: { posts: number; comments: number; ratings: number };
  };
  dataUpdates: DataSourceStatus[];
  dataFailures24h: number;
  apiBudget: {
    limit: number;
    stopAt: number;
    days: { day: string; count: number }[];
  };
  issues: { total: number; ongoing: number; closed: number };
}

/** 실패로 보는 상태: 네트워크 오류(0) 또는 400 이상 */
export function isFailureStatus(status: number): boolean {
  return status === 0 || status >= 400;
}

async function countsBetween(db: DbOrTx, from: Date, to: Date) {
  const range = { gte: from, lt: to };
  const [posts, comments, ratings] = await Promise.all([
    db.post.count({ where: { createdAt: range, authorId: { not: null } } }),
    db.comment.count({ where: { createdAt: range } }),
    db.matchRating.count({ where: { createdAt: range } }),
  ]);
  return { posts, comments, ratings };
}

async function dataSourceStatuses(
  db: DbOrTx,
  now: Date,
): Promise<{ list: DataSourceStatus[]; failures24h: number }> {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const sources = await db.sourceLog.groupBy({
    by: ["source"],
    where: { cached: false },
    _max: { calledAt: true },
  });
  const failureWhere = {
    cached: false,
    calledAt: { gte: since },
    OR: [{ status: 0 }, { status: { gte: 400 } }],
  };
  const failuresBySource = await db.sourceLog.groupBy({
    by: ["source"],
    where: failureWhere,
    _count: { _all: true },
  });
  const fb = new Map(failuresBySource.map((f) => [f.source, f._count._all]));
  const list: DataSourceStatus[] = [];
  for (const s of sources) {
    const [last, lastFail] = await Promise.all([
      db.sourceLog.findFirst({
        where: { source: s.source, cached: false },
        orderBy: { calledAt: "desc" },
        select: { status: true, calledAt: true },
      }),
      db.sourceLog.findFirst({
        where: { source: s.source, ...failureWhere },
        orderBy: { calledAt: "desc" },
        select: { endpoint: true, status: true, calledAt: true },
      }),
    ]);
    if (!last) continue;
    list.push({
      source: s.source,
      lastCallAt: last.calledAt,
      lastStatus: last.status,
      ok: !isFailureStatus(last.status),
      failures24h: fb.get(s.source) ?? 0,
      lastFailure: lastFail
        ? {
            endpoint: lastFail.endpoint,
            status: lastFail.status,
            at: lastFail.calledAt,
          }
        : null,
    });
  }
  list.sort((a, b) => b.lastCallAt.getTime() - a.lastCallAt.getTime());
  return { list, failures24h: [...fb.values()].reduce((a, b) => a + b, 0) };
}

/** API-Football 실제 호출 수 (캐시 제외) 7일. 예산과 같은 UTC 날짜 기준 */
async function apiBudgetDays(db: DbOrTx, now: Date) {
  const today = utcDayStart(now);
  const start = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
  const rows = await db.sourceLog.findMany({
    where: { source: "api-football", cached: false, calledAt: { gte: start } },
    select: { calledAt: true },
  });
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    return { day: d.toISOString().slice(0, 10), count: 0 };
  });
  for (const r of rows) {
    const idx = Math.floor(
      (r.calledAt.getTime() - start.getTime()) / (24 * 60 * 60 * 1000),
    );
    if (idx >= 0 && idx < 7) days[idx].count += 1;
  }
  return days;
}

export async function getAdminDashboard(
  db: DbOrTx,
  admin: AdminViewer | null,
  now = new Date(),
): Promise<Result<AdminDashboard>> {
  if (!admin) return FAILURES.adminRequired();
  const todayStart = kstDayStart(now);
  const yesterdayStart = kstDayStart(now, 1);

  const [
    contactList,
    oldestNew,
    reportList,
    today,
    yesterday,
    data,
    apiDays,
    issueGroups,
  ] = await Promise.all([
    listContacts(db, admin, { status: "received" }),
    db.contactMessage.findFirst({
      where: { status: "received" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    listOpenReports(db, admin, { pageSize: 5 }),
    countsBetween(db, todayStart, new Date(now.getTime() + 1)),
    countsBetween(db, yesterdayStart, todayStart),
    dataSourceStatuses(db, now),
    apiBudgetDays(db, now),
    db.issue.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  if (!contactList.ok) return contactList;
  if (!reportList.ok) return reportList;

  // 자동 가림 수: 열린 신고 대상 중 지금 가려진 것
  const openTargets = await db.report.findMany({
    where: { status: "open" },
    distinct: ["targetType", "targetId"],
    select: { targetType: true, targetId: true },
  });
  let autoHidden = 0;
  for (const t of openTargets) {
    if (t.targetType === "post")
      autoHidden +=
        (await db.post.count({ where: { id: t.targetId, status: "hidden" } })) >
        0
          ? 1
          : 0;
    else if (t.targetType === "comment")
      autoHidden +=
        (await db.comment.count({
          where: { id: t.targetId, status: "hidden" },
        })) > 0
          ? 1
          : 0;
    else
      autoHidden +=
        (await db.matchRating.count({
          where: { id: t.targetId, commentStatus: "hidden" },
        })) > 0
          ? 1
          : 0;
  }

  const issueCount = (s: string) =>
    issueGroups.find((g) => g.status === s)?._count._all ?? 0;
  return ok({
    contacts: {
      newCount: contactList.data.counts.received,
      reviewingCount: contactList.data.counts.reviewing,
      oldestNewAt: oldestNew?.createdAt ?? null,
      latest: contactList.data.items.slice(0, 5),
    },
    reports: {
      openTargets: openTargets.length,
      autoHidden,
      latest: reportList.data.items,
    },
    today: { ...today, yesterday },
    dataUpdates: data.list,
    dataFailures24h: data.failures24h,
    apiBudget: {
      limit: API_FOOTBALL_DAILY_LIMIT,
      stopAt: budgetCap(),
      days: apiDays,
    },
    issues: {
      total: issueCount("ongoing") + issueCount("closed"),
      ongoing: issueCount("ongoing"),
      closed: issueCount("closed"),
    },
  });
}
