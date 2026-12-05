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
    recentStats: [],
    appearances: 0,
    season: null,
    ...overrides,
  };
}

export function fakeMatchStat(opts: {
  date: string;
  home: boolean;
  ours: number | null;
  theirs: number | null;
  minutes?: number;
  goals?: number;
}): PlayerDetailRecord["recentStats"][number] {
  const finished = opts.ours !== null && opts.theirs !== null;
  return {
    minutes: opts.minutes ?? 90,
    goals: opts.goals ?? 0,
    assists: 0,
    shots: null,
    xg: 0.25,
    xa: 0.1,
    match: {
      date: new Date(opts.date),
      finished,
      homeScore: opts.home ? opts.ours : opts.theirs,
      awayScore: opts.home ? opts.theirs : opts.ours,
      homeClubId: opts.home ? FAKE_CLUB.id : FAKE_RIVAL.id,
      awayClubId: opts.home ? FAKE_RIVAL.id : FAKE_CLUB.id,
      homeClub: { nameKo: opts.home ? FAKE_CLUB.nameKo : FAKE_RIVAL.nameKo },
      awayClub: { nameKo: opts.home ? FAKE_RIVAL.nameKo : FAKE_CLUB.nameKo },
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
      strengths: [fakeAnalyzedInsight("가상 레이더 강점")],
      weaknesses: [fakeAnalyzedInsight("가상 레이더 약점")],
    }),
  };
}
