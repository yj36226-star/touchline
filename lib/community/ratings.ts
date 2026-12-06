// 경기 후 평점 (Phase 9, B). 1~10 + 한 줄 평 60자. 경기 종료 30분 뒤 열려 72시간 뒤 닫힌다.
// (경기, 선수, 회원) 하나에 1표, 닫히기 전까지 고칠 수 있다. 경기에 뛴 선수(1분 이상)만 받는다.
// 팬 평점은 분석이 아니다: 선수 분석 함수(lib/analysis)는 이 표를 읽지 않는다.
import { BIG6_SHORT_NAMES } from "../sources/clubs";
import {
  MATCH_LENGTH_MIN,
  RATING_CLOSE_AFTER_HOURS,
  RATING_MIN_MINUTES,
  RATING_OPEN_AFTER_MIN,
  SYSTEM_ACTOR_NAME,
} from "./config";
import { audit, formatKst, type Db, type DbOrTx } from "./core";
import { requireWriter, type Viewer } from "./auth";
import { hiddenReasonLabel } from "./labels";
import { moderateText } from "./moderation";
import { toTextSegments, type TextSegment } from "./render";
import { fail, FAILURES, ok, type Result } from "./result";
import { fieldErrorsOf, ratingsInputSchema, type RatingsInput } from "./rules";

const BIG6 = BIG6_SHORT_NAMES as readonly string[];

export interface RatingWindow {
  state: "before" | "open" | "closed";
  /** 추정 종료 시각 = 킥오프 + 120분 */
  endsAt: Date;
  opensAt: Date;
  closesAt: Date;
}

/** 열림·닫힘 (순수). 경기가 끝났다는 표시(finished)가 없으면 시각과 상관없이 열지 않는다 */
export function ratingWindow(
  match: { date: Date; finished: boolean },
  now: Date,
): RatingWindow {
  const endsAt = new Date(match.date.getTime() + MATCH_LENGTH_MIN * 60 * 1000);
  const opensAt = new Date(
    endsAt.getTime() + RATING_OPEN_AFTER_MIN * 60 * 1000,
  );
  const closesAt = new Date(
    endsAt.getTime() + RATING_CLOSE_AFTER_HOURS * 60 * 60 * 1000,
  );
  let state: RatingWindow["state"];
  if (now >= closesAt) state = "closed";
  else if (!match.finished || now < opensAt) state = "before";
  else state = "open";
  return { state, endsAt, opensAt, closesAt };
}

export interface RatingCommentView {
  ratingId: number;
  nickname: string | null;
  score: number;
  /** 가려졌으면 null (본인에게는 보임) */
  comment: string | null;
  commentSegments: TextSegment[];
  hidden: null | { reasonLabel: string };
  likeCount: number;
  createdAt: Date;
  viewer: { isAuthor: boolean; liked: boolean };
}

export interface RatingPlayerRow {
  playerId: number;
  name: string;
  position: string;
  positionDetail: string | null;
  minutes: number;
  /** 이 경기 xG + xA (없으면 null) */
  xgi: number | null;
  /** 소수 1자리. 0명이면 null */
  fanAverage: number | null;
  count: number;
  /** 1점~10점 인원 (길이 10) */
  distribution: number[];
  topComment: RatingCommentView | null;
}

interface ClubLite {
  id: number;
  nameKo: string;
  shortName: string;
}

export interface RatingMatchItem {
  matchId: number;
  gameweek: number | null;
  date: Date;
  home: ClubLite;
  away: ClubLite;
  homeScore: number | null;
  awayScore: number | null;
  window: RatingWindow;
  participants: number;
}

const CLUB_SELECT = { id: true, nameKo: true, shortName: true } as const;

/** 라운드별 빅6 경기. gameweek 를 안 주면 끝난 경기가 있는 가장 최근 라운드 */
export async function listRatingMatches(
  db: DbOrTx,
  opts: { gameweek?: number; now?: Date } = {},
): Promise<{ gameweek: number | null; matches: RatingMatchItem[] }> {
  const now = opts.now ?? new Date();
  const big6Where = {
    OR: [
      { homeClub: { shortName: { in: [...BIG6] } } },
      { awayClub: { shortName: { in: [...BIG6] } } },
    ],
  };
  let gameweek = opts.gameweek ?? null;
  if (gameweek === null) {
    const latest = await db.match.findFirst({
      where: { finished: true, ...big6Where },
      orderBy: { date: "desc" },
      select: { gameweek: true },
    });
    gameweek = latest?.gameweek ?? null;
  }
  if (gameweek === null) return { gameweek: null, matches: [] };
  const rows = await db.match.findMany({
    where: { gameweek, ...big6Where },
    orderBy: { date: "asc" },
    select: {
      id: true,
      gameweek: true,
      date: true,
      finished: true,
      homeScore: true,
      awayScore: true,
      homeClub: { select: CLUB_SELECT },
      awayClub: { select: CLUB_SELECT },
    },
  });
  const ids = rows.map((r) => r.id);
  const parts = ids.length
    ? await db.matchRating.groupBy({
        by: ["matchId", "userId"],
        where: { matchId: { in: ids } },
      })
    : [];
  const partCount = new Map<number, number>();
  for (const p of parts)
    partCount.set(p.matchId, (partCount.get(p.matchId) ?? 0) + 1);
  return {
    gameweek,
    matches: rows.map((r) => ({
      matchId: r.id,
      gameweek: r.gameweek,
      date: r.date,
      home: r.homeClub,
      away: r.awayClub,
      homeScore: r.homeScore,
      awayScore: r.awayScore,
      window: ratingWindow(r, now),
      participants: partCount.get(r.id) ?? 0,
    })),
  };
}

/** 평점 받을 선수: 그 경기 FPL 기록 출전 RATING_MIN_MINUTES(1분) 이상 = 뛴 선수 전원 */
async function eligiblePlayers(db: DbOrTx, matchId: number) {
  return db.playerMatchStat.findMany({
    where: { matchId, source: "fpl", minutes: { gte: RATING_MIN_MINUTES } },
    select: {
      playerId: true,
      minutes: true,
      xg: true,
      xa: true,
      clubId: true,
      player: {
        select: {
          nameKo: true,
          nameEn: true,
          position: true,
          positionDetail: true,
          currentClubId: true,
        },
      },
    },
    orderBy: { minutes: "desc" },
  });
}

async function ratingLikeCounts(db: DbOrTx, ids: number[]) {
  if (!ids.length) return new Map<number, number>();
  const rows = await db.like.groupBy({
    by: ["targetId"],
    where: { targetType: "rating", targetId: { in: ids } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.targetId, r._count._all]));
}

type RatingRow = {
  id: number;
  userId: number;
  playerId: number;
  score: number;
  comment: string | null;
  commentStatus: "public" | "hidden" | "deleted";
  commentHiddenReason: string | null;
  createdAt: Date;
  user: { nickname: string; status: string } | null; // 탈퇴하면 null
};

function toCommentView(
  r: RatingRow,
  likes: Map<number, number>,
  viewerId: number | null,
  likedSet: Set<number>,
): RatingCommentView {
  const isAuthor = viewerId !== null && r.userId === viewerId;
  const visible =
    r.comment !== null &&
    (r.commentStatus === "public" ||
      (r.commentStatus === "hidden" && isAuthor));
  return {
    ratingId: r.id,
    nickname: !r.user || r.user.status === "withdrawn" ? null : r.user.nickname,
    score: r.score,
    comment: visible ? r.comment : null,
    commentSegments: visible && r.comment ? toTextSegments(r.comment) : [],
    hidden:
      r.commentStatus === "hidden"
        ? {
            reasonLabel:
              hiddenReasonLabel(r.commentHiddenReason) ?? "가려진 한 줄 평",
          }
        : null,
    likeCount: likes.get(r.id) ?? 0,
    createdAt: r.createdAt,
    viewer: { isAuthor, liked: likedSet.has(r.id) },
  };
}

const RATING_SELECT = {
  id: true,
  userId: true,
  playerId: true,
  score: true,
  comment: true,
  commentStatus: true,
  commentHiddenReason: true,
  createdAt: true,
  user: { select: { nickname: true, status: true } },
} as const;

export interface MatchRatingBoard {
  match: RatingMatchItem;
  /** 경기는 끝났지만 선수 기록(경기 후 2~4시간 갱신)이 아직 없음 → "기록 확정 전" */
  statsPending: boolean;
  sides: { club: ClubLite; players: RatingPlayerRow[] }[];
  /** 내가 낸 평점 (playerId → { score, comment }) */
  myRatings: Record<number, { score: number; comment: string | null }>;
}

export async function getMatchRatingBoard(
  db: DbOrTx,
  matchId: number,
  opts: { viewerId?: number | null; now?: Date } = {},
): Promise<Result<MatchRatingBoard>> {
  const now = opts.now ?? new Date();
  const viewerId = opts.viewerId ?? null;
  const m = await db.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      gameweek: true,
      date: true,
      finished: true,
      homeScore: true,
      awayScore: true,
      homeClub: { select: CLUB_SELECT },
      awayClub: { select: CLUB_SELECT },
    },
  });
  if (!m) return FAILURES.notFound("경기");
  const [stats, ratings, participants] = await Promise.all([
    eligiblePlayers(db, matchId),
    db.matchRating.findMany({ where: { matchId }, select: RATING_SELECT }),
    db.matchRating.groupBy({ by: ["userId"], where: { matchId } }),
  ]);
  const anyStats =
    stats.length > 0 ||
    (await db.playerMatchStat.count({ where: { matchId, source: "fpl" } })) > 0;
  const likes = await ratingLikeCounts(
    db,
    ratings.filter((r) => r.comment).map((r) => r.id),
  );

  const byPlayer = new Map<number, RatingRow[]>();
  for (const r of ratings as RatingRow[]) {
    const list = byPlayer.get(r.playerId) ?? [];
    list.push(r);
    byPlayer.set(r.playerId, list);
  }

  const rowsFor = (clubId: number): RatingPlayerRow[] =>
    stats
      .filter((s) => (s.clubId ?? s.player.currentClubId) === clubId)
      .map((s) => {
        const list = byPlayer.get(s.playerId) ?? [];
        const distribution = Array.from(
          { length: 10 },
          (_, i) => list.filter((r) => r.score === i + 1).length,
        );
        const avg = list.length
          ? Math.round(
              (list.reduce((a, r) => a + r.score, 0) / list.length) * 10,
            ) / 10
          : null;
        const top = list
          .filter((r) => r.comment && r.commentStatus === "public")
          .sort(
            (a, b) =>
              (likes.get(b.id) ?? 0) - (likes.get(a.id) ?? 0) ||
              b.createdAt.getTime() - a.createdAt.getTime(),
          )[0];
        return {
          playerId: s.playerId,
          name: s.player.nameKo ?? s.player.nameEn,
          position: s.player.position,
          positionDetail: s.player.positionDetail,
          minutes: s.minutes,
          xgi:
            s.xg === null && s.xa === null
              ? null
              : Math.round(((s.xg ?? 0) + (s.xa ?? 0)) * 100) / 100,
          fanAverage: avg,
          count: list.length,
          distribution,
          topComment: top
            ? toCommentView(top, likes, viewerId, new Set())
            : null,
        };
      });

  const myRatings: MatchRatingBoard["myRatings"] = {};
  if (viewerId)
    for (const r of ratings)
      if (r.userId === viewerId)
        myRatings[r.playerId] = { score: r.score, comment: r.comment };

  return ok({
    match: {
      matchId: m.id,
      gameweek: m.gameweek,
      date: m.date,
      home: m.homeClub,
      away: m.awayClub,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      window: ratingWindow(m, now),
      participants: participants.length,
    },
    statsPending: m.finished && !anyStats,
    sides: [
      { club: m.homeClub, players: rowsFor(m.homeClub.id) },
      { club: m.awayClub, players: rowsFor(m.awayClub.id) },
    ],
    myRatings,
  });
}

const KEEP_HIDDEN = new Set([
  "reports_threshold",
  "personal_info_report",
  "admin",
]);

export async function submitRatings(
  db: Db,
  viewer: Viewer | null,
  input: RatingsInput,
  opts: { now?: Date } = {},
): Promise<Result<{ saved: number; hiddenComments: number }>> {
  const now = opts.now ?? new Date();
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  const parsed = ratingsInputSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      "VALIDATION",
      "평점을 확인해 주세요.",
      fieldErrorsOf(parsed.error),
    );
  const v = parsed.data;

  const m = await db.match.findUnique({
    where: { id: v.matchId },
    select: { id: true, date: true, finished: true },
  });
  if (!m) return FAILURES.notFound("경기");
  const win = ratingWindow(m, now);
  if (win.state === "before")
    return fail(
      "RATING_CLOSED",
      `아직 평점을 받지 않습니다. 경기 종료 30분 뒤(${formatKst(win.opensAt)} 무렵) 열립니다.`,
    );
  if (win.state === "closed")
    return fail(
      "RATING_CLOSED",
      `평점이 마감되었습니다 (${formatKst(win.closesAt)} 마감).`,
    );

  const eligible = new Set(
    (await eligiblePlayers(db, v.matchId)).map((s) => s.playerId),
  );
  const bad = v.ratings.filter((r) => !eligible.has(r.playerId));
  if (bad.length) {
    return fail(
      "PLAYER_NOT_ELIGIBLE",
      "이 경기에 뛴 선수만 평점을 매길 수 있습니다.",
      Object.fromEntries(
        bad.map((r) => [
          `ratings.${r.playerId}`,
          "이 경기에 뛰지 않은 선수입니다.",
        ]),
      ),
    );
  }

  // 한 줄 평 검사: 배팅 주소는 전체 거절, 이적설 등은 한 줄 평만 가림(평점은 남김)
  const prepared: {
    playerId: number;
    score: number;
    comment: string | null;
    hold: string | null;
  }[] = [];
  for (const r of v.ratings) {
    if (!r.comment) {
      prepared.push({
        playerId: r.playerId,
        score: r.score,
        comment: null,
        hold: null,
      });
      continue;
    }
    const mod = moderateText({ body: r.comment }, "rating");
    if (mod.blocked)
      return fail("BETTING_LINK", mod.blocked.message, {
        [`ratings.${r.playerId}`]: mod.blocked.message,
      });
    prepared.push({
      playerId: r.playerId,
      score: r.score,
      comment: mod.text.body,
      hold: mod.hold,
    });
  }

  let hiddenComments = 0;
  await db.$transaction(async (tx) => {
    const existing = await tx.matchRating.findMany({
      where: {
        matchId: v.matchId,
        userId: w.data.id,
        playerId: { in: prepared.map((p) => p.playerId) },
      },
      select: {
        id: true,
        playerId: true,
        commentStatus: true,
        commentHiddenReason: true,
      },
    });
    const byPlayer = new Map(existing.map((e) => [e.playerId, e]));
    for (const p of prepared) {
      const prev = byPlayer.get(p.playerId);
      let commentStatus: "public" | "hidden" = "public";
      let commentHiddenReason: string | null = null;
      if (
        prev &&
        prev.commentStatus === "hidden" &&
        prev.commentHiddenReason &&
        KEEP_HIDDEN.has(prev.commentHiddenReason)
      ) {
        commentStatus = "hidden"; // 신고·운영자 가림은 고쳐도 유지
        commentHiddenReason = prev.commentHiddenReason;
      } else if (p.comment && p.hold) {
        commentStatus = "hidden";
        commentHiddenReason = p.hold;
      }
      if (p.comment && commentStatus === "hidden") hiddenComments += 1;
      const data = {
        score: p.score,
        comment: p.comment,
        commentStatus,
        commentHiddenReason,
      };
      const saved = await tx.matchRating.upsert({
        where: {
          matchId_playerId_userId: {
            matchId: v.matchId,
            playerId: p.playerId,
            userId: w.data.id,
          },
        },
        create: {
          matchId: v.matchId,
          playerId: p.playerId,
          userId: w.data.id,
          createdAt: now,
          ...data,
        },
        update: data,
        select: { id: true },
      });
      if (p.comment && p.hold && commentHiddenReason === p.hold) {
        await audit(tx, {
          actorType: "system",
          actorName: SYSTEM_ACTOR_NAME,
          action: "auto_hide_rating_comment",
          targetType: "rating",
          targetId: saved.id,
          reason: "한 줄 평: 이적설 낱말",
          at: now,
        });
      }
    }
  });
  return ok({ saved: prepared.length, hiddenComments });
}

export async function listRatingComments(
  db: DbOrTx,
  q: {
    matchId: number;
    playerId: number;
    sort?: "likes" | "latest";
    page?: number;
    pageSize?: number;
    viewerId?: number | null;
  },
): Promise<{ items: RatingCommentView[]; total: number }> {
  const pageSize = Math.min(50, Math.max(1, q.pageSize ?? 20));
  const page = Math.max(1, q.page ?? 1);
  const rows = (await db.matchRating.findMany({
    where: {
      matchId: q.matchId,
      playerId: q.playerId,
      comment: { not: null },
      commentStatus: { not: "deleted" },
    },
    orderBy: { createdAt: "desc" },
    select: RATING_SELECT,
  })) as RatingRow[];
  const viewerId = q.viewerId ?? null;
  const likes = await ratingLikeCounts(
    db,
    rows.map((r) => r.id),
  );
  const mine =
    viewerId && rows.length
      ? await db.like.findMany({
          where: {
            targetType: "rating",
            targetId: { in: rows.map((r) => r.id) },
            userId: viewerId,
          },
          select: { targetId: true },
        })
      : [];
  const likedSet = new Set(mine.map((m) => m.targetId));
  if (q.sort !== "latest")
    rows.sort(
      (a, b) =>
        (likes.get(b.id) ?? 0) - (likes.get(a.id) ?? 0) ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  return {
    total: rows.length,
    items: rows
      .slice((page - 1) * pageSize, page * pageSize)
      .map((r) => toCommentView(r, likes, viewerId, likedSet)),
  };
}
