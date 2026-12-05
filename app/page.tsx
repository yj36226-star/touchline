// 홈: 선수 검색, 이번 주 주목할 선수, 가성비 랭킹 TOP 10, 오늘 경기, 선수 둘러보기.
// 주목할 선수·가성비 랭킹은 시드 선수 전원의 분석 요약(lib/db/queries/analysis, 캐시)에서 고른다.
import { Suspense } from "react";
import Link from "next/link";
import { listPlayers } from "@/lib/db/queries/players";
import { buildPlayerSummary } from "@/lib/view-models/build-player";
import { groupByClub } from "@/lib/view-models/search";
import { PlayerSearchForm } from "@/components/layout/PlayerSearchForm";
import { PlayerCard } from "@/components/player/PlayerCard";
import { TodayMatches } from "@/components/home/TodayMatches";
import { FeaturedPlayers, ValueTop10 } from "@/components/home/AnalysisHighlights";
import { ClubChip, SectionCard } from "@/components/ui/primitives";

async function BrowsePlayers() {
  const players = (await listPlayers()).map(buildPlayerSummary);
  return (
    <SectionCard id="browse" title="선수 둘러보기" aside={<Link href="/players" className="text-accent hover:underline">전체 보기</Link>}>
      {groupByClub(players).map((g) => (
        <div key={g.club?.shortName ?? "none"} className="flex flex-col gap-2">
          <h3 className="text-[15px] font-bold">{g.club ? <ClubChip club={g.club} /> : "소속 정보 없음"}</h3>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3 p-0">
            {g.players.map((p) => (
              <li key={p.slug}>
                <PlayerCard player={p} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </SectionCard>
  );
}

export default function Home() {
  return (
    <>
      <section aria-labelledby="home-title" className="flex flex-col gap-4 py-2">
        <h1 id="home-title" className="text-[34px] font-black sm:text-[40px]">
          플레이어 렌즈
        </h1>
        <p className="m-0 max-w-[640px] text-[16px] leading-relaxed text-[#2A3444]">
          프리미어리그 선수 한 명을 깊게 읽는 스카우팅 리포트. 숫자마다 출처와 근거를 붙이고, 추정치는 추정치라고 밝힙니다. 광고는 없습니다.
        </p>
        <PlayerSearchForm />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard id="featured" title="이번 주 주목할 선수">
          <Suspense fallback={<p className="m-0 text-ink-muted">분석을 불러오는 중…</p>}>
            <FeaturedPlayers />
          </Suspense>
        </SectionCard>
        <SectionCard id="value-top" title="가성비 랭킹 TOP 10" aside={<Link href="/value" className="text-accent hover:underline">랭킹 페이지</Link>}>
          <Suspense fallback={<p className="m-0 text-ink-muted">분석을 불러오는 중…</p>}>
            <ValueTop10 />
          </Suspense>
        </SectionCard>
      </div>

      <SectionCard id="today" title="오늘 경기">
        <Suspense fallback={<p className="m-0 text-ink-muted">오늘 경기를 불러오는 중…</p>}>
          <TodayMatches />
        </Suspense>
      </SectionCard>

      <BrowsePlayers />
    </>
  );
}
