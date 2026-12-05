// 테스트 픽스처 팩토리. 실제 API·DB 를 부르지 않는다 (CLAUDE.md 12장).
import type { MatchLine, Position, SeasonContext, SeasonStatLine } from "../types";

/** 13라운드 진행 → 최소 출전시간 410분 */
export const CTX: SeasonContext = { season: "2026/27", gameweeksPlayed: 13, asOf: "2026-12-05" };

export function statLine(o: Partial<SeasonStatLine> & { fplId: number }): SeasonStatLine {
  return {
    position: "MID",
    minutes: 900,
    starts: 10,
    goals: 0,
    assists: 0,
    xg: 0,
    xa: 0,
    xgi: (o.xg ?? 0) + (o.xa ?? 0),
    yellowCards: 0,
    redCards: 0,
    cleanSheets: 0,
    goalsConceded: 0,
    saves: 0,
    tackles: 0,
    recoveries: 0,
    clearancesBlocksInterceptions: 0,
    defensiveContribution: 0,
    ...o,
  };
}

/**
 * 같은 포지션 비교군 n명. i = 0..n-1 이 커질수록 모든 공격·수비 수치가 커진다
 * (90분 × 10경기 = 900분 기준이라 per90 = 합계 / 10).
 */
export function pool(position: Position, n: number, startId = 1000, minutes = 900): SeasonStatLine[] {
  return Array.from({ length: n }, (_, i) =>
    statLine({
      fplId: startId + i,
      position,
      minutes,
      goals: i,
      assists: i,
      xg: i,
      xa: i,
      xgi: 2 * i,
      tackles: i * 2,
      recoveries: i * 5,
      clearancesBlocksInterceptions: i * 3,
      defensiveContribution: i * 10,
      saves: 20 + i,
      cleanSheets: i % 5,
      goalsConceded: 20 - (i % 20),
    }),
  );
}

export function matchLine(o: Partial<MatchLine> & { matchId: number; date: string }): MatchLine {
  return {
    gameweek: o.matchId,
    opponent: "OPP",
    home: true,
    teamScore: 1,
    opponentScore: 0,
    minutes: 90,
    starts: 1,
    goals: 0,
    assists: 0,
    shots: null,
    xg: 0,
    xa: 0,
    yellowCards: 0,
    redCards: 0,
    cleanSheet: false,
    goalsConceded: 1,
    saves: 0,
    tackles: 0,
    recoveries: 0,
    clearancesBlocksInterceptions: 0,
    defensiveContribution: 0,
    ...o,
  };
}

/** n경기. date = 2026-08-(n) 순서 */
export function matches(n: number, f: (i: number) => Partial<MatchLine> = () => ({})): MatchLine[] {
  return Array.from({ length: n }, (_, i) =>
    matchLine({ matchId: i + 1, date: `2026-09-${String(i + 1).padStart(2, "0")}T15:00:00.000Z`, ...f(i) }),
  );
}
