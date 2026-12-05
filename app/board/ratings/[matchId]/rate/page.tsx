// 내 평점 매기기 (/board/ratings/[matchId]/rate, 시안 b-write). 회원만, 평점이 열린 동안만.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getMatchRatingBoard } from "@/lib/community/ratings";
import { getCurrentMember } from "@/lib/community/session";
import { RatingForm } from "@/components/community/RatingForm";
import { BoardTabs, RatingRules } from "@/components/community/parts";
import { WindowLabel, scoreText } from "@/components/community/ratingParts";
import { formatDay, positiveInt } from "@/components/community/format";

export const metadata: Metadata = { title: "내 평점 매기기", robots: { index: false } };

async function RateArea({ params }: { params: PageProps<"/board/ratings/[matchId]/rate">["params"] }) {
  const matchId = positiveInt((await params).matchId);
  if (!matchId) notFound();
  const viewer = await getCurrentMember();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/board/ratings/${matchId}/rate`)}`);
  const now = new Date();
  const res = await getMatchRatingBoard(prisma, matchId, { viewerId: viewer.id, now });
  if (!res.ok) notFound();
  const b = res.data;
  const m = b.match;
  const backHref = `/board/ratings/${matchId}`;
  const title = `${m.home.nameKo} ${scoreText(m)} ${m.away.nameKo}`;

  let blocker: string | null = null;
  if (!viewer.canWrite) blocker = `지금은 글쓰기가 멈춘 상태라 평점을 매길 수 없습니다${viewer.suspendedUntil ? ` (${formatDay(viewer.suspendedUntil)}까지)` : ""}.`;
  else if (m.window.state === "before") blocker = "아직 평점이 열리지 않았습니다. 경기 종료 30분 뒤 열립니다.";
  else if (m.window.state === "closed") blocker = "평점이 마감되었습니다. 경기 종료 72시간 뒤 닫힙니다.";
  else if (b.statsPending) blocker = "기록 확정 전입니다. 경기 종료 2~4시간 뒤 선수 기록이 들어오면 매길 수 있습니다.";

  return (
    <>
      <section className="card col-span-12 board:col-span-8" aria-labelledby="rate-h">
        <BoardTabs active="ratings" />
        <p className="mt-4 mb-1.5 text-[13px] text-ink-muted">
          <Link href={backHref} className="text-ink-muted">
            {title}
          </Link>{" "}
          · 내 평점
        </p>
        <h1 id="rate-h" className="m-0 text-[28px] font-bold tracking-[-0.02em]">
          내 평점 매기기
        </h1>
        <p className="mt-1.5 mb-2 text-[14px] text-ink-muted">1은 아주 나쁨, 6은 보통, 10은 압도적. 매긴 선수만 저장됩니다. 마감 전까지 고칠 수 있어요.</p>
        <p className="m-0 mb-4">
          <WindowLabel window={m.window} now={now} participants={m.participants} />
        </p>
        {blocker ? (
          <p className="cm-warnbox" role="status">
            {blocker}
          </p>
        ) : (
          <RatingForm
            matchId={matchId}
            backHref={backHref}
            mine={b.myRatings}
            sides={b.sides.map((s) => ({
              clubName: s.club.nameKo,
              players: s.players.map((p) => ({ playerId: p.playerId, name: p.name, position: p.positionDetail ?? p.position, minutes: p.minutes })),
            }))}
          />
        )}
      </section>
      <aside className="card col-span-12 board:col-span-4 board:self-start" aria-labelledby="rate-rules">
        <h2 id="rate-rules" className="m-0 mb-3 text-[16px] font-bold">
          평점 규칙
        </h2>
        <RatingRules />
        <p className="cm-note mt-4">
          <b>왜 로그인해야 하나요?</b>
          <br />한 사람이 여러 번 매기면 평균이 무의미해집니다. 평점은 회원만, 보기는 누구나.
        </p>
      </aside>
    </>
  );
}

export default function RatePage(props: PageProps<"/board/ratings/[matchId]/rate">) {
  return (
    <div className="board">
      <Suspense fallback={<div className="card col-span-12 h-96 animate-pulse" aria-busy="true" />}>
        <RateArea params={props.params} />
      </Suspense>
    </div>
  );
}
