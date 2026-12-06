// 화면용 읽기 전용 조회 (frontend 담당). 쓰기는 하지 않는다.
// 결과는 'use cache' 로 캐시한다. 데이터는 하루 1회 + 경기 후 갱신되므로 hours 프로필.
// 갱신 스크립트가 끝난 뒤 revalidateTag("players") 를 부르면 즉시 갱신된다.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/db/client";
import type { PlayerDetailRecord, PlayerRecord } from "@/lib/view-models/records";
import { PHOTO_TAKEDOWN_FIELDS, withVisiblePhoto } from "@/lib/db/takedowns";

const playerInclude = {
  currentClub: { select: { id: true, nameKo: true, nameEn: true, shortName: true, color: true } },
  // 내린 사진(takenDownAt)은 withVisiblePhoto 가 null 로 바꾼다 → 이니셜 아바타
  photo: { select: { imageUrl: true, author: true, license: true, licenseUrl: true, sourcePageUrl: true, ...PHOTO_TAKEDOWN_FIELDS } },
} as const;

/** 시드된 선수 전체 (구단 → 포지션 → 이름 순) */
export async function listPlayers(): Promise<PlayerRecord[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("players");
  const rows = await prisma.player.findMany({
    include: playerInclude,
    orderBy: [{ currentClubId: "asc" }, { position: "asc" }, { nameEn: "asc" }],
  });
  return rows.map(withVisiblePhoto);
}

export async function listPlayerSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("players");
  const rows = await prisma.player.findMany({ select: { slug: true }, orderBy: { slug: "asc" } });
  return rows.map((r) => r.slug);
}

/** FplSeasonStat 에서 분석에 쓰는 필드 (lib/analysis FplSeasonStatRow 모양) */
export const seasonStatSelect = {
  season: true,
  fplId: true,
  position: true,
  minutes: true,
  starts: true,
  goals: true,
  assists: true,
  xg: true,
  xa: true,
  xgi: true,
  yellowCards: true,
  redCards: true,
  cleanSheets: true,
  goalsConceded: true,
  saves: true,
  tackles: true,
  recoveries: true,
  clearancesBlocksInterceptions: true,
  defensiveContribution: true,
  snapshotAt: true,
} as const;

/** 선수 경기 기록 (분석 어댑터 toMatchLine 이 받는 모양 + 화면 표시용 구단 이름) */
export const matchStatSelect = {
  matchId: true,
  minutes: true,
  goals: true,
  assists: true,
  shots: true,
  xg: true,
  xa: true,
  yellowCards: true,
  redCards: true,
  extra: true,
  wasHome: true,
  clubId: true,
  opponentClub: { select: { id: true, nameKo: true, shortName: true } },
  match: {
    select: {
      date: true,
      gameweek: true,
      finished: true,
      homeScore: true,
      awayScore: true,
      homeClubId: true,
      awayClubId: true,
      homeClub: { select: { nameKo: true, shortName: true } },
      awayClub: { select: { nameKo: true, shortName: true } },
    },
  },
} as const;

/**
 * PlayerSeasonHistory 에서 분석 입력(PastSeasonLine)에 쓰는 필드 (docs/valuation-dev.md 4장).
 * FPL 이 그 시즌에 집계하지 않은 지표는 null 이다. 0 으로 바꾸지 않는다.
 */
export const pastSeasonSelect = {
  season: true,
  minutes: true,
  starts: true,
  goals: true,
  assists: true,
  xg: true,
  xa: true,
  xgi: true,
  yellowCards: true,
  redCards: true,
  cleanSheets: true,
  goalsConceded: true,
  saves: true,
  tackles: true,
  recoveries: true,
  clearancesBlocksInterceptions: true,
  defensiveContribution: true,
} as const;

/** 가장 최근 시즌 이름 (FplSeasonStat 기준) */
export async function latestSeason(): Promise<string | null> {
  const row = await prisma.fplSeasonStat.findFirst({ select: { season: true }, orderBy: { season: "desc" } });
  return row?.season ?? null;
}

export async function getPlayerDetailRecord(slug: string): Promise<PlayerDetailRecord | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("players", `player:${slug}`);

  const found = await prisma.player.findUnique({ where: { slug }, include: playerInclude });
  if (!found) return null;
  const player = withVisiblePhoto(found);

  const season = await latestSeason();
  const [stints, transfers, valuations, issues, matchStats, appearances, seasonStat, pastSeasons] = await Promise.all([
    prisma.careerStint.findMany({
      where: { playerId: player.id },
      select: {
        startDate: true,
        startPrecision: true,
        endDate: true,
        endPrecision: true,
        type: true,
        club: { select: { nameKo: true, nameEn: true } },
      },
    }),
    prisma.transfer.findMany({
      where: { playerId: player.id },
      select: {
        date: true,
        fee: true,
        currency: true,
        type: true,
        sourceUrl: true,
        sourceName: true,
        fromClub: { select: { nameKo: true } },
        toClub: { select: { nameKo: true } },
      },
    }),
    prisma.valuation.findMany({ where: { playerId: player.id } }),
    prisma.issue.findMany({ where: { playerId: player.id } }),
    // 이번 시즌 끝난 경기 전부 (최근 5경기 표 + 최근 경기력과 시즌 비교 분석). 한 시즌 최대 38경기라 작다.
    prisma.playerMatchStat.findMany({
      where: { playerId: player.id, source: "fpl", match: { finished: true } },
      orderBy: { match: { date: "desc" } },
      select: matchStatSelect,
    }),
    prisma.playerMatchStat.count({ where: { playerId: player.id, source: "fpl", minutes: { gt: 0 } } }),
    season && player.fplId !== null
      ? prisma.fplSeasonStat.findUnique({
          where: { season_fplId: { season, fplId: player.fplId } },
          select: seasonStatSelect,
        })
      : Promise.resolve(null),
    prisma.playerSeasonHistory.findMany({
      where: { playerId: player.id, source: "fpl" },
      orderBy: { season: "desc" },
      select: pastSeasonSelect,
    }),
  ]);

  return { player, stints, transfers, valuations, issues, matchStats, appearances, season: seasonStat, pastSeasons };
}

/** 이슈 모음용: 전체 이슈 최신순 (선수의 현재 소속 구단 포함: 구단 거르기·칩) */
export async function listAllIssues() {
  "use cache";
  cacheLife("hours");
  cacheTag("issues");
  return prisma.issue.findMany({
    orderBy: { date: "desc" },
    select: {
      date: true,
      title: true,
      summary: true,
      status: true,
      outcome: true,
      sourceUrl: true,
      sourceName: true,
      player: {
        select: {
          slug: true,
          nameKo: true,
          nameEn: true,
          currentClub: { select: { id: true, nameKo: true, nameEn: true, shortName: true, color: true } },
        },
      },
    },
  });
}
