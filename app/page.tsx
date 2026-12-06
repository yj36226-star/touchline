// 홈 (시안 B 원장형 홈 구성, 2026-12-05 사용자 결정):
// 첫 줄: 제호·소개·선수 검색(12칸), 둘째 줄: 오늘 경기(12칸, 경기가 많은 날 카드가 길어져 가로로 펼침)
// 셋째 줄: 프리미어리그 순위 20팀(7칸) + 최근 경기 결과·예정 경기(5칸, 2026-12-06 사용자 요청)
// 넷째 줄: 이번 주 주목할 선수(12칸), 다섯째 줄: 출전시간과 표본 기준선(12칸)
// 가성비 순위 상위 10명 칸은 2026-12-05 사용자 결정으로 삭제.
import { Suspense } from "react";
import Link from "next/link";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { buildLeagueTable } from "@/lib/view-models/club";
import { PlayerSearchForm } from "@/components/layout/PlayerSearchForm";
import { TodayMatches } from "@/components/home/TodayMatches";
import { RecentResults, UpcomingMatches } from "@/components/home/MatchLists";
import {
  FeaturedPlayers,
  SampleMinutes,
} from "@/components/home/AnalysisHighlights";
import { ClubMark, NoData, SectionCard } from "@/components/ui/primitives";

async function LeagueTable() {
  const league = await getLeagueClubData();
  const table = buildLeagueTable(league);
  if (!table) {
    return (
      <p className="m-0">
        <NoData className="font-bold">시즌 시작 전이라 순위가 없습니다.</NoData>
      </p>
    );
  }
  return (
    <>
      <div
        className="overflow-x-auto"
        role="region"
        aria-label="프리미어리그 순위표 (가로로 스크롤)"
        tabIndex={0}
      >
        <table className="data-table w-full border-collapse [&_td]:text-[15px]">
          <caption className="sr-only">
            프리미어리그 20개 구단 순위 ({table.gameweekText})
          </caption>
          <thead>
            <tr>
              <th scope="col" className="!text-right">
                순위
              </th>
              <th scope="col">구단</th>
              <th scope="col" className="!text-right">
                경기
              </th>
              <th scope="col" className="!text-right">
                승
              </th>
              <th scope="col" className="!text-right">
                무
              </th>
              <th scope="col" className="!text-right">
                패
              </th>
              <th scope="col" className="!text-right">
                득실
              </th>
              <th scope="col" className="!text-right">
                승점
              </th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.club.shortName}>
                <td className="!text-right font-num">{r.rank}</td>
                <td>
                  {r.club.href ? (
                    <Link
                      href={r.club.href}
                      className="inline-flex min-h-11 items-center gap-2.5 font-bold text-ink no-underline hover:text-accent"
                    >
                      <ClubMark club={r.club} size={28} />
                      {r.club.nameKo}
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-11 items-center gap-2.5">
                      <ClubMark club={r.club} size={28} />
                      {r.club.nameKo}
                    </span>
                  )}
                </td>
                <td className="!text-right font-num">{r.played}</td>
                <td className="!text-right font-num">{r.won}</td>
                <td className="!text-right font-num">{r.drawn}</td>
                <td className="!text-right font-num">{r.lost}</td>
                <td
                  className={`!text-right font-num ${r.goalDiffText.startsWith("+") ? "text-up" : r.goalDiffText.startsWith("−") ? "text-warn" : ""}`}
                >
                  {r.goalDiffText}
                </td>
                <td className="!text-right font-num !text-[22px] font-bold">
                  {r.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-[13px] text-ink-muted">
        {table.gameweekText} · 빅6 구단 이름을 누르면 선수단 전원을 볼 수
        있습니다.
      </p>
    </>
  );
}

const Loading = ({ children }: { children: string }) => (
  <p className="m-0 text-ink-muted">{children}</p>
);

export default function Home() {
  return (
    <div className="board">
      <section
        aria-labelledby="home-title"
        className="card col-span-12 flex flex-col"
      >
        <h1
          id="home-title"
          className="mb-6 w-fit font-logo text-[clamp(64px,9vw,144px)] leading-[0.9] font-black tracking-[0.03em] uppercase"
        >
          Touchline
          <span
            aria-hidden="true"
            className="mt-2 block h-[3px] w-full bg-ink"
          />
        </h1>
        <p className="m-0 mb-8 max-w-[36ch] text-[18px] leading-relaxed sm:text-[20px]">
          프리미어리그 선수 한 명을 깊게 읽는 스카우팅 리포트. 숫자마다 출처와
          근거를 붙이고, 추정치는 추정치라고 밝힙니다.
        </p>
        <PlayerSearchForm variant="hero" />
        <p className="m-0 mt-4 text-[13px] text-ink-muted">
          FPL 공개 데이터 기준 · 배팅 광고 없음 · 실시간 중계 없음, 경기 후 분석
        </p>
      </section>

      <SectionCard
        id="today"
        title="오늘의 프리미어리그 경기"
        className="col-span-12"
      >
        <Suspense
          fallback={<Loading>오늘의 프리미어리그 경기를 불러오는 중…</Loading>}
        >
          <TodayMatches />
        </Suspense>
      </SectionCard>

      <SectionCard
        id="browse"
        title="프리미어리그 순위"
        className="col-span-12 board:col-span-7"
        aside={
          <Link
            href="/players"
            className="inline-flex min-h-11 items-center font-bold text-accent hover:underline"
          >
            선수 전체 보기 →
          </Link>
        }
      >
        <Suspense fallback={<Loading>순위를 불러오는 중…</Loading>}>
          <LeagueTable />
        </Suspense>
      </SectionCard>

      <div className="col-span-12 flex flex-col gap-2 board:col-span-5">
        <SectionCard id="results" title="최근 경기 결과">
          <Suspense fallback={<Loading>경기 결과를 불러오는 중…</Loading>}>
            <RecentResults />
          </Suspense>
        </SectionCard>
        <SectionCard
          id="upcoming"
          title="예정 경기"
          aside={
            <Link
              href="/predictions"
              className="inline-flex min-h-11 items-center font-bold text-accent hover:underline"
            >
              터치라인 승부예측 전체 →
            </Link>
          }
        >
          <Suspense fallback={<Loading>예정 경기를 불러오는 중…</Loading>}>
            <UpcomingMatches />
          </Suspense>
        </SectionCard>
      </div>

      <SectionCard
        id="featured"
        title="이번 주 주목할 선수"
        className="col-span-12"
        aside="최근 5경기 vs 시즌, 90분당"
      >
        <Suspense fallback={<Loading>분석을 불러오는 중…</Loading>}>
          <FeaturedPlayers />
        </Suspense>
      </SectionCard>

      <Suspense
        fallback={
          <div className="card col-span-12">출전시간을 불러오는 중…</div>
        }
      >
        <SampleMinutes className="col-span-12" />
      </Suspense>
    </div>
  );
}
