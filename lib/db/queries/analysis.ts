// 분석에 필요한 리그 비교군·선수 묶음 조회 (frontend 담당, 읽기 전용).
// 리그 비교군(FplSeasonStat 같은 시즌 전체, 약 700행)은 'use cache' 로 빌드·캐시 때 한 번 읽어
// 모든 선수 페이지·홈·순위 페이지가 같이 쓴다. 데이터 갱신 뒤 revalidateTag("players") 로 함께 갱신된다.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/db/client";
import { toSeasonContext, toSeasonStatLine } from "@/lib/analysis";
import { analyzeRecord, type LeagueData } from "@/lib/view-models/build-analysis";
import { buildAnalysisRow, type PlayerAnalysisRow } from "@/lib/view-models/rankings";
import type { MatchStatRecord, PlayerDetailRecord, TransferRecord } from "@/lib/view-models/records";
import type { PastSeasonLine } from "@/lib/analysis";
import { latestSeason, listPlayers, matchStatSelect, pastSeasonSelect, seasonStatSelect } from "./players";

/** 리그 비교군 + 시즌 진행 상황. 시즌 기록이 하나도 없으면 null */
export async function getLeagueData(): Promise<LeagueData | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("players");

  const season = await latestSeason();
  if (!season) return null;
  const [rows, finished] = await Promise.all([
    prisma.fplSeasonStat.findMany({ where: { season }, select: seasonStatSelect }),
    prisma.match.findMany({ where: { finished: true }, select: { gameweek: true } }),
  ]);
  if (rows.length === 0) return null;
  // 분석 기준일 = FPL 스냅숏 시각 (현재 시각을 읽지 않아 페이지를 정적으로 만들 수 있다)
  const snapshotAt = rows.reduce((max, r) => (r.snapshotAt > max ? r.snapshotAt : max), rows[0].snapshotAt);
  return {
    season,
    league: rows.map(toSeasonStatLine),
    ctx: toSeasonContext(season, finished.map((m) => m.gameweek), snapshotAt),
  };
}

/**
 * 시드 선수 전원의 분석 요약 (홈 "이번 주 주목할 선수"·"가성비 상위 10명", /value 순위).
 * 선수마다 쿼리하지 않고 테이블별로 한 번에 읽어 묶는다.
 */
export async function listPlayerAnalysisRows(): Promise<PlayerAnalysisRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("players");

  const [players, league] = await Promise.all([listPlayers(), getLeagueData()]);
  if (players.length === 0) return [];
  const ids = players.map((p) => p.id);
  const fplIds = players.map((p) => p.fplId).filter((id): id is number => id !== null);

  const [seasonRows, statRows, transferRows, pastRows] = await Promise.all([
    league ? prisma.fplSeasonStat.findMany({ where: { season: league.season, fplId: { in: fplIds } }, select: seasonStatSelect }) : [],
    prisma.playerMatchStat.findMany({
      where: { playerId: { in: ids }, source: "fpl", match: { finished: true } },
      orderBy: { match: { date: "desc" } },
      select: { ...matchStatSelect, playerId: true },
    }),
    prisma.transfer.findMany({
      where: { playerId: { in: ids } },
      select: {
        playerId: true,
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
    prisma.playerSeasonHistory.findMany({
      where: { playerId: { in: ids }, source: "fpl" },
      orderBy: { season: "desc" },
      select: { ...pastSeasonSelect, playerId: true },
    }),
  ]);

  const seasonByFpl = new Map(seasonRows.map((r) => [r.fplId, r]));
  const statsByPlayer = new Map<number, MatchStatRecord[]>();
  for (const { playerId, ...s } of statRows) {
    const list = statsByPlayer.get(playerId) ?? [];
    list.push(s);
    statsByPlayer.set(playerId, list);
  }
  const transfersByPlayer = new Map<number, TransferRecord[]>();
  for (const { playerId, ...t } of transferRows) {
    const list = transfersByPlayer.get(playerId) ?? [];
    list.push(t);
    transfersByPlayer.set(playerId, list);
  }

  const pastByPlayer = new Map<number, PastSeasonLine[]>();
  for (const { playerId, ...p } of pastRows) {
    const list = pastByPlayer.get(playerId) ?? [];
    list.push(p);
    pastByPlayer.set(playerId, list);
  }

  return players.map((player) => {
    const matchStats = statsByPlayer.get(player.id) ?? [];
    const rec: PlayerDetailRecord = {
      player,
      stints: [],
      transfers: transfersByPlayer.get(player.id) ?? [],
      valuations: [],
      issues: [],
      matchStats,
      appearances: matchStats.filter((s) => s.minutes > 0).length,
      season: player.fplId !== null ? (seasonByFpl.get(player.fplId) ?? null) : null,
      pastSeasons: pastByPlayer.get(player.id) ?? [],
    };
    return buildAnalysisRow(rec, analyzeRecord(rec, league));
  });
}
