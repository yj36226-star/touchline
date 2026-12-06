import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptAnswer,
  addComment,
  createPost,
  getPost,
  judgeEvidence,
  listComments,
  listPlayerFanPosts,
  listPosts,
  listTagOptions,
  toggleLike,
  updateComment,
  updatePost,
} from "./posts";
import {
  buildEvidenceSnapshot,
  getCurrentEvidence,
  listEvidenceOptions,
} from "./evidence";
import type { PostInput } from "./rules";
import type { Viewer } from "./auth";
import {
  createTestDb,
  makeUser,
  NOW,
  seedBasics,
  type Seed,
  type TestDb,
} from "./__tests__/testDb";

// 이적설 자동 가림은 2026-12-06 사용자 결정으로 꺼져 있다(config RUMOR_HOLD_ENABLED). 기능 자체와
// 이적설로 가린 글을 쓰는 시험은 그대로 두려고, 이 파일에서만 켠다.
vi.mock("./config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./config")>()),
  RUMOR_HOLD_ENABLED: true,
}));

let t: TestDb;
let s: Seed;
let alice: Viewer;
let bob: Viewer;
beforeEach(async () => {
  t = createTestDb();
  s = await seedBasics(t.db);
  alice = await makeUser(t.db, { nickname: "앨리스" });
  bob = await makeUser(t.db, { nickname: "바비" });
});
afterEach(async () => {
  await t.close();
});

const board = (over: Partial<PostInput> = {}): PostInput => ({
  kind: "board",
  category: "discussion",
  title: "외데가르드 수비 기여 이야기",
  body: "90분당 xA 가 높아서 상쇄된다고 봅니다.",
  tags: [],
  agreeRules: true,
  ...over,
});
const at = (min: number) => ({
  now: new Date(NOW.getTime() + min * 60 * 1000),
});

describe("권한", () => {
  it("손님은 쓸 수 없다 (읽기는 된다)", async () => {
    const r = await createPost(t.db, null, board());
    expect(!r.ok && r.code).toBe("UNAUTHENTICATED");
    const p = await createPost(t.db, alice, board(), at(0));
    if (!p.ok) throw new Error(p.message);
    expect((await getPost(t.db, p.data.postId, null)).ok).toBe(true);
    expect((await listPosts(t.db, { kind: "board" })).total).toBe(1);
  });

  it("정지 회원은 글·댓글·공감·판정을 못 한다", async () => {
    const banned = await makeUser(t.db, {
      status: "suspended",
      suspendedUntil: new Date(NOW.getTime() + 86400000),
    });
    const p = await createPost(t.db, alice, board(), at(0));
    if (!p.ok) throw new Error(p.message);
    expect((await createPost(t.db, banned, board())).ok).toBe(false);
    const c = await addComment(t.db, banned, {
      postId: p.data.postId,
      body: "댓글",
    });
    expect(!c.ok && c.code).toBe("SUSPENDED");
    expect(
      (
        await toggleLike(t.db, banned, {
          targetType: "post",
          targetId: p.data.postId,
        })
      ).ok,
    ).toBe(false);
  });

  it("남의 글·댓글은 고칠 수 없다, 글 형식은 바꿀 수 없다", async () => {
    const p = await createPost(t.db, alice, board(), at(0));
    if (!p.ok) throw new Error(p.message);
    const r = await updatePost(
      t.db,
      bob,
      p.data.postId,
      board({ title: "바꿈 제목" }),
      at(1),
    );
    expect(!r.ok && r.code).toBe("FORBIDDEN");
    const k = await updatePost(
      t.db,
      alice,
      p.data.postId,
      { ...board(), kind: "note", category: null },
      at(1),
    );
    expect(!k.ok && k.code).toBe("VALIDATION");
    const c = await addComment(
      t.db,
      alice,
      { postId: p.data.postId, body: "내 댓글" },
      at(2),
    );
    if (!c.ok) throw new Error(c.message);
    expect(
      (
        await updateComment(
          t.db,
          bob,
          c.data.commentId,
          { body: "남의 댓글 고치기" },
          at(3),
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await updateComment(
          t.db,
          alice,
          c.data.commentId,
          { body: "고친 댓글" },
          at(3),
        )
      ).ok,
    ).toBe(true);
  });

  it("회원용 함수로는 글을 지울 수 없다 (status 칸을 보내도 거절)", async () => {
    const r = await createPost(t.db, alice, {
      ...board(),
      status: "deleted",
    } as unknown as PostInput);
    expect(!r.ok && r.code).toBe("VALIDATION");
  });

  it("자기 글에는 공감·근거 판정을 못 하고, 질문 글쓴이만 답변 채택", async () => {
    const q = await createPost(
      t.db,
      alice,
      board({ category: "question", title: "xA 와 키패스 차이가 뭔가요" }),
      at(0),
    );
    if (!q.ok) throw new Error(q.message);
    expect(
      (
        await toggleLike(t.db, alice, {
          targetType: "post",
          targetId: q.data.postId,
        })
      ).ok,
    ).toBe(false);
    const like = await toggleLike(t.db, bob, {
      targetType: "post",
      targetId: q.data.postId,
    });
    expect(like.ok && like.data).toEqual({ liked: true, count: 1 });
    const unlike = await toggleLike(t.db, bob, {
      targetType: "post",
      targetId: q.data.postId,
    });
    expect(unlike.ok && unlike.data).toEqual({ liked: false, count: 0 });

    const c = await addComment(
      t.db,
      bob,
      { postId: q.data.postId, body: "xA 는 슈팅 기대값 합이에요" },
      at(1),
    );
    if (!c.ok) throw new Error(c.message);
    expect(
      (
        await acceptAnswer(t.db, bob, {
          postId: q.data.postId,
          commentId: c.data.commentId,
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await acceptAnswer(t.db, alice, {
          postId: q.data.postId,
          commentId: c.data.commentId,
        })
      ).ok,
    ).toBe(true);
    const comments = await listComments(t.db, q.data.postId, {
      viewerId: alice.id,
    });
    expect(comments[0].isAccepted).toBe(true);

    const note = await createPost(
      t.db,
      alice,
      {
        kind: "note",
        title: "노트 제목입니다",
        body: "본문",
        agreeRules: true,
        evidence: [],
      },
      at(2),
    );
    if (!note.ok) throw new Error(note.message);
    expect(
      (
        await judgeEvidence(t.db, alice, {
          postId: note.data.postId,
          verdict: "sufficient",
        })
      ).ok,
    ).toBe(false);
    const j = await judgeEvidence(t.db, bob, {
      postId: note.data.postId,
      verdict: "sufficient",
    });
    expect(j.ok && j.data).toEqual({
      sufficient: 1,
      insufficient: 0,
      ratio: 100,
    });
    // 1인 1판정: 바꾸면 덮어쓴다
    const j2 = await judgeEvidence(t.db, bob, {
      postId: note.data.postId,
      verdict: "insufficient",
    });
    expect(j2.ok && j2.data).toEqual({
      sufficient: 0,
      insufficient: 1,
      ratio: 0,
    });
  });

  it("게시판 규칙 확인을 안 하면 거절", async () => {
    const r = await createPost(t.db, alice, {
      ...board(),
      agreeRules: false,
    } as unknown as PostInput);
    expect(!r.ok && r.fieldErrors?.agreeRules).toBeTruthy();
  });
});

describe("태그", () => {
  it("빅6 1군 선수·빅6 구단만, 최대 5개", async () => {
    const okR = await createPost(
      t.db,
      alice,
      board({
        tags: [
          { type: "player", playerId: s.odegaard },
          { type: "club", clubId: s.ars },
        ],
      }),
      at(0),
    );
    expect(okR.ok).toBe(true);
    const nonBig6 = await createPost(
      t.db,
      alice,
      board({ title: "뉴캐슬 태그", tags: [{ type: "club", clubId: s.new }] }),
      at(1),
    );
    expect(!nonBig6.ok && nonBig6.code).toBe("TAG_INVALID");
    const left = await createPost(
      t.db,
      alice,
      board({
        title: "떠난 선수 태그",
        tags: [{ type: "player", playerId: s.leftPlayer }],
      }),
      at(2),
    );
    expect(!left.ok && left.code).toBe("TAG_INVALID");
    const three = await createPost(
      t.db,
      alice,
      board({
        title: "태그 세 개",
        tags: [s.odegaard, s.rice, s.solanke].map((playerId) => ({
          type: "player" as const,
          playerId,
        })),
      }),
      at(3),
    );
    expect(three.ok).toBe(true);
    const tooMany = await createPost(
      t.db,
      alice,
      board({
        title: "태그 너무 많음",
        tags: [
          { type: "player", playerId: s.odegaard },
          { type: "player", playerId: s.rice },
          { type: "player", playerId: s.solanke },
          { type: "club", clubId: s.ars },
          { type: "club", clubId: s.tot },
          { type: "club", clubId: 999 },
        ],
      }),
      at(4),
    );
    expect(!tooMany.ok && tooMany.fieldErrors?.tags).toBeTruthy();
    const opts = await listTagOptions(t.db);
    expect(opts.players.map((p) => p.id).sort()).toEqual(
      [s.odegaard, s.rice, s.solanke].sort(),
    );
    expect(opts.clubs.map((c) => c.shortName).sort()).toEqual(["ARS", "TOT"]);
  });

  it("선수 페이지 '팬 토론' 칸·구단 필터는 공개 글만", async () => {
    await createPost(
      t.db,
      alice,
      board({ tags: [{ type: "player", playerId: s.odegaard }] }),
      at(0),
    );
    await createPost(
      t.db,
      bob,
      board({
        title: "이적 임박 소식",
        body: "임박했대요",
        tags: [{ type: "player", playerId: s.odegaard }],
      }),
      at(1),
    );
    const fan = await listPlayerFanPosts(t.db, s.odegaard);
    expect(fan.map((p) => p.title)).toEqual(["외데가르드 수비 기여 이야기"]);
    const byClub = await listPosts(t.db, { kind: "board", clubId: s.ars });
    expect(byClub.total).toBe(2); // 가린 글도 목록에는 "가려진 글" 자리로 나온다
    expect(byClub.items.find((i) => i.status === "hidden")?.title).toBeNull();
  });
});

describe("규칙 엔진 연결", () => {
  it("이적설 + 공식 링크 없음 → 올리되 가림 + 처리 기록, 글쓴이만 본문을 본다", async () => {
    const r = await createPost(
      t.db,
      alice,
      board({ title: "하베르츠 이적 임박?", body: "메디컬 끝났다던데" }),
      at(0),
    );
    expect(r.ok && r.data.status).toBe("hidden");
    if (!r.ok) return;
    expect(r.data.hiddenReason).toBe("transfer_rumor_unverified");
    expect(
      await t.db.auditLog.count({
        where: { action: "auto_hide_rumor", targetId: r.data.postId },
      }),
    ).toBe(1);
    const other = await getPost(t.db, r.data.postId, bob);
    expect(other.ok && other.data.body).toBeNull();
    expect(other.ok && other.data.title).toBeNull();
    expect(other.ok && other.data.hidden?.reasonLabel).toContain("이적설");
    const mine = await getPost(t.db, r.data.postId, alice);
    expect(mine.ok && mine.data.body).toBe("메디컬 끝났다던데");
    // 공식 링크를 붙여 고치면 풀린다
    const fixed = await updatePost(
      t.db,
      alice,
      r.data.postId,
      board({
        title: "하베르츠 이적 임박?",
        body: "메디컬 끝났다던데",
        officialLinks: ["https://www.arsenal.com/news/1"],
      }),
      at(5),
    );
    expect(fixed.ok && fixed.data.status).toBe("public");
  });

  it("신고로 가려진 글은 고쳐도 가림이 유지된다", async () => {
    const r = await createPost(t.db, alice, board(), at(0));
    if (!r.ok) throw new Error(r.message);
    await t.db.post.update({
      where: { id: r.data.postId },
      data: { status: "hidden", hiddenReason: "reports_threshold" },
    });
    const u = await updatePost(
      t.db,
      alice,
      r.data.postId,
      board({ body: "고쳤어요 이제 괜찮아요" }),
      at(5),
    );
    expect(u.ok && u.data).toMatchObject({
      status: "hidden",
      hiddenReason: "reports_threshold",
    });
  });

  it("배팅 주소는 저장하지 않는다", async () => {
    const r = await createPost(
      t.db,
      alice,
      board({ body: "여기 https://1xbet.com 들어오세요" }),
      at(0),
    );
    expect(!r.ok && r.code).toBe("BETTING_LINK");
    const c = await addComment(t.db, alice, { postId: 999, body: "x" });
    expect(c.ok).toBe(false);
    expect(await t.db.post.count()).toBe(0);
  });

  it("전화번호·메일은 가려서 저장", async () => {
    const r = await createPost(
      t.db,
      alice,
      board({ body: "연락은 010-1234-5678 이나 me@example.com" }),
      at(0),
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.data.maskedPersonalInfo).toBe(true);
    const row = await t.db.post.findUniqueOrThrow({
      where: { id: r.data.postId },
    });
    expect(row.body).toBe("연락은 ●●● 이나 ●●●");
  });

  it("10분 안에 비슷한 글 3개를 올렸으면 4번째는 막고, 10분 지나면 다시 된다", async () => {
    const spam = (n: number) =>
      board({
        title: `혜택 안내 ${n}`,
        body: "지금 바로 들어오세요 최고의 혜택 드립니다 매일 이벤트 진행 중",
      });
    for (let i = 0; i < 3; i++)
      expect((await createPost(t.db, alice, spam(i), at(i))).ok).toBe(true);
    const fourth = await createPost(t.db, alice, spam(3), at(4));
    expect(!fourth.ok && fourth.code).toBe("SIMILAR_CONTENT");
    // 다른 회원은 상관없음
    expect((await createPost(t.db, bob, spam(9), at(4))).ok).toBe(true);
    expect((await createPost(t.db, alice, spam(4), at(12))).ok).toBe(true);
  });

  it("비슷한 댓글도 같은 규칙", async () => {
    const p = await createPost(t.db, bob, board(), at(0));
    if (!p.ok) throw new Error(p.message);
    for (let i = 0; i < 3; i++)
      expect(
        (
          await addComment(
            t.db,
            alice,
            { postId: p.data.postId, body: `도배 댓글입니다 정말로 ${i}` },
            at(i),
          )
        ).ok,
      ).toBe(true);
    const r = await addComment(
      t.db,
      alice,
      { postId: p.data.postId, body: "도배 댓글입니다 정말로 4" },
      at(4),
    );
    expect(!r.ok && r.code).toBe("SIMILAR_CONTENT");
  });
});

describe("근거 카드 (위조 불가)", () => {
  it("숫자 칸을 보내면 거절한다 (선수·지표만 받음)", async () => {
    const r = await createPost(t.db, alice, {
      kind: "note",
      title: "가짜 숫자 노트",
      body: "본문",
      agreeRules: true,
      evidence: [
        {
          playerId: s.odegaard,
          metricKey: "xa_p90",
          value: 9.99,
          percentile: 100,
        } as never,
      ],
    });
    expect(!r.ok && r.code).toBe("VALIDATION");
    expect(await t.db.evidenceCard.count()).toBe(0);
  });

  it("카드 수치는 서버가 DB 로 계산하고, 붙인 순간의 값으로 고정된다", async () => {
    const expected = await buildEvidenceSnapshot(t.db, {
      playerId: s.odegaard,
      metricKey: "xa_p90",
    });
    expect(expected).not.toBeNull();
    const r = await createPost(
      t.db,
      alice,
      {
        kind: "note",
        title: "외데가르드 xA 노트",
        body: "근거1 참고",
        agreeRules: true,
        evidence: [{ playerId: s.odegaard, metricKey: "xa_p90" }],
      },
      at(0),
    );
    if (!r.ok) throw new Error(r.message);
    const view = await getPost(t.db, r.data.postId, null);
    if (!view.ok) throw new Error(view.message);
    expect(view.data.label).toBe("analysis");
    const card = view.data.evidence[0];
    expect(card).toMatchObject({
      playerId: s.odegaard,
      metricKey: "xa_p90",
      value: expected!.value,
      display: expected!.display,
      percentile: expected!.percentile,
      season: "2026/27",
    });
    expect(card.value).toBeCloseTo((3.36 / 900) * 90, 5);

    // DB 기록이 바뀌어도 저장된 카드는 그대로, "지금 수치 보기"만 바뀐다
    await t.db.fplSeasonStat.updateMany({
      where: { fplId: 101 },
      data: { xa: 9 },
    });
    const again = await getPost(t.db, r.data.postId, null);
    expect(again.ok && again.data.evidence[0].value).toBe(card.value);
    const now = await getCurrentEvidence(t.db, card.id);
    expect(now?.value).toBeCloseTo((9 / 900) * 90, 5);
  });

  it("없는 선수·다른 포지션 지표·이상한 지표는 EVIDENCE_INVALID", async () => {
    for (const pick of [
      { playerId: 9999, metricKey: "xa_p90" },
      { playerId: s.odegaard, metricKey: "saves_p90" },
      { playerId: s.odegaard, metricKey: "made_up" },
    ]) {
      const r = await createPost(t.db, alice, {
        kind: "note",
        title: "노트 제목",
        body: "본문",
        agreeRules: true,
        evidence: [pick],
      });
      expect(!r.ok && r.code, pick.metricKey).toBe("EVIDENCE_INVALID");
    }
  });

  it("근거 0개면 의견, 고칠 때 이미 붙인 카드는 처음 수치를 유지", async () => {
    const r = await createPost(
      t.db,
      alice,
      { kind: "note", title: "의견 노트", body: "그냥 생각", agreeRules: true },
      at(0),
    );
    if (!r.ok) throw new Error(r.message);
    expect(
      (await getPost(t.db, r.data.postId, null)).ok &&
        (await t.db.post.findUniqueOrThrow({ where: { id: r.data.postId } }))
          .label,
    ).toBe("opinion");

    const n = await createPost(
      t.db,
      alice,
      {
        kind: "note",
        title: "근거 노트",
        body: "근거1",
        agreeRules: true,
        evidence: [{ playerId: s.odegaard, metricKey: "xa_p90" }],
      },
      at(1),
    );
    if (!n.ok) throw new Error(n.message);
    const before = await t.db.evidenceCard.findFirstOrThrow({
      where: { postId: n.data.postId },
    });
    await t.db.fplSeasonStat.updateMany({
      where: { fplId: 101 },
      data: { xa: 9 },
    });
    await updatePost(
      t.db,
      alice,
      n.data.postId,
      {
        kind: "note",
        title: "근거 노트",
        body: "근거1 근거2",
        agreeRules: true,
        evidence: [
          { playerId: s.rice, metricKey: "xgi_p90" },
          { playerId: s.odegaard, metricKey: "xa_p90" },
        ],
      },
      at(2),
    );
    const cards = await t.db.evidenceCard.findMany({
      where: { postId: n.data.postId },
      orderBy: { position: "asc" },
    });
    expect(cards.map((c) => c.metricKey)).toEqual(["xgi_p90", "xa_p90"]);
    expect(cards[1].id).toBe(before.id);
    expect(cards[1].value).toBe(before.value);
  });

  it("고를 수 있는 지표 목록은 그 포지션 지표만", async () => {
    const opts = await listEvidenceOptions(t.db, s.odegaard);
    expect(opts.map((o) => o.metricKey)).toContain("xa_p90");
    expect(opts.map((o) => o.metricKey)).not.toContain("saves_p90");
  });

  it("반론 댓글에도 근거 카드 (최대 3개)", async () => {
    const p = await createPost(
      t.db,
      alice,
      { kind: "note", title: "노트 제목", body: "본문", agreeRules: true },
      at(0),
    );
    if (!p.ok) throw new Error(p.message);
    const c = await addComment(
      t.db,
      bob,
      {
        postId: p.data.postId,
        body: "반론: 근거 보세요",
        evidence: [{ playerId: s.rice, metricKey: "xa_p90" }],
      },
      at(1),
    );
    expect(c.ok).toBe(true);
    const list = await listComments(t.db, p.data.postId);
    expect(list[0].evidence).toHaveLength(1);
    const four = await addComment(
      t.db,
      bob,
      {
        postId: p.data.postId,
        body: "많은 근거",
        evidence: Array(4).fill({ playerId: s.rice, metricKey: "xa_p90" }),
      },
      at(2),
    );
    expect(!four.ok && four.code).toBe("VALIDATION");
  });
});

describe("댓글·답글", () => {
  it("답글은 한 단계만, 가려진 댓글은 사유만, 지운 댓글은 답글 없으면 빠짐", async () => {
    const p = await createPost(t.db, alice, board(), at(0));
    if (!p.ok) throw new Error(p.message);
    const c1 = await addComment(
      t.db,
      bob,
      { postId: p.data.postId, body: "첫 댓글" },
      at(1),
    );
    if (!c1.ok) throw new Error(c1.message);
    const r1 = await addComment(
      t.db,
      alice,
      { postId: p.data.postId, parentId: c1.data.commentId, body: "답글" },
      at(2),
    );
    if (!r1.ok) throw new Error(r1.message);
    const r2 = await addComment(
      t.db,
      bob,
      {
        postId: p.data.postId,
        parentId: r1.data.commentId,
        body: "답글의 답글",
      },
      at(3),
    );
    if (!r2.ok) throw new Error(r2.message);
    expect(
      (
        await t.db.comment.findUniqueOrThrow({
          where: { id: r2.data.commentId },
        })
      ).parentId,
    ).toBe(c1.data.commentId);

    const hidden = await addComment(
      t.db,
      bob,
      { postId: p.data.postId, body: "이적 합의 끝" },
      at(4),
    );
    expect(hidden.ok && hidden.data.status).toBe("hidden");
    const c3 = await addComment(
      t.db,
      bob,
      { postId: p.data.postId, body: "지워질 댓글" },
      at(5),
    );
    if (!c3.ok) throw new Error(c3.message);
    await t.db.comment.update({
      where: { id: c3.data.commentId },
      data: { status: "deleted", hiddenReason: "admin" },
    });

    const list = await listComments(t.db, p.data.postId, {
      viewerId: alice.id,
    });
    expect(list.map((c) => c.id)).not.toContain(c3.data.commentId);
    const top = list.find((c) => c.id === c1.data.commentId)!;
    expect(top.replies).toHaveLength(2);
    expect(top.replies[0].isPostAuthor).toBe(true);
    const h = list.find((c) => c.status === "hidden")!;
    expect(h.body).toBeNull();
    expect(h.hidden?.reasonLabel).toBeTruthy();
    // 쓴 사람에게는 보인다
    const forBob = await listComments(t.db, p.data.postId, {
      viewerId: bob.id,
    });
    expect(forBob.find((c) => c.status === "hidden")!.body).toBe(
      "이적 합의 끝",
    );
  });

  it("가려진 글·없는 글에는 댓글을 달 수 없다", async () => {
    const p = await createPost(
      t.db,
      alice,
      board({ body: "합의 임박" }),
      at(0),
    );
    if (!p.ok) throw new Error(p.message);
    expect(
      (
        await addComment(
          t.db,
          bob,
          { postId: p.data.postId, body: "댓글" },
          at(1),
        )
      ).ok,
    ).toBe(false);
  });

  it("글 본문은 링크 조각으로만 돌려준다 (HTML 아님)", async () => {
    const p = await createPost(
      t.db,
      alice,
      board({ body: "<script>x</script> https://www.premierleague.com/a" }),
      at(0),
    );
    if (!p.ok) throw new Error(p.message);
    const v = await getPost(t.db, p.data.postId, null);
    if (!v.ok) throw new Error(v.message);
    expect(v.data.bodySegments[0]).toEqual({
      type: "text",
      text: "<script>x</script> ",
    });
    expect(v.data.bodySegments[1]).toMatchObject({
      type: "link",
      href: "https://www.premierleague.com/a",
    });
  });
});

describe("목록 정렬·공지", () => {
  it("공지는 따로, 공감순·근거순 정렬", async () => {
    const a = await createPost(
      t.db,
      alice,
      board({ title: "첫 글 제목" }),
      at(0),
    );
    const b = await createPost(
      t.db,
      alice,
      board({ title: "둘째 글 제목", body: "다른 본문 내용입니다" }),
      at(1),
    );
    if (!a.ok || !b.ok) throw new Error("작성 실패");
    await toggleLike(t.db, bob, {
      targetType: "post",
      targetId: a.data.postId,
    });
    const carol = await makeUser(t.db);
    await toggleLike(t.db, carol, {
      targetType: "post",
      targetId: a.data.postId,
    });
    await t.db.post.update({
      where: { id: b.data.postId },
      data: { isNotice: true },
    });
    const latest = await listPosts(t.db, { kind: "board" });
    expect(latest.notices.map((n) => n.id)).toEqual([b.data.postId]);
    expect(latest.items.map((n) => n.id)).toEqual([a.data.postId]);
    const c = await createPost(
      t.db,
      alice,
      board({ title: "셋째 글 제목", body: "또 다른 본문입니다 진짜" }),
      at(2),
    );
    if (!c.ok) throw new Error(c.message);
    const likes = await listPosts(t.db, { kind: "board", sort: "likes" });
    expect(likes.items.map((i) => i.id)).toEqual([
      a.data.postId,
      c.data.postId,
    ]);
    expect(likes.items[0].likeCount).toBe(2);
  });
});
