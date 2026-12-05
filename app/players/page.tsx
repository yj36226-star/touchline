// 선수 목록 + 검색 결과 (/players?q=)
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listPlayers } from "@/lib/db/queries/players";
import { buildPlayerSummary } from "@/lib/view-models/build-player";
import { groupByClub, searchPlayers } from "@/lib/view-models/search";
import { PlayerSearchForm } from "@/components/layout/PlayerSearchForm";
import { PlayerCard } from "@/components/player/PlayerCard";
import { ClubChip, NoData } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "선수" };

async function PlayerResults({ searchParams }: { searchParams: PageProps<"/players">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const all = (await listPlayers()).map(buildPlayerSummary);
  const found = searchPlayers(all, q);

  return (
    <>
      <div className="card flex flex-col gap-3">
        <PlayerSearchForm defaultValue={q} />
        <p className="m-0 text-[14px] text-ink-muted" role="status">
          {q ? (
            <>
              &lsquo;{q}&rsquo; 검색 결과 {found.length}명
            </>
          ) : (
            <>전체 {all.length}명</>
          )}
        </p>
      </div>
      {found.length === 0 ? (
        <p className="card m-0">
          <NoData className="font-bold">찾는 선수가 없습니다. 지금은 빅6(아스널·첼시·리버풀·맨체스터 시티·맨체스터 유나이티드·토트넘 홋스퍼) 1군 선수를 다룹니다.</NoData>
        </p>
      ) : (
        groupByClub(found).map((g) => (
          <section key={g.club?.shortName ?? "none"} aria-label={g.club?.nameKo ?? "소속 정보 없음"} className="card flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold">{g.club ? <ClubChip club={g.club} size="lg" /> : "소속 정보 없음"}</h2>
              {g.club?.href ? (
                <Link href={g.club.href} className="inline-flex min-h-11 items-center text-[14px] font-bold text-accent hover:underline">
                  구단 페이지 →
                </Link>
              ) : null}
            </div>
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2 p-0">
              {g.players.map((p) => (
                <li key={p.slug}>
                  <PlayerCard player={p} showClub={false} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

export default function PlayersPage(props: PageProps<"/players">) {
  return (
    <>
      <div className="card">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">선수</h1>
        <p className="mt-1 text-[15px] text-ink-muted">지금은 빅6(아스널·첼시·리버풀·맨체스터 시티·맨체스터 유나이티드·토트넘 홋스퍼) 1군 선수를 다룹니다. 다른 구단은 순서대로 넓힐 예정입니다.</p>
      </div>
      <Suspense fallback={<p className="text-ink-muted">선수 목록을 불러오는 중…</p>}>
        <PlayerResults searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
