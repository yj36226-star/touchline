// 닉네임 바꾸기·탈퇴 (Phase 9 보충, 메인 기본값 2026-12-06)
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  changeNickname,
  getMemberBySessionToken,
  getMyAccount,
  signIn,
  signUp,
  withdraw,
  type Viewer,
} from "./auth";
import { createNoticePost, listAdminPosts, listOpenReports } from "./admin";
import {
  addComment,
  createPost,
  getPost,
  listComments,
  listPosts,
} from "./posts";
import { listRatingComments, submitRatings } from "./ratings";
import { submitReport } from "./reports";
import {
  ADMIN,
  createTestDb,
  makeUser,
  NOW,
  seedBasics,
  type TestDb,
} from "./__tests__/testDb";

let t: TestDb;
beforeEach(() => {
  t = createTestDb();
});
afterEach(async () => {
  await t.close();
});

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);
const ctx = (now = NOW) => ({ ipHash: "a".repeat(64), now });
const good = {
  email: "fan@example.com",
  password: "long-password-123",
  nickname: "북런던팬",
  ageOver14: true,
  agreeTerms: true,
  agreePrivacy: true,
} as const;

async function member(
  input: Parameters<typeof signUp>[1] = good,
  now = NOW,
): Promise<{ viewer: Viewer; token: string }> {
  const r = await signUp(t.db, input, ctx(now));
  if (!r.ok) throw new Error(r.message);
  const viewer = await getMemberBySessionToken(t.db, r.data.sessionToken, now);
  if (!viewer) throw new Error("세션 없음");
  return { viewer, token: r.data.sessionToken };
}

describe("닉네임 바꾸기", () => {
  it("가입 뒤 첫 변경은 바로, 그다음은 30일 뒤부터. 바꾼 시각 기록", async () => {
    const { viewer } = await member();
    const first = await changeNickname(
      t.db,
      viewer,
      { nickname: "아스널팬" },
      { now: NOW },
    );
    expect(first.ok && first.data.nickname).toBe("아스널팬");
    expect(first.ok && first.data.nextNicknameChangeAt).toEqual(at(30));
    expect(
      (await t.db.user.findUniqueOrThrow({ where: { id: viewer.id } }))
        .nicknameChangedAt,
    ).toEqual(NOW);

    const soon = await changeNickname(
      t.db,
      viewer,
      { nickname: "다른이름" },
      { now: new Date(at(30).getTime() - 1) },
    );
    expect(!soon.ok && soon.code).toBe("NICKNAME_COOLDOWN");
    if (!soon.ok) expect(soon.fieldErrors?.nickname).toContain("30일");
    const me = await getMyAccount(t.db, viewer, at(29));
    expect(me.ok && me.data.nextNicknameChangeAt).toEqual(at(30));

    const later = await changeNickname(
      t.db,
      viewer,
      { nickname: "다른이름" },
      { now: at(30) },
    );
    expect(later.ok).toBe(true);
    expect(await getMyAccount(t.db, viewer, at(60))).toMatchObject({
      ok: true,
      data: { nickname: "다른이름", nextNicknameChangeAt: null },
    });
    expect(
      await t.db.auditLog.count({ where: { action: "member_nickname" } }),
    ).toBe(2);
  });

  it("가입 규칙 그대로·중복 금지·같은 이름 거절", async () => {
    const { viewer } = await member();
    await makeUser(t.db, { nickname: "이미있음" });
    for (const nickname of [
      "한",
      "a".repeat(13),
      "운영자",
      "010-1234-5678",
      "공백 있음",
    ]) {
      const r = await changeNickname(t.db, viewer, { nickname }, { now: NOW });
      expect(!r.ok && r.code, nickname).toBe("VALIDATION");
    }
    const dup = await changeNickname(
      t.db,
      viewer,
      { nickname: "이미있음" },
      { now: NOW },
    );
    expect(!dup.ok && dup.code).toBe("DUPLICATE_NICKNAME");
    const same = await changeNickname(
      t.db,
      viewer,
      { nickname: "북런던팬" },
      { now: NOW },
    );
    expect(!same.ok && same.code).toBe("VALIDATION");
    // 실패는 바꾼 시각을 남기지 않는다
    expect(
      (await t.db.user.findUniqueOrThrow({ where: { id: viewer.id } }))
        .nicknameChangedAt,
    ).toBeNull();
  });

  it("손님·글쓰기 정지 회원은 못 바꾼다", async () => {
    expect((await changeNickname(t.db, null, { nickname: "새이름" })).ok).toBe(
      false,
    );
    const banned = await makeUser(t.db, {
      status: "suspended",
      suspendedUntil: at(3),
    });
    const r = await changeNickname(
      t.db,
      banned,
      { nickname: "새이름" },
      { now: NOW },
    );
    expect(!r.ok && r.code).toBe("SUSPENDED");
  });
});

describe("탈퇴", () => {
  it("비밀번호가 틀리면 지우지 않고, 로그인과 같은 잠금(15분 5회)을 쓴다", async () => {
    const { viewer } = await member();
    const bad = await withdraw(
      t.db,
      viewer,
      { password: "wrong-password-1" },
      ctx(),
    );
    expect(!bad.ok && bad.code).toBe("INVALID_CREDENTIALS");
    expect(!bad.ok && bad.fieldErrors?.password).toBeTruthy();
    const empty = await withdraw(t.db, viewer, { password: "" }, ctx());
    expect(!empty.ok && empty.code).toBe("VALIDATION");
    for (let i = 0; i < 4; i++)
      await withdraw(t.db, viewer, { password: "wrong-password-1" }, ctx());
    const locked = await withdraw(
      t.db,
      viewer,
      { password: good.password },
      ctx(),
    );
    expect(!locked.ok && locked.code).toBe("LOCKED");
    // 같은 메일 로그인도 잠김
    expect(
      (
        await signIn(
          t.db,
          { email: good.email, password: good.password },
          ctx(),
        )
      ).ok,
    ).toBe(false);
    expect(await t.db.user.count()).toBe(1);
    expect(
      (await withdraw(t.db, null, { password: good.password }, ctx())).ok,
    ).toBe(false);
  });

  it("메일·비밀번호 해시·세션·로그인 기록은 바로 삭제, 같은 메일·닉네임으로 다시 가입 가능", async () => {
    const { viewer, token } = await member();
    await signIn(
      t.db,
      { email: good.email, password: "wrong-password-1" },
      ctx(),
    );
    const r = await withdraw(
      t.db,
      viewer,
      { password: good.password },
      ctx(at(1)),
    );
    expect(r.ok).toBe(true);
    expect(await t.db.user.count()).toBe(0);
    expect(await t.db.userSession.count()).toBe(0);
    expect(await t.db.authAttempt.count({ where: { scope: "member" } })).toBe(
      0,
    );
    expect(await getMemberBySessionToken(t.db, token, at(1))).toBeNull();
    const log = await t.db.auditLog.findFirstOrThrow({
      where: { action: "member_withdraw" },
    });
    expect(log).toMatchObject({
      actorType: "member",
      targetType: "user",
      targetId: viewer.id,
    });
    expect(JSON.stringify(log)).not.toContain("fan@example.com");

    const again = await signUp(t.db, good, ctx(at(2)));
    expect(again.ok).toBe(true);
  });

  it("쓴 글·댓글·평점·신고는 남고 글쓴이는 '탈퇴 회원' (운영자 공지와 섞이지 않음)", async () => {
    const s = await seedBasics(t.db);
    const { viewer } = await member();
    const other = await makeUser(t.db, { nickname: "남은회원" });
    const notice = await createNoticePost(t.db, ADMIN, {
      kind: "board",
      title: "게시판 규칙",
      body: "규칙",
    });
    const p = await createPost(
      t.db,
      viewer,
      {
        kind: "board",
        category: "discussion",
        title: "탈퇴할 회원 글",
        body: "본문",
        agreeRules: true,
      },
      { now: NOW },
    );
    if (!p.ok || !notice.ok) throw new Error("글 실패");
    const otherPost = await createPost(
      t.db,
      other,
      {
        kind: "board",
        category: "discussion",
        title: "남은 회원 글",
        body: "본문",
        agreeRules: true,
      },
      { now: NOW },
    );
    if (!otherPost.ok) throw new Error("글 실패");
    await addComment(
      t.db,
      viewer,
      { postId: otherPost.data.postId, body: "탈퇴할 회원 댓글" },
      { now: NOW },
    );
    const rated = await submitRatings(
      t.db,
      viewer,
      {
        matchId: s.matchId,
        ratings: [{ playerId: s.odegaard, score: 8, comment: "좋았다" }],
      },
      { now: new Date("2026-12-05T18:00:00Z") },
    );
    expect(rated.ok).toBe(true);
    await submitReport(
      t.db,
      viewer,
      { targetType: "post", targetId: otherPost.data.postId, reason: "spam" },
      { now: NOW },
    );

    expect(
      (await withdraw(t.db, viewer, { password: good.password }, ctx())).ok,
    ).toBe(true);

    const post = await getPost(t.db, p.data.postId, null);
    expect(post.ok && post.data.author).toEqual({ withdrawn: true });
    const list = await listPosts(t.db, { kind: "board" });
    expect(list.items.find((i) => i.id === p.data.postId)?.author).toEqual({
      withdrawn: true,
    });
    expect(list.notices[0].author).toEqual({ admin: true });
    const comments = await listComments(t.db, otherPost.data.postId);
    expect(comments[0].author).toEqual({ withdrawn: true });
    const rc = await listRatingComments(t.db, {
      matchId: s.matchId,
      playerId: s.odegaard,
    });
    expect(rc.items[0]).toMatchObject({
      nickname: null,
      score: 8,
      comment: "좋았다",
    });
    expect(await t.db.matchRating.count({ where: { userId: null } })).toBe(1);
    expect(await t.db.report.count({ where: { reporterId: null } })).toBe(1);
    const admin = await listAdminPosts(t.db, ADMIN, { q: "탈퇴할" });
    expect(admin.ok && admin.data.items[0].author).toBe("탈퇴 회원");
    const reports = await listOpenReports(t.db, ADMIN);
    expect(reports.ok && reports.data.total).toBe(1);
  });

  it("탈퇴한 신고자의 신고도 자동 가림 수에 든다 (서로 다른 3명)", async () => {
    const author = await makeUser(t.db);
    const p = await createPost(
      t.db,
      author,
      {
        kind: "board",
        category: "discussion",
        title: "신고될 글",
        body: "본문",
        agreeRules: true,
      },
      { now: NOW },
    );
    if (!p.ok) throw new Error(p.message);
    const a = await member();
    const b = await member({
      ...good,
      email: "b@example.com",
      nickname: "두번째",
    });
    await submitReport(
      t.db,
      a.viewer,
      { targetType: "post", targetId: p.data.postId, reason: "abuse" },
      { now: NOW },
    );
    await submitReport(
      t.db,
      b.viewer,
      { targetType: "post", targetId: p.data.postId, reason: "abuse" },
      { now: NOW },
    );
    await withdraw(t.db, a.viewer, { password: good.password }, ctx());
    await withdraw(t.db, b.viewer, { password: good.password }, ctx());
    const c = await makeUser(t.db);
    const third = await submitReport(
      t.db,
      c,
      { targetType: "post", targetId: p.data.postId, reason: "abuse" },
      { now: NOW },
    );
    expect(third.ok && third.data.autoHidden).toBe(true);
  });
});
