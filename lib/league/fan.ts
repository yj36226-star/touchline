// 팬 승부예측 집계 (순수 함수). 투표(승·무·패)를 끝난 경기 결과와 견줘 적중률·연속 적중·"모델 격파"를 센다.
// 점수·코인·보상은 없다. 랭킹은 적중률로만 매기고, 표본이 작은 사람은 오르지 않는다.
import { roundTo100, type Outcome } from "./prediction";

export type Pick = Outcome; // "H" 홈 승 · "D" 무승부 · "A" 원정 승

export interface FanMatch {
  id: number;
  gameweek: number | null;
  date: Date;
  homeScore: number | null;
  awayScore: number | null;
}
export interface FanVote {
  userId: number;
  nickname: string;
  matchId: number;
  pick: Pick;
}

/** 표본이 이보다 작으면 시즌 랭킹에 오르지 않는다 */
export const SEASON_MIN_GAMES = 10;
/** 라운드 랭킹에 오르는 최소 경기 수 */
export const ROUND_MIN_GAMES = 3;

export const isPick = (v: unknown): v is Pick =>
  v === "H" || v === "D" || v === "A";

export function resultOf(m: FanMatch): Pick | null {
  if (m.homeScore === null || m.awayScore === null) return null;
  return m.homeScore > m.awayScore
    ? "H"
    : m.homeScore === m.awayScore
      ? "D"
      : "A";
}

export interface Counts {
  H: number;
  D: number;
  A: number;
  total: number;
}
export function countVotes(votes: { pick: Pick }[]): Counts {
  const c: Counts = { H: 0, D: 0, A: 0, total: 0 };
  for (const v of votes) {
    c[v.pick] += 1;
    c.total += 1;
  }
  return c;
}

/** 합이 100인 정수 비율. 투표가 없으면 null */
export function fanPercents(
  c: Counts,
): { home: number; draw: number; away: number } | null {
  if (c.total === 0) return null;
  const [home, draw, away] = roundTo100(
    c.H / c.total,
    c.D / c.total,
    c.A / c.total,
  );
  return { home, draw, away };
}

/** 가장 많이 고른 쪽. 동률이면 null */
export function majorityPick(c: Counts): Pick | null {
  if (c.total === 0) return null;
  const top = Math.max(c.H, c.D, c.A);
  const tops = (["H", "D", "A"] as const).filter((k) => c[k] === top);
  return tops.length === 1 ? tops[0] : null;
}

export interface FanRow {
  userId: number;
  nickname: string;
  hits: number;
  total: number;
  rate: number;
  /** 같은 경기에서 터치라인 모델이 맞힌 수 */
  modelHits: number;
  vs: "beat" | "tie" | "behind";
  streak: number;
}

export interface BoardOpts {
  matches: FanMatch[];
  votes: FanVote[];
  /** 터치라인 모델의 예상 결과 (예측 못 한 경기는 null) */
  modelPick: (matchId: number) => Pick | null;
  /** 라운드 랭킹이면 그 라운드, 시즌이면 null */
  gameweek: number | null;
}

/** 끝난 경기만 센다. 정렬: 적중률 → 경기 수 → 닉네임. 표본이 모자라면 rows 에서 빠지고 `all` 에는 남는다 */
export function buildFanBoard(o: BoardOpts): {
  rows: FanRow[];
  all: Map<number, FanRow>;
  modelHits: number;
  modelTotal: number;
} {
  const byId = new Map(o.matches.map((m) => [m.id, m]));
  const per = new Map<
    number,
    {
      nickname: string;
      games: { date: number; hit: boolean; modelHit: boolean | null }[];
    }
  >();
  for (const v of o.votes) {
    const m = byId.get(v.matchId);
    if (!m) continue;
    const res = resultOf(m);
    if (res === null) continue;
    if (o.gameweek !== null && m.gameweek !== o.gameweek) continue;
    const mp = o.modelPick(m.id);
    const e = per.get(v.userId) ?? { nickname: v.nickname, games: [] };
    e.games.push({
      date: m.date.getTime(),
      hit: v.pick === res,
      modelHit: mp === null ? null : mp === res,
    });
    per.set(v.userId, e);
  }
  const all = new Map<number, FanRow>();
  for (const [userId, e] of per) {
    const games = e.games.sort((a, b) => b.date - a.date);
    const hits = games.filter((g) => g.hit).length;
    const comparable = games.filter((g) => g.modelHit !== null);
    const mine = comparable.filter((g) => g.hit).length;
    const modelHits = comparable.filter((g) => g.modelHit).length;
    let streak = 0;
    for (const g of games) {
      if (!g.hit) break;
      streak += 1;
    }
    all.set(userId, {
      userId,
      nickname: e.nickname,
      hits,
      total: games.length,
      rate: games.length ? hits / games.length : 0,
      modelHits,
      vs: mine > modelHits ? "beat" : mine === modelHits ? "tie" : "behind",
      streak,
    });
  }
  const min = o.gameweek === null ? SEASON_MIN_GAMES : ROUND_MIN_GAMES;
  const rows = [...all.values()]
    .filter((r) => r.total >= min)
    .sort(
      (a, b) =>
        b.rate - a.rate ||
        b.total - a.total ||
        a.nickname.localeCompare(b.nickname, "ko"),
    );
  // 같은 경기에서 모델이 맞힌 수 (경기별 한 번씩)
  const seen = new Set(o.votes.map((v) => v.matchId));
  let modelHits = 0;
  let modelTotal = 0;
  for (const id of seen) {
    const m = byId.get(id);
    if (!m) continue;
    const res = resultOf(m);
    if (res === null || (o.gameweek !== null && m.gameweek !== o.gameweek))
      continue;
    const mp = o.modelPick(id);
    if (mp === null) continue;
    modelTotal += 1;
    if (mp === res) modelHits += 1;
  }
  return { rows, all, modelHits, modelTotal };
}

/** 투표를 바꿀 수 있는 경기인가: 킥오프 전, 점수 없음 */
export const canVote = (m: Pick2, now: Date) =>
  m.homeScore === null && m.date.getTime() > now.getTime();
type Pick2 = { date: Date; homeScore: number | null };
