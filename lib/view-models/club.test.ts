// 구단 페이지 변환 테스트. 구단·선수·수치는 모두 가상이다 (실제 기록 아님).
import { describe, expect, it } from "vitest";
import {
  buildClubCards,
  buildClubPage,
  miniStandings,
  signed,
  type ClubPageRecord,
  type ClubSeasonStatRecord,
  type LeagueClubData,
  type LeagueMatchRecord,
  type SquadPlayerRecord,
  type StandingRowView,
} from "./club";
import { BIG6_CLUBS, clubHref } from "./club-slugs";

// 가상 리그 6개 구단. id 1 은 빅6 약칭(ARS)을 빌려 구단 페이지 대상이 되게 한다.
const CLUBS = [
  { id: 1, nameKo: "가상 아스널", nameEn: "Fake A", shortName: "ARS", color: "#EF0107", fplTeamId: 11 },
  { id: 2, nameKo: "가상 첼시", nameEn: "Fake C", shortName: "CHE", color: "#034694", fplTeamId: 12 },
  { id: 3, nameKo: "가상 셋", nameEn: "Fake 3", shortName: "F3", color: "#333333", fplTeamId: 13 },
  { id: 4, nameKo: "가상 넷", nameEn: "Fake 4", shortName: "F4", color: "#444444", fplTeamId: 14 },
  { id: 5, nameKo: "가상 다섯", nameEn: "Fake 5", shortName: "F5", color: "#555555", fplTeamId: 15 },
  { id: 6, nameKo: "가상 여섯", nameEn: "Fake 6", shortName: "F6", color: "#666666", fplTeamId: 16 },
];

let mid = 0;
function match(home: number, away: number, hs: number | null, as: number | null, date: string, gw: number): LeagueMatchRecord {
  return { id: ++mid, date: new Date(date), gameweek: gw, homeClubId: home, awayClubId: away, homeScore: hs, awayScore: as, finished: hs !== null };
}

const MATCHES: LeagueMatchRecord[] = [
  match(1, 2, 2, 1, "2026-08-22T14:00:00Z", 1),
  match(3, 4, 0, 0, "2026-08-22T14:00:00Z", 1),
  match(5, 6, 1, 3, "2026-08-22T14:00:00Z", 1),
  match(3, 1, 1, 1, "2026-08-29T14:00:00Z", 2),
  match(2, 5, 4, 0, "2026-08-29T14:00:00Z", 2),
  match(6, 4, 2, 2, "2026-08-29T14:00:00Z", 2),
  match(1, 6, 0, 0, "2026-09-05T14:00:00Z", 3),
  match(4, 2, null, null, "2026-12-20T15:30:00Z", 4),
  match(1, 5, null, null, "2026-12-13T15:00:00Z", 4),
];

function stat(fplId: number, team: number, position: ClubSeasonStatRecord["position"], minutes: number, extra: Partial<ClubSeasonStatRecord> = {}): ClubSeasonStatRecord {
  return {
    fplId,
    fplTeamId: team,
    position,
    minutes,
    starts: Math.floor(minutes / 90),
    goals: 0,
    assists: 0,
    xg: 0,
    xa: 0,
    xgi: 0,
    saves: 0,
    cleanSheets: 0,
    goalsConceded: 0,
    defensiveContribution: position === "GK" ? 0 : 10,
    birthDate: new Date("2000-01-01T00:00:00Z"),
    ...extra,
  };
}

const STATS: ClubSeasonStatRecord[] = [
  stat(101, 11, "GK", 270, { cleanSheets: 1, saves: 9, goalsConceded: 2 }),
  stat(102, 11, "DEF", 270, { defensiveContribution: 40, birthDate: new Date("1996-01-01T00:00:00Z") }),
  stat(103, 11, "MID", 250, { goals: 2, assists: 1, xg: 1.2, xa: 0.6, xgi: 1.8 }),
  stat(104, 11, "FWD", 30, { goals: 1, xg: 0.9, xgi: 0.9 }),
  stat(105, 11, "MID", 0),
  stat(106, 11, "DEF", 200, { birthDate: null }),
  // 다른 구단 선수들
  ...[12, 13, 14, 15, 16].flatMap((t) => [stat(t * 10 + 1, t, "MID", 270, { xg: 1, xgi: 1 }), stat(t * 10 + 2, t, "DEF", 180)]),
];

function player(id: number, fplId: number | null, position: SquadPlayerRecord["position"], extra: Partial<SquadPlayerRecord> = {}): SquadPlayerRecord {
  return {
    id,
    slug: `fake-${id}`,
    nameKo: `가상 선수 ${id}`,
    nameEn: `Fake Player ${id}`,
    birthDate: new Date("2000-01-01T00:00:00Z"),
    nationality: "가상국",
    nationalTeam: null,
    position,
    positionDetail: null,
    fplId,
    fplStatus: "a",
    photo: null,
    ...extra,
  };
}

const LEAGUE: LeagueClubData = {
  season: "2099/00",
  snapshotAt: new Date("2026-09-06T00:00:00Z"),
  gameweeksPlayed: 3,
  clubs: CLUBS,
  matches: MATCHES,
  stats: STATS,
};

function record(overrides: Partial<ClubPageRecord> = {}): ClubPageRecord {
  return {
    big6: BIG6_CLUBS[0],
    club: { ...CLUBS[0], wikidataQid: "Q9617" },
    profile: {
      wikidataQid: "Q9617",
      foundedDate: new Date("1886-01-01T00:00:00Z"),
      foundedPrecision: 9,
      stadiumNameKo: "가상 경기장",
      stadiumNameEn: "Fake Stadium",
      stadiumCapacity: 60000,
      headCoachQid: "Q1",
      headCoachNameKo: "가상 감독",
      headCoachNameEn: "Fake Coach",
      headCoachSince: new Date("2019-12-20T00:00:00Z"),
      headCoachSincePrecision: 11,
      checkedAt: new Date("2026-12-05T06:00:00Z"),
    },
    managerEvent: null,
    players: [
      player(1, 101, "GK", { photo: { imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/F.jpg/500px-F.jpg" } }),
      player(2, 102, "DEF"),
      player(3, 103, "MID"),
      player(4, 104, "FWD"),
      player(5, 105, "MID"),
      player(6, 106, "DEF", { birthDate: null }),
      player(7, null, "FWD"),
      player(8, 108, "MID", { fplStatus: "u" }), // 팀을 떠난 선수 → 스쿼드에서 빠진다
    ],
    playedForOtherClub: [3],
    issues: [],
    league: LEAGUE,
    ...overrides,
  };
}

describe("buildClubPage", () => {
  const v = buildClubPage(record());

  it("머리말: 순위·승점·전적·득실과 기준 줄", () => {
    // 구단1: 승(2-1) 무(1-1) 무(0-0) → 5점, 득실 +1
    expect(v.summary).toMatchObject({ pointsText: "5", recordText: "1승 2무 0패", goalDiffText: "+1" });
    expect(v.summary.rankText).toMatch(/^\d위/);
    expect(v.summary.basisText).toBe("3경기 기준 · 2026.09.05 경기까지");
    expect(v.nameEn).toBe("Arsenal");
    expect(v.info.founded).toBe("1886년");
    expect(v.info.stadium).toBe("가상 경기장 (60,000석)");
    expect(v.info.manager).toMatchObject({ name: "가상 감독", sinceText: "2019.12 부임", basis: "wikidata", checkedText: "2026.12.05" });
  });

  it("감독: 구단 공식 발표 감독 교체가 있으면 위키데이터보다 우선", () => {
    const withEvent = buildClubPage(
      record({
        managerEvent: { date: new Date("2026-11-01T00:00:00Z"), title: "가상 새 감독 선임", summary: null, sourceUrl: "https://example.org/x", sourceName: "가상 구단 발표" },
      }),
    );
    expect(withEvent.info.manager).toMatchObject({ name: "가상 새 감독 선임", basis: "official", source: { url: "https://example.org/x" } });
  });

  it("값이 없으면 null (화면은 '정보 없음')", () => {
    const bare = buildClubPage(record({ profile: null, club: { ...CLUBS[0], wikidataQid: null } }));
    expect(bare.info).toMatchObject({ stadium: null, founded: null, manager: null, wikidataUrl: null });
  });

  it("스쿼드: 팀을 떠난 선수(u)는 빼고, 0분·기록 없음은 미출전으로, 출전시간 순", () => {
    expect(v.squad.total).toBe(7);
    const def = v.squad.groups.find((g) => g.position === "DEF")!;
    expect(def.rows.map((r) => r.slug)).toEqual(["fake-2", "fake-6"]);
    const midg = v.squad.groups.find((g) => g.position === "MID")!;
    expect(midg.rows.map((r) => r.slug)).toEqual(["fake-3"]);
    expect(midg.unused.map((r) => r.slug)).toEqual(["fake-5"]);
    expect(v.squad.groups.find((g) => g.position === "FWD")!.unused.map((r) => r.slug)).toEqual(["fake-7"]);
    expect(v.squad.groups.flatMap((g) => [...g.rows, ...g.unused]).some((r) => r.slug === "fake-8")).toBe(false);
  });

  it("스쿼드: 표본 부족·이적생·나이 없음·사진 썸네일", () => {
    const rows = v.squad.groups.flatMap((g) => g.rows);
    const fwd = rows.find((r) => r.slug === "fake-4")!;
    expect(v.squad.minMinutes).toBe(270);
    expect(fwd.lowSample).toBe(true);
    expect(rows.find((r) => r.slug === "fake-2")!.lowSample).toBe(false);
    expect(rows.find((r) => r.slug === "fake-3")!.midSeasonArrival).toBe(true);
    expect(rows.find((r) => r.slug === "fake-6")!.age).toBeNull();
    expect(rows.find((r) => r.slug === "fake-1")!.photoUrl).toContain("/120px-F.jpg");
  });

  it("주요 선수: 사실 기준 4장 (공격포인트 동률이면 출전시간 적은 선수)", () => {
    expect(v.keyPlayers.map((k) => k.label)).toEqual(["최다 출전", "최다 공격포인트", "기회 관여 1위", "수비 기여 1위 (필드)"]);
    expect(v.keyPlayers[1]).toMatchObject({ slug: "fake-3", valueText: "2골 1도움" });
    expect(v.keyPlayers[2].valueText).toBe("xGI 1.8 (xG 1.2 · xA 0.6)");
    expect(v.keyPlayers[3]).toMatchObject({ slug: "fake-2", valueText: "수비 기여 40" });
  });

  it("최근 경기·폼·다음 경기: 점수는 우리–상대, 최근 경기부터", () => {
    expect(v.recent.map((r) => r.resultText)).toEqual(["무 0–0", "무 1–1", "승 2–1"]);
    expect(v.recent[1]).toMatchObject({ venueLabel: "원정" });
    expect(v.form).toEqual(["D", "D", "W"]);
    expect(v.next).toMatchObject({ venueLabel: "홈", dateText: "12.14", timeText: "00:00", resultText: null });
  });

  it("순위표: 미니 표에 현재 구단이 표시되고 전체 표는 리그 전 구단", () => {
    expect(v.standings?.full).toHaveLength(6);
    const rows = v.standings!.mini.filter((r) => r.kind === "row");
    expect(rows.some((r) => r.kind === "row" && r.row.current && r.row.club.shortName === "ARS")).toBe(true);
    expect(v.standings?.gameweekText).toBe("3라운드 · 우리 계산");
  });

  it("구단 지표: 리그 순위와 평균, 정렬 방향을 글자로", () => {
    const tile = (k: string) => v.metrics.find((m) => m.key === k)!;
    expect(tile("goals-per-game").valueText).toBe("1.00");
    expect(tile("goals-per-game").rankText).toMatch(/^리그 \d위 \(많은 순\) · 리그 평균 [\d.]+$/);
    expect(tile("conceded-per-game").rankText).toContain("(적은 순)");
    expect(tile("clean-sheets").valueText).toBe("1");
    expect(tile("xg-vs-goals")).toMatchObject({ valueText: "득점 3 · xG 2.1" });
    expect(tile("xg-vs-goals").caution).toBeTruthy();
    expect(tile("weighted-age").note).toBe("생년월일 없는 1명 제외");
    expect(tile("squad-usage").valueText).toBe("5명 · 100%");
  });

  it("기준·출처에 순위 계산 방식과 표본 기준을 적는다", () => {
    expect(v.basis.join("\n")).toContain("공식 순위와 다를 수 있음");
    expect(v.basis.join("\n")).toContain("270분 미만");
  });

  it("시즌 시작 전(경기 0)이면 숫자 대신 '–'", () => {
    const pre = buildClubPage(record({ league: { ...LEAGUE, matches: MATCHES.map((m) => ({ ...m, finished: false, homeScore: null, awayScore: null })) } }));
    expect(pre.preseason).toBe(true);
    expect(pre.summary).toMatchObject({ rankText: null, pointsText: "–", basisText: "아직 치른 경기가 없습니다" });
    expect(pre.standings).toBeNull();
    expect(pre.recent).toEqual([]);
    expect(pre.metrics.every((m) => m.valueText === "–")).toBe(true);
  });
});

describe("miniStandings", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ rank: i + 1 }) as StandingRowView);
  it("위아래 2팀 + 빅6, 끊기는 곳에 ⋯, 최대 8행", () => {
    const m = miniStandings(rows, 9, [0, 9, 15, 19]);
    const ranks = m.map((r) => (r.kind === "row" ? r.row.rank : "…"));
    expect(ranks).toEqual([1, "…", 8, 9, 10, 11, 12, "…", 16, "…", 20]);
  });
});

describe("구단 목록 카드·링크", () => {
  it("빅6 카드 6장, 순위 순, 감독 없으면 '감독 정보 없음'", () => {
    const cards = buildClubCards(LEAGUE, [{ wikidataQid: "Q9617", managerName: "가상 감독" }]);
    expect(cards).toHaveLength(6);
    expect(cards.find((c) => c.slug === "arsenal")).toMatchObject({ managerText: "감독 가상 감독" });
    expect(cards.find((c) => c.slug === "liverpool")).toMatchObject({ standingText: "순위 계산 준비 중", managerText: "감독 정보 없음" });
    expect(cards[0].rank).not.toBeNull();
  });

  it("빅6만 구단 페이지 링크", () => {
    expect(clubHref("MUN")).toBe("/clubs/manchester-united");
    expect(clubHref("F3")).toBeNull();
  });

  it("득실 부호: 양수 +, 음수 마이너스 기호", () => {
    expect(signed(3)).toBe("+3");
    expect(signed(-2)).toBe("−2");
    expect(signed(0)).toBe("0");
  });
});
