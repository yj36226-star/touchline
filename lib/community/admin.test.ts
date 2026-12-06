import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createNoticePost,
  getContact,
  listAdminPosts,
  listAuditLog,
  listContacts,
  listOpenReports,
  resolveReports,
  setNotice,
  setPostsStatus,
  updateContact,
} from "./admin";
import { getAdminDashboard } from "./dashboard";
import { addComment, createPost, getPost, listPosts } from "./posts";
import { submitReport } from "./reports";
import { submitRatings } from "./ratings";
import { getMemberBySessionToken } from "./auth";
import { tokenHash } from "./core";
import type { Viewer } from "./auth";
import {
  ADMIN,
  createTestDb,
  makeUser,
  NOW,
  seedBasics,
  type Seed,
  type TestDb,
} from "./__tests__/testDb";

let t: TestDb;
let s: Seed;
let author: Viewer;
let r1: Viewer;
let r2: Viewer;
let r3: Viewer;
let postId: number;
beforeEach(async () => {
  t = createTestDb();
  s = await seedBasics(t.db);
  author = await makeUser(t.db, { nickname: "글쓴이" });
  [r1, r2, r3] = [
    await makeUser(t.db),
    await makeUser(t.db),
    await makeUser(t.db),
  ];
  const p = await createPost(
    t.db,
    author,
    {
      kind: "board",
      category: "discussion",
      title: "평범한 글 제목",
      body: "평범한 본문입니다",
      agreeRules: true,
    },
    { now: NOW },
  );
  if (!p.ok) throw new Error(p.message);
  postId = p.data.postId;
});
afterEach(async () => {
  await t.close();
});

const report = (
  v: Viewer,
  reason: "rumor" | "abuse" | "privacy" | "spam" | "personal_info" | "other",
  targetId = postId,
  targetType: "post" | "comment" | "rating" = "post",
) =>
  submitReport(
    t.db,
    v,
    {
      targetType,
      targetId,
      reason,
      ...(reason === "other" ? { detail: "직접 적은 사유" } : {}),
    },
    { now: NOW },
  );
const status = async () =>
  (await t.db.post.findUniqueOrThrow({ where: { id: postId } })).status;

describe("신고 자동 가림", () => {
  it("서로 다른 3명이 신고하면 가림 + 처리 기록(자동 규칙), 2명이면 그대로", async () => {
    await report(r1, "abuse");
    await report(r2, "spam");
    expect(await status()).toBe("public");
    const third = await report(r3, "rumor");
    expect(third.ok && third.data.autoHidden).toBe(true);
    expect(await status()).toBe("hidden");
    const log = await t.db.auditLog.findFirstOrThrow({
      where: { action: "auto_hide_reports" },
    });
    expect(log).toMatchObject({
      actorType: "system",
      targetType: "post",
      targetId: postId,
    });
  });

  it("개인정보 노출 신고는 1건이면 즉시 가림", async () => {
    const r = await report(r1, "personal_info");
    expect(r.ok && r.data.autoHidden).toBe(true);
    expect(
      (await t.db.post.findUniqueOrThrow({ where: { id: postId } }))
        .hiddenReason,
    ).toBe("personal_info_report");
  });

  it("같은 사람은 한 번만, 자기 글은 못 하고, 손님은 못 한다, 기타는 사유 필수", async () => {
    await report(r1, "abuse");
    const again = await report(r1, "spam");
    expect(!again.ok && again.code).toBe("ALREADY_REPORTED");
    const self = await report(author, "abuse");
    expect(!self.ok && self.code).toBe("FORBIDDEN");
    expect(
      (
        await submitReport(t.db, null, {
          targetType: "post",
          targetId: postId,
          reason: "abuse",
        })
      ).ok,
    ).toBe(false);
    const noDetail = await submitReport(t.db, r2, {
      targetType: "post",
      targetId: postId,
      reason: "other",
    });
    expect(!noDetail.ok && noDetail.code).toBe("VALIDATION");
  });

  it("댓글·한 줄 평도 신고·가림 대상 (한 줄 평은 평점이 남는다)", async () => {
    const c = await addComment(
      t.db,
      author,
      { postId, body: "댓글입니다" },
      { now: NOW },
    );
    if (!c.ok) throw new Error(c.message);
    await report(r1, "personal_info", c.data.commentId, "comment");
    expect(
      (
        await t.db.comment.findUniqueOrThrow({
          where: { id: c.data.commentId },
        })
      ).status,
    ).toBe("hidden");

    await submitRatings(
      t.db,
      author,
      {
        matchId: s.matchId,
        ratings: [{ playerId: s.odegaard, score: 3, comment: "한 줄 평" }],
      },
      { now: new Date("2026-12-05T18:00:00Z") },
    );
    const rating = await t.db.matchRating.findFirstOrThrow();
    for (const v of [r1, r2, r3])
      await report(v, "privacy", rating.id, "rating");
    expect(
      await t.db.matchRating.findUniqueOrThrow({ where: { id: rating.id } }),
    ).toMatchObject({ score: 3, commentStatus: "hidden" });
  });

  it("신고자 정보는 화면 함수에 나오지 않는다", async () => {
    await report(r1, "abuse");
    const v = await getPost(t.db, postId, author);
    expect(JSON.stringify(v)).not.toContain(r1.nickname);
    const list = await listOpenReports(t.db, ADMIN);
    expect(JSON.stringify(list)).not.toContain(r1.nickname);
  });
});

describe("운영자 권한", () => {
  it("운영자 세션이 없으면 모든 운영 함수가 ADMIN_REQUIRED", async () => {
    const results = await Promise.all([
      listOpenReports(t.db, null),
      resolveReports(t.db, null, {
        targetType: "post",
        targetId: postId,
        decision: "delete",
        reason: "사유 있음",
      }),
      setPostsStatus(t.db, null, {
        postIds: [postId],
        status: "hidden",
        reason: "사유 있음",
      }),
      setNotice(t.db, null, { postId, pinned: true, reason: "사유 있음" }),
      createNoticePost(t.db, null, {
        kind: "board",
        title: "공지 제목",
        body: "공지",
      }),
      listAdminPosts(t.db, null),
      listAuditLog(t.db, null),
      listContacts(t.db, null),
      getContact(t.db, null, 1),
      updateContact(t.db, null, { id: 1, status: "done" }),
      getAdminDashboard(t.db, null),
    ]);
    for (const r of results) expect(!r.ok && r.code).toBe("ADMIN_REQUIRED");
    expect(await status()).toBe("public");
  });

  it("처리 사유가 없으면 처리하지 않는다", async () => {
    const r = await resolveReports(t.db, ADMIN, {
      targetType: "post",
      targetId: postId,
      decision: "delete",
      reason: " ",
    });
    expect(!r.ok && r.code).toBe("VALIDATION");
    expect(await status()).toBe("public");
  });
});

describe("신고 처리", () => {
  beforeEach(async () => {
    for (const v of [r1, r2, r3]) await report(v, "rumor");
  });

  it("대상별로 묶어 보여 주고 글쓴이 이력도 함께", async () => {
    const l = await listOpenReports(t.db, ADMIN);
    if (!l.ok) throw new Error(l.message);
    expect(l.data.total).toBe(1);
    expect(l.data.items[0]).toMatchObject({
      total: 3,
      reasons: [{ reason: "rumor", count: 3 }],
      target: { type: "post", id: postId, status: "hidden" },
    });
    expect(l.data.items[0].author?.nickname).toBe("글쓴이");
  });

  it("그대로 두기 = 가림 풀기 + 신고 종결 + 기록(누가·왜)", async () => {
    expect(
      (
        await resolveReports(
          t.db,
          ADMIN,
          {
            targetType: "post",
            targetId: postId,
            decision: "keep",
            reason: "이적설 아님, 확인함",
          },
          { now: NOW },
        )
      ).ok,
    ).toBe(true);
    expect(await status()).toBe("public");
    expect(await t.db.report.count({ where: { status: "open" } })).toBe(0);
    expect(
      await t.db.auditLog.findFirstOrThrow({
        where: { action: "report_keep" },
      }),
    ).toMatchObject({
      actorType: "admin",
      actorName: "운영자1",
      reason: "이적설 아님, 확인함",
    });
  });

  it("지우고 7일 정지: 글은 지움(목록·보기에서 사라짐), 글쓴이는 7일 글쓰기 정지", async () => {
    await resolveReports(
      t.db,
      ADMIN,
      {
        targetType: "post",
        targetId: postId,
        decision: "delete_suspend",
        reason: "반복 이적설",
      },
      { now: NOW },
    );
    expect(await status()).toBe("deleted");
    expect((await getPost(t.db, postId, author)).ok).toBe(false);
    expect((await listPosts(t.db, { kind: "board" })).total).toBe(0);
    const u = await t.db.user.findUniqueOrThrow({ where: { id: author.id } });
    expect(u.status).toBe("suspended");
    expect(u.suspendedUntil?.getTime()).toBe(
      NOW.getTime() + 7 * 24 * 60 * 60 * 1000,
    );
    await t.db.userSession.create({
      data: {
        tokenHash: tokenHash("t1"),
        userId: author.id,
        expiresAt: new Date(NOW.getTime() + 30 * 86400000),
      },
    });
    const v = await getMemberBySessionToken(
      t.db,
      "t1",
      new Date(NOW.getTime() + 86400000),
    );
    expect(v?.canWrite).toBe(false);
    const p = await createPost(t.db, v, {
      kind: "board",
      category: "discussion",
      title: "정지 중 글",
      body: "x",
      agreeRules: true,
    });
    expect(!p.ok && p.code).toBe("SUSPENDED");
  });

  it("여러 글 가리기·되살리기, 공지 고정, 운영자 공지 글, 게시글 관리 검색", async () => {
    const r = await setPostsStatus(t.db, ADMIN, {
      postIds: [postId],
      status: "public",
      reason: "확인 결과 문제 없음",
    });
    expect(r.ok && r.data.changed).toBe(1);
    expect(await t.db.report.count({ where: { status: "open" } })).toBe(0);
    await setNotice(t.db, ADMIN, { postId, pinned: true, reason: "공지로" });
    const n = await createNoticePost(t.db, ADMIN, {
      kind: "board",
      title: "게시판 규칙",
      body: "이적설·비하·배팅 광고는 바로 가립니다",
    });
    expect(n.ok).toBe(true);
    const list = await listPosts(t.db, { kind: "board" });
    expect(list.notices.map((x) => x.author)).toContainEqual({ admin: true });
    const admin = await listAdminPosts(t.db, ADMIN, { q: "규칙" });
    expect(admin.ok && admin.data.items.map((i) => i.author)).toEqual([
      "운영자",
    ]);
    const log = await listAuditLog(t.db, ADMIN, {
      targetType: "post",
      targetId: postId,
    });
    expect(log.ok && log.data.map((l) => l.action)).toEqual(
      expect.arrayContaining(["unhide", "notice_pin", "auto_hide_reports"]),
    );
  });
});

describe("문의 함", () => {
  const contact = (over: Record<string, unknown> = {}) =>
    t.db.contactMessage.create({
      data: {
        kind: "takedown",
        subject: "사진 삭제 요청",
        body: "제가 찍은 사진입니다",
        replyEmail: "owner@example.com",
        ipHash: "c".repeat(64),
        ...over,
      },
    });

  it("답장 메일은 가려서만, 열람 기록, 종결하면 메일 지움", async () => {
    const c = await contact();
    const v = await getContact(t.db, ADMIN, c.id);
    if (!v.ok) throw new Error(v.message);
    expect(v.data.maskedEmail).toBe("o•••@example.com");
    expect(JSON.stringify(v.data)).not.toContain("owner@example.com");
    expect(v.data.kindLabel).toBe("삭제 요청");
    expect(
      await t.db.auditLog.count({
        where: { action: "contact_view", targetId: c.id },
      }),
    ).toBe(1);

    await updateContact(t.db, ADMIN, {
      id: c.id,
      status: "reviewing",
      adminNote: "커먼즈 라이선스 다시 확인",
    });
    let row = await t.db.contactMessage.findUniqueOrThrow({
      where: { id: c.id },
    });
    expect(row).toMatchObject({
      status: "reviewing",
      adminNote: "커먼즈 라이선스 다시 확인",
      replyEmail: "owner@example.com",
    });
    await updateContact(
      t.db,
      ADMIN,
      { id: c.id, status: "done" },
      { now: NOW },
    );
    row = await t.db.contactMessage.findUniqueOrThrow({ where: { id: c.id } });
    expect(row).toMatchObject({
      status: "done",
      replyEmail: null,
      handledAt: NOW,
    });
  });

  it("상태별 개수", async () => {
    await contact();
    await contact({ status: "replied" });
    const l = await listContacts(t.db, ADMIN);
    expect(l.ok && l.data.counts).toEqual({
      received: 1,
      reviewing: 0,
      replied: 1,
      done: 0,
    });
    expect(
      (await updateContact(t.db, ADMIN, { id: 1, status: "bogus" as never }))
        .ok,
    ).toBe(false);
  });

  it("DB 도 종결 상태에 답장 메일이 남는 것을 막는다", async () => {
    await expect(contact({ status: "done" })).rejects.toThrow();
  });
});

describe("대시보드", () => {
  it("새 문의·처리할 신고·오늘 글/댓글/평점·데이터 갱신 실패·API 예산 7일·이슈 현황", async () => {
    await t.db.contactMessage.create({
      data: {
        kind: "error",
        body: "표가 잘려요",
        ipHash: "d".repeat(64),
        createdAt: new Date(NOW.getTime() - 3600000),
      },
    });
    for (const v of [r1, r2, r3]) await report(v, "spam");
    const q = await createPost(
      t.db,
      r1,
      {
        kind: "board",
        category: "question",
        title: "질문 있어요",
        body: "질문",
        agreeRules: true,
      },
      { now: NOW },
    );
    if (!q.ok) throw new Error(q.message);
    await addComment(
      t.db,
      author,
      { postId: q.data.postId, body: "댓글" },
      { now: NOW },
    );
    // 어제 글 하나
    await t.db.post.create({
      data: {
        kind: "board",
        category: "discussion",
        title: "어제 글",
        body: "x",
        authorId: r2.id,
        similarityKey: "x",
        createdAt: new Date(NOW.getTime() - 24 * 3600000),
      },
    });
    // 데이터 갱신 기록
    await t.db.sourceLog.createMany({
      data: [
        {
          source: "fpl",
          endpoint: "bootstrap-static/",
          status: 200,
          calledAt: new Date(NOW.getTime() - 3600000),
        },
        {
          source: "fpl",
          endpoint: "element-summary/123/",
          status: 0,
          calledAt: new Date(NOW.getTime() - 1800000),
        },
        {
          source: "api-football",
          endpoint: "/players",
          status: 200,
          calledAt: new Date(NOW.getTime() - 3600000),
        },
        {
          source: "api-football",
          endpoint: "/players",
          status: 200,
          calledAt: new Date(NOW.getTime() - 2 * 86400000),
        },
        {
          source: "api-football",
          endpoint: "/players",
          status: 200,
          cached: true,
          calledAt: new Date(NOW.getTime() - 3600000),
        },
      ],
    });
    await t.db.issue.createMany({
      data: [
        {
          playerId: s.odegaard,
          date: NOW,
          title: "a",
          summary: "a",
          status: "ongoing",
          sourceUrl: "https://www.arsenal.com/a",
          sourceName: "아스널",
        },
        {
          playerId: s.odegaard,
          date: NOW,
          title: "b",
          summary: "b",
          status: "closed",
          sourceUrl: "https://www.arsenal.com/b",
          sourceName: "아스널",
        },
      ],
    });

    const d = await getAdminDashboard(t.db, ADMIN, NOW);
    if (!d.ok) throw new Error(d.message);
    expect(d.data.contacts).toMatchObject({ newCount: 1, reviewingCount: 0 });
    expect(d.data.reports).toMatchObject({ openTargets: 1, autoHidden: 1 });
    expect(d.data.today).toEqual({
      posts: 2,
      comments: 1,
      ratings: 0,
      yesterday: { posts: 1, comments: 0, ratings: 0 },
    });
    const fpl = d.data.dataUpdates.find((x) => x.source === "fpl")!;
    expect(fpl).toMatchObject({ ok: false, lastStatus: 0, failures24h: 1 });
    expect(fpl.lastFailure?.endpoint).toBe("element-summary/123/");
    expect(d.data.dataFailures24h).toBe(1);
    expect(d.data.apiBudget.days).toHaveLength(7);
    expect(d.data.apiBudget.days.at(-1)).toEqual({
      day: "2026-12-06",
      count: 1,
    });
    expect(d.data.apiBudget.days.reduce((a, x) => a + x.count, 0)).toBe(2); // 캐시 적중은 세지 않음
    expect(d.data.apiBudget).toMatchObject({ limit: 100, stopAt: 90 });
    expect(d.data.issues).toEqual({ total: 2, ongoing: 1, closed: 1 });
  });
});
