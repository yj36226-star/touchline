// 경기 후 평점 목록 (/board/ratings?gw=, 시안 B). 라운드별 빅6 경기, 열림·경기 전·마감.
// 실시간은 다루지 않는다: 경기 중에는 닫혀 있고, 종료 30분 뒤 열려 72시간 뒤 닫힌다(서버 ratingWindow).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { listRatingMatches } from "@/lib/community/ratings";
import { FAN_RATING_NOTE } from "@/lib/community/labels";
import { BoardHead, RatingRules } from "@/components/community/parts";
import { MatchLine } from "@/components/community/ratingParts";
import { positiveInt } from "@/components/community/format";
import { requestMember } from "@/components/community/data";

export const metadata: Metadata = {
  title: "게시판 · 경기 후 평점",
  description: "경기가 끝나면 열리는 팬 평점·한 줄 평. 팬 평점 옆에 터치라인 기록을 나란히 둡니다.",
};

async function MatchList({ searchParams }: { searchParams: PageProps<"/board/ratings">["searchParams"] }) {
  const sp = await searchParams;
  await requestMember(); // 요청 때 그린다 (열림·닫힘은 지금 시각 기준, connection 포함)
  const now = new Date();
  const gwParam = positiveInt(sp.gw);
  const { gameweek, matches } = await listRatingMatches(prisma, { gameweek: gwParam ?? undefined, now });
  const live = matches.filter((m) => m.window.state !== "closed");
  const closed = matches.filter((m) => m.window.state === "closed");
  return (
    <section className="card col-span-12 board:col-span-8" aria-labelledby="rt-matches">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="rt-matches" className="m-0 text-[16px] font-bold">
          {gameweek ? `${gameweek}라운드 빅6 경기` : "빅6 경기"}
        </h2>
        {gameweek ? (
          <nav className="cm-seg" aria-label="라운드">
            {gameweek > 1 ? <Link href={`/board/ratings?gw=${gameweek - 1}`}>{gameweek - 1}라운드</Link> : null}
            <Link href={`/board/ratings?gw=${gameweek}`} aria-current="true">
              {gameweek}라운드
            </Link>
            {gameweek < 38 ? <Link href={`/board/ratings?gw=${gameweek + 1}`}>{gameweek + 1}라운드</Link> : null}
          </nav>
        ) : null}
      </div>
      {matches.length === 0 ? <p className="cm-note">이 라운드에는 빅6 경기가 없습니다.</p> : null}
      {live.length ? (
        <ul className="m-0 grid list-none gap-2 p-0" data-testid="rating-matches">
          {live.map((m) => (
            <MatchLine key={m.matchId} m={m} now={now} />
          ))}
        </ul>
      ) : null}
      {closed.length ? (
        <>
          <h2 className="m-0 mt-7 mb-3 text-[16px] font-bold">
            닫힌 경기 <span className="text-[13px] font-normal text-ink-muted">기록으로 남음</span>
          </h2>
          <ul className="m-0 grid list-none gap-2 p-0">
            {closed.map((m) => (
              <MatchLine key={m.matchId} m={m} now={now} />
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

export default function RatingsPage(props: PageProps<"/board/ratings">) {
  return (
    <div className="board">
      <BoardHead active="ratings" title="경기 후 평점" desc="경기가 끝나면 열리는 팬 평점·한 줄 평 게시판. 팬 평점 옆에 터치라인 기록을 나란히 둡니다." />
      <Suspense fallback={<div className="card col-span-12 h-60 animate-pulse board:col-span-8" aria-busy="true" />}>
        <MatchList searchParams={props.searchParams} />
      </Suspense>
      <aside className="card col-span-12 board:col-span-4 board:self-start" aria-labelledby="rt-rules">
        <h2 id="rt-rules" className="m-0 mb-3 text-[16px] font-bold">
          평점 규칙
        </h2>
        <RatingRules />
        <p className="cm-note mt-4">
          <b>팬 평점은 분석이 아닙니다.</b>
          <br />
          {FAN_RATING_NOTE}. 터치라인 기록·해석과 다른 칸에 두고, 선수 페이지 분석 수치에는 섞지 않습니다.
        </p>
        <p className="cm-note mt-2">실시간 중계·라이브 점수는 다루지 않습니다. 경기 중에는 네이버 스포츠 중계를 이용해 주세요.</p>
      </aside>
    </div>
  );
}
