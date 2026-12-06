import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { castVote, getVoteViews, listVotesForBoard } from "./votes";
import {
  createTestDb,
  makeUser,
  seedBasics,
  type Seed,
  type TestDb,
} from "../community/__tests__/testDb";

let t: TestDb;
let s: Seed;
let matchId: number; // 아직 안 열린 경기 (킥오프 2099)
const NOW = new Date("2026-12-06T03:00:00.000Z");

beforeEach(async () => {
  t = createTestDb();
  s = await seedBasics(t.db);
  const m = await t.db.match.create({
    data: {
      date: new Date("2099-01-01T12:00:00Z"),
      gameweek: 20,
      homeClubId: s.ars,
      awayClubId: s.tot,
      finished: false,
    },
  });
  matchId = m.id;
});
afterEach(async () => {
  await t.close();
});

describe("castVote", () => {
  it("손님은 투표할 수 없다", async () => {
    const r = await castVote(t.db, null, { matchId, pick: "H" }, { now: NOW });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("UNAUTHENTICATED");
  });
  it("회원은 1표, 다시 누르면 바뀐다(표는 늘지 않는다)", async () => {
    const fan = await makeUser(t.db, { nickname: "투표팬" });
    const a = await castVote(t.db, fan, { matchId, pick: "H" }, { now: NOW });
    expect(a.ok && a.data.myPick).toBe("H");
    const b = await castVote(t.db, fan, { matchId, pick: "A" }, { now: NOW });
    expect(b.ok && b.data.myPick).toBe("A");
    expect(b.ok && b.data.total).toBe(1);
    expect(await t.db.predictionVote.count()).toBe(1);
  });
  it("이상한 값·없는 경기는 거절", async () => {
    const fan = await makeUser(t.db, { nickname: "투표팬" });
    expect(
      (await castVote(t.db, fan, { matchId, pick: "X" }, { now: NOW })).ok,
    ).toBe(false);
    const nf = await castVote(
      t.db,
      fan,
      { matchId: 999999, pick: "H" },
      { now: NOW },
    );
    expect(!nf.ok && nf.code).toBe("NOT_FOUND");
  });
  it("킥오프가 지난 경기는 닫혀 있다", async () => {
    const fan = await makeUser(t.db, { nickname: "투표팬" });
    const late = new Date("2099-01-01T12:00:01Z");
    const r = await castVote(t.db, fan, { matchId, pick: "H" }, { now: late });
    expect(!r.ok && r.code).toBe("RATING_CLOSED");
  });
});

describe("getVoteViews: 팬 비율 공개 규칙", () => {
  it("내가 고르기 전에는 비율을 주지 않고 인원만, 고른 뒤에는 비율", async () => {
    const f1 = await makeUser(t.db, { nickname: "팬일" });
    const f2 = await makeUser(t.db, { nickname: "팬이" });
    await castVote(t.db, f1, { matchId, pick: "H" }, { now: NOW });
    const before = (await getVoteViews(t.db, [matchId], f2.id, NOW)).get(
      matchId,
    )!;
    expect(before.counts).toBeNull();
    expect(before.total).toBe(1);
    expect(before.myPick).toBeNull();
    await castVote(t.db, f2, { matchId, pick: "D" }, { now: NOW });
    const after = (await getVoteViews(t.db, [matchId], f2.id, NOW)).get(
      matchId,
    )!;
    expect(after.counts).toMatchObject({ H: 1, D: 1, total: 2 });
    // 손님은 킥오프 전에는 비율을 못 본다
    const guest = (await getVoteViews(t.db, [matchId], null, NOW)).get(
      matchId,
    )!;
    expect(guest.counts).toBeNull();
  });
  it("킥오프 뒤에는 누구에게나 공개", async () => {
    const f1 = await makeUser(t.db, { nickname: "팬일" });
    await castVote(t.db, f1, { matchId, pick: "H" }, { now: NOW });
    const late = new Date("2099-01-02T00:00:00Z");
    const guest = (await getVoteViews(t.db, [matchId], null, late)).get(
      matchId,
    )!;
    expect(guest.counts).toMatchObject({ H: 1, total: 1 });
    expect(guest.open).toBe(false);
  });
});

describe("listVotesForBoard", () => {
  it("점수가 있는 경기의 투표만, 닉네임과 함께", async () => {
    const fan = await makeUser(t.db, { nickname: "랭킹팬" });
    await castVote(t.db, fan, { matchId, pick: "H" }, { now: NOW });
    expect(await listVotesForBoard(t.db)).toHaveLength(0);
    await t.db.match.update({
      where: { id: matchId },
      data: { homeScore: 2, awayScore: 1, finished: true },
    });
    const rows = await listVotesForBoard(t.db);
    expect(rows).toEqual([
      { userId: fan.id, nickname: "랭킹팬", matchId, pick: "H" },
    ]);
  });
});
