// 순위표 계산 (순수 함수, Phase 1c). 이미 받은 FPL fixtures(→ Match) 결과만으로 계산한다. 외부 호출 없음.
// 화면(구단 페이지·홈)과 스크립트가 같이 쓰도록 lib/league 에 둔다. DB 를 몰라도 되게 입력은 최소 모양만 받는다.
//
// 순위 기준 (프리미어리그 규정 순서):
//   1) 승점 2) 득실차 3) 다득점 4) 동률 팀끼리 맞대결 승점 5) 동률 팀끼리 맞대결 원정 다득점
//   그래도 같으면 규정상 플레이오프 대상이라 순위를 가를 수 없다 → 같은 순위(rank)로 두고 tiedWith 에 표시,
//   표시 순서만 구단 이름순으로 고정한다.
// 경기 결과는 finished(확정)인 경기만 센다. 진행 중·잠정(provisional) 결과는 넣지 않는다.

export interface StandingsMatch {
  homeClubId: number;
  awayClubId: number;
  homeScore: number | null;
  awayScore: number | null;
  finished: boolean;
  /** 최근 경기 흐름(form) 정렬용. 없으면 입력 순서를 쓴다 */
  date?: Date | string | null;
  /** 라운드 (upToGameweek 거를 때) */
  gameweek?: number | null;
}

export interface StandingsClub {
  id: number;
  /** 동률 표시 순서용 이름 (예: 영어 이름) */
  name: string;
}

export type FormResult = "W" | "D" | "L";

export interface StandingsRow {
  /** 1부터. 완전 동률(규정상 플레이오프)이면 같은 순위 */
  rank: number;
  clubId: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** 최근 경기부터 최대 formLength 경기 결과 */
  form: FormResult[];
  /** 모든 기준이 같아 순위를 가를 수 없는 팀들 (자기 자신 제외). 보통 빈 배열 */
  tiedWith: number[];
}

export interface StandingsOptions {
  /** 이 라운드까지만 센다 (포함) */
  upToGameweek?: number;
  /** 이 시각 전(포함) 경기만 센다 */
  upTo?: Date;
  /** form 에 담을 최근 경기 수. 기본 5 */
  formLength?: number;
}

export const POINTS = { win: 3, draw: 1, loss: 0 } as const;

const timeOf = (d: Date | string | null | undefined) =>
  d ? new Date(d).getTime() : NaN;

/** 확정 경기이고 스코어가 있는지 */
export function isCountable(
  m: StandingsMatch,
): m is StandingsMatch & { homeScore: number; awayScore: number } {
  return (
    m.finished && Number.isInteger(m.homeScore) && Number.isInteger(m.awayScore)
  );
}

function emptyRow(clubId: number): StandingsRow {
  return {
    rank: 0,
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
    form: [],
    tiedWith: [],
  };
}

function apply(row: StandingsRow, gf: number, ga: number) {
  row.played++;
  row.goalsFor += gf;
  row.goalsAgainst += ga;
  row.goalDifference = row.goalsFor - row.goalsAgainst;
  if (gf > ga) {
    row.won++;
    row.points += POINTS.win;
  } else if (gf === ga) {
    row.drawn++;
    row.points += POINTS.draw;
  } else {
    row.lost++;
    row.points += POINTS.loss;
  }
}

/** 동률 팀끼리의 맞대결 승점·원정 득점 */
function headToHead(
  group: number[],
  matches: (StandingsMatch & { homeScore: number; awayScore: number })[],
) {
  const set = new Set(group);
  const pts = new Map(group.map((id) => [id, 0]));
  const awayGoals = new Map(group.map((id) => [id, 0]));
  for (const m of matches) {
    if (!set.has(m.homeClubId) || !set.has(m.awayClubId)) continue;
    const h =
      m.homeScore > m.awayScore
        ? POINTS.win
        : m.homeScore === m.awayScore
          ? POINTS.draw
          : POINTS.loss;
    const a =
      m.awayScore > m.homeScore
        ? POINTS.win
        : m.homeScore === m.awayScore
          ? POINTS.draw
          : POINTS.loss;
    pts.set(m.homeClubId, pts.get(m.homeClubId)! + h);
    pts.set(m.awayClubId, pts.get(m.awayClubId)! + a);
    awayGoals.set(m.awayClubId, awayGoals.get(m.awayClubId)! + m.awayScore);
  }
  return { pts, awayGoals };
}

/**
 * 순위표를 계산한다. clubs 에 있는 구단만 표에 나온다(경기가 없어도 0 으로 나온다).
 * clubs 에 없는 구단이 낀 경기는 무시한다.
 */
export function computeStandings(
  clubs: StandingsClub[],
  matches: StandingsMatch[],
  opts: StandingsOptions = {},
): StandingsRow[] {
  const formLength = opts.formLength ?? 5;
  const ids = new Set(clubs.map((c) => c.id));
  const nameOf = new Map(clubs.map((c) => [c.id, c.name]));
  const rows = new Map(clubs.map((c) => [c.id, emptyRow(c.id)]));

  const counted = matches
    .filter(isCountable)
    .filter((m) => ids.has(m.homeClubId) && ids.has(m.awayClubId))
    .filter(
      (m) =>
        opts.upToGameweek === undefined ||
        (m.gameweek ?? Infinity) <= opts.upToGameweek,
    )
    .filter((m) => !opts.upTo || timeOf(m.date) <= opts.upTo.getTime());

  // 날짜순 (날짜가 없으면 입력 순서 유지) → form 은 마지막 N경기를 거꾸로
  const ordered = counted
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ta = timeOf(a.m.date);
      const tb = timeOf(b.m.date);
      if (Number.isNaN(ta) || Number.isNaN(tb) || ta === tb) return a.i - b.i;
      return ta - tb;
    });
  const results = new Map<number, FormResult[]>(clubs.map((c) => [c.id, []]));
  for (const { m } of ordered) {
    apply(rows.get(m.homeClubId)!, m.homeScore, m.awayScore);
    apply(rows.get(m.awayClubId)!, m.awayScore, m.homeScore);
    const r = (gf: number, ga: number): FormResult =>
      gf > ga ? "W" : gf === ga ? "D" : "L";
    results.get(m.homeClubId)!.push(r(m.homeScore, m.awayScore));
    results.get(m.awayClubId)!.push(r(m.awayScore, m.homeScore));
  }
  for (const [id, list] of results)
    rows.get(id)!.form = list.slice(-formLength).reverse();

  // 1~3차 기준으로 묶고, 묶음 안에서 맞대결로 가른다
  const key = (r: StandingsRow) =>
    `${r.points}|${r.goalDifference}|${r.goalsFor}`;
  const primary = [...rows.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDifference - a.goalDifference ||
      b.goalsFor - a.goalsFor,
  );
  const final: StandingsRow[] = [];
  for (let i = 0; i < primary.length;) {
    let j = i;
    while (j < primary.length && key(primary[j]) === key(primary[i])) j++;
    const group = primary.slice(i, j);
    if (group.length === 1) final.push(group[0]);
    else {
      const { pts, awayGoals } = headToHead(
        group.map((r) => r.clubId),
        counted,
      );
      group.sort(
        (a, b) =>
          pts.get(b.clubId)! - pts.get(a.clubId)! ||
          awayGoals.get(b.clubId)! - awayGoals.get(a.clubId)! ||
          (nameOf.get(a.clubId)! < nameOf.get(b.clubId)!
            ? -1
            : nameOf.get(a.clubId)! > nameOf.get(b.clubId)!
              ? 1
              : a.clubId - b.clubId),
      );
      for (const r of group) {
        r.tiedWith = group
          .filter(
            (o) =>
              o !== r &&
              pts.get(o.clubId) === pts.get(r.clubId) &&
              awayGoals.get(o.clubId) === awayGoals.get(r.clubId),
          )
          .map((o) => o.clubId);
      }
      final.push(...group);
    }
    i = j;
  }
  final.forEach((r, idx) => {
    const prev = final[idx - 1];
    r.rank = prev && r.tiedWith.includes(prev.clubId) ? prev.rank : idx + 1;
  });
  return final;
}
