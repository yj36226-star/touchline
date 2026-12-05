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
  player: { slug: string; nameKo: string | null; nameEn: string; currentClub: ClubRecord | null };
}

export interface IssueFilter {
  /** 구단 slug (BIG6_CLUBS). null = 전체 */
  club: string | null;
  status: IssueStatus | null;
  sort: IssueSort;
}

export interface IssueFilterOption {
  label: string;
  href: string;
  current: boolean;
  count: number;
}

export interface IssueListItem {
  key: string;
  issue: IssueView;
  player: { slug: string; name: string; club: ClubChip | null };
}

export interface IssuesPageView {
  total: number;
  filtered: boolean;
  clubOptions: IssueFilterOption[];
  statusOptions: IssueFilterOption[];
  sortOptions: Omit<IssueFilterOption, "count">[];
  items: IssueListItem[];
  /** 결과 줄 (예: "아스널 · 진행 중 · 2건 · 최신순") */
  summaryText: string;
  resetHref: string;
}

export const STATUS_LABEL: Record<IssueStatus, string> = { ongoing: "진행 중", closed: "종결" };

/** 주소 값 → 거르기 조건. 모르는 값은 무시(전체) */
export function parseIssueFilter(sp: Record<string, string | string[] | undefined>): IssueFilter {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const club = one(sp.club);
  const status = one(sp.status);
  return {
    club: club && BIG6_CLUBS.some((c) => c.slug === club) ? club : null,
    status: status === "ongoing" || status === "closed" ? status : null,
    sort: one(sp.sort) === "old" ? "old" : "new",
  };
}

export function issuesHref(f: IssueFilter): string {
  const q = new URLSearchParams();
  if (f.club) q.set("club", f.club);
  if (f.status) q.set("status", f.status);
  if (f.sort === "old") q.set("sort", "old");
  const s = q.toString();
  return s ? `/issues?${s}` : "/issues";
}

function clubSlugOf(r: IssueRecordWithPlayer): string | null {
  const short = r.player.currentClub?.shortName;
  return BIG6_CLUBS.find((c) => c.shortName === short)?.slug ?? null;
}

export function buildIssuesPage(records: IssueRecordWithPlayer[], f: IssueFilter): IssuesPageView {
  const byClub = (r: IssueRecordWithPlayer, club: string | null) => club === null || clubSlugOf(r) === club;
  const byStatus = (r: IssueRecordWithPlayer, status: IssueStatus | null) => status === null || r.status === status;

  const clubOptions: IssueFilterOption[] = [
    { slug: null as string | null, label: "전체 구단" },
    ...BIG6_CLUBS.map((c) => ({ slug: c.slug as string | null, label: c.nameKo })),
  ].map((o) => ({
    label: o.label,
    href: issuesHref({ ...f, club: o.slug }),
    current: f.club === o.slug,
    count: records.filter((r) => byClub(r, o.slug) && byStatus(r, f.status)).length,
  }));

  const statusOptions: IssueFilterOption[] = ([null, "ongoing", "closed"] as const).map((s) => ({
    label: s === null ? "전체 상태" : STATUS_LABEL[s],
    href: issuesHref({ ...f, status: s }),
    current: f.status === s,
    count: records.filter((r) => byClub(r, f.club) && byStatus(r, s)).length,
  }));

  const sortOptions = (["new", "old"] as const).map((s) => ({
    label: s === "new" ? "최신순" : "오래된 순",
    href: issuesHref({ ...f, sort: s }),
    current: f.sort === s,
  }));

  const items = records
    .filter((r) => byClub(r, f.club) && byStatus(r, f.status))
    .sort((a, b) => (f.sort === "new" ? b.date.getTime() - a.date.getTime() : a.date.getTime() - b.date.getTime()) || a.title.localeCompare(b.title, "ko"))
    .map((r) => ({
      key: `${r.player.slug}-${r.date.toISOString()}-${r.title}`,
      issue: {
        dateText: formatDate(r.date),
        title: r.title,
        summary: r.summary,
        status: r.status,
        statusLabel: STATUS_LABEL[r.status],
        outcome: r.outcome,
        source: { url: r.sourceUrl, name: r.sourceName },
      },
      player: { slug: r.player.slug, name: r.player.nameKo ?? r.player.nameEn, club: clubChip(r.player.currentClub) },
    }));

  const clubName = f.club ? BIG6_CLUBS.find((c) => c.slug === f.club)?.nameKo : null;
  const parts = [clubName, f.status ? STATUS_LABEL[f.status] : null].filter(Boolean);
  return {
    total: records.length,
    filtered: f.club !== null || f.status !== null,
    clubOptions,
    statusOptions,
    sortOptions,
    items,
    summaryText: [...parts, `${items.length}건`, f.sort === "new" ? "최신순" : "오래된 순"].join(" · "),
    resetHref: issuesHref({ club: null, status: null, sort: f.sort }),
  };
}
