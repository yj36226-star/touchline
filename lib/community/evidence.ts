// 근거 카드 (Phase 9, C 분석 노트 · A 글쓰기 선택 기능).
// 사용자는 선수·지표만 고른다. 숫자는 여기서 터치라인 DB(FplSeasonStat)와 분석 모듈(computePercentiles)로 계산해 채운다.
// 저장된 카드는 붙인 순간의 수치로 고정된다. "지금 수치 보기"는 getCurrentEvidence 로 다시 계산한다.
import {
  computePercentiles,
  positionMetrics,
  toSeasonContext,
  toSeasonStatLine,
  type MetricKey,
  type MetricPercentile,
  type PlayerPercentiles,
  type SeasonContext,
  type SeasonStatLine,
} from "../analysis";
import type { DbOrTx } from "./core";
import type { EvidencePick } from "./rules";

export interface EvidenceSnapshot {
  playerId: number;
  playerName: string;
  metricKey: MetricKey;
  label: string;
  value: number | null;
  display: string;
  percentile: number | null;
  poolMean: number | null;
  poolMeanDisplay: string;
  poolSize: number;
  poolDescription: string;
  minutes: number;
  lowSample: boolean;
  ratingWithheld: boolean;
  season: string;
  asOf: Date;
}

export type EvidenceOption = Pick<
  EvidenceSnapshot,
  | "metricKey"
  | "label"
  | "display"
  | "percentile"
  | "lowSample"
  | "ratingWithheld"
>;

export interface EvidenceCardView extends EvidenceSnapshot {
  id: number;
  /** 글 안 순서 (근거1 = 0) */
  position: number;
}

/** 근거 카드 계산에 필요한 리그 비교군. 한 번 읽어 여러 카드에 쓴다 */
export interface LeagueSnapshot {
  season: string;
  lines: SeasonStatLine[];
  ctx: SeasonContext;
  snapshotAt: Date;
}

const STAT_SELECT = {
  fplId: true,
  position: true,
  minutes: true,
  starts: true,
  goals: true,
  assists: true,
  xg: true,
  xa: true,
  xgi: true,
  yellowCards: true,
  redCards: true,
  cleanSheets: true,
  goalsConceded: true,
  saves: true,
  tackles: true,
  recoveries: true,
  clearancesBlocksInterceptions: true,
  defensiveContribution: true,
  snapshotAt: true,
  season: true,
} as const;

export async function loadLeagueSnapshot(
  db: DbOrTx,
): Promise<LeagueSnapshot | null> {
  const latest = await db.fplSeasonStat.findFirst({
    orderBy: { season: "desc" },
    select: { season: true },
  });
  if (!latest) return null;
  const [rows, finished] = await Promise.all([
    db.fplSeasonStat.findMany({
      where: { season: latest.season },
      select: STAT_SELECT,
    }),
    db.match.findMany({
      where: { finished: true },
      select: { gameweek: true },
    }),
  ]);
  if (rows.length === 0) return null;
  const snapshotAt = rows.reduce(
    (max, r) => (r.snapshotAt > max ? r.snapshotAt : max),
    rows[0].snapshotAt,
  );
  return {
    season: latest.season,
    lines: rows.map(toSeasonStatLine),
    ctx: toSeasonContext(
      latest.season,
      finished.map((m) => m.gameweek),
      snapshotAt,
    ),
    snapshotAt,
  };
}

async function playerPercentiles(
  db: DbOrTx,
  league: LeagueSnapshot,
  playerId: number,
) {
  const player = await db.player.findUnique({
    where: { id: playerId },
    select: { id: true, fplId: true, nameKo: true, nameEn: true },
  });
  if (!player?.fplId) return null;
  const line = league.lines.find((l) => l.fplId === player.fplId);
  if (!line) return null;
  return { player, pp: computePercentiles(line, league.lines, league.ctx) };
}

function toSnapshot(
  player: { id: number; nameKo: string | null; nameEn: string },
  pp: PlayerPercentiles,
  m: MetricPercentile,
  league: LeagueSnapshot,
): EvidenceSnapshot {
  return {
    playerId: player.id,
    playerName: player.nameKo ?? player.nameEn,
    metricKey: m.key,
    label: m.label,
    value: m.value,
    display: m.display,
    percentile: m.percentile,
    poolMean: m.poolMean,
    poolMeanDisplay: m.poolMeanDisplay,
    poolSize: m.poolSize,
    poolDescription: pp.pool.description,
    minutes: pp.sample.minutes,
    lowSample: pp.sample.lowSample,
    ratingWithheld: pp.ratingWithheld,
    season: league.season,
    asOf: league.snapshotAt,
  };
}

/** 그 선수 포지션에서 고를 수 있는 지표와 지금 수치 */
export async function listEvidenceOptions(
  db: DbOrTx,
  playerId: number,
  league?: LeagueSnapshot | null,
): Promise<EvidenceOption[]> {
  const lg = league === undefined ? await loadLeagueSnapshot(db) : league;
  if (!lg) return [];
  const r = await playerPercentiles(db, lg, playerId);
  if (!r) return [];
  return r.pp.metrics.map((m) => {
    const s = toSnapshot(r.player, r.pp, m, lg);
    return {
      metricKey: s.metricKey,
      label: s.label,
      display: s.display,
      percentile: s.percentile,
      lowSample: s.lowSample,
      ratingWithheld: s.ratingWithheld,
    };
  });
}

/** 선수·지표 → 지금 수치 스냅숏. 선수·기록이 없거나 그 포지션 지표가 아니면 null */
export async function buildEvidenceSnapshot(
  db: DbOrTx,
  pick: EvidencePick,
  league?: LeagueSnapshot | null,
): Promise<EvidenceSnapshot | null> {
  const lg = league === undefined ? await loadLeagueSnapshot(db) : league;
  if (!lg) return null;
  const r = await playerPercentiles(db, lg, pick.playerId);
  if (!r) return null;
  if (!(positionMetrics(r.pp.position) as string[]).includes(pick.metricKey))
    return null;
  const m = r.pp.metrics.find((x) => x.key === pick.metricKey);
  return m ? toSnapshot(r.player, r.pp, m, lg) : null;
}

/** 여러 개를 한 번에 (리그 비교군은 한 번만 읽는다). 하나라도 안 되면 null */
export async function buildEvidenceSnapshots(
  db: DbOrTx,
  picks: EvidencePick[],
): Promise<EvidenceSnapshot[] | null> {
  if (picks.length === 0) return [];
  const lg = await loadLeagueSnapshot(db);
  if (!lg) return null;
  const out: EvidenceSnapshot[] = [];
  for (const p of picks) {
    const s = await buildEvidenceSnapshot(db, p, lg);
    if (!s) return null;
    out.push(s);
  }
  return out;
}

/** 저장할 행 (postId 또는 commentId 는 부르는 쪽이 붙인다) */
export function snapshotRow(s: EvidenceSnapshot, position: number) {
  return {
    position,
    playerId: s.playerId,
    metricKey: s.metricKey,
    label: s.label,
    value: s.value,
    display: s.display,
    percentile: s.percentile,
    poolMean: s.poolMean,
    poolMeanDisplay: s.poolMeanDisplay,
    poolSize: s.poolSize,
    poolDescription: s.poolDescription,
    minutes: s.minutes,
    lowSample: s.lowSample,
    ratingWithheld: s.ratingWithheld,
    season: s.season,
    asOf: s.asOf,
  };
}

export const EVIDENCE_CARD_SELECT = {
  id: true,
  position: true,
  playerId: true,
  metricKey: true,
  label: true,
  value: true,
  display: true,
  percentile: true,
  poolMean: true,
  poolMeanDisplay: true,
  poolSize: true,
  poolDescription: true,
  minutes: true,
  lowSample: true,
  ratingWithheld: true,
  season: true,
  asOf: true,
  player: { select: { nameKo: true, nameEn: true } },
} as const;

type CardRow = {
  id: number;
  position: number;
  playerId: number;
  metricKey: string;
  label: string;
  value: number | null;
  display: string;
  percentile: number | null;
  poolMean: number | null;
  poolMeanDisplay: string;
  poolSize: number;
  poolDescription: string;
  minutes: number;
  lowSample: boolean;
  ratingWithheld: boolean;
  season: string;
  asOf: Date;
  player: { nameKo: string | null; nameEn: string };
};

export function toCardView(c: CardRow): EvidenceCardView {
  const { player, ...rest } = c;
  return {
    ...rest,
    metricKey: rest.metricKey as MetricKey,
    playerName: player.nameKo ?? player.nameEn,
  };
}

/** "지금 수치 보기": 저장된 카드의 선수·지표로 다시 계산 (저장된 값은 바꾸지 않는다) */
export async function getCurrentEvidence(
  db: DbOrTx,
  cardId: number,
): Promise<EvidenceSnapshot | null> {
  const card = await db.evidenceCard.findUnique({
    where: { id: cardId },
    select: { playerId: true, metricKey: true },
  });
  if (!card) return null;
  return buildEvidenceSnapshot(db, {
    playerId: card.playerId,
    metricKey: card.metricKey,
  });
}
