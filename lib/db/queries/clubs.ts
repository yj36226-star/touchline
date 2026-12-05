// 구단 페이지·구단 목록·홈 구단 카드용 읽기 전용 조회 (frontend 담당).
// 리그 단위 자료(구단 20개, 경기 380개, 선수 시즌 합계 약 700행)는 'use cache' 로 한 번 읽어 모든 구단 페이지가 같이 쓴다.
// 외부 API 를 부르지 않는다. 순위는 lib/league/standings.ts 가 이 경기 결과로 계산한다.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/db/client";
import { BIG6_CLUBS, big6BySlug } from "@/lib/view-models/club-slugs";
import type { ClubPageRecord, LeagueClubData } from "@/lib/view-models/club";
import { latestSeason } from "./players";
import { PHOTO_TAKEDOWN_FIELDS, withVisiblePhoto } from "@/lib/db/takedowns";

/** PL 구단 20개 + 이번 시즌 경기 전부 + 선수 시즌 합계 (리그 전체) */
export async function getLeagueClubData(): Promise<LeagueClubData> {
  "use cache";
  cacheLife("hours");
  cacheTag("players", "matches");

  const season = await latestSeason();
  const [clubs, matches, stats] = await Promise.all([
    prisma.club.findMany({
      where: { fplTeamId: { not: null } },
      select: { id: true, nameKo: true, nameEn: true, shortName: true, color: true, fplTeamId: true },
      orderBy: { nameEn: "asc" },
    }),
    prisma.match.findMany({
      select: { id: true, date: true, gameweek: true, homeClubId: true, awayClubId: true, homeScore: true, awayScore: true, finished: true },
      orderBy: { date: "asc" },
    }),
    season
      ? prisma.fplSeasonStat.findMany({
          where: { season },
          select: {
            fplId: true,
            fplTeamId: true,
            position: true,
            minutes: true,
            starts: true,
            goals: true,
            assists: true,
            xg: true,
            xa: true,
            xgi: true,
            saves: true,
            cleanSheets: true,
            goalsConceded: true,
            defensiveContribution: true,
            birthDate: true,
            snapshotAt: true,
          },
        })
      : Promise.resolve([]),
  ]);
  // 기준 시각 = FPL 스냅숏 (현재 시각을 읽지 않아 페이지를 정적으로 만들 수 있다)
  const snapshotAt = stats.length ? stats.reduce((max, r) => (r.snapshotAt > max ? r.snapshotAt : max), stats[0].snapshotAt) : null;
  const gameweeksPlayed = new Set(matches.filter((m) => m.finished && m.gameweek !== null).map((m) => m.gameweek)).size;
  return {
    season,
    snapshotAt,
    gameweeksPlayed,
    clubs,
    matches,
    // snapshotAt 은 위에서 한 번만 쓰고 행마다 넘기지 않는다
    stats: stats.map((r) => ({
      fplId: r.fplId,
      fplTeamId: r.fplTeamId,
      position: r.position,
      minutes: r.minutes,
      starts: r.starts,
      goals: r.goals,
      assists: r.assists,
      xg: r.xg,
      xa: r.xa,
      xgi: r.xgi,
      saves: r.saves,
      cleanSheets: r.cleanSheets,
      goalsConceded: r.goalsConceded,
      defensiveContribution: r.defensiveContribution,
      birthDate: r.birthDate,
    })),
  };
}

/** 빅6 구단 위키데이터 감독 이름 (구단 목록·홈 카드). 공식 발표 감독 교체가 있으면 그 제목 */
export async function listBig6Managers(): Promise<{ wikidataQid: string; managerName: string | null }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("clubs");
  const qids = BIG6_CLUBS.map((c) => c.wikidataQid);
  const clubs = await prisma.club.findMany({
    where: { wikidataQid: { in: qids } },
    select: {
      wikidataQid: true,
      profile: { select: { headCoachNameKo: true, headCoachNameEn: true } },
      events: { where: { kind: "manager_change" }, orderBy: { date: "desc" }, take: 1, select: { title: true } },
    },
  });
  return clubs.map((c) => ({
    wikidataQid: c.wikidataQid as string,
    managerName: c.events[0]?.title ?? c.profile?.headCoachNameKo ?? c.profile?.headCoachNameEn ?? null,
  }));
}

export async function getClubPageRecord(slug: string): Promise<ClubPageRecord | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("players", "matches", "clubs", `club:${slug}`);

  const big6 = big6BySlug(slug);
  if (!big6) return null;
  const club = await prisma.club.findUnique({
    where: { wikidataQid: big6.wikidataQid },
    select: { id: true, nameKo: true, nameEn: true, shortName: true, color: true, fplTeamId: true, wikidataQid: true },
  });
  if (!club) return null;

  const [profile, managerEvent, playerRows, league] = await Promise.all([
    prisma.clubProfile.findUnique({
      where: { clubId: club.id },
      select: {
        wikidataQid: true,
        foundedDate: true,
        foundedPrecision: true,
        stadiumNameKo: true,
        stadiumNameEn: true,
        stadiumCapacity: true,
        headCoachQid: true,
        headCoachNameKo: true,
        headCoachNameEn: true,
        headCoachSince: true,
        headCoachSincePrecision: true,
        checkedAt: true,
      },
    }),
    prisma.careerEvent.findFirst({
      where: { clubId: club.id, kind: "manager_change" },
      orderBy: { date: "desc" },
      select: { date: true, title: true, summary: true, sourceUrl: true, sourceName: true },
    }),
    prisma.player.findMany({
      where: { currentClubId: club.id },
      select: {
        id: true,
        slug: true,
        nameKo: true,
        nameEn: true,
        birthDate: true,
        nationality: true,
        nationalTeam: true,
        position: true,
        positionDetail: true,
        fplId: true,
        fplStatus: true,
        photo: { select: { imageUrl: true, ...PHOTO_TAKEDOWN_FIELDS } },
      },
    }),
    getLeagueClubData(),
  ]);

  // 내린 사진은 null (이니셜 아바타)
  const players = playerRows.map(withVisiblePhoto);
  const ids = players.map((p) => p.id);
  const [otherClubRows, issues] = await Promise.all([
    // 이번 시즌 다른 구단 소속으로 뛴 경기 (FPL 시즌 합계에 이전 구단 기록이 들어 있는 선수)
    prisma.playerMatchStat.findMany({
      where: { playerId: { in: ids }, source: "fpl", minutes: { gt: 0 }, clubId: { not: null }, NOT: { clubId: club.id } },
      distinct: ["playerId"],
      select: { playerId: true },
    }),
    prisma.issue.findMany({
      where: { playerId: { in: ids } },
      orderBy: { date: "desc" },
      take: 5,
      select: {
        date: true,
        title: true,
        summary: true,
        status: true,
        sourceUrl: true,
        sourceName: true,
        player: { select: { slug: true, nameKo: true, nameEn: true } },
      },
    }),
  ]);

  return {
    big6,
    club,
    profile,
    managerEvent,
    players,
    playedForOtherClub: otherClubRows.map((r) => r.playerId),
    issues,
    league,
  };
}

/**
 * 운영자가 DB 에서 "먼저 내린" 엠블럼의 구단 약칭 (Phase 9 보충). 화면은 crestPath(약칭, 이 목록) 으로 색상 칩을 쓴다.
 * 내리기·되돌리기 서버 액션은 revalidateTag("clubs") 를 부른다.
 */
export async function listTakenDownCrestShortNames(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("clubs", "crests");
  const rows = await prisma.club.findMany({ where: { crestTakenDownAt: { not: null } }, select: { shortName: true } });
  return rows.map((r) => r.shortName);
}
