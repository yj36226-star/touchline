// 이슈 모음 (/issues?club=&status=&sort=): 구단·리그 공식 발표와 확인된 사실만, 원문 출처 링크 포함 (CLAUDE.md 2장).
// 이슈는 content/issues(수동 입력, 출처 필수) → 시드 → DB. 거르기는 주소(GET)로 해 JS 없이도 되고 공유할 수 있다.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { listAllIssues } from "@/lib/db/queries/players";
import {
  buildIssuesPage,
  parseIssueFilter,
  STALE_AFTER_DAYS,
  type IssueFilterOption,
  type IssuePagination,
} from "@/lib/view-models/issues";
import { IssueItem } from "@/components/player/sections";
import { ClubChip, NoData, SectionCard } from "@/components/ui/primitives";
import { formatDate } from "@/lib/view-models/format";

export const metadata: Metadata = {
  title: "이슈모음",
  description:
    "빅6 선수 이슈·논란 모음. 구단·리그 공식 발표와 확인된 사실만 요약하고 원문 출처를 붙입니다. 루머는 다루지 않습니다.",
};

function FilterGroup({
  label,
  options,
  withCount = true,
}: {
  label: string;
  options: (Omit<IssueFilterOption, "count"> & { count?: number })[];
  withCount?: boolean;
}) {
  return (
    <nav aria-label={label}>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {options.map((o) => (
          <li key={o.href}>
            <Link
              href={o.href}
              aria-current={o.current ? "page" : undefined}
              className={`inline-flex min-h-11 -skew-x-[14deg] items-center border px-4 text-[14px] font-bold no-underline ${
                o.current
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-card text-ink hover:border-accent hover:text-accent"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 skew-x-[14deg]">
                {o.label}
                {withCount && o.count !== undefined ? (
                  <span
                    className={`font-num text-[12px] ${o.current ? "text-on-accent" : "text-ink-muted"}`}
                  >
                    {o.count}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Pagination({ p }: { p: IssuePagination }) {
  if (p.totalPages <= 1) return null;
  const box =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] px-3 text-[15px] font-bold no-underline";
  return (
    <nav
      aria-label="이슈 쪽 넘기기"
      className="mt-4 flex flex-wrap items-center justify-center gap-1.5"
    >
      {p.prevHref ? (
        <Link href={p.prevHref} className={`${box} text-ink hover:bg-tile2`}>
          ← 이전
        </Link>
      ) : null}
      {p.pages.map((pg) => (
        <Link
          key={pg.n}
          href={pg.href}
          aria-current={pg.current ? "page" : undefined}
          aria-label={`${pg.n}쪽`}
          className={`${box} font-num ${pg.current ? "bg-accent text-on-accent" : "bg-card text-ink hover:bg-tile2"}`}
        >
          {pg.n}
        </Link>
      ))}
      {p.nextHref ? (
        <Link href={p.nextHref} className={`${box} text-ink hover:bg-tile2`}>
          다음 →
        </Link>
      ) : null}
    </nav>
  );
}

async function IssuesContent({
  searchParams,
}: {
  searchParams: PageProps<"/issues">["searchParams"];
}) {
  // 오래된 이슈 판정에 현재 시각을 쓰므로 요청 때 계산한다
  await connection();
  const sp = await searchParams;
  const records = await listAllIssues();
  const view = buildIssuesPage(records, parseIssueFilter(sp));

  if (view.total === 0) {
    return (
      <SectionCard
        id="issues"
        title="등록된 이슈가 아직 없습니다"
        className="col-span-12"
      >
        <p className="m-0 max-w-[720px] text-[15px] leading-relaxed">
          Touchline은 구단·리그 공식 발표나 확인된 사실만 이슈로 올립니다.
          보도나 소문만 있는 일은 싣지 않습니다. 확인된 일이 생기면 날짜·진행
          상태·원문 출처와 함께 이곳에 정리합니다.
        </p>
        <p className="m-0 text-[14px]">
          그동안{" "}
          <Link
            href="/players"
            className="text-accent underline underline-offset-2"
          >
            선수 목록
          </Link>
          이나{" "}
          <Link
            href="/clubs"
            className="text-accent underline underline-offset-2"
          >
            구단
          </Link>{" "}
          화면에서 기록과 분석을 볼 수 있습니다.
        </p>
      </SectionCard>
    );
  }

  const fresh = view.items.filter((i) => !i.stale);
  const stale = view.items.filter((i) => i.stale);
  const latest = records.reduce<Date | null>(
    (m, r) => (m === null || r.date > m ? r.date : m),
    null,
  );
  const renderItem = (it: (typeof view.items)[number]) => (
    <IssueItem
      key={it.key}
      issue={it.issue}
      stale={it.stale}
      playerLink={
        <span className="inline-flex flex-wrap items-center gap-x-2">
          <Link
            href={`/players/${it.player.slug}`}
            className="inline-flex min-h-11 items-center text-[14px] font-bold text-accent hover:underline"
          >
            {it.player.name}
          </Link>
          {it.player.club ? <ClubChip club={it.player.club} size="sm" /> : null}
        </span>
      }
    />
  );

  return (
    <>
      <section
        aria-label="이슈 거르기"
        className="card col-span-12 flex flex-wrap items-center gap-x-4 gap-y-2"
      >
        <FilterGroup label="구단 (선수 현재 소속)" options={view.clubOptions} />
        <span aria-hidden="true" className="hidden h-6 w-px bg-line sm:block" />
        <FilterGroup label="상태" options={view.statusOptions} />
        <span className="ml-auto">
          <FilterGroup
            label="정렬 (날짜)"
            options={view.sortOptions}
            withCount={false}
          />
        </span>
      </section>
      <SectionCard
        id="issues"
        title="이슈"
        className="col-span-12 board:col-span-8"
        aside={<span role="status">{view.summaryText}</span>}
      >
        {view.items.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-[15px]">
              <NoData>고른 조건에 맞는 이슈가 없습니다.</NoData>
            </p>
            <Link
              href={view.resetHref}
              className="inline-flex min-h-11 items-center self-start font-bold text-accent hover:underline"
            >
              거르기 풀고 전체 보기 →
            </Link>
          </div>
        ) : fresh.length === 0 ? (
          <p className="m-0 text-[15px]">
            <NoData>
              이 쪽에는 최근 소식이 있는 이슈가 없습니다. 아래 “확인 필요”를
              보세요.
            </NoData>
          </p>
        ) : (
          <div>{fresh.map(renderItem)}</div>
        )}
      </SectionCard>
      <aside
        aria-labelledby="trust-h"
        className="card col-span-12 flex flex-col gap-3 board:col-span-4 board:self-start"
      >
        <h2 id="trust-h" className="m-0 text-[16px] font-bold">
          이 페이지를 믿어도 되는 이유
        </h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[15px]">
          <li>공식 발표·확인된 사실만. 루머는 다루지 않습니다.</li>
          <li>모든 이슈에 원문 출처 링크가 붙습니다.</li>
          <li>운영자가 직접 확인해 올립니다 (자동 수집 없음).</li>
        </ul>
        <p className="m-0 text-[13px] text-ink-muted">
          {latest ? (
            <>
              가장 최근 등록 이슈{" "}
              <b className="font-num text-ink">{formatDate(latest)}</b> ·{" "}
            </>
          ) : null}
          “진행 중”인데 {STALE_AFTER_DAYS}일 넘게 새 소식이 없으면 “확인 필요”로
          따로 모읍니다.
        </p>
      </aside>
      {stale.length > 0 ? (
        <SectionCard
          id="stale-issues"
          title={`확인 필요 ${stale.length}건`}
          className="col-span-12"
          aside={`진행 중이지만 ${STALE_AFTER_DAYS}일 넘게 새 소식 없음 · 복귀·결과 소식 확인 필요`}
        >
          <div>{stale.map(renderItem)}</div>
        </SectionCard>
      ) : null}
      <div className="col-span-12">
        <Pagination p={view.pagination} />
      </div>
    </>
  );
}

export default function IssuesPage(props: PageProps<"/issues">) {
  return (
    <div className="board">
      <div className="card col-span-12">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">이슈모음</h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          루머는 다루지 않습니다. 구단·리그 공식 발표와 확인된 사실만 요약하고
          원문 링크를 붙입니다.
        </p>
      </div>
      <Suspense
        fallback={
          <p className="col-span-12 text-ink-muted">이슈를 불러오는 중…</p>
        }
      >
        <IssuesContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
