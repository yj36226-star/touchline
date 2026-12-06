// 글·댓글·태그·공감·답변 채택·근거 판정 (Phase 9, A 태그 토론판 · C 분석 노트).
// 규칙: 자동 검사는 가림까지만, 지우기는 운영자만(admin.ts). 본문은 HTML 로 그리지 않는다(render.ts).
import { BIG6_SHORT_NAMES } from "../sources/clubs";
import { isSquadMember } from "../league/squad";
import {
  COMMENT_RATE,
  COMMUNITY_LIMITS,
  POST_RATE,
  SIMILAR_MAX,
  SIMILAR_WINDOW_MS,
  SIMILARITY_THRESHOLD,
  SYSTEM_ACTOR_NAME,
} from "./config";
import { audit, type Db, type DbOrTx } from "./core";
import { requireWriter, type Viewer } from "./auth";
import {
  buildEvidenceSnapshots,
  EVIDENCE_CARD_SELECT,
  snapshotRow,
  toCardView,
  type EvidenceCardView,
} from "./evidence";
import { hiddenReasonLabel, type HiddenReason } from "./labels";
import {
  moderateText,
  similarity,
  similarityKey,
  type ModerationWarning,
} from "./moderation";
import { toTextSegments, type TextSegment } from "./render";
import { fail, FAILURES, ok, type Result } from "./result";
import {
  commentInputSchema,
  fieldErrorsOf,
  postInputSchema,
  type CommentInput,
  type EvidencePick,
  type PostInput,
  type TagRef,
} from "./rules";

const BIG6 = BIG6_SHORT_NAMES as readonly string[];

// ── 화면에 돌려주는 모양 ──

export interface TagView {
  type: "player" | "club";
  id: number;
  name: string;
  /** 선수면 소속 구단 약칭, 구단이면 약칭 */
  clubShortName: string | null;
  slug: string | null;
}

export interface PostListItem {
  id: number;
  kind: "board" | "note";
  category: "discussion" | "question" | "column" | null;
  label: "opinion" | "analysis";
  /** 가려진 글이면 null (글쓴이 본인에게는 보임) */
  title: string | null;
  isNotice: boolean;
  status: "public" | "hidden";
  hidden: null | { reasonLabel: string };
  author: { nickname: string } | { admin: true } | { withdrawn: true };
  createdAt: Date;
  commentCount: number;
  likeCount: number;
  evidenceCount: number;
  answered: boolean;
  tags: TagView[];
  judgment: null | JudgmentSummary;
}

export interface JudgmentSummary {
  sufficient: number;
  insufficient: number;
  /** 충분 비율 0~100 (판정 0개면 null) */
  ratio: number | null;
}

export interface PostView extends PostListItem {
  body: string | null;
  bodySegments: TextSegment[];
  evidence: EvidenceCardView[];
  officialLinks: string[];
  acceptedCommentId: number | null;
  updatedAt: Date;
  viewer: {
    isAuthor: boolean;
    liked: boolean;
    judged: "sufficient" | "insufficient" | null;
  };
}

export interface WriteOutcome {
  status: "public" | "hidden";
  hiddenReason: HiddenReason | null;
  warnings: ModerationWarning[];
  maskedPersonalInfo: boolean;
}

// ── 태그 ──

export async function listTagOptions(db: DbOrTx) {
  const [clubs, players] = await Promise.all([
    db.club.findMany({
      where: { shortName: { in: [...BIG6] } },
      select: { id: true, nameKo: true, shortName: true },
      orderBy: { nameKo: "asc" },
    }),
    db.player.findMany({
      where: { currentClub: { shortName: { in: [...BIG6] } } },
      select: {
        id: true,
        nameKo: true,
        nameEn: true,
        currentClubId: true,
        fplStatus: true,
        slug: true,
      },
      orderBy: { nameEn: "asc" },
    }),
  ]);
  return {
    clubs,
    players: players
      .filter((p) => isSquadMember(p.fplStatus))
      .map((p) => ({
        id: p.id,
        nameKo: p.nameKo,
        nameEn: p.nameEn,
        slug: p.slug,
        clubId: p.currentClubId,
      })),
  };
}

/** 태그 검사: 빅6 구단·빅6 1군만, 최대 5개, 중복 제거 */
async function resolveTags(
  db: DbOrTx,
  tags: TagRef[],
): Promise<Result<{ playerIds: number[]; clubIds: number[] }>> {
  const playerIds = [
    ...new Set(
      tags
        .filter((t) => t.type === "player")
        .map((t) => (t as { playerId: number }).playerId),
    ),
  ];
  const clubIds = [
    ...new Set(
      tags
        .filter((t) => t.type === "club")
        .map((t) => (t as { clubId: number }).clubId),
    ),
  ];
  if (playerIds.length + clubIds.length > COMMUNITY_LIMITS.tagsMax) {
    return fail(
      "TAG_LIMIT",
      `태그는 ${COMMUNITY_LIMITS.tagsMax}개까지 붙일 수 있습니다.`,
      { tags: `태그는 ${COMMUNITY_LIMITS.tagsMax}개까지` },
    );
  }
  const [players, clubs] = await Promise.all([
    playerIds.length
      ? db.player.findMany({
          where: { id: { in: playerIds } },
          select: {
            id: true,
            fplStatus: true,
            currentClub: { select: { shortName: true } },
          },
        })
      : [],
    clubIds.length
      ? db.club.findMany({
          where: { id: { in: clubIds } },
          select: { id: true, shortName: true },
        })
      : [],
  ]);
  const okPlayers = players.filter(
    (p) =>
      p.currentClub &&
      BIG6.includes(p.currentClub.shortName) &&
      isSquadMember(p.fplStatus),
  );
  const okClubs = clubs.filter((c) => BIG6.includes(c.shortName));
  if (
    okPlayers.length !== playerIds.length ||
    okClubs.length !== clubIds.length
  ) {
    return fail("TAG_INVALID", "빅6 1군 선수와 구단만 태그할 수 있습니다.", {
      tags: "빅6 1군 선수와 구단만 고를 수 있어요.",
    });
  }
  return ok({ playerIds, clubIds });
}

// ── 도배·비슷한 글 ──

async function checkPostRate(
  db: DbOrTx,
  userId: number,
  key: string,
  now: Date,
  excludeId?: number,
): Promise<Result<true>> {
  const since = new Date(
    now.getTime() - Math.max(SIMILAR_WINDOW_MS, POST_RATE.windowMs),
  );
  const recent = await db.post.findMany({
    where: {
      authorId: userId,
      createdAt: { gte: since },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { similarityKey: true, createdAt: true },
  });
  return checkRate(recent, key, now, POST_RATE, "글");
}

async function checkCommentRate(
  db: DbOrTx,
  userId: number,
  key: string,
  now: Date,
  excludeId?: number,
): Promise<Result<true>> {
  const since = new Date(
    now.getTime() - Math.max(SIMILAR_WINDOW_MS, COMMENT_RATE.windowMs),
  );
  const recent = await db.comment.findMany({
    where: {
      authorId: userId,
      createdAt: { gte: since },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { similarityKey: true, createdAt: true },
  });
  return checkRate(recent, key, now, COMMENT_RATE, "댓글");
}

function checkRate(
  recent: { similarityKey: string; createdAt: Date }[],
  key: string,
  now: Date,
  rate: { windowMs: number; max: number },
  what: string,
): Result<true> {
  const inRateWindow = recent.filter(
    (r) => now.getTime() - r.createdAt.getTime() <= rate.windowMs,
  );
  const similarCount = recent.filter(
    (r) =>
      now.getTime() - r.createdAt.getTime() <= SIMILAR_WINDOW_MS &&
      similarity(r.similarityKey, key) >= SIMILARITY_THRESHOLD,
  ).length;
  if (similarCount >= SIMILAR_MAX) {
    return fail(
      "SIMILAR_CONTENT",
      `10분 안에 비슷한 ${what}을(를) ${SIMILAR_MAX}개 올렸습니다. 잠시 뒤에 다시 올려 주세요.`,
    );
  }
  if (inRateWindow.length >= rate.max)
    return fail(
      "RATE_LIMITED",
      `짧은 시간에 ${what}을(를) 너무 많이 올렸습니다. 잠시 뒤에 다시 올려 주세요.`,
    );
  return ok(true);
}

// ── 글 쓰기·고치기 ──

function officialLinksJson(links: string[]): string | null {
  return links.length ? JSON.stringify(links) : null;
}

/** 이미 가려진 글을 고칠 때: 신고·운영자 가림은 유지(고쳐서 빠져나가지 못하게), 이적설 가림은 다시 검사 */
function nextStatus(
  current: { status: string; hiddenReason: string | null } | null,
  hold: HiddenReason | null,
) {
  if (
    current &&
    current.status === "hidden" &&
    current.hiddenReason &&
    current.hiddenReason !== "transfer_rumor_unverified"
  ) {
    return {
      status: "hidden" as const,
      hiddenReason: current.hiddenReason as HiddenReason,
    };
  }
  return hold
    ? { status: "hidden" as const, hiddenReason: hold }
    : { status: "public" as const, hiddenReason: null };
}

type PreparedPost = {
  data: {
    kind: "board" | "note";
    category: "discussion" | "question" | "column" | null;
    title: string;
    body: string;
    officialLinks: string | null;
    similarityKey: string;
  };
  hold: HiddenReason | null;
  warnings: ModerationWarning[];
  maskedPersonalInfo: boolean;
  tags: { playerIds: number[]; clubIds: number[] };
  evidence: EvidencePick[];
};

async function preparePost(
  db: DbOrTx,
  input: PostInput,
): Promise<Result<PreparedPost>> {
  const parsed = postInputSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      "VALIDATION",
      "입력한 내용을 확인해 주세요.",
      fieldErrorsOf(parsed.error),
    );
  const v = parsed.data;
  const mod = moderateText(
    { title: v.title, body: v.body, officialLinks: v.officialLinks },
    "post",
  );
  if (mod.blocked)
    return fail("BETTING_LINK", mod.blocked.message, {
      body: mod.blocked.message,
    });
  const tags = await resolveTags(db, v.tags);
  if (!tags.ok) return tags;
  const title = mod.text.title ?? v.title;
  return ok({
    data: {
      kind: v.kind,
      category:
        v.kind === "board"
          ? (v.category as "discussion" | "question" | "column")
          : null,
      title,
      body: mod.text.body,
      officialLinks: officialLinksJson(v.officialLinks),
      similarityKey: similarityKey(`${title}\n${mod.text.body}`),
    },
    hold: mod.hold,
    warnings: mod.warnings,
    maskedPersonalInfo: mod.maskedPersonalInfo,
    tags: tags.data,
    evidence: v.evidence,
  });
}

export async function createPost(
  db: Db,
  viewer: Viewer | null,
  input: PostInput,
  opts: { now?: Date } = {},
): Promise<Result<WriteOutcome & { postId: number }>> {
  const now = opts.now ?? new Date();
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  const prep = await preparePost(db, input);
  if (!prep.ok) return prep;
  const p = prep.data;

  const rate = await checkPostRate(db, w.data.id, p.data.similarityKey, now);
  if (!rate.ok) return rate;
  const cards = await buildEvidenceSnapshots(db, p.evidence);
  if (!cards)
    return fail(
      "EVIDENCE_INVALID",
      "근거 카드의 선수·지표를 터치라인 기록에서 찾을 수 없습니다.",
      { evidence: "근거 카드를 다시 골라 주세요." },
    );

  const st = nextStatus(null, p.hold);
  const post = await db.$transaction(async (tx) => {
    const created = await tx.post.create({
      data: {
        ...p.data,
        status: st.status,
        hiddenReason: st.hiddenReason,
        label: cards.length > 0 ? "analysis" : "opinion",
        authorId: w.data.id,
        createdAt: now,
        tags: {
          create: [
            ...p.tags.playerIds.map((playerId) => ({ playerId })),
            ...p.tags.clubIds.map((clubId) => ({ clubId })),
          ],
        },
        evidence: { create: cards.map((c, i) => snapshotRow(c, i)) },
      },
      select: { id: true },
    });
    if (st.hiddenReason === "transfer_rumor_unverified") {
      await audit(tx, {
        actorType: "system",
        actorName: SYSTEM_ACTOR_NAME,
        action: "auto_hide_rumor",
        targetType: "post",
        targetId: created.id,
        reason: "이적설 낱말 + 공식 링크 없음",
        at: now,
      });
    }
    return created;
  });
  return ok({
    postId: post.id,
    status: st.status,
    hiddenReason: st.hiddenReason,
    warnings: p.warnings,
    maskedPersonalInfo: p.maskedPersonalInfo,
  });
}

export async function updatePost(
  db: Db,
  viewer: Viewer | null,
  postId: number,
  input: PostInput,
  opts: { now?: Date } = {},
): Promise<Result<WriteOutcome & { postId: number }>> {
  const now = opts.now ?? new Date();
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  const current = await db.post.findUnique({
    where: { id: postId },
    select: {
      id: true,
      kind: true,
      authorId: true,
      status: true,
      hiddenReason: true,
      evidence: { select: { id: true, playerId: true, metricKey: true } },
    },
  });
  if (!current || current.status === "deleted") return FAILURES.notFound();
  if (current.authorId !== w.data.id)
    return FAILURES.forbidden("내가 쓴 글만 고칠 수 있습니다.");
  if (input.kind !== current.kind)
    return fail("VALIDATION", "글 형식은 바꿀 수 없습니다.", {
      kind: "글 형식은 바꿀 수 없습니다.",
    });

  const prep = await preparePost(db, input);
  if (!prep.ok) return prep;
  const p = prep.data;
  const rate = await checkPostRate(
    db,
    w.data.id,
    p.data.similarityKey,
    now,
    postId,
  );
  if (!rate.ok && rate.code === "SIMILAR_CONTENT") return rate;

  // 이미 붙어 있던 카드(같은 선수·지표)는 처음 붙인 날의 수치를 그대로 둔다. 새로 고른 것만 지금 수치로 만든다.
  const keyOf = (x: { playerId: number; metricKey: string }) =>
    `${x.playerId}:${x.metricKey}`;
  const existing = new Map(current.evidence.map((e) => [keyOf(e), e.id]));
  const newPicks = p.evidence.filter((e) => !existing.has(keyOf(e)));
  const fresh = await buildEvidenceSnapshots(db, newPicks);
  if (!fresh)
    return fail(
      "EVIDENCE_INVALID",
      "근거 카드의 선수·지표를 터치라인 기록에서 찾을 수 없습니다.",
      { evidence: "근거 카드를 다시 골라 주세요." },
    );
  const keepIds = p.evidence
    .map((e) => existing.get(keyOf(e)))
    .filter((id): id is number => id !== undefined);

  const st = nextStatus(current, p.hold);
  await db.$transaction(async (tx) => {
    await tx.postTag.deleteMany({ where: { postId } });
    await tx.evidenceCard.deleteMany({
      where: { postId, id: { notIn: keepIds } },
    });
    // 순서 다시 매기기: 고른 순서대로
    let freshIdx = 0;
    for (const [i, pick] of p.evidence.entries()) {
      const keptId = existing.get(keyOf(pick));
      if (keptId !== undefined)
        await tx.evidenceCard.update({
          where: { id: keptId },
          data: { position: i },
        });
      else
        await tx.evidenceCard.create({
          data: { ...snapshotRow(fresh[freshIdx++], i), postId },
        });
    }
    await tx.post.update({
      where: { id: postId },
      data: {
        title: p.data.title,
        body: p.data.body,
        category: p.data.category,
        officialLinks: p.data.officialLinks,
        similarityKey: p.data.similarityKey,
        status: st.status,
        hiddenReason: st.hiddenReason,
        label: p.evidence.length > 0 ? "analysis" : "opinion",
        tags: {
          create: [
            ...p.tags.playerIds.map((playerId) => ({ playerId })),
            ...p.tags.clubIds.map((clubId) => ({ clubId })),
          ],
        },
      },
    });
    if (
      st.hiddenReason === "transfer_rumor_unverified" &&
      current.status === "public"
    ) {
      await audit(tx, {
        actorType: "system",
        actorName: SYSTEM_ACTOR_NAME,
        action: "auto_hide_rumor",
        targetType: "post",
        targetId: postId,
        reason: "고친 글: 이적설 낱말 + 공식 링크 없음",
        at: now,
      });
    }
  });
  return ok({
    postId,
    status: st.status,
    hiddenReason: st.hiddenReason,
    warnings: p.warnings,
    maskedPersonalInfo: p.maskedPersonalInfo,
  });
}

// ── 목록·보기 ──

const POST_LIST_SELECT = {
  id: true,
  kind: true,
  category: true,
  label: true,
  title: true,
  isNotice: true,
  status: true,
  hiddenReason: true,
  authorId: true,
  byAdmin: true,
  acceptedCommentId: true,
  createdAt: true,
  author: { select: { nickname: true, status: true } },
  tags: {
    select: {
      player: {
        select: {
          id: true,
          nameKo: true,
          nameEn: true,
          slug: true,
          currentClub: { select: { shortName: true } },
        },
      },
      club: { select: { id: true, nameKo: true, shortName: true } },
    },
  },
  _count: {
    select: {
      comments: { where: { status: { not: "deleted" } } },
      evidence: true,
    },
  },
} as const;

type PostListRow = {
  id: number;
  kind: "board" | "note";
  category: "discussion" | "question" | "column" | null;
  label: "opinion" | "analysis";
  title: string;
  isNotice: boolean;
  status: "public" | "hidden" | "deleted";
  hiddenReason: string | null;
  authorId: number | null;
  byAdmin: boolean;
  acceptedCommentId: number | null;
  createdAt: Date;
  author: { nickname: string; status: string } | null;
  tags: {
    player: {
      id: number;
      nameKo: string | null;
      nameEn: string;
      slug: string;
      currentClub: { shortName: string } | null;
    } | null;
    club: { id: number; nameKo: string; shortName: string } | null;
  }[];
  _count: { comments: number; evidence: number };
};

function tagViews(row: PostListRow): TagView[] {
  return row.tags.map((t) =>
    t.player
      ? {
          type: "player" as const,
          id: t.player.id,
          name: t.player.nameKo ?? t.player.nameEn,
          clubShortName: t.player.currentClub?.shortName ?? null,
          slug: t.player.slug,
        }
      : {
          type: "club" as const,
          id: t.club!.id,
          name: t.club!.nameKo,
          clubShortName: t.club!.shortName,
          slug: null,
        },
  );
}

async function likeCounts(
  db: DbOrTx,
  targetType: "post" | "comment" | "rating",
  ids: number[],
): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db.like.groupBy({
    by: ["targetId"],
    where: { targetType, targetId: { in: ids } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.targetId, r._count._all]));
}

async function judgmentSummaries(
  db: DbOrTx,
  postIds: number[],
): Promise<Map<number, JudgmentSummary>> {
  const out = new Map<number, JudgmentSummary>();
  if (postIds.length === 0) return out;
  const rows = await db.evidenceJudgment.groupBy({
    by: ["postId", "verdict"],
    where: { postId: { in: postIds } },
    _count: { _all: true },
  });
  for (const id of postIds)
    out.set(id, { sufficient: 0, insufficient: 0, ratio: null });
  for (const r of rows) {
    const s = out.get(r.postId)!;
    s[r.verdict] = r._count._all;
  }
  for (const s of out.values()) {
    const n = s.sufficient + s.insufficient;
    s.ratio = n ? Math.round((s.sufficient / n) * 100) : null;
  }
  return out;
}

function toListItem(
  row: PostListRow,
  likes: Map<number, number>,
  judgments: Map<number, JudgmentSummary>,
  viewerId: number | null,
): PostListItem {
  const isAuthor = viewerId !== null && row.authorId === viewerId;
  const hidden =
    row.status === "hidden"
      ? { reasonLabel: hiddenReasonLabel(row.hiddenReason) ?? "가려진 글" }
      : null;
  return {
    id: row.id,
    kind: row.kind,
    category: row.category,
    label: row.label,
    title: hidden && !isAuthor ? null : row.title,
    isNotice: row.isNotice,
    status: row.status === "hidden" ? "hidden" : "public",
    hidden,
    // 운영자 글은 byAdmin, 글쓴이가 비었으면(탈퇴로 SetNull) 탈퇴 회원
    author: row.byAdmin
      ? { admin: true }
      : row.author && row.author.status !== "withdrawn"
        ? { nickname: row.author.nickname }
        : { withdrawn: true },
    createdAt: row.createdAt,
    commentCount: row._count.comments,
    likeCount: likes.get(row.id) ?? 0,
    evidenceCount: row._count.evidence,
    answered: row.acceptedCommentId !== null,
    tags: tagViews(row),
    judgment:
      row.kind === "note"
        ? (judgments.get(row.id) ?? {
            sufficient: 0,
            insufficient: 0,
            ratio: null,
          })
        : null,
  };
}

export interface ListPostsQuery {
  /** 없으면 두 형식 모두 (mine 과 함께 쓸 때만 뺀다: /me "내가 쓴 글") */
  kind?: "board" | "note";
  category?: "discussion" | "question" | "column";
  /** 라벨 걸러 보기: 분석 노트 "분석만 보기" */
  label?: "opinion" | "analysis";
  /** 내가 쓴 글만 (viewerId 필요, 없으면 빈 목록). 내 글은 가려진 것도 제목이 보인다. 공지는 붙지 않는다 */
  mine?: boolean;
  clubId?: number;
  playerId?: number;
  sort?: "latest" | "comments" | "likes" | "evidence";
  page?: number;
  pageSize?: number;
  viewerId?: number | null;
}

/** 공감·근거 순 정렬은 최근 글 이만큼 안에서 센다 (글이 아주 많아지면 집계 표로 바꾼다) */
const SORT_SCAN_LIMIT = 1000;

export async function listPosts(
  db: DbOrTx,
  q: ListPostsQuery,
): Promise<{
  items: PostListItem[];
  total: number;
  notices: PostListItem[];
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, Math.floor(q.page ?? 1));
  const pageSize = Math.min(
    COMMUNITY_LIMITS.pageSizeMax,
    Math.max(1, Math.floor(q.pageSize ?? 20)),
  );
  const viewerId = q.viewerId ?? null;
  if (q.mine && viewerId === null)
    return { items: [], notices: [], total: 0, page, pageSize };
  const where = {
    ...(q.kind ? { kind: q.kind } : {}),
    status: { in: ["public" as const, "hidden" as const] },
    isNotice: false,
    matchId: null, // 승부예측 댓글방은 목록에서 뺀다
    ...(q.label ? { label: q.label } : {}),
    ...(q.mine && viewerId !== null ? { authorId: viewerId } : {}),
    ...(q.category ? { category: q.category } : {}),
    ...(q.playerId ? { tags: { some: { playerId: q.playerId } } } : {}),
    ...(q.clubId
      ? {
          OR: [
            { tags: { some: { clubId: q.clubId } } },
            { tags: { some: { player: { currentClubId: q.clubId } } } },
          ],
        }
      : {}),
  };
  const sort = q.sort ?? "latest";
  const [total, noticeRows] = await Promise.all([
    db.post.count({ where }),
    page === 1 && !q.mine
      ? db.post.findMany({
          where: {
            ...(q.kind ? { kind: q.kind } : {}),
            isNotice: true,
            status: "public",
          },
          orderBy: { createdAt: "desc" },
          select: POST_LIST_SELECT,
        })
      : [],
  ]);

  let rows: PostListRow[];
  if (sort === "latest" || sort === "comments") {
    rows = (await db.post.findMany({
      where,
      orderBy:
        sort === "latest"
          ? { createdAt: "desc" }
          : [{ comments: { _count: "desc" } }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: POST_LIST_SELECT,
    })) as PostListRow[];
  } else {
    const ids = (
      await db.post.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: SORT_SCAN_LIMIT,
        select: { id: true },
      })
    ).map((r) => r.id);
    let ordered: number[];
    if (sort === "likes") {
      const likes = await likeCounts(db, "post", ids);
      ordered = [...ids].sort(
        (a, b) => (likes.get(b) ?? 0) - (likes.get(a) ?? 0),
      );
    } else {
      // 근거 충분 순: 충분 판정 수 → 충분 비율 → 최신
      const j = await judgmentSummaries(db, ids);
      ordered = [...ids].sort((a, b) => {
        const ja = j.get(a)!;
        const jb = j.get(b)!;
        return (
          jb.sufficient - ja.sufficient || (jb.ratio ?? -1) - (ja.ratio ?? -1)
        );
      });
    }
    const pageIds = ordered.slice((page - 1) * pageSize, page * pageSize);
    const found = (await db.post.findMany({
      where: { id: { in: pageIds } },
      select: POST_LIST_SELECT,
    })) as PostListRow[];
    const byId = new Map(found.map((r) => [r.id, r]));
    rows = pageIds
      .map((id) => byId.get(id))
      .filter((r): r is PostListRow => r !== undefined);
  }

  const allIds = [...rows, ...(noticeRows as PostListRow[])].map((r) => r.id);
  const [likes, judgments] = await Promise.all([
    likeCounts(db, "post", allIds),
    judgmentSummaries(db, allIds),
  ]);
  return {
    items: rows.map((r) => toListItem(r, likes, judgments, viewerId)),
    notices: (noticeRows as PostListRow[]).map((r) =>
      toListItem(r, likes, judgments, viewerId),
    ),
    total,
    page,
    pageSize,
  };
}

/** 선수 페이지 아래 "팬 토론" 칸: 그 선수를 태그한 공개 글 제목 */
export async function listPlayerFanPosts(
  db: DbOrTx,
  playerId: number,
  limit = 5,
): Promise<PostListItem[]> {
  const rows = (await db.post.findMany({
    where: { status: "public", tags: { some: { playerId } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(20, Math.max(1, limit)),
    select: POST_LIST_SELECT,
  })) as PostListRow[];
  const ids = rows.map((r) => r.id);
  const [likes, judgments] = await Promise.all([
    likeCounts(db, "post", ids),
    judgmentSummaries(db, ids),
  ]);
  return rows.map((r) => toListItem(r, likes, judgments, null));
}

export async function getPost(
  db: DbOrTx,
  postId: number,
  viewer: Viewer | null,
): Promise<Result<PostView>> {
  const row = await db.post.findUnique({
    where: { id: postId },
    select: {
      ...POST_LIST_SELECT,
      body: true,
      officialLinks: true,
      updatedAt: true,
      evidence: { select: EVIDENCE_CARD_SELECT, orderBy: { position: "asc" } },
    },
  });
  if (!row || row.status === "deleted") return FAILURES.notFound();
  const viewerId = viewer?.id ?? null;
  const isAuthor = viewerId !== null && row.authorId === viewerId;
  const [likes, judgments, liked, judged] = await Promise.all([
    likeCounts(db, "post", [row.id]),
    judgmentSummaries(db, [row.id]),
    viewerId
      ? db.like.findUnique({
          where: {
            targetType_targetId_userId: {
              targetType: "post",
              targetId: row.id,
              userId: viewerId,
            },
          },
          select: { id: true },
        })
      : null,
    viewerId
      ? db.evidenceJudgment.findUnique({
          where: { postId_userId: { postId: row.id, userId: viewerId } },
          select: { verdict: true },
        })
      : null,
  ]);
  const item = toListItem(row as PostListRow, likes, judgments, viewerId);
  const showBody = row.status === "public" || isAuthor;
  return ok({
    ...item,
    body: showBody ? row.body : null,
    bodySegments: showBody ? toTextSegments(row.body) : [],
    evidence: showBody ? row.evidence.map(toCardView) : [],
    officialLinks:
      showBody && row.officialLinks
        ? (JSON.parse(row.officialLinks) as string[])
        : [],
    acceptedCommentId: row.acceptedCommentId,
    updatedAt: row.updatedAt,
    viewer: {
      isAuthor,
      liked: Boolean(liked),
      judged: judged?.verdict ?? null,
    },
  });
}

// ── 댓글 ──

export interface CommentView {
  id: number;
  parentId: number | null;
  /** 가려졌거나 지워졌으면 null (가려진 것은 글쓴이 본인에게는 보임) */
  body: string | null;
  bodySegments: TextSegment[];
  status: "public" | "hidden" | "deleted";
  hidden: null | { reasonLabel: string };
  author: { nickname: string } | { withdrawn: true } | null;
  isPostAuthor: boolean;
  isAccepted: boolean;
  createdAt: Date;
  likeCount: number;
  evidence: EvidenceCardView[];
  viewer: { isAuthor: boolean; liked: boolean };
  replies: CommentView[];
}

export async function addComment(
  db: Db,
  viewer: Viewer | null,
  input: CommentInput,
  opts: { now?: Date } = {},
): Promise<Result<WriteOutcome & { commentId: number }>> {
  const now = opts.now ?? new Date();
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  const parsed = commentInputSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      "VALIDATION",
      "입력한 내용을 확인해 주세요.",
      fieldErrorsOf(parsed.error),
    );
  const v = parsed.data;

  const post = await db.post.findUnique({
    where: { id: v.postId },
    select: { id: true, status: true },
  });
  if (!post || post.status !== "public") return FAILURES.notFound();
  let parentId: number | null = null;
  if (v.parentId) {
    const parent = await db.comment.findUnique({
      where: { id: v.parentId },
      select: { id: true, postId: true, parentId: true, status: true },
    });
    if (!parent || parent.postId !== v.postId || parent.status === "deleted")
      return FAILURES.notFound("댓글");
    parentId = parent.parentId ?? parent.id; // 답글은 한 단계만: 답글에 단 답글은 원 댓글 아래로
  }

  const mod = moderateText({ body: v.body }, "comment");
  if (mod.blocked)
    return fail("BETTING_LINK", mod.blocked.message, {
      body: mod.blocked.message,
    });
  const key = similarityKey(mod.text.body);
  const rate = await checkCommentRate(db, w.data.id, key, now);
  if (!rate.ok) return rate;
  const cards = await buildEvidenceSnapshots(db, v.evidence);
  if (!cards)
    return fail(
      "EVIDENCE_INVALID",
      "근거 카드의 선수·지표를 터치라인 기록에서 찾을 수 없습니다.",
      { evidence: "근거 카드를 다시 골라 주세요." },
    );

  const st = nextStatus(null, mod.hold);
  const c = await db.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: {
        postId: v.postId,
        parentId,
        authorId: w.data.id,
        body: mod.text.body,
        status: st.status,
        hiddenReason: st.hiddenReason,
        similarityKey: key,
        createdAt: now,
        evidence: { create: cards.map((s, i) => snapshotRow(s, i)) },
      },
      select: { id: true },
    });
    if (st.hiddenReason) {
      await audit(tx, {
        actorType: "system",
        actorName: SYSTEM_ACTOR_NAME,
        action: "auto_hide_rumor",
        targetType: "comment",
        targetId: created.id,
        reason: "이적설 낱말 + 공식 링크 없음",
        at: now,
      });
    }
    return created;
  });
  return ok({
    commentId: c.id,
    status: st.status,
    hiddenReason: st.hiddenReason,
    warnings: mod.warnings,
    maskedPersonalInfo: mod.maskedPersonalInfo,
  });
}

export async function updateComment(
  db: Db,
  viewer: Viewer | null,
  commentId: number,
  input: { body: string },
  opts: { now?: Date } = {},
): Promise<Result<WriteOutcome & { commentId: number }>> {
  const now = opts.now ?? new Date();
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  const current = await db.comment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      postId: true,
      authorId: true,
      status: true,
      hiddenReason: true,
    },
  });
  if (!current || current.status === "deleted")
    return FAILURES.notFound("댓글");
  if (current.authorId !== w.data.id)
    return FAILURES.forbidden("내가 쓴 댓글만 고칠 수 있습니다.");
  const parsed = commentInputSchema
    .pick({ body: true })
    .safeParse({ body: input.body });
  if (!parsed.success)
    return fail(
      "VALIDATION",
      "입력한 내용을 확인해 주세요.",
      fieldErrorsOf(parsed.error),
    );
  const mod = moderateText({ body: parsed.data.body }, "comment");
  if (mod.blocked)
    return fail("BETTING_LINK", mod.blocked.message, {
      body: mod.blocked.message,
    });
  const key = similarityKey(mod.text.body);
  const rate = await checkCommentRate(db, w.data.id, key, now, commentId);
  if (!rate.ok && rate.code === "SIMILAR_CONTENT") return rate;
  const st = nextStatus(current, mod.hold);
  await db.comment.update({
    where: { id: commentId },
    data: {
      body: mod.text.body,
      similarityKey: key,
      status: st.status,
      hiddenReason: st.hiddenReason,
    },
  });
  if (
    st.hiddenReason === "transfer_rumor_unverified" &&
    current.status === "public"
  ) {
    await audit(db, {
      actorType: "system",
      actorName: SYSTEM_ACTOR_NAME,
      action: "auto_hide_rumor",
      targetType: "comment",
      targetId: commentId,
      reason: "고친 댓글: 이적설 낱말 + 공식 링크 없음",
      at: now,
    });
  }
  return ok({
    commentId,
    status: st.status,
    hiddenReason: st.hiddenReason,
    warnings: mod.warnings,
    maskedPersonalInfo: mod.maskedPersonalInfo,
  });
}

export async function listComments(
  db: DbOrTx,
  postId: number,
  opts: { sort?: "latest" | "likes"; viewerId?: number | null } = {},
): Promise<CommentView[]> {
  const post = await db.post.findUnique({
    where: { id: postId },
    select: { authorId: true, acceptedCommentId: true, status: true },
  });
  if (!post || post.status === "deleted") return [];
  const rows = await db.comment.findMany({
    where: { postId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      parentId: true,
      body: true,
      status: true,
      hiddenReason: true,
      authorId: true,
      createdAt: true,
      author: { select: { nickname: true, status: true } },
      evidence: { select: EVIDENCE_CARD_SELECT, orderBy: { position: "asc" } },
    },
  });
  const viewerId = opts.viewerId ?? null;
  const ids = rows.map((r) => r.id);
  const [likes, mine] = await Promise.all([
    likeCounts(db, "comment", ids),
    viewerId && ids.length
      ? db.like.findMany({
          where: {
            targetType: "comment",
            targetId: { in: ids },
            userId: viewerId,
          },
          select: { targetId: true },
        })
      : [],
  ]);
  const likedSet = new Set(mine.map((m) => m.targetId));

  const views = new Map<number, CommentView>();
  for (const r of rows) {
    const isAuthor = viewerId !== null && r.authorId === viewerId;
    const visible =
      r.status === "public" || (r.status === "hidden" && isAuthor);
    views.set(r.id, {
      id: r.id,
      parentId: r.parentId,
      body: visible ? r.body : null,
      bodySegments: visible ? toTextSegments(r.body) : [],
      status: r.status,
      hidden:
        r.status === "hidden"
          ? { reasonLabel: hiddenReasonLabel(r.hiddenReason) ?? "가려진 댓글" }
          : null,
      author:
        r.status === "deleted"
          ? null
          : r.author && r.author.status !== "withdrawn"
            ? { nickname: r.author.nickname }
            : { withdrawn: true },
      isPostAuthor: r.authorId !== null && r.authorId === post.authorId,
      isAccepted: post.acceptedCommentId === r.id,
      createdAt: r.createdAt,
      likeCount: likes.get(r.id) ?? 0,
      evidence: visible ? r.evidence.map(toCardView) : [],
      viewer: { isAuthor, liked: likedSet.has(r.id) },
      replies: [],
    });
  }
  const top: CommentView[] = [];
  for (const v of views.values()) {
    if (v.parentId && views.has(v.parentId))
      views.get(v.parentId)!.replies.push(v);
    else top.push(v);
  }
  // 지운 댓글은 답글이 없으면 아예 빼고, 답글이 있으면 "지워진 댓글" 자리만 남긴다
  const kept = top.filter(
    (c) =>
      c.status !== "deleted" || c.replies.some((r) => r.status !== "deleted"),
  );
  for (const c of kept)
    c.replies = c.replies.filter((r) => r.status !== "deleted");
  if (opts.sort === "likes")
    kept.sort(
      (a, b) =>
        b.likeCount - a.likeCount ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  else kept.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return kept;
}

// ── 공감·답변 채택·근거 판정 ──

async function targetAuthor(
  db: DbOrTx,
  targetType: "post" | "comment" | "rating",
  targetId: number,
): Promise<{ authorId: number | null; visible: boolean } | null> {
  if (targetType === "post") {
    const p = await db.post.findUnique({
      where: { id: targetId },
      select: { authorId: true, status: true },
    });
    return p ? { authorId: p.authorId, visible: p.status === "public" } : null;
  }
  if (targetType === "comment") {
    const c = await db.comment.findUnique({
      where: { id: targetId },
      select: { authorId: true, status: true },
    });
    return c ? { authorId: c.authorId, visible: c.status === "public" } : null;
  }
  const r = await db.matchRating.findUnique({
    where: { id: targetId },
    select: { userId: true, comment: true, commentStatus: true },
  });
  return r
    ? {
        authorId: r.userId,
        visible: r.comment !== null && r.commentStatus === "public",
      }
    : null;
}

export async function toggleLike(
  db: Db,
  viewer: Viewer | null,
  input: { targetType: "post" | "comment" | "rating"; targetId: number },
): Promise<Result<{ liked: boolean; count: number }>> {
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  if (
    !["post", "comment", "rating"].includes(input.targetType) ||
    !Number.isInteger(input.targetId)
  )
    return fail("VALIDATION", "잘못된 요청입니다.");
  const t = await targetAuthor(db, input.targetType, input.targetId);
  if (!t || !t.visible) return FAILURES.notFound("대상");
  if (t.authorId === w.data.id)
    return FAILURES.forbidden("내 글에는 공감할 수 없습니다.");
  const key = {
    targetType: input.targetType,
    targetId: input.targetId,
    userId: w.data.id,
  };
  const existing = await db.like.findUnique({
    where: { targetType_targetId_userId: key },
    select: { id: true },
  });
  if (existing) await db.like.delete({ where: { id: existing.id } });
  else await db.like.create({ data: key }).catch(() => undefined); // 두 번 눌러 동시에 와도 1번만
  const count = await db.like.count({
    where: { targetType: input.targetType, targetId: input.targetId },
  });
  return ok({ liked: !existing, count });
}

export async function acceptAnswer(
  db: Db,
  viewer: Viewer | null,
  input: { postId: number; commentId: number },
): Promise<Result<null>> {
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  const post = await db.post.findUnique({
    where: { id: input.postId },
    select: { authorId: true, kind: true, category: true, status: true },
  });
  if (!post || post.status === "deleted") return FAILURES.notFound();
  if (post.authorId !== w.data.id)
    return FAILURES.forbidden("질문을 쓴 사람만 답변을 채택할 수 있습니다.");
  if (post.kind !== "board" || post.category !== "question")
    return FAILURES.forbidden("질문 글에서만 답변을 채택할 수 있습니다.");
  const c = await db.comment.findUnique({
    where: { id: input.commentId },
    select: { postId: true, authorId: true, status: true },
  });
  if (!c || c.postId !== input.postId || c.status !== "public")
    return FAILURES.notFound("댓글");
  if (c.authorId === w.data.id)
    return FAILURES.forbidden("내 댓글은 채택할 수 없습니다.");
  await db.post.update({
    where: { id: input.postId },
    data: { acceptedCommentId: input.commentId },
  });
  return ok(null);
}

export async function judgeEvidence(
  db: Db,
  viewer: Viewer | null,
  input: { postId: number; verdict: "sufficient" | "insufficient" },
): Promise<Result<JudgmentSummary>> {
  const w = requireWriter(viewer);
  if (!w.ok) return w;
  if (input.verdict !== "sufficient" && input.verdict !== "insufficient")
    return fail("VALIDATION", "판정을 골라 주세요.");
  const post = await db.post.findUnique({
    where: { id: input.postId },
    select: { authorId: true, kind: true, status: true },
  });
  if (!post || post.status !== "public") return FAILURES.notFound();
  if (post.kind !== "note")
    return FAILURES.forbidden("근거 판정은 분석 노트에만 있습니다.");
  if (post.authorId === w.data.id)
    return FAILURES.forbidden("내 노트는 판정할 수 없습니다.");
  await db.evidenceJudgment.upsert({
    where: { postId_userId: { postId: input.postId, userId: w.data.id } },
    create: { postId: input.postId, userId: w.data.id, verdict: input.verdict },
    update: { verdict: input.verdict },
  });
  const s = await judgmentSummaries(db, [input.postId]);
  return ok(s.get(input.postId)!);
}
