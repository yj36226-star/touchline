// 테스트 전용 가짜 데이터. 실제 라우트 화면에서 import 하지 않는다 (CLAUDE.md 3장).
// 선수·구단·수치는 모두 가상이며 실제 기록이 아니다.
import { ready } from "../common";
import type { PlayerDetailView } from "../player";
import type { PlayerDetailRecord } from "../records";

export const FAKE_CLUB = { id: 901, nameKo: "테스트 FC", nameEn: "Test FC", shortName: "TST", color: "#123456" };
export const FAKE_RIVAL = { id: 902, nameKo: "가상 유나이티드", nameEn: "Fake United", shortName: "FKU", color: "#654321" };

export function fakeRecord(overrides: Partial<PlayerDetailRecord> = {}): PlayerDetailRecord {
  return {
    player: {
      id: 1,
      slug: "test-player",
      nameKo: "테스트 선수",
      nameEn: "Test Player",
      birthDate: new Date("2000-06-15T00:00:00Z"),
      nationality: "가상국",
      nationalTeam: null,
      fplId: 9001,
      position: "MID",
      positionDetail: "윙어",
      foot: "LEFT",
      currentClubId: FAKE_CLUB.id,
      currentClub: FAKE_CLUB,
      photo: null,
    },
    stints: [],
    transfers: [],
    valuations: [],
    issues: [],
    matchStats: [],
    appearances: 0,
    season: null,
    ...overrides,
  };
}

let fakeMatchId = 0;

export function fakeMatchStat(opts: {
  date: string;
  home: boolean;
  ours: number | null;
  theirs: number | null;
  minutes?: number;
  goals?: number;
  assists?: number;
  xg?: number;
  xa?: number;
  gameweek?: number;
  matchId?: number;
}): PlayerDetailRecord["matchStats"][number] {
  const finished = opts.ours !== null && opts.theirs !== null;
  return {
    matchId: opts.matchId ?? ++fakeMatchId,
    minutes: opts.minutes ?? 90,
    goals: opts.goals ?? 0,
    assists: opts.assists ?? 0,
    shots: null,
    xg: opts.xg ?? 0.25,
    xa: opts.xa ?? 0.1,
    yellowCards: 0,
    redCards: 0,
    extra: null,
    match: {
      date: new Date(opts.date),
      gameweek: opts.gameweek ?? null,
      finished,
      homeScore: opts.home ? opts.ours : opts.theirs,
      awayScore: opts.home ? opts.theirs : opts.ours,
      homeClubId: opts.home ? FAKE_CLUB.id : FAKE_RIVAL.id,
      awayClubId: opts.home ? FAKE_RIVAL.id : FAKE_CLUB.id,
      homeClub: opts.home ? { nameKo: FAKE_CLUB.nameKo, shortName: FAKE_CLUB.shortName } : { nameKo: FAKE_RIVAL.nameKo, shortName: FAKE_RIVAL.shortName },
      awayClub: opts.home ? { nameKo: FAKE_RIVAL.nameKo, shortName: FAKE_RIVAL.shortName } : { nameKo: FAKE_CLUB.nameKo, shortName: FAKE_CLUB.shortName },
    },
  };
}

/** 분석 결과까지 모두 채운 화면 모양 (컴포넌트 테스트용, 가상 수치) */
export function fakeAnalyzedInsight(text: string) {
  return {
    text,
    confidence: "medium" as const,
    evidence: [{ metric: "xg", label: "기대득점(xG)", value: "9.9", context: "가상 비교군" }],
  };
}

export function withFakeAnalysis(view: PlayerDetailView): PlayerDetailView {
  return {
    ...view,
    scouting: ready({
      strengths: [fakeAnalyzedInsight("가상 강점 1"), fakeAnalyzedInsight("가상 강점 2"), fakeAnalyzedInsight("가상 강점 3")],
      weaknesses: [fakeAnalyzedInsight("가상 약점 1"), fakeAnalyzedInsight("가상 약점 2")],
      overall: fakeAnalyzedInsight("가상 총평"),
      notes: ["가상 안내"],
      basis: ["비교군: 가상 비교군"],
    }),
    radar: ready({
      title: "미드필더 맞춤 지표",
      playerLabel: "테스트 선수",
      cohortLabel: "가상 비교군 평균",
      axes: [
        { key: "a", label: "축A", player: 80, cohort: 50 },
        { key: "b", label: "축B", player: 40, cohort: 50 },
        { key: "c", label: "축C", player: 60, cohort: 50 },
        { key: "d", label: "축D", player: 70, cohort: 50 },
        { key: "e", label: "축E", player: 20, cohort: 50 },
      ],
      summary: fakeAnalyzedInsight("가상 레이더 요약"),
      strengthLabels: ["축A"],
      weaknessLabels: ["축E"],
    }),
  };
}

/** 가상 시즌 합계 (FplSeasonStat 모양). 실제 기록 아님 */
export function fakeSeason(overrides: Partial<NonNullable<PlayerDetailRecord["season"]>> = {}): NonNullable<PlayerDetailRecord["season"]> {
  return {
    season: "2099/00",
    fplId: 9001,
    position: "MID",
    minutes: 1000,
    starts: 11,
    goals: 3,
    assists: 4,
    xg: 2.345,
    xa: 1.5,
    xgi: 3.845,
    yellowCards: 1,
    redCards: 0,
    cleanSheets: 2,
    goalsConceded: 10,
    saves: 0,
    tackles: 15,
    recoveries: 60,
    clearancesBlocksInterceptions: 20,
    defensiveContribution: 95,
    snapshotAt: new Date("2026-12-05T05:00:00Z"),
    ...overrides,
  };
}

/**
 * 가상 리그 비교군: 포지션마다 출전시간·기록을 고르게 퍼뜨린 가짜 선수 n명 (fplId 1000번대).
 * 백분위 계산이 돌아가는지만 보는 용도. 실제 리그 분포가 아니다.
 */
export function fakeLeague(perPosition = 30): import("../build-analysis").LeagueData {
  const positions = ["GK", "DEF", "MID", "FWD"] as const;
  const league = positions.flatMap((position, pi) =>
    Array.from({ length: perPosition }, (_, i) => {
      const k = (i + 1) / perPosition; // 0~1
      const minutes = 400 + Math.round(k * 800);
      return {
        fplId: 1000 + pi * 100 + i,
        position,
        minutes,
        starts: Math.round(minutes / 90),
        goals: Math.round(k * 6),
        assists: Math.round(k * 5),
        xg: k * 5,
        xa: k * 4,
        xgi: k * 9,
        yellowCards: 1,
        redCards: 0,
        cleanSheets: Math.round(k * 5),
        goalsConceded: Math.round(20 - k * 10),
        saves: position === "GK" ? Math.round(10 + k * 30) : 0,
        tackles: Math.round(k * 25),
        recoveries: Math.round(20 + k * 60),
        clearancesBlocksInterceptions: Math.round(k * 40),
        defensiveContribution: Math.round(20 + k * 100),
      };
    }),
  );
  return { season: "2099/00", league, ctx: { season: "2099/00", gameweeksPlayed: 13, asOf: "2026-12-05" } };
}
