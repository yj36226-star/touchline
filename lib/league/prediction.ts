// 승부예측 계산 (순수 함수). 이미 치른 경기의 점수만 쓰는 "푸아송 득점 모델"이다.
//   1) 구단마다 공격력·수비력 지수(리그 평균=1)를 시즌 전체 + 홈/원정 따로 + 최근 5경기로 만든다.
//   2) 경기 수가 적을수록 평균(1)쪽으로 끌어당긴다 (표본이 작을 때 한쪽으로 쏠리지 않게).
//   3) 두 구단의 기대 득점을 만들고, 득점 분포(푸아송)를 겹쳐 승·무·패 확률을 구한다.
// 배당·베팅 정보는 쓰지 않는다. 결과는 "추정"이며 틀릴 수 있다.

export interface PredMatch {
  date: Date;
  homeClubId: number;
  awayClubId: number;
  homeScore: number | null;
  awayScore: number | null;
  finished: boolean;
}

/** 점수가 확정됐다고 보는 경기: FPL 확정이거나, 점수가 있고 킥오프 2시간 10분이 지난 경기 */
export function isDone(m: PredMatch, now: Date): boolean {
  if (m.homeScore === null || m.awayScore === null) return false;
  return m.finished || now.getTime() - m.date.getTime() > 130 * 60 * 1000;
}

/** 표본이 적을수록 1(평균)로 끌어당기는 힘. 경기 수가 이 값과 같으면 반반 */
const SHRINK_GAMES = 5;
/** 홈/원정 따로 본 값과 전체 값을 섞는 비율 */
const SPLIT_WEIGHT = 0.5;
/** 최근 5경기 값과 시즌 값을 섞는 비율 (최근 쪽) */
const RECENT_WEIGHT = 0.3;
const RECENT_GAMES = 5;
const MAX_GOALS = 8;

interface Game {
  home: boolean;
  scored: number;
  conceded: number;
}

export interface TeamForm {
  clubId: number;
  games: number;
  /** 경기당 득점·실점 (시즌, 홈/원정 구분 없이) */
  goalsForPerGame: number | null;
  goalsAgainstPerGame: number | null;
  /** 이 경기 장소(홈이면 홈 경기만)의 경기당 득점·실점 */
  venueGames: number;
  venueForPerGame: number | null;
  venueAgainstPerGame: number | null;
  /** 최근 5경기, 오래된 것 → 최근 순 ("W"|"D"|"L") */
  last5: ("W" | "D" | "L")[];
  /** 지수: 1보다 크면 리그 평균보다 공격이 강함 / 수비는 1보다 작을수록 실점이 적음 */
  attack: number;
  defense: number;
}

export interface Prediction {
  homeWin: number; // 0~100 정수, 세 값의 합 100
  draw: number;
  awayWin: number;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  /** 가장 가능성이 큰 점수 */
  likelyScore: { home: number; away: number; percent: number };
  home: TeamForm;
  away: TeamForm;
  leagueHomeGoals: number;
  leagueAwayGoals: number;
  /** 두 구단 중 적게 뛴 쪽의 경기 수 (표본) */
  sampleGames: number;
  confidence: "low" | "mid";
  homeAdvantage: number;
}

function shrink(value: number, n: number): number {
  return (value * n + 1 * SHRINK_GAMES) / (n + SHRINK_GAMES);
}

function gamesOf(clubId: number, matches: PredMatch[]): Game[] {
  const out: Game[] = [];
  for (const m of matches) {
    if (m.homeClubId === clubId)
      out.push({
        home: true,
        scored: m.homeScore as number,
        conceded: m.awayScore as number,
      });
    else if (m.awayClubId === clubId)
      out.push({
        home: false,
        scored: m.awayScore as number,
        conceded: m.homeScore as number,
      });
  }
  return out;
}

const avg = (xs: number[]): number | null =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function formOf(
  clubId: number,
  venueHome: boolean,
  done: PredMatch[],
  lgHome: number,
  lgAway: number,
): TeamForm {
  const games = gamesOf(clubId, done); // done 은 날짜 순
  const venue = games.filter((g) => g.home === venueHome);
  const recent = games.slice(-RECENT_GAMES);
  const lgAvgGoals = (lgHome + lgAway) / 2;
  // 지수 = (기준이 되는 경기당 값) / 리그 평균 (경기 수가 적으면 1 쪽으로)
  const rel = (gs: Game[], pick: (g: Game) => number, base: number) => {
    const v = avg(gs.map(pick));
    return v === null || base <= 0 ? 1 : shrink(v / base, gs.length);
  };
  // 홈/원정 구분의 기준: 이 구단이 홈이면 득점은 "홈 득점 평균", 실점은 "원정 득점 평균"과 견준다.
  const venueBaseFor = venueHome ? lgHome : lgAway;
  const venueBaseAgainst = venueHome ? lgAway : lgHome;
  const atkSeason = rel(games, (g) => g.scored, lgAvgGoals);
  const defSeason = rel(games, (g) => g.conceded, lgAvgGoals);
  const atkVenue = rel(venue, (g) => g.scored, venueBaseFor);
  const defVenue = rel(venue, (g) => g.conceded, venueBaseAgainst);
  const atkRecent = rel(recent, (g) => g.scored, lgAvgGoals);
  const defRecent = rel(recent, (g) => g.conceded, lgAvgGoals);
  const mix = (season: number, split: number, rec: number) =>
    (1 - RECENT_WEIGHT) * ((1 - SPLIT_WEIGHT) * season + SPLIT_WEIGHT * split) +
    RECENT_WEIGHT * rec;
  return {
    clubId,
    games: games.length,
    goalsForPerGame: avg(games.map((g) => g.scored)),
    goalsAgainstPerGame: avg(games.map((g) => g.conceded)),
    venueGames: venue.length,
    venueForPerGame: avg(venue.map((g) => g.scored)),
    venueAgainstPerGame: avg(venue.map((g) => g.conceded)),
    last5: recent.map((g) =>
      g.scored > g.conceded ? "W" : g.scored === g.conceded ? "D" : "L",
    ),
    attack: mix(atkSeason, atkVenue, atkRecent),
    defense: mix(defSeason, defVenue, defRecent),
  };
}

function poissonRow(lambda: number): number[] {
  const p: number[] = [Math.exp(-lambda)];
  for (let k = 1; k <= MAX_GOALS; k++) p.push((p[k - 1] * lambda) / k);
  return p;
}

/** 합이 100이 되도록 가장 큰 나머지 방식으로 반올림 */
export function roundTo100(
  a: number,
  b: number,
  c: number,
): [number, number, number] {
  const raw = [a, b, c].map((x) => x * 100);
  const floor = raw.map(Math.floor);
  let left = 100 - floor.reduce((x, y) => x + y, 0);
  const order = raw
    .map((v, i) => [v - Math.floor(v), i] as const)
    .sort((x, y) => y[0] - x[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floor[i] += 1;
    left -= 1;
  }
  return [floor[0], floor[1], floor[2]];
}

/**
 * `homeId`(홈) vs `awayId`(원정) 예측. `matches` 는 모든 경기, 이 안에서 `before` 이전에 점수가 확정된 경기만 쓴다.
 * 쓸 경기가 너무 적으면(리그 전체 10경기 미만) null.
 */
export function predictMatch(
  homeId: number,
  awayId: number,
  matches: PredMatch[],
  before: Date,
  now: Date = before,
): Prediction | null {
  const done = matches
    .filter((m) => m.date.getTime() < before.getTime() && isDone(m, now))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  if (done.length < 10) return null;
  const lgHome =
    done.reduce((s, m) => s + (m.homeScore as number), 0) / done.length || 1.4;
  const lgAway =
    done.reduce((s, m) => s + (m.awayScore as number), 0) / done.length || 1.1;
  const home = formOf(homeId, true, done, lgHome, lgAway);
  const away = formOf(awayId, false, done, lgHome, lgAway);
  // 홈 구단 기대 득점 = 홈 평균 × 홈 공격력 × 원정 구단 수비 지수 (수비 지수는 "실점이 평균의 몇 배" → 클수록 약함)
  const lamH = lgHome * home.attack * away.defense;
  const lamA = lgAway * away.attack * home.defense;
  const ph = poissonRow(lamH);
  const pa = poissonRow(lamA);
  let w = 0;
  let d = 0;
  let l = 0;
  let best = { home: 0, away: 0, p: -1 };
  let total = 0;
  for (let i = 0; i <= MAX_GOALS; i++) {
    for (let j = 0; j <= MAX_GOALS; j++) {
      const p = ph[i] * pa[j];
      total += p;
      if (i > j) w += p;
      else if (i === j) d += p;
      else l += p;
      if (p > best.p) best = { home: i, away: j, p };
    }
  }
  const [hw, dr, aw] = roundTo100(w / total, d / total, l / total);
  const sample = Math.min(home.games, away.games);
  return {
    homeWin: hw,
    draw: dr,
    awayWin: aw,
    expectedHomeGoals: lamH,
    expectedAwayGoals: lamA,
    likelyScore: {
      home: best.home,
      away: best.away,
      percent: Math.round((best.p / total) * 100),
    },
    home,
    away,
    leagueHomeGoals: lgHome,
    leagueAwayGoals: lgAway,
    sampleGames: sample,
    confidence: sample < 8 ? "low" : "mid",
    homeAdvantage: lgHome / lgAway,
  };
}

export type Outcome = "H" | "D" | "A";
export const outcomeOf = (p: Prediction): Outcome =>
  p.homeWin >= p.draw && p.homeWin >= p.awayWin
    ? "H"
    : p.awayWin >= p.draw
      ? "A"
      : "D";

/** 지난 경기 되짚기: 각 경기를 "그 경기 직전까지의 기록"만으로 예측해 승·무·패 방향이 맞은 비율. 시즌 초반(쓸 경기 10 미만)은 건너뜀 */
export function backtest(
  matches: PredMatch[],
  now: Date,
): {
  games: number;
  hits: number;
  hitRate: number | null;
  baselineHomeRate: number | null;
} {
  let games = 0;
  let hits = 0;
  let homeWins = 0;
  for (const m of matches) {
    if (!isDone(m, now)) continue;
    const pred = predictMatch(m.homeClubId, m.awayClubId, matches, m.date, now);
    if (!pred) continue;
    games += 1;
    const actual: Outcome =
      (m.homeScore as number) > (m.awayScore as number)
        ? "H"
        : m.homeScore === m.awayScore
          ? "D"
          : "A";
    if (actual === "H") homeWins += 1;
    if (outcomeOf(pred) === actual) hits += 1;
  }
  return {
    games,
    hits,
    hitRate: games ? hits / games : null,
    baselineHomeRate: games ? homeWins / games : null,
  };
}
