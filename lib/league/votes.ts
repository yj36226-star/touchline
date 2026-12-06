// 팬 승부예측 투표 서버 함수 (Phase 11). 화면은 이 함수들만 부른다. 던지지 않고 Result 를 돌려준다.
// 규칙: 로그인 회원만 · 경기당 1표 · 킥오프 전까지 바꿀 수 있음 · 팬 비율은 "내가 고른 뒤" 또는 "킥오프 뒤"에만 공개.
import type { Db, DbOrTx } from "@/lib/community/core";
import type { Viewer } from "@/lib/community/auth";
import { requireWriter } from "@/lib/community/auth";
import { fail, ok, type Result } from "@/lib/community/result";
import {
  canVote,
  countVotes,
  isPick,
  type Counts,
  type FanVote,
  type Pick,
} from "./fan";

export interface VoteView {
  /** 참여 인원 (투표 전에도 보인다) */
  total: number;
  myPick: Pick | null;
  /** 공개 조건을 채웠을 때만 값이 있다 (서버가 정한다) */
  counts: Counts | null;
  open: boolean;
}

export async function castVote(
  db: Db,
  viewer: Viewer | null,
  input: { matchId: number; pick: string },
  opts: { now?: Date } = {},
): Promise<Result<VoteView>> {
  const now = opts.now ?? new Date();
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  if (
    !Number.isInteger(input.matchId) ||
    input.matchId <= 0 ||
    !isPick(input.pick)
  )
    return fail("VALIDATION", "잘못된 요청입니다. 페이지를 새로 고쳐 주세요.");
  const m = await db.match.findUnique({
    where: { id: input.matchId },
    select: { id: true, date: true, homeScore: true },
  });
  if (!m) return fail("NOT_FOUND", "경기를 찾을 수 없습니다.");
  if (!canVote(m, now))
    return fail("RATING_CLOSED", "킥오프가 지나 투표가 닫혔습니다.");
  await db.predictionVote.upsert({
    where: { userId_matchId: { userId: w.data.id, matchId: m.id } },
    create: { userId: w.data.id, matchId: m.id, pick: input.pick },
    update: { pick: input.pick },
  });
  const views = await getVoteViews(db, [m.id], w.data.id, now);
  return ok(views.get(m.id) as VoteView);
}

/** 경기별 투표 현황. 비율은 내가 고른 뒤(또는 킥오프 뒤)에만 counts 로 내려 준다 */
export async function getVoteViews(
  db: DbOrTx,
  matchIds: number[],
  viewerId: number | null,
  now: Date,
): Promise<Map<number, VoteView>> {
  const out = new Map<number, VoteView>();
  if (!matchIds.length) return out;
  const [rows, matches] = await Promise.all([
    db.predictionVote.findMany({
      where: { matchId: { in: matchIds }, user: { status: "active" } },
      select: { matchId: true, pick: true, userId: true },
    }),
    db.match.findMany({
      where: { id: { in: matchIds } },
      select: { id: true, date: true, homeScore: true },
    }),
  ]);
  for (const m of matches) {
    const mine = rows.filter((r) => r.matchId === m.id);
    const counts = countVotes(
      mine.filter((r) => isPick(r.pick)).map((r) => ({ pick: r.pick as Pick })),
    );
    const myPick =
      (mine.find((r) => r.userId === viewerId)?.pick as Pick | undefined) ??
      null;
    const open = canVote(m, now);
    out.set(m.id, {
      total: counts.total,
      myPick,
      open,
      counts: !open || myPick !== null ? counts : null,
    });
  }
  return out;
}

/** 랭킹·점검용: 끝난 경기에 던져진 투표 전부 (닉네임 포함, 활동 중인 회원만) */
export async function listVotesForBoard(db: DbOrTx): Promise<FanVote[]> {
  const rows = await db.predictionVote.findMany({
    where: { user: { status: "active" }, match: { homeScore: { not: null } } },
    select: {
      userId: true,
      matchId: true,
      pick: true,
      user: { select: { nickname: true } },
    },
  });
  return rows
    .filter((r) => isPick(r.pick))
    .map((r) => ({
      userId: r.userId,
      nickname: r.user.nickname,
      matchId: r.matchId,
      pick: r.pick as Pick,
    }));
}
