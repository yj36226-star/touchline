// listPosts 라벨(분석/의견) 걸러 보기 · 내가 쓴 글 (Phase 9 보충)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPost, listPosts } from "./posts";
import { createNoticePost } from "./admin";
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
const at = (min: number) => ({
  now: new Date(NOW.getTime() + min * 60 * 1000),
});
beforeEach(async () => {
  t = createTestDb();
  s = await seedBasics(t.db);
  alice = await makeUser(t.db, { nickname: "앨리스" });
  bob = await makeUser(t.db, { nickname: "밥밥" });
});
afterEach(async () => {
  await t.close();
});

async function post(
  v: Viewer,
  input: Record<string, unknown>,
  when: { now: Date },
) {
  const r = await createPost(
    t.db,
    v,
    { agreeRules: true, body: "본문입니다", ...input } as never,
    when,
  );
  if (!r.ok) throw new Error(r.message);
  return r.data.postId;
}

describe("라벨 걸러 보기", () => {
  it("분석만·의견만 보기 (근거 카드가 있으면 분석)", async () => {
    const analysis = await post(
      alice,
      {
        kind: "note",
        title: "외데가르드 xA 노트",
        evidence: [{ playerId: s.odegaard, metricKey: "xa_p90" }],
      },
      at(0),
    );
    const opinion = await post(
      bob,
      { kind: "note", title: "그냥 느낌 노트" },
      at(11),
    );
    expect(
      (await listPosts(t.db, { kind: "note", label: "analysis" })).items.map(
        (i) => i.id,
      ),
    ).toEqual([analysis]);
    expect(
      (await listPosts(t.db, { kind: "note", label: "opinion" })).items.map(
        (i) => i.id,
      ),
    ).toEqual([opinion]);
    const all = await listPosts(t.db, { kind: "note" });
    expect(all.total).toBe(2);
  });
});

describe("내가 쓴 글", () => {
  it("내 글만, 두 형식 모두, 가려진 내 글도 제목이 보이고, 공지는 붙지 않는다", async () => {
    await createNoticePost(t.db, ADMIN, {
      kind: "board",
      title: "게시판 규칙",
      body: "규칙",
    });
    const mine1 = await post(
      alice,
      { kind: "board", category: "discussion", title: "내 토론 글" },
      at(0),
    );
    const mine2 = await post(
      alice,
      { kind: "note", title: "내 분석 노트" },
      at(11),
    );
    const hidden = await post(
      alice,
      { kind: "board", category: "question", title: "메디컬 임박 질문" },
      at(22),
    );
    await post(
      bob,
      { kind: "board", category: "discussion", title: "남의 글입니다" },
      at(33),
    );
    expect(
      (await t.db.post.findUniqueOrThrow({ where: { id: hidden } })).status,
    ).toBe("hidden");

    const r = await listPosts(t.db, { mine: true, viewerId: alice.id });
    expect(r.items.map((i) => i.id)).toEqual([hidden, mine2, mine1]);
    expect(r.items[0].title).toBe("메디컬 임박 질문");
    expect(r.notices).toEqual([]);
    expect(r.total).toBe(3);

    expect(
      (
        await listPosts(t.db, { mine: true, viewerId: alice.id, kind: "note" })
      ).items.map((i) => i.id),
    ).toEqual([mine2]);
    // 남이 보면 가려진 글 제목은 숨김 (기존 규칙)
    const asBob = await listPosts(t.db, { kind: "board", viewerId: bob.id });
    expect(asBob.items.find((i) => i.id === hidden)?.title).toBeNull();
  });

  it("로그인하지 않았으면 빈 목록", async () => {
    await post(
      alice,
      { kind: "board", category: "discussion", title: "내 토론 글" },
      at(0),
    );
    expect(await listPosts(t.db, { mine: true })).toMatchObject({
      items: [],
      total: 0,
      notices: [],
    });
  });
});
