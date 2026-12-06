// 홈 "오늘 경기"용 읽기 전용 조회. 실시간 API 를 부르지 않고 DB 의 Match 만 쓴다.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/db/client";

export interface MatchRow {
  id: number;
  date: Date;
  finished: boolean;
  homeScore: number | null;
  awayScore: number | null;
  gameweek: number | null;
  homeClub: { nameKo: string; shortName: string; color: string };
  awayClub: { nameKo: string; shortName: string; color: string };
}

/**
 * [from, to) 사이 경기. 호출하는 쪽이 한국 날짜 하루 범위를 넘긴다.
 * 범위가 인자라 캐시 키에 들어간다. 스코어는 DB 갱신 주기만큼 늦을 수 있다(지연 허용).
 */
export async function listMatchesBetween(
  fromIso: string,
  toIso: string,
): Promise<MatchRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("matches");
  const club = { select: { nameKo: true, shortName: true, color: true } };
  return prisma.match.findMany({
    where: { date: { gte: new Date(fromIso), lt: new Date(toIso) } },
    orderBy: { date: "asc" },
    select: {
      id: true,
      date: true,
      finished: true,
      homeScore: true,
      awayScore: true,
      gameweek: true,
      homeClub: club,
      awayClub: club,
    },
  });
}

const clubSel = {
  select: { nameKo: true, shortName: true, color: true },
} as const;
const matchSel = {
  id: true,
  date: true,
  finished: true,
  homeScore: true,
  awayScore: true,
  gameweek: true,
  homeClub: clubSel,
  awayClub: clubSel,
} as const;

/** `toIso` 이전에 끝난 경기 중 점수가 있는 최근 경기 (최신순). 홈 "최근 경기 결과"용 */
export async function listResultsBefore(
  toIso: string,
  limit: number,
): Promise<MatchRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("matches");
  return prisma.match.findMany({
    where: {
      date: { lt: new Date(toIso) },
      homeScore: { not: null },
      awayScore: { not: null },
    },
    orderBy: { date: "desc" },
    take: limit,
    select: matchSel,
  });
}

/** `fromIso` 이후 예정 경기 (빠른 순). 홈 "예정 경기"용 */
export async function listUpcomingFrom(
  fromIso: string,
  limit: number,
): Promise<MatchRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("matches");
  return prisma.match.findMany({
    where: { date: { gte: new Date(fromIso) } },
    orderBy: { date: "asc" },
    take: limit,
    select: matchSel,
  });
}
