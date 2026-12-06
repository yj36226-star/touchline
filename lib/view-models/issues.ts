// 이슈 모음 (/issues?club=&status=&sort=) 화면 조각. 순수 함수.
// 이슈는 content/issues(수동, 공식 발표·확인된 사실, 출처 필수) → DB Issue → 여기. 문장은 등록된 요약 그대로 쓴다.
import { clubChip } from "./build-player";
import { BIG6_CLUBS } from "./club-slugs";
import type { ClubChip } from "./common";
import { formatDate } from "./format";
import type { IssueView } from "./player";
import type { ClubRecord } from "./records";

export type IssueStatus = "ongoing" | "closed";
export type IssueSort = "new" | "old";

export interface IssueRecordWithPlayer {
  date: Date;
  title: string;
  summary: string;
  status: IssueStatus;
  outcome: string | null;
  sourceUrl: string;
  sourceName: string;
  player: {
    slug: string;
    nameKo: string | null;
    nameEn: string;
    currentClub: ClubRecord | null;
  };
}

export interface IssueFilter {
  /** 구단 slug (BIG6_CLUBS). null = 전체 */
  club: string | null;
  status: IssueStatus | null;
  sort: IssueSort;
  /** 1부터. 없으면 1 */
  page?: number;
}

/** 한 쪽에 보이는 이슈 수 (2026-12-06 사용자 요청: 10개씩 1 2 3 쪽) */
export const ISSUES_PER_PAGE = 10;

export interface IssuePagination {
  page: number;
  totalPages: number;
  pages: { n: number; href: string; current: boolean }[];
  prevHref: string | null;
  nextHref: string | null;
}

export interface IssueFilterOption {
  label: string;
  href: string;
  current: boolean;
  count: number;
}

/** "진행 중"인데 이 일수가 지나도록 새 소식이 없으면 "확인 필요"로 내려 보여 준다 (2026-12-07 이슈모음 시안) */
export const STALE_AFTER_DAYS = 90;

export interface IssueListItem {
  key: string;
  issue: IssueView;
  /** 진행 중인데 마지막 소식이 STALE_AFTER_DAYS 보다 오래됨 */
  stale: boolean;
  player: { slug: string; name: string; club: ClubChip | null };
}

export interface IssuesPageView {
  total: number;
  filtered: boolean;
  clubOptions: IssueFilterOption[];
  statusOptions: IssueFilterOption[];
  sortOptions: Omit<IssueFilterOption, "count">[];
  items: IssueListItem[];
  pagination: IssuePagination;
  /** 결과 줄 (예: "아스널 · 진행 중 · 2건 · 최신순") */
  summaryText: string;
  resetHref: string;
}

export const STATUS_LABEL: Record<IssueStatus, string> = {
  ongoing: "진행 중",
  closed: "종결",
};

/** 주소 값 → 거르기 조건. 모르는 값은 무시(전체) */
export function parseIssueFilter(
  sp: Record<string, string | string[] | undefined>,
): IssueFilter {
  const one = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;
  const club = one(sp.club);
  const status = one(sp.status);
  return {
    club: club && BIG6_CLUBS.some((c) => c.slug === club) ? club : null,
    status: status === "ongoing" || status === "closed" ? status : null,
    sort: one(sp.sort) === "old" ? "old" : "new",
    page: parsePage(one(sp.page)),
  };
}

function parsePage(v: string | undefined): number {
  const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
  return n >= 1 ? n : 1;
}

export function issuesHref(f: IssueFilter): string {
  const q = new URLSearchParams();
  if (f.club) q.set("club", f.club);
  if (f.status) q.set("status", f.status);
  if (f.sort === "old") q.set("sort", "old");
  if (f.page && f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `/issues?${s}` : "/issues";
}

function clubSlugOf(r: IssueRecordWithPlayer): string | null {
  const short = r.player.currentClub?.shortName;
  return BIG6_CLUBS.find((c) => c.shortName === short)?.slug ?? null;
}

export function isStaleIssue(
  r: { date: Date; status: IssueStatus },
  now: Date,
): boolean {
  return (
    r.status === "ongoing" &&
    now.getTime() - r.date.getTime() > STALE_AFTER_DAYS * 24 * 60 * 60 * 1000
  );
}

export function buildIssuesPage(
  records: IssueRecordWithPlayer[],
  f: IssueFilter,
  now: Date = new Date(),
): IssuesPageView {
  const byClub = (r: IssueRecordWithPlayer, club: string | null) =>
    club === null || clubSlugOf(r) === club;
  const byStatus = (r: IssueRecordWithPlayer, status: IssueStatus | null) =>
    status === null || r.status === status;

  const clubOptions: IssueFilterOption[] = [
    { slug: null as string | null, label: "전체 구단" },
    ...BIG6_CLUBS.map((c) => ({
      slug: c.slug as string | null,
      label: c.nameKo,
    })),
  ].map((o) => ({
    label: o.label,
    href: issuesHref({ ...f, club: o.slug, page: 1 }),
    current: f.club === o.slug,
    count: records.filter((r) => byClub(r, o.slug) && byStatus(r, f.status))
      .length,
  }));

  const statusOptions: IssueFilterOption[] = (
    [null, "ongoing", "closed"] as const
  ).map((s) => ({
    label: s === null ? "전체 상태" : STATUS_LABEL[s],
    href: issuesHref({ ...f, status: s, page: 1 }),
    current: f.status === s,
    count: records.filter((r) => byClub(r, f.club) && byStatus(r, s)).length,
  }));

  const sortOptions = (["new", "old"] as const).map((s) => ({
    label: s === "new" ? "최신순" : "오래된 순",
    href: issuesHref({ ...f, sort: s, page: 1 }),
    current: f.sort === s,
  }));

  const all = records
    .filter((r) => byClub(r, f.club) && byStatus(r, f.status))
    .sort(
      (a, b) =>
        (f.sort === "new"
          ? b.date.getTime() - a.date.getTime()
          : a.date.getTime() - b.date.getTime()) ||
        a.title.localeCompare(b.title, "ko"),
    )
    .map((r) => ({
      key: `${r.player.slug}-${r.date.toISOString()}-${r.title}`,
      stale: isStaleIssue(r, now),
      issue: {
        dateText: formatDate(r.date),
        title: r.title,
        summary: r.summary,
        status: r.status,
        statusLabel: STATUS_LABEL[r.status],
        outcome: r.outcome,
        source: { url: r.sourceUrl, name: r.sourceName },
      },
      player: {
        slug: r.player.slug,
        name: r.player.nameKo ?? r.player.nameEn,
        club: clubChip(r.player.currentClub),
      },
    }));

  const totalPages = Math.max(1, Math.ceil(all.length / ISSUES_PER_PAGE));
  const page = Math.min(Math.max(1, f.page ?? 1), totalPages);
  const items = all.slice((page - 1) * ISSUES_PER_PAGE, page * ISSUES_PER_PAGE);
  const at = (n: number) => issuesHref({ ...f, page: n });
  const pagination: IssuePagination = {
    page,
    totalPages,
    pages: Array.from({ length: totalPages }, (_, i) => ({
      n: i + 1,
      href: at(i + 1),
      current: i + 1 === page,
    })),
    prevHref: page > 1 ? at(page - 1) : null,
    nextHref: page < totalPages ? at(page + 1) : null,
  };

  const clubName = f.club
    ? BIG6_CLUBS.find((c) => c.slug === f.club)?.nameKo
    : null;
  const parts = [clubName, f.status ? STATUS_LABEL[f.status] : null].filter(
    Boolean,
  );
  return {
    total: records.length,
    filtered: f.club !== null || f.status !== null,
    clubOptions,
    statusOptions,
    sortOptions,
    items,
    pagination,
    summaryText: [
      ...parts,
      `${all.length}건`,
      f.sort === "new" ? "최신순" : "오래된 순",
      totalPages > 1 ? `${page}/${totalPages}쪽` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    resetHref: issuesHref({ club: null, status: null, sort: f.sort }),
  };
}
