// 홈: 선수 검색, 이번 주 주목할 선수, 가성비 순위 상위 10명, 오늘 경기, 구단별 선수 둘러보기(빅4 구단 카드, 사용자 결정 Q6).
// 주목할 선수·가성비 순위는 시드 선수 전원의 분석 요약(lib/db/queries/analysis, 캐시)에서 고른다.
import { Suspense } from "react";
import Link from "next/link";
import { getLeagueClubData, listBig4Managers } from "@/lib/db/queries/clubs";
import { buildClubCards } from "@/lib/view-models/club";
import { PlayerSearchForm } from "@/components/layout/PlayerSearchForm";
import { ClubCardGrid } from "@/components/club/ClubCard";
import { TodayMatches } from "@/components/home/TodayMatches";
import { FeaturedPlayers, ValueTop10 } from "@/components/home/AnalysisHighlights";
import { SectionCard } from "@/components/ui/primitives";

async function BrowseClubs() {
  const [league, managers] = await Promise.all([getLeagueClubData(), listBig4Managers()]);
  return <ClubCardGrid clubs={buildClubCards(league, managers)} />;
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
        <SectionCard id="value-top" title="가성비 순위 상위 10명" aside={<Link href="/value" className="text-accent hover:underline">순위 페이지</Link>}>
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

      <SectionCard
        id="browse"
        title="구단별 선수 둘러보기"
        aside={
          <Link href="/players" className="inline-flex min-h-11 items-center text-accent hover:underline">
            선수 전체 보기
          </Link>
        }
      >
        <Suspense fallback={<p className="m-0 text-ink-muted">구단 정보를 불러오는 중…</p>}>
          <BrowseClubs />
        </Suspense>
      </SectionCard>
    </>
  );
}
