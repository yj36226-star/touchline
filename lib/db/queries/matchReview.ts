// 승부예측 "경기 후 점검"이 쓰는 경기별 선수 기록 (FPL). 선수 기록은 터치라인이 추적하는 선수(빅6)만 있어,
// 구단마다 기록이 충분한지(출전시간 합) 따져서 충분할 때만 기대 득점(xG) 합을 쓴다 (FPL 에는 슈팅 기록이 없다).
import "server-only";
import { prisma } from "@/lib/db/client";

export interface ScorerRow {
  slug: string | null;
  name: string;
  clubId: number;
  goals: number;
  assists: number;
  redCards: number;
}

export interface ClubMatchSummary {
  clubId: number;
  xg: number | null;
  shots: number | null;
  redCards: number;
  covered: boolean;
}

/** 이 구단 선수 기록이 "덮였다"고 보는 출전시간 합 (대략 선수 10명이 90분) */
const COVERED_MINUTES = 900;

export async function getMatchReviewData(
  matchId: number,
  clubIds: [number, number],
): Promise<{
  clubs: [ClubMatchSummary, ClubMatchSummary];
  scorers: ScorerRow[];
}> {
  const rows = await prisma.playerMatchStat.findMany({
    where: { matchId, source: "fpl", clubId: { in: clubIds } },
    select: {
      clubId: true,
      minutes: true,
      goals: true,
      assists: true,
      shots: true,
      xg: true,
      redCards: true,
      player: { select: { slug: true, nameKo: true, nameEn: true } },
    },
  });
  const summarize = (clubId: number): ClubMatchSummary => {
    const mine = rows.filter((r) => r.clubId === clubId);
    const minutes = mine.reduce((s, r) => s + r.minutes, 0);
    const covered = minutes >= COVERED_MINUTES;
    return {
      clubId,
      covered,
      xg: covered ? mine.reduce((s, r) => s + (r.xg ?? 0), 0) : null,
      shots: covered ? mine.reduce((s, r) => s + (r.shots ?? 0), 0) : null,
      redCards: mine.reduce((s, r) => s + r.redCards, 0),
    };
  };
  const scorers = rows
    .filter(
      (r) =>
        r.clubId !== null && (r.goals > 0 || r.assists > 0 || r.redCards > 0),
    )
    .map((r) => ({
      slug: r.player.slug,
      name: r.player.nameKo ?? r.player.nameEn,
      clubId: r.clubId as number,
      goals: r.goals,
      assists: r.assists,
      redCards: r.redCards,
    }))
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists);
  return { clubs: [summarize(clubIds[0]), summarize(clubIds[1])], scorers };
}
