// DB(Prisma) 행 → 분석 입력 변환. Prisma 클라이언트를 import 하지 않고 필요한 모양만 구조적으로 받는다.
// (lib/db 쿼리 결과를 그대로 넘기면 된다. 스키마: prisma/schema.prisma)
import type { MatchLine, Position, SeasonContext, SeasonStatLine, TransferRecord } from "./types";
import type { ValuationEstimate } from "./valuation";

type DateLike = Date | string;

function isoDay(d: DateLike): string {
  return (typeof d === "string" ? d : d.toISOString()).slice(0, 10);
}

function isoFull(d: DateLike): string {
  return typeof d === "string" ? d : d.toISOString();
}

/** FplSeasonStat 행 모양 (필요한 필드만) */
export interface FplSeasonStatRow {
  fplId: number;
  position: Position;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  xgi: number;
  yellowCards: number;
  redCards: number;
  cleanSheets: number;
  goalsConceded: number;
  saves: number;
  tackles: number | null;
  recoveries: number | null;
  clearancesBlocksInterceptions: number | null;
  defensiveContribution: number | null;
}

export function toSeasonStatLine(row: FplSeasonStatRow): SeasonStatLine {
  return {
    fplId: row.fplId,
    position: row.position,
    minutes: row.minutes,
    starts: row.starts,
    goals: row.goals,
    assists: row.assists,
    xg: row.xg,
    xa: row.xa,
    xgi: row.xgi,
    yellowCards: row.yellowCards,
    redCards: row.redCards,
    cleanSheets: row.cleanSheets,
    goalsConceded: row.goalsConceded,
    saves: row.saves,
    tackles: row.tackles,
    recoveries: row.recoveries,
    clearancesBlocksInterceptions: row.clearancesBlocksInterceptions,
    defensiveContribution: row.defensiveContribution,
  };
}

/** PlayerMatchStat.extra JSON (FPL 소스) */
interface MatchExtra {
  starts?: number;
  saves?: number;
  cleanSheets?: number;
  goalsConceded?: number;
  tackles?: number;
  recoveries?: number;
  clearancesBlocksInterceptions?: number;
  defensiveContribution?: number;
}

export function parseMatchExtra(extra: string | null): MatchExtra {
  if (!extra) return {};
  try {
    const parsed: unknown = JSON.parse(extra);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as MatchExtra) : {};
  } catch {
    return {};
  }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** PlayerMatchStat + match(+구단 약칭) 행 모양 */
export interface PlayerMatchStatRow {
  matchId: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number | null;
  xg: number | null;
  xa: number | null;
  yellowCards: number;
  redCards: number;
  extra: string | null;
  match: {
    date: DateLike;
    gameweek: number | null;
    homeClubId: number;
    awayClubId: number;
    homeScore: number | null;
    awayScore: number | null;
    homeClub?: { shortName: string } | null;
    awayClub?: { shortName: string } | null;
  };
}

/**
 * @param playerClubId 경기 당시 소속 구단 id (보통 Player.currentClubId). 홈/원정·상대 판정에 쓴다.
 *   어느 쪽과도 맞지 않으면 home·opponent·스코어를 null 로 둔다.
 */
export function toMatchLine(row: PlayerMatchStatRow, playerClubId: number | null): MatchLine {
  const ex = parseMatchExtra(row.extra);
  const m = row.match;
  const home = playerClubId === m.homeClubId ? true : playerClubId === m.awayClubId ? false : null;
  const cs = num(ex.cleanSheets);
  return {
    matchId: row.matchId,
    date: isoFull(m.date),
    gameweek: m.gameweek,
    opponent: home === null ? null : ((home ? m.awayClub?.shortName : m.homeClub?.shortName) ?? null),
    home,
    teamScore: home === null ? null : home ? m.homeScore : m.awayScore,
    opponentScore: home === null ? null : home ? m.awayScore : m.homeScore,
    minutes: row.minutes,
    starts: num(ex.starts),
    goals: row.goals,
    assists: row.assists,
    shots: row.shots,
    xg: row.xg,
    xa: row.xa,
    yellowCards: row.yellowCards,
    redCards: row.redCards,
    cleanSheet: cs === null ? null : cs > 0,
    goalsConceded: num(ex.goalsConceded),
    saves: num(ex.saves),
    tackles: num(ex.tackles),
    recoveries: num(ex.recoveries),
    clearancesBlocksInterceptions: num(ex.clearancesBlocksInterceptions),
    defensiveContribution: num(ex.defensiveContribution),
  };
}

/** Transfer 행 모양 */
export interface TransferRow {
  date: DateLike;
  fee: number | null;
  currency: string | null;
  type: "PERMANENT" | "LOAN" | "FREE";
  sourceUrl: string;
  sourceName: string;
}

export function toTransferRecord(row: TransferRow): TransferRecord {
  return {
    date: isoDay(row.date),
    fee: row.fee,
    currency: row.currency,
    type: row.type,
    sourceUrl: row.sourceUrl,
    sourceName: row.sourceName,
  };
}

/**
 * 시즌 진행 상황. gameweeksPlayed = 끝난(finished) 경기의 최대 라운드.
 * @param finishedGameweeks 끝난 Match 의 gameweek 목록 (null 포함 가능)
 */
export function toSeasonContext(season: string, finishedGameweeks: (number | null)[], asOf: DateLike): SeasonContext {
  const gws = finishedGameweeks.filter((g): g is number => g !== null);
  return { season, gameweeksPlayed: gws.length ? Math.max(...gws) : 0, asOf: isoDay(asOf) };
}

/** 추정가치 결과 → lib/db createValuation 입력 (type "estimate"). 저장은 data 담당 스크립트가 한다 */
export function estimateToValuationInput(playerId: number, est: ValuationEstimate) {
  return {
    playerId,
    type: "estimate" as const,
    asOf: est.asOf,
    currency: est.currency,
    amount: est.mid,
    amountLow: est.low,
    amountHigh: est.high,
    calcVersion: est.calcVersion,
  };
}
