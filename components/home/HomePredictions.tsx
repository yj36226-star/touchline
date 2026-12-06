// 홈 "이번 주 승부예측": 가장 가까운 예정 경기 2개의 터치라인 확률과 내 예상 버튼 (2026-12-07 홈 단순화 시안).
// 팬 비율은 내가 고른 뒤(또는 킥오프 뒤)에만 열리는 규칙을 /predictions 와 같이 따른다.
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/db/client";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { isDone, predictMatch } from "@/lib/league/prediction";
import { getVoteViews } from "@/lib/league/votes";
import { requestMember } from "@/components/community/data";
import { ClubMark, NoData } from "@/components/ui/primitives";
import { ProbBar } from "@/components/predictions/parts";
import { VoteBox } from "@/components/predictions/VoteBox";
import { formatDateTime } from "@/components/community/format";

export async function HomePredictions({ count = 2 }: { count?: number }) {
  await connection();
  const now = new Date();
  const [league, viewer] = await Promise.all([
    getLeagueClubData(),
    requestMember(),
  ]);
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const next = league.matches
    .filter((m) => !isDone(m, now) && m.date.getTime() > now.getTime())
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, count);
  if (next.length === 0)
    return (
      <p className="m-0">
        <NoData className="font-bold">예정된 경기가 없습니다.</NoData>
      </p>
    );
  const views = await getVoteViews(
    prisma,
    next.map((m) => m.id),
    viewer?.id ?? null,
    now,
  );
  return (
    <div className="flex flex-col gap-3">
      {next.map((m) => {
        const home = clubs.get(m.homeClubId);
        const away = clubs.get(m.awayClubId);
        if (!home || !away) return null;
        const pred = predictMatch(
          m.homeClubId,
          m.awayClubId,
          league.matches,
          m.date,
          now,
        );
        const v = views.get(m.id);
        return (
          <article key={m.id} className="grid gap-3 rounded-xl bg-tile2 p-3.5">
            <p className="m-0 text-[13px] text-ink-muted">
              <time dateTime={m.date.toISOString()}>
                {formatDateTime(m.date)}
              </time>
              {m.gameweek ? ` · ${m.gameweek}라운드` : ""}
            </p>
            <Link
              href={`/predictions/${m.id}`}
              className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2 font-bold text-ink no-underline hover:text-accent"
            >
              <span className="flex items-center justify-end gap-2 text-right">
                {home.nameKo}
                <ClubMark club={home} size={28} />
              </span>
              <span className="text-[13px] font-normal text-ink-muted">vs</span>
              <span className="flex items-center gap-2">
                <ClubMark club={away} size={28} />
                {away.nameKo}
              </span>
            </Link>
            {pred ? (
              <div className="grid grid-cols-[56px_1fr] items-center gap-2">
                <span className="text-[13px] text-ink-muted">터치라인</span>
                <ProbBar
                  p={pred}
                  home={home.nameKo}
                  away={away.nameKo}
                  size="sm"
                />
              </div>
            ) : null}
            <VoteBox
              matchId={m.id}
              homeName={home.nameKo}
              awayName={away.nameKo}
              myPick={v?.myPick ?? null}
              open={v?.open ?? true}
              loggedIn={Boolean(viewer)}
              canWrite={Boolean(viewer?.canWrite)}
              next="/"
            />
          </article>
        );
      })}
    </div>
  );
}
