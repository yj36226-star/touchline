// 홈 (2026-12-07 사용자 승인 시안 docs/design/variants/predict/home.html): 7덩어리 → 4덩어리.
// ① 한 줄 약속·검색·바로 가기 ② 이번 주 주목할 선수 + 이번 주 승부예측(홈에서 바로 투표)
// ③ 리그 현황 요약(순위 위 5팀·최근 결과·다음 경기, 전체 순위는 /standings)
// 가성비 순위(2026-12-05), 오늘 경기 큰 카드·리버풀 출전시간 차트(2026-12-07)는 홈에서 뺐다.
import { Suspense } from "react";
import Link from "next/link";
import { PlayerSearchForm } from "@/components/layout/PlayerSearchForm";
import { RecentResults, UpcomingMatches } from "@/components/home/MatchLists";
import { FeaturedPlayers } from "@/components/home/AnalysisHighlights";
import { HomePredictions } from "@/components/home/HomePredictions";
import { LeagueTop } from "@/components/home/LeagueTable";
import { SignupNudge } from "@/components/community/SignupNudge";
import { SectionCard } from "@/components/ui/primitives";
import { NAVER_EPL_SCHEDULE_URL } from "@/lib/view-models/links";

const Loading = ({ children }: { children: string }) => (
  <p className="m-0 text-ink-muted">{children}</p>
);

const DOORS = [
  { href: "/players", n: "1", label: "선수 한 명 깊게 보기" },
  { href: "/compare", n: "2", label: "두 선수 비교하기" },
  { href: "/predictions", n: "3", label: "이번 주 경기 승부예측" },
];

const moreLink =
  "inline-flex min-h-11 items-center font-bold text-accent hover:underline";

export default function Home() {
  return (
    <div className="board">
      <section
        aria-labelledby="home-title"
        className="card col-span-12 flex flex-col"
      >
        <h1
          id="home-title"
          className="mb-5 w-fit font-logo text-[clamp(48px,7vw,96px)] leading-[0.9] font-black tracking-[0.03em] uppercase"
        >
          Touchline
          <span
            aria-hidden="true"
            className="mt-2 block h-[3px] w-full bg-ink"
          />
        </h1>
        <p className="m-0 mb-6 max-w-[30ch] text-[clamp(18px,2.2vw,24px)] leading-relaxed">
          프리미어리그 선수를 <b className="text-accent">숫자와 근거</b>로 읽는
          곳. 추정치는 추정치라고 밝힙니다.
        </p>
        <PlayerSearchForm variant="hero" />
        <ul
          aria-label="바로 가기"
          className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0"
        >
          {DOORS.map((d) => (
            <li key={d.href}>
              <Link
                href={d.href}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-tile2 px-4 text-[15px] font-medium text-ink no-underline hover:bg-surface-hover"
              >
                <b className="font-num text-accent">{d.n}</b>
                {d.label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="m-0 mt-4 text-[13px] text-ink-muted">
          FPL 공개 데이터 기준 · 배팅 광고 없음 · 실시간 중계 없음, 경기 후 분석
        </p>
      </section>

      <SectionCard
        id="featured"
        title="이번 주 주목할 선수"
        className="col-span-12 board:col-span-8"
        aside="매주 갱신 · 최근 5경기 vs 시즌, 90분당"
      >
        <Suspense fallback={<Loading>분석을 불러오는 중…</Loading>}>
          <FeaturedPlayers />
        </Suspense>
      </SectionCard>

      <SectionCard
        id="predict"
        title="이번 주 승부예측"
        className="col-span-12 board:col-span-4"
        aside={
          <Link href="/predictions" className={moreLink}>
            전체 경기 →
          </Link>
        }
      >
        <Suspense fallback={<Loading>승부예측을 불러오는 중…</Loading>}>
          <HomePredictions />
        </Suspense>
      </SectionCard>

      <SectionCard
        id="league"
        title="리그 현황"
        className="col-span-12"
        aside="확정 경기 기준 · 터치라인 계산"
      >
        <div className="grid grid-cols-1 gap-6 min-[900px]:grid-cols-[1.2fr_1fr_1fr]">
          <section id="browse" aria-labelledby="top5-h">
            <h3
              id="top5-h"
              className="m-0 mb-1 text-[14px] font-bold text-ink-muted"
            >
              순위 TOP 5
            </h3>
            <Suspense fallback={<Loading>순위를 불러오는 중…</Loading>}>
              <LeagueTop />
            </Suspense>
            <Link href="/standings" className={`${moreLink} mt-1`}>
              전체 순위 20팀 →
            </Link>
          </section>
          <section id="results" aria-labelledby="res-h">
            <h3
              id="res-h"
              className="m-0 mb-1 text-[14px] font-bold text-ink-muted"
            >
              최근 경기 결과
            </h3>
            <Suspense fallback={<Loading>경기 결과를 불러오는 중…</Loading>}>
              <RecentResults limit={5} />
            </Suspense>
          </section>
          <section id="upcoming" aria-labelledby="up-h">
            <h3
              id="up-h"
              className="m-0 mb-1 text-[14px] font-bold text-ink-muted"
            >
              예정 경기
            </h3>
            <Suspense fallback={<Loading>예정 경기를 불러오는 중…</Loading>}>
              <UpcomingMatches limit={5} />
            </Suspense>
          </section>
        </div>
        <p className="m-0 text-[13px] text-ink-muted">
          실시간 중계·점수는{" "}
          <a
            href={NAVER_EPL_SCHEDULE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline"
          >
            네이버 스포츠에서 보기
          </a>
          . 우리는 경기 후 분석에 집중합니다.
        </p>
      </SectionCard>

      <Suspense fallback={null}>
        <SignupNudge next="/" />
      </Suspense>
    </div>
  );
}
