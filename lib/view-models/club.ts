// 구단 페이지(/clubs/[slug])·구단 목록(/clubs)이 받는 데이터 모양과 DB 원자료 → 화면 모양 변환. 순수 함수.
// 명세: docs/design/club-page.md. 구단 단위 해석 문장은 만들지 않는다(사용자 결정 Q4: 사실 숫자와 순위만).
// 순위는 lib/league/standings.ts 로 FPL 경기 결과에서 직접 계산한다(사용자 결정 Q2: "우리 계산" 표기).
import {
  MIN_MINUTES_FLOOR,
  MIN_MINUTES_RATIO,
  minMinutesForPool,
  type Position,
} from "@/lib/analysis";
import {
  computeStandings,
  type FormResult,
  type StandingsRow,
} from "@/lib/league/standings";
import { isSquadMember } from "@/lib/league/squad";
import { BIG6_CLUBS, clubHref, type Big6Club } from "./club-slugs";
import type { ClubChip, SourceLink } from "./common";
import {
  POSITION_LABEL,
  ageOn,
  formatDate,
  formatInt,
  formatShortDate,
  initialsOf,
} from "./format";
import { commonsImageSrc } from "./photo";

// ── 원자료 (lib/db/queries/clubs.ts 가 돌려주는 모양) ─────────────────────

export interface LeagueClubRecord {
  id: number;
  nameKo: string;
  nameEn: string;
  shortName: string;
  color: string;
  fplTeamId: number | null;
}

export interface LeagueMatchRecord {
  id: number;
  date: Date;
  gameweek: number | null;
  homeClubId: number;
  awayClubId: number;
  homeScore: number | null;
  awayScore: number | null;
  finished: boolean;
}

/** FplSeasonStat 중 구단 페이지에 쓰는 필드 (리그 전체) */
export interface ClubSeasonStatRecord {
  fplId: number;
  fplTeamId: number;
  position: Position;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  xgi: number;
  saves: number;
  cleanSheets: number;
  goalsConceded: number;
  defensiveContribution: number | null;
  birthDate: Date | null;
}

/** 리그 단위 공통 자료 (모든 구단 페이지·목록이 같이 쓴다) */
export interface LeagueClubData {
  season: string | null;
  /** FPL 스냅숏 시각 (나이 계산·기준 표기) */
  snapshotAt: Date | null;
  /** 끝난 라운드 수 (표본 기준 계산) */
  gameweeksPlayed: number;
  clubs: LeagueClubRecord[];
  matches: LeagueMatchRecord[];
  stats: ClubSeasonStatRecord[];
}

export interface ClubProfileRecord {
  wikidataQid: string;
  foundedDate: Date | null;
  foundedPrecision: number | null;
  stadiumNameKo: string | null;
  stadiumNameEn: string | null;
  stadiumCapacity: number | null;
  headCoachQid: string | null;
  headCoachNameKo: string | null;
  headCoachNameEn: string | null;
  headCoachSince: Date | null;
  headCoachSincePrecision: number | null;
  checkedAt: Date;
}

/** content/events 의 구단 공식 발표 감독 교체 (CareerEvent kind manager_change) */
export interface ManagerEventRecord {
  date: Date;
  title: string;
  summary: string | null;
  sourceUrl: string;
  sourceName: string;
}

export interface SquadPlayerRecord {
  id: number;
  slug: string;
  nameKo: string | null;
  nameEn: string;
  birthDate: Date | null;
  nationality: string | null;
  nationalTeam: string | null;
  position: Position;
  positionDetail: string | null;
  fplId: number | null;
  fplStatus: string | null;
  photo: { imageUrl: string } | null;
}

export interface ClubIssueRecord {
  date: Date;
  title: string;
  summary: string;
  status: "ongoing" | "closed";
  sourceUrl: string;
  sourceName: string;
  player: { slug: string; nameKo: string | null; nameEn: string };
}

export interface ClubPageRecord {
  big6: Big6Club;
  club: LeagueClubRecord & { wikidataQid: string | null };
  profile: ClubProfileRecord | null;
  /** 가장 최근 감독 교체 공식 발표. 있으면 위키데이터보다 우선 (사용자 결정) */
  managerEvent: ManagerEventRecord | null;
  /** currentClubId 가 이 구단인 선수 전원 (팀을 떠난 선수 포함 → 화면에서 isSquadMember 로 거른다) */
  players: SquadPlayerRecord[];
  /**
   * 이번 시즌 다른 구단 소속으로 뛴 경기가 있는 선수 id (PlayerMatchStat.clubId 기준).
   * FPL 시즌 합계에 이전 구단 기록이 들어 있다 → "이적생" 배지
   */
  playedForOtherClub: number[];
  issues: ClubIssueRecord[];
  league: LeagueClubData;
}

// ── 화면 모양 ─────────────────────────────────────────────

export interface ClubInfoView {
  stadium: string | null;
  founded: string | null;
  manager: {
    name: string;
    sinceText: string | null;
    /** 공식 발표(content/events)면 official, 아니면 위키데이터 */
    basis: "official" | "wikidata";
    source: SourceLink | null;
    /** 위키데이터 확인일 */
    checkedText: string | null;
  } | null;
  wikidataUrl: string | null;
  checkedText: string | null;
}

export interface ClubSummaryView {
  /** 예: "2위". 순위 계산 불가(경기 0)면 null */
  rankText: string | null;
  pointsText: string;
  recordText: string;
  goalDiffText: string;
  /** 예: "13경기 기준 · 2026.11.30 경기까지" */
  basisText: string;
  /** 동률(규정상 플레이오프)로 순위를 못 가른 팀이 있으면 true */
  tied: boolean;
}

export interface KeyPlayerView {
  label: string;
  /** 용어 툴팁 키 (지표사전). 라벨 전체에 툴팁을 단다 */
  termKey?: string;
  slug: string;
  name: string;
  nameEn: string;
  positionLabel: string;
  photoUrl: string | null;
  initials: string;
  valueText: string;
}

export interface SquadRowView {
  slug: string;
  name: string;
  positionDetail: string | null;
  photoUrl: string | null;
  initials: string;
  age: number | null;
  nationality: string | null;
  minutes: number;
  minutesText: string;
  /** 구단 내 최다 출전 대비 0~1 (장식 막대) */
  minutesShare: number;
  starts: number;
  goals: number;
  assists: number;
  xgText: string;
  xaText: string;
  saves: number;
  cleanSheets: number;
  goalsConceded: number;
  lowSample: boolean;
  /** 이번 시즌 다른 구단에서도 뛴 선수 (시즌 합계에 이전 구단 기록이 포함됨) */
  midSeasonArrival: boolean;
}

export interface SquadUnusedView {
  slug: string;
  name: string;
  positionDetail: string | null;
  age: number | null;
  nationality: string | null;
}

export interface SquadGroupView {
  position: Position;
  label: string;
  /** 출전 1분 이상 (출전시간 내림차순) */
  rows: SquadRowView[];
  /** 이번 시즌 미출전 */
  unused: SquadUnusedView[];
}

export interface StandingRowView {
  rank: number;
  club: ClubChip;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalDiffText: string;
  points: number;
  current: boolean;
}

export type MiniStandingRow =
  { kind: "row"; row: StandingRowView } | { kind: "gap"; key: string };

export interface ClubMatchView {
  key: string;
  dateText: string;
  /** 다음 경기 시각 (한국 시간) */
  timeText?: string;
  gameweek: number | null;
  venueLabel: "홈" | "원정";
  opponent: ClubChip;
  /** "승 2–1" (우리–상대). 끝나지 않았으면 null */
  resultText: string | null;
  resultKind: FormResult | null;
}

export interface ClubFactsView {
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  /** 소속 선수 xG 합계 (FPL) */
  xg: number;
  concededPerGame: number;
  /** 경기당 실점이 적은 순 리그 순위 */
  concededRank: number | null;
}

export interface MetricTileView {
  key: string;
  label: string;
  termKey?: string;
  valueText: string;
  /** 예: "리그 3위 (많은 순) · 리그 평균 1.42" */
  rankText: string | null;
  note?: string;
  /** "참고" 배지 + 설명 (이적생 기록 섞임 등) */
  caution?: string;
}

export interface ClubPageView {
  slug: string;
  nameKo: string;
  nameEn: string;
  shortName: string;
  color: string;
  seasonLabel: string;
  info: ClubInfoView;
  summary: ClubSummaryView;
  keyPlayers: KeyPlayerView[];
  squad: { total: number; minMinutes: number; groups: SquadGroupView[] };
  standings: {
    mini: MiniStandingRow[];
    full: StandingRowView[];
    gameweekText: string;
  } | null;
  form: FormResult[];
  recent: ClubMatchView[];
  next: ClubMatchView | null;
  metrics: MetricTileView[];
  /** "한 줄 판정"에 쓰는 사실 숫자 (치른 경기가 없으면 null) */
  facts: ClubFactsView | null;
  /** 시즌 시작 전(치른 경기 0) */
  preseason: boolean;
  issues: {
    dateText: string;
    title: string;
    summary: string;
    status: "ongoing" | "closed";
    statusLabel: string;
    player: { slug: string; name: string };
    source: SourceLink;
  }[];
  basis: string[];
}

export interface ClubCardView {
  slug: string;
  nameKo: string;
  shortName: string;
  color: string;
  rank: number | null;
  /** "2위 · 승점 31 · 9승 4무 1패" 또는 "순위 계산 준비 중" */
  standingText: string;
  managerText: string;
}

// ── 공통 계산 ─────────────────────────────────────────────

const POSITIONS: Position[] = ["GK", "DEF", "MID", "FWD"];

export const RESULT_LABEL: Record<FormResult, string> = {
  W: "승",
  D: "무",
  L: "패",
};

/** 숫자 부호: 양수 +, 음수 U+2212 (system.md 표 규칙) */
export function signed(n: number, digits = 0): string {
  const s = Math.abs(n).toFixed(digits);
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

export function chipOf(c: LeagueClubRecord): ClubChip {
  return {
    nameKo: c.nameKo,
    shortName: c.shortName,
    color: c.color,
    href: clubHref(c.shortName),
  };
}

function kstTime(d: Date): string {
  const k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return `${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}

/** 리그 전체 순위표 (PL 20개 구단, 확정 경기만) */
export function leagueStandings(league: LeagueClubData): StandingsRow[] {
  return computeStandings(
    league.clubs.map((c) => ({ id: c.id, name: c.nameEn })),
    league.matches,
  );
}

/** 경쟁 순위 (동률은 같은 순위). higherFirst 면 큰 값이 1위 */
function competitionRanks(
  values: Map<number, number | null>,
  higherFirst: boolean,
): Map<number, number> {
  const entries = [...values.entries()].filter(
    (e): e is [number, number] => e[1] !== null && Number.isFinite(e[1]),
  );
  const ranks = new Map<number, number>();
  for (const [id, v] of entries) {
    const better = entries.filter(([, o]) =>
      higherFirst ? o > v + 1e-9 : o < v - 1e-9,
    ).length;
    ranks.set(id, better + 1);
  }
  return ranks;
}

function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** 출전시간 가중 평균 나이 (소수 연). 생년월일 없는 선수 수도 돌려준다 */
function weightedAge(
  stats: ClubSeasonStatRecord[],
  asOf: Date | null,
): { age: number | null; excluded: number } {
  const played = stats.filter((s) => s.minutes > 0);
  const withBirth = played.filter((s) => s.birthDate);
  const excluded = played.length - withBirth.length;
  if (!asOf || withBirth.length === 0) return { age: null, excluded };
  const total = withBirth.reduce((a, s) => a + s.minutes, 0);
  const sum = withBirth.reduce(
    (a, s) =>
      a +
      ((asOf.getTime() - (s.birthDate as Date).getTime()) /
        (365.2425 * 864e5)) *
        s.minutes,
    0,
  );
  return { age: sum / total, excluded };
}

interface ClubAggregate {
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheets: number;
  xg: number;
  age: number | null;
  ageExcluded: number;
  used: number;
  top11Share: number | null;
}

function aggregate(
  league: LeagueClubData,
  standings: StandingsRow[],
): Map<number, ClubAggregate> {
  const byClub = new Map<number, ClubAggregate>();
  for (const c of league.clubs) {
    const row = standings.find((r) => r.clubId === c.id);
    const stats =
      c.fplTeamId === null
        ? []
        : league.stats.filter((s) => s.fplTeamId === c.fplTeamId);
    const cleanSheets = league.matches.filter(
      (m) =>
        m.finished &&
        m.homeScore !== null &&
        m.awayScore !== null &&
        ((m.homeClubId === c.id && m.awayScore === 0) ||
          (m.awayClubId === c.id && m.homeScore === 0)),
    ).length;
    const minutes = stats
      .map((s) => s.minutes)
      .filter((x) => x > 0)
      .sort((a, b) => b - a);
    const totalMin = minutes.reduce((a, b) => a + b, 0);
    const { age, excluded } = weightedAge(stats, league.snapshotAt);
    byClub.set(c.id, {
      played: row?.played ?? 0,
      goalsFor: row?.goalsFor ?? 0,
      goalsAgainst: row?.goalsAgainst ?? 0,
      cleanSheets,
      xg: stats.reduce((a, s) => a + s.xg, 0),
      age,
      ageExcluded: excluded,
      used: minutes.length,
      top11Share:
        totalMin > 0
          ? minutes.slice(0, 11).reduce((a, b) => a + b, 0) / totalMin
          : null,
    });
  }
  return byClub;
}

// ── 구단 목록 카드 ─────────────────────────────────────────

export function buildClubCards(
  league: LeagueClubData,
  profiles: { wikidataQid: string; managerName: string | null }[],
): ClubCardView[] {
  const standings = leagueStandings(league);
  const anyPlayed = standings.some((r) => r.played > 0);
  return BIG6_CLUBS.map((b) => {
    const club = league.clubs.find((c) => c.shortName === b.shortName);
    const row = club ? standings.find((r) => r.clubId === club.id) : undefined;
    const manager =
      profiles.find((p) => p.wikidataQid === b.wikidataQid)?.managerName ??
      null;
    const rank = anyPlayed && row ? row.rank : null;
    return {
      slug: b.slug,
      nameKo: club?.nameKo ?? b.nameEnFull,
      shortName: b.shortName,
      color: club?.color ?? "#8A93A0",
      rank,
      standingText:
        rank !== null && row
          ? `${rank}위 · 승점 ${row.points} · ${row.won}승 ${row.drawn}무 ${row.lost}패`
          : "순위 계산 준비 중",
      managerText: manager ? `감독 ${manager}` : "감독 정보 없음",
    };
  }).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
}

// ── 구단 상세 ─────────────────────────────────────────────

function buildInfo(rec: ClubPageRecord): ClubInfoView {
  const p = rec.profile;
  const checkedText = p ? formatDate(p.checkedAt) : null;
  let manager: ClubInfoView["manager"] = null;
  if (rec.managerEvent) {
    // 구단 공식 발표로 등록된 감독 교체가 있으면 그것을 우선한다 (사용자 결정)
    manager = {
      name: rec.managerEvent.title,
      sinceText: `${formatDate(rec.managerEvent.date)} 발표`,
      basis: "official",
      source: {
        url: rec.managerEvent.sourceUrl,
        name: rec.managerEvent.sourceName,
      },
      checkedText: null,
    };
  } else if (p && (p.headCoachNameKo || p.headCoachNameEn)) {
    const precision = p.headCoachSincePrecision;
    manager = {
      name: (p.headCoachNameKo ?? p.headCoachNameEn) as string,
      sinceText: p.headCoachSince
        ? precision === 9
          ? `${formatDate(p.headCoachSince, 9)} 부임`
          : `${formatDate(p.headCoachSince, 10)} 부임`
        : null,
      basis: "wikidata",
      source: p.headCoachQid
        ? {
            url: `https://www.wikidata.org/wiki/${p.headCoachQid}`,
            name: "위키데이터",
          }
        : null,
      checkedText,
    };
  }
  const stadiumName = p?.stadiumNameKo ?? p?.stadiumNameEn ?? null;
  return {
    stadium: stadiumName
      ? p?.stadiumCapacity
        ? `${stadiumName} (${formatInt(p.stadiumCapacity)}석)`
        : stadiumName
      : null,
    founded: p?.foundedDate
      ? formatFounded(p.foundedDate, p.foundedPrecision)
      : null,
    manager,
    wikidataUrl: rec.club.wikidataQid
      ? `https://www.wikidata.org/wiki/${rec.club.wikidataQid}`
      : null,
    checkedText,
  };
}

function formatFounded(d: Date, precision: number | null): string {
  if (precision === 9) return `${d.getUTCFullYear()}년`;
  if (precision === 10)
    return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월`;
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

function nameOf(p: { nameKo: string | null; nameEn: string }): string {
  return p.nameKo ?? p.nameEn;
}

interface SquadEntry {
  player: SquadPlayerRecord;
  stat: ClubSeasonStatRecord | null;
}

function buildKeyPlayers(entries: SquadEntry[]): KeyPlayerView[] {
  const played = entries.filter(
    (e): e is SquadEntry & { stat: ClubSeasonStatRecord } =>
      e.stat !== null && e.stat.minutes > 0,
  );
  const card = (
    e: SquadEntry & { stat: ClubSeasonStatRecord },
    label: string,
    valueText: string,
    termKey?: string,
  ): KeyPlayerView => ({
    label,
    ...(termKey ? { termKey } : {}),
    slug: e.player.slug,
    name: nameOf(e.player),
    nameEn: e.player.nameEn,
    positionLabel: e.player.positionDetail ?? POSITION_LABEL[e.player.position],
    photoUrl: commonsImageSrc(e.player.photo?.imageUrl, 120),
    initials: initialsOf(e.player.nameEn),
    valueText,
  });
  const byName = (a: SquadEntry, b: SquadEntry) =>
    a.player.nameEn.localeCompare(b.player.nameEn);
  const top = <T extends SquadEntry & { stat: ClubSeasonStatRecord }>(
    xs: T[],
    cmp: (a: T, b: T) => number,
  ) => xs.slice().sort(cmp)[0];
  const out: KeyPlayerView[] = [];

  const most = top(
    played,
    (a, b) => b.stat.minutes - a.stat.minutes || byName(a, b),
  );
  if (most)
    out.push(
      card(
        most,
        "최다 출전",
        `${formatInt(most.stat.minutes)}분 · 선발 ${most.stat.starts}경기`,
      ),
    );

  const ga = (e: SquadEntry & { stat: ClubSeasonStatRecord }) =>
    e.stat.goals + e.stat.assists;
  const scorer = top(
    played,
    (a, b) => ga(b) - ga(a) || a.stat.minutes - b.stat.minutes || byName(a, b),
  );
  if (scorer && ga(scorer) > 0) {
    out.push(
      card(
        scorer,
        "최다 공격포인트",
        `${scorer.stat.goals}골 ${scorer.stat.assists}도움`,
        "attacking-points",
      ),
    );
  }

  const creator = top(
    played,
    (a, b) => b.stat.xgi - a.stat.xgi || byName(a, b),
  );
  if (creator && creator.stat.xgi > 0) {
    out.push(
      card(
        creator,
        "기회 관여 1위",
        `xGI ${creator.stat.xgi.toFixed(1)} (xG ${creator.stat.xg.toFixed(1)} · xA ${creator.stat.xa.toFixed(1)})`,
        "xgi",
      ),
    );
  }

  const outfield = played.filter(
    (e) => e.player.position !== "GK" && e.stat.defensiveContribution !== null,
  );
  const defender = top(
    outfield,
    (a, b) =>
      (b.stat.defensiveContribution ?? 0) -
        (a.stat.defensiveContribution ?? 0) || byName(a, b),
  );
  if (defender && (defender.stat.defensiveContribution ?? 0) > 0) {
    out.push(
      card(
        defender,
        "수비 기여 1위 (필드)",
        `수비 기여 ${formatInt(defender.stat.defensiveContribution ?? 0)}`,
        "defensive-contribution",
      ),
    );
  } else {
    const keeper = top(
      played.filter((e) => e.player.position === "GK"),
      (a, b) =>
        b.stat.cleanSheets - a.stat.cleanSheets ||
        b.stat.minutes - a.stat.minutes ||
        byName(a, b),
    );
    if (keeper)
      out.push(
        card(
          keeper,
          "최다 무실점 경기 (골키퍼)",
          `무실점 경기 ${keeper.stat.cleanSheets}`,
          "clean-sheet",
        ),
      );
  }
  return out;
}

function buildSquad(rec: ClubPageRecord): ClubPageView["squad"] {
  const statByFpl = new Map(rec.league.stats.map((s) => [s.fplId, s]));
  const members = rec.players.filter((p) => isSquadMember(p.fplStatus));
  const entries: SquadEntry[] = members.map((player) => ({
    player,
    stat: player.fplId !== null ? (statByFpl.get(player.fplId) ?? null) : null,
  }));
  const minMinutes = minMinutesForPool(rec.league.gameweeksPlayed);
  const maxMinutes = Math.max(1, ...entries.map((e) => e.stat?.minutes ?? 0));
  const asOf = rec.league.snapshotAt;
  const midSeason = new Set(rec.playedForOtherClub);

  const groups = POSITIONS.map((position): SquadGroupView => {
    const inPos = entries.filter((e) => e.player.position === position);
    const rows = inPos
      .filter(
        (e): e is SquadEntry & { stat: ClubSeasonStatRecord } =>
          e.stat !== null && e.stat.minutes > 0,
      )
      .sort(
        (a, b) =>
          b.stat.minutes - a.stat.minutes ||
          a.player.nameEn.localeCompare(b.player.nameEn),
      )
      .map(({ player: p, stat: s }): SquadRowView => ({
        slug: p.slug,
        name: nameOf(p),
        positionDetail: p.positionDetail,
        photoUrl: commonsImageSrc(p.photo?.imageUrl, 120),
        initials: initialsOf(p.nameEn),
        age: p.birthDate && asOf ? ageOn(p.birthDate, asOf) : null,
        nationality: p.nationalTeam ?? p.nationality,
        minutes: s.minutes,
        minutesText: `${formatInt(s.minutes)}분`,
        minutesShare: s.minutes / maxMinutes,
        starts: s.starts,
        goals: s.goals,
        assists: s.assists,
        xgText: s.xg.toFixed(1),
        xaText: s.xa.toFixed(1),
        saves: s.saves,
        cleanSheets: s.cleanSheets,
        goalsConceded: s.goalsConceded,
        lowSample: s.minutes < minMinutes,
        midSeasonArrival: midSeason.has(p.id),
      }));
    const unused = inPos
      .filter((e) => !e.stat || e.stat.minutes === 0)
      .sort((a, b) => a.player.nameEn.localeCompare(b.player.nameEn))
      .map(({ player: p }): SquadUnusedView => ({
        slug: p.slug,
        name: nameOf(p),
        positionDetail: p.positionDetail,
        age: p.birthDate && asOf ? ageOn(p.birthDate, asOf) : null,
        nationality: p.nationalTeam ?? p.nationality,
      }));
    return { position, label: POSITION_LABEL[position], rows, unused };
  });
  return { total: members.length, minMinutes, groups };
}

function toStandingRow(
  r: StandingsRow,
  clubs: Map<number, LeagueClubRecord>,
  currentId: number,
): StandingRowView {
  const c = clubs.get(r.clubId) as LeagueClubRecord;
  return {
    rank: r.rank,
    club: chipOf(c),
    played: r.played,
    won: r.won,
    drawn: r.drawn,
    lost: r.lost,
    goalDiffText: signed(r.goalDifference),
    points: r.points,
    current: r.clubId === currentId,
  };
}

/** 홈 순위표: 빅6만, 리그 전체 순위 그대로 (우리 계산). 경기 전이면 null */
export function buildBig6Standings(
  league: LeagueClubData,
): { rows: StandingRowView[]; gameweekText: string } | null {
  const standings = leagueStandings(league);
  if (!standings.some((r) => r.played > 0)) return null;
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const rows = standings
    .filter((r) => clubHref(clubs.get(r.clubId)?.shortName ?? ""))
    .map((r) => toStandingRow(r, clubs, -1));
  const finishedGw = league.matches
    .filter((m) => m.finished && m.gameweek !== null)
    .map((m) => m.gameweek as number);
  const maxGw = finishedGw.length ? Math.max(...finishedGw) : 0;
  return { rows, gameweekText: `${maxGw}라운드까지 · 순위는 우리 계산` };
}

/** 홈 순위표: 프리미어리그 20개 구단 전체 (우리 계산, 확정 경기만). 빅6만 구단 페이지 링크가 있다. 경기 전이면 null */
export function buildLeagueTable(
  league: LeagueClubData,
): { rows: StandingRowView[]; gameweekText: string } | null {
  const standings = leagueStandings(league);
  if (!standings.some((r) => r.played > 0)) return null;
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const rows = standings.map((r) => toStandingRow(r, clubs, -1));
  const finishedGw = league.matches
    .filter((m) => m.finished && m.gameweek !== null)
    .map((m) => m.gameweek as number);
  const maxGw = finishedGw.length ? Math.max(...finishedGw) : 0;
  return { rows, gameweekText: `${maxGw}라운드까지 · 순위는 우리 계산` };
}

/** 미니 순위표: 이 구단 위아래 2팀 + 빅6 나머지, 순위 순, 최대 8행. 끊기는 곳에 "⋯" */
export function miniStandings(
  full: StandingRowView[],
  currentIndex: number,
  big6Indices: number[],
): MiniStandingRow[] {
  const pick = new Set<number>();
  for (let i = currentIndex - 2; i <= currentIndex + 2; i++)
    if (i >= 0 && i < full.length) pick.add(i);
  for (const i of big6Indices) pick.add(i);
  const sorted = [...pick].sort((a, b) => a - b).slice(0, 8);
  const out: MiniStandingRow[] = [];
  sorted.forEach((i, k) => {
    if (k > 0 && i - sorted[k - 1] > 1)
      out.push({ kind: "gap", key: `gap-${i}` });
    out.push({ kind: "row", row: full[i] });
  });
  return out;
}

function buildMatches(
  rec: ClubPageRecord,
  clubs: Map<number, LeagueClubRecord>,
) {
  const id = rec.club.id;
  const mine = rec.league.matches.filter(
    (m) => m.homeClubId === id || m.awayClubId === id,
  );
  const toView = (m: LeagueMatchRecord, withTime: boolean): ClubMatchView => {
    const home = m.homeClubId === id;
    const opp = clubs.get(home ? m.awayClubId : m.homeClubId);
    const done = m.finished && m.homeScore !== null && m.awayScore !== null;
    const ours = home ? m.homeScore : m.awayScore;
    const theirs = home ? m.awayScore : m.homeScore;
    const kind: FormResult | null = done
      ? (ours as number) > (theirs as number)
        ? "W"
        : ours === theirs
          ? "D"
          : "L"
      : null;
    return {
      key: String(m.id),
      dateText: formatShortDate(m.date),
      ...(withTime ? { timeText: kstTime(m.date) } : {}),
      gameweek: m.gameweek,
      venueLabel: home ? "홈" : "원정",
      opponent: opp
        ? chipOf(opp)
        : { nameKo: "정보 없음", shortName: "?", color: "#8A93A0", href: null },
      resultText: kind ? `${RESULT_LABEL[kind]} ${ours}–${theirs}` : null,
      resultKind: kind,
    };
  };
  const finished = mine
    .filter((m) => m.finished && m.homeScore !== null && m.awayScore !== null)
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  const upcoming = mine
    .filter((m) => !m.finished)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const recent = finished.slice(0, 5).map((m) => toView(m, false));
  return {
    recent,
    form: recent.map((r) => r.resultKind as FormResult),
    next: upcoming[0] ? toView(upcoming[0], true) : null,
    lastFinished: finished[0] ?? null,
  };
}

function buildFacts(
  rec: ClubPageRecord,
  standings: StandingsRow[],
): ClubFactsView | null {
  const aggs = aggregate(rec.league, standings);
  const me = aggs.get(rec.club.id);
  if (!me || me.played === 0) return null;
  const values = new Map(
    [...aggs.entries()].map(([id, a]) => [
      id,
      a.played > 0 ? a.goalsAgainst / a.played : null,
    ]),
  );
  return {
    played: me.played,
    goalsFor: me.goalsFor,
    goalsAgainst: me.goalsAgainst,
    xg: me.xg,
    concededPerGame: me.goalsAgainst / me.played,
    concededRank: competitionRanks(values, false).get(rec.club.id) ?? null,
  };
}

function buildMetrics(
  rec: ClubPageRecord,
  standings: StandingsRow[],
): MetricTileView[] {
  const aggs = aggregate(rec.league, standings);
  const me = aggs.get(rec.club.id);
  if (!me) return [];
  const perGame = (n: number, p: number) => (p > 0 ? n / p : null);
  const rankLine = (
    pick: (a: ClubAggregate) => number | null,
    higherFirst: boolean,
    order: string,
    fmt: (n: number) => string,
  ): string | null => {
    const values = new Map(
      [...aggs.entries()].map(([id, a]) => [id, a.played > 0 ? pick(a) : null]),
    );
    const rank = competitionRanks(values, higherFirst).get(rec.club.id);
    const avg = mean(
      [...values.values()].filter((v): v is number => v !== null),
    );
    if (rank === undefined || avg === null) return null;
    return `리그 ${rank}위 (${order}) · 리그 평균 ${fmt(avg)}`;
  };
  const dec2 = (n: number) => n.toFixed(2);
  const none = me.played === 0;
  const dash = "–";
  return [
    {
      key: "goals-per-game",
      label: "경기당 득점",
      valueText: none ? dash : dec2(perGame(me.goalsFor, me.played) as number),
      rankText: rankLine(
        (a) => perGame(a.goalsFor, a.played),
        true,
        "많은 순",
        dec2,
      ),
      note: none ? "시즌 시작 전" : `${me.goalsFor}골 · ${me.played}경기`,
    },
    {
      key: "conceded-per-game",
      label: "경기당 실점",
      termKey: "goals-conceded",
      valueText: none
        ? dash
        : dec2(perGame(me.goalsAgainst, me.played) as number),
      rankText: rankLine(
        (a) => perGame(a.goalsAgainst, a.played),
        false,
        "적은 순",
        dec2,
      ),
      note: none ? "시즌 시작 전" : `${me.goalsAgainst}실점 · ${me.played}경기`,
    },
    {
      key: "clean-sheets",
      label: "무실점 경기",
      termKey: "clean-sheet",
      valueText: none ? dash : String(me.cleanSheets),
      rankText: rankLine(
        (a) => a.cleanSheets,
        true,
        "많은 순",
        (n) => n.toFixed(1),
      ),
      note: none ? "시즌 시작 전" : `${me.played}경기 중`,
    },
    {
      key: "xg-vs-goals",
      label: "선수 xG 합계 vs 득점",
      termKey: "xg",
      valueText: none ? dash : `득점 ${me.goalsFor} · xG ${me.xg.toFixed(1)}`,
      rankText: rankLine(
        (a) => a.xg,
        true,
        "xG 많은 순",
        (n) => n.toFixed(1),
      ),
      note: none ? "시즌 시작 전" : "xG 는 이 구단 소속 선수(FPL)의 시즌 합계",
      caution: "시즌 중 이적한 선수의 이전 구단 xG 가 섞일 수 있음",
    },
    {
      key: "weighted-age",
      label: "출전시간 가중 평균 나이",
      valueText: none || me.age === null ? dash : `${me.age.toFixed(1)}세`,
      rankText: rankLine(
        (a) => a.age,
        false,
        "어린 순",
        (n) => `${n.toFixed(1)}세`,
      ),
      note: none
        ? "시즌 시작 전"
        : me.ageExcluded > 0
          ? `생년월일 없는 ${me.ageExcluded}명 제외`
          : "출전한 선수 전원 반영",
    },
    {
      key: "squad-usage",
      label: "기용 선수 수 · 상위 11명 출전 비중",
      valueText:
        none || me.top11Share === null
          ? dash
          : `${me.used}명 · ${Math.round(me.top11Share * 100)}%`,
      rankText: rankLine(
        (a) => a.used,
        true,
        "기용 선수 많은 순",
        (n) => `${n.toFixed(1)}명`,
      ),
      note: none
        ? "시즌 시작 전"
        : "1분 이상 뛴 선수 수 · 출전시간 상위 11명 합 ÷ 전체 출전시간",
    },
  ];
}

export function buildClubPage(rec: ClubPageRecord): ClubPageView {
  const league = rec.league;
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const standings = leagueStandings(league);
  const myRow = standings.find((r) => r.clubId === rec.club.id) ?? null;
  const anyPlayed = standings.some((r) => r.played > 0);
  const { recent, form, next, lastFinished } = buildMatches(rec, clubs);

  const full = standings.map((r) => toStandingRow(r, clubs, rec.club.id));
  const currentIndex = standings.findIndex((r) => r.clubId === rec.club.id);
  const big6Ids = new Set(
    league.clubs.filter((c) => clubHref(c.shortName)).map((c) => c.id),
  );
  const big6Indices = standings
    .map((r, i) => (big6Ids.has(r.clubId) ? i : -1))
    .filter((i) => i >= 0);
  const finishedGw = league.matches
    .filter((m) => m.finished && m.gameweek !== null)
    .map((m) => m.gameweek as number);
  const maxGw = finishedGw.length ? Math.max(...finishedGw) : 0;

  const played = myRow?.played ?? 0;
  const tied = (myRow?.tiedWith.length ?? 0) > 0;
  const summary: ClubSummaryView = {
    rankText:
      anyPlayed && myRow && played > 0
        ? `${myRow.rank}위${tied ? " (동률)" : ""}`
        : null,
    pointsText: played > 0 && myRow ? String(myRow.points) : "–",
    recordText:
      played > 0 && myRow
        ? `${myRow.won}승 ${myRow.drawn}무 ${myRow.lost}패`
        : "–",
    goalDiffText: played > 0 && myRow ? signed(myRow.goalDifference) : "–",
    basisText:
      played > 0 && lastFinished
        ? `${played}경기 기준 · ${formatDate(lastFinished.date)} 경기까지`
        : "아직 치른 경기가 없습니다",
    tied,
  };

  const squad = buildSquad(rec);
  const entries: SquadEntry[] = rec.players
    .filter((p) => isSquadMember(p.fplStatus))
    .map((player) => ({
      player,
      stat:
        player.fplId !== null
          ? (league.stats.find((s) => s.fplId === player.fplId) ?? null)
          : null,
    }));

  const big6 = rec.big6;
  const asOfText = league.snapshotAt ? formatDate(league.snapshotAt) : null;
  const gw = league.gameweeksPlayed;

  return {
    slug: big6.slug,
    nameKo: rec.club.nameKo,
    nameEn: big6.nameEnFull,
    shortName: rec.club.shortName,
    color: rec.club.color,
    seasonLabel: league.season
      ? `프리미어리그 ${league.season}`
      : "프리미어리그",
    info: buildInfo(rec),
    summary,
    keyPlayers: buildKeyPlayers(entries),
    squad,
    facts: buildFacts(rec, standings),
    standings: anyPlayed
      ? {
          mini: miniStandings(full, currentIndex, big6Indices),
          full,
          gameweekText: `${maxGw}라운드 · 우리 계산`,
        }
      : null,
    form,
    recent,
    next,
    metrics: buildMetrics(rec, standings),
    preseason: played === 0,
    issues: rec.issues
      .slice()
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, 5)
      .map((i) => ({
        dateText: formatDate(i.date),
        title: i.title,
        summary: i.summary,
        status: i.status,
        statusLabel: i.status === "ongoing" ? "진행 중" : "종결",
        player: { slug: i.player.slug, name: nameOf(i.player) },
        source: { url: i.sourceUrl, name: i.sourceName },
      })),
    basis: [
      `경기 결과·선수 기록: FPL 공개 데이터${asOfText ? `, ${asOfText} 기준` : ""}`,
      "순위: FPL 경기 결과로 Touchline이 계산. 승점 → 득실차 → 다득점 → 동률 팀끼리 맞대결 승점 → 맞대결 원정 다득점 순. 공식 순위와 다를 수 있음",
      `표본 부족: 이번 시즌 ${formatInt(squad.minMinutes)}분 미만 출전 (${gw}라운드 × 90분 × ${Math.round(MIN_MINUTES_RATIO * 100)}%, 최소 ${MIN_MINUTES_FLOOR}분)`,
      `경기장·창단·감독: 위키데이터 (커뮤니티 편집${rec.profile ? `, ${formatDate(rec.profile.checkedAt)} 확인` : ""}). 구단 공식 발표로 등록된 감독 교체가 있으면 그것을 우선`,
      "구단은 엠블럼 대신 색상과 이름으로 표시합니다.",
    ],
  };
}
