import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMatchRatingBoard,
  listRatingComments,
  listRatingMatches,
  ratingWindow,
  submitRatings,
} from "./ratings";
import type { Viewer } from "./auth";
import {
  createTestDb,
  makeUser,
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
let fan: Viewer;
beforeEach(async () => {
  t = createTestDb();
  s = await seedBasics(t.db);
  fan = await makeUser(t.db, { nickname: "평점팬" });
});
afterEach(async () => {
  await t.close();
});

// 시드 경기 킥오프 2026-12-05 15:00Z → 종료 추정 17:00Z → 17:30Z 열림 → 12-08 17:00Z 닫힘
const KICKOFF = new Date("2026-12-05T15:00:00.000Z");
const plus = (min: number) => new Date(KICKOFF.getTime() + min * 60 * 1000);
const OPEN_AT = plus(150);
const CLOSE_AT = plus(120 + 72 * 60);

describe("평점 열림·닫힘 시각", () => {
  it("경기 중·종료 30분 전에는 닫힘, 종료 30분 뒤 열림, 종료 72시간 뒤 닫힘", () => {
    const m = { date: KICKOFF, finished: true };
    expect(ratingWindow(m, plus(60)).state).toBe("before");
    expect(ratingWindow(m, plus(149)).state).toBe("before");
    expect(ratingWindow(m, OPEN_AT).state).toBe("open");
    expect(ratingWindow(m, new Date(CLOSE_AT.getTime() - 1)).state).toBe(
      "open",
    );
    expect(ratingWindow(m, CLOSE_AT).state).toBe("closed");
    expect(ratingWindow(m, OPEN_AT).opensAt).toEqual(OPEN_AT);
    expect(ratingWindow(m, OPEN_AT).closesAt).toEqual(CLOSE_AT);
  });
  it("끝났다는 표시가 없으면 시각이 지나도 열지 않는다 (연기·중단 경기)", () => {
    expect(
      ratingWindow({ date: KICKOFF, finished: false }, plus(300)).state,
    ).toBe("before");
  });

  it("닫힌 시각에 내면 RATING_CLOSED, 저장 안 됨", async () => {
    for (const now of [plus(100), CLOSE_AT]) {
      const r = await submitRatings(
        t.db,
        fan,
        { matchId: s.matchId, ratings: [{ playerId: s.odegaard, score: 7 }] },
        { now },
      );
      expect(!r.ok && r.code).toBe("RATING_CLOSED");
    }
    expect(await t.db.matchRating.count()).toBe(0);
  });
});

describe("1인 1표", () => {
  it("다시 내면 새 표가 아니라 고쳐진다", async () => {
    const first = await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [
          { playerId: s.odegaard, score: 7, comment: "전진 패스가 좋았다" },
        ],
      },
      { now: OPEN_AT },
    );
    expect(first.ok && first.data.saved).toBe(1);
    await submitRatings(
      t.db,
      fan,
      { matchId: s.matchId, ratings: [{ playerId: s.odegaard, score: 9 }] },
      { now: plus(200) },
    );
    const rows = await t.db.matchRating.findMany({
      where: { matchId: s.matchId, playerId: s.odegaard },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].score).toBe(9);
    expect(rows[0].comment).toBeNull();
  });

  it("DB 유일 제약이 같은 (경기·선수·회원) 두 번째 행을 막는다", async () => {
    const data = {
      matchId: s.matchId,
      playerId: s.odegaard,
      userId: fan.id,
      score: 5,
    };
    await t.db.matchRating.create({ data });
    await expect(t.db.matchRating.create({ data })).rejects.toThrow();
  });

  it("한 요청에 같은 선수 두 번은 거절", async () => {
    const r = await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [
          { playerId: s.odegaard, score: 7 },
          { playerId: s.odegaard, score: 3 },
        ],
      },
      { now: OPEN_AT },
    );
    expect(!r.ok && r.code).toBe("VALIDATION");
  });

  it("점수는 1~10, 한 줄 평은 60자까지", async () => {
    for (const score of [0, 11, 6.5]) {
      const r = await submitRatings(
        t.db,
        fan,
        { matchId: s.matchId, ratings: [{ playerId: s.odegaard, score }] },
        { now: OPEN_AT },
      );
      expect(!r.ok && r.code, String(score)).toBe("VALIDATION");
    }
    const long = await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [{ playerId: s.odegaard, score: 6, comment: "가".repeat(61) }],
      },
      { now: OPEN_AT },
    );
    expect(!long.ok && long.code).toBe("VALIDATION");
    const ok60 = await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [{ playerId: s.odegaard, score: 6, comment: "가".repeat(60) }],
      },
      { now: OPEN_AT },
    );
    expect(ok60.ok).toBe(true);
  });

  it("손님·정지 회원은 평점을 낼 수 없다", async () => {
    expect(
      (
        await submitRatings(
          t.db,
          null,
          { matchId: s.matchId, ratings: [{ playerId: s.odegaard, score: 7 }] },
          { now: OPEN_AT },
        )
      ).ok,
    ).toBe(false);
    const banned = await makeUser(t.db, {
      status: "suspended",
      suspendedUntil: plus(99999),
    });
    const r = await submitRatings(
      t.db,
      banned,
      { matchId: s.matchId, ratings: [{ playerId: s.odegaard, score: 7 }] },
      { now: OPEN_AT },
    );
    expect(!r.ok && r.code).toBe("SUSPENDED");
  });
});

describe("평점 받는 선수", () => {
  it("10분 미만 출전·그 경기에 없는 선수는 PLAYER_NOT_ELIGIBLE", async () => {
    const short = await submitRatings(
      t.db,
      fan,
      { matchId: s.matchId, ratings: [{ playerId: s.leftPlayer, score: 6 }] },
      { now: OPEN_AT },
    );
    expect(!short.ok && short.code).toBe("PLAYER_NOT_ELIGIBLE");
    if (!short.ok)
      expect(short.fieldErrors?.[`ratings.${s.leftPlayer}`]).toBeTruthy();
    const other = await submitRatings(
      t.db,
      fan,
      { matchId: s.matchId, ratings: [{ playerId: 99999, score: 6 }] },
      { now: OPEN_AT },
    );
    expect(!other.ok && other.code).toBe("PLAYER_NOT_ELIGIBLE");
  });

  it("평점 표: 구단별 10분 이상 선수만, 이 경기 xGI, 평균·분포·내 평점", async () => {
    const other = await makeUser(t.db);
    await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [
          { playerId: s.odegaard, score: 8, comment: "좋았다" },
          { playerId: s.solanke, score: 5 },
        ],
      },
      { now: OPEN_AT },
    );
    await submitRatings(
      t.db,
      other,
      { matchId: s.matchId, ratings: [{ playerId: s.odegaard, score: 7 }] },
      { now: OPEN_AT },
    );
    const b = await getMatchRatingBoard(t.db, s.matchId, {
      viewerId: fan.id,
      now: OPEN_AT,
    });
    if (!b.ok) throw new Error(b.message);
    expect(b.data.match.window.state).toBe("open");
    expect(b.data.match.participants).toBe(2);
    const ars = b.data.sides[0];
    expect(ars.club.shortName).toBe("ARS");
    expect(ars.players.map((p) => p.playerId)).toEqual([s.odegaard, s.rice]); // 메리노(6분) 없음
    const ode = ars.players[0];
    expect(ode).toMatchObject({
      minutes: 90,
      xgi: 0.61,
      fanAverage: 7.5,
      count: 2,
    });
    expect(ode.distribution[7]).toBe(1);
    expect(ode.distribution[6]).toBe(1);
    expect(ode.topComment?.comment).toBe("좋았다");
    expect(b.data.sides[1].players.map((p) => p.playerId)).toEqual([s.solanke]);
    expect(b.data.myRatings[s.odegaard]).toEqual({
      score: 8,
      comment: "좋았다",
    });
    expect(b.data.statsPending).toBe(false);
  });

  it("경기는 끝났지만 기록이 아직 없으면 '기록 확정 전'", async () => {
    const m = await t.db.match.create({
      data: {
        date: KICKOFF,
        gameweek: 14,
        homeClubId: s.tot,
        awayClubId: s.new,
        finished: true,
      },
    });
    const b = await getMatchRatingBoard(t.db, m.id, { now: OPEN_AT });
    expect(b.ok && b.data.statsPending).toBe(true);
    expect(b.ok && b.data.sides.every((x) => x.players.length === 0)).toBe(
      true,
    );
  });

  it("라운드별 빅6 경기 목록 (기본은 가장 최근 끝난 라운드)", async () => {
    await t.db.match.create({
      data: {
        date: KICKOFF,
        gameweek: 14,
        homeClubId: s.new,
        awayClubId: s.new,
        finished: true,
      },
    });
    const l = await listRatingMatches(t.db, { now: OPEN_AT });
    expect(l.gameweek).toBe(14);
    expect(l.matches.map((m) => m.matchId)).toEqual([s.matchId]);
  });
});

describe("한 줄 평 규칙", () => {
  it("이적설 한 줄 평은 한 줄 평만 가리고 평점은 남긴다", async () => {
    const r = await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [
          { playerId: s.odegaard, score: 4, comment: "이적 임박이라 대충 뜀" },
        ],
      },
      { now: OPEN_AT },
    );
    expect(r.ok && r.data.hiddenComments).toBe(1);
    const row = await t.db.matchRating.findFirstOrThrow();
    expect(row).toMatchObject({
      score: 4,
      commentStatus: "hidden",
      commentHiddenReason: "transfer_rumor_unverified",
    });
    const b = await getMatchRatingBoard(t.db, s.matchId, { now: OPEN_AT });
    expect(b.ok && b.data.sides[0].players[0].fanAverage).toBe(4);
    expect(b.ok && b.data.sides[0].players[0].topComment).toBeNull();
    const list = await listRatingComments(t.db, {
      matchId: s.matchId,
      playerId: s.odegaard,
    });
    expect(list.items[0].comment).toBeNull();
    expect(list.items[0].hidden?.reasonLabel).toBeTruthy();
  });

  it("배팅 주소가 든 한 줄 평은 전체 거절, 개인정보는 가려 저장", async () => {
    const bad = await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [
          { playerId: s.odegaard, score: 4, comment: "bet365.com 가입" },
        ],
      },
      { now: OPEN_AT },
    );
    expect(!bad.ok && bad.code).toBe("BETTING_LINK");
    await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [
          { playerId: s.odegaard, score: 6, comment: "010-1234-5678 연락" },
        ],
      },
      { now: OPEN_AT },
    );
    expect((await t.db.matchRating.findFirstOrThrow()).comment).toBe(
      "●●● 연락",
    );
  });

  it("신고로 가려진 한 줄 평은 고쳐도 가림 유지", async () => {
    await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [{ playerId: s.odegaard, score: 6, comment: "처음 평" }],
      },
      { now: OPEN_AT },
    );
    await t.db.matchRating.updateMany({
      data: {
        commentStatus: "hidden",
        commentHiddenReason: "reports_threshold",
      },
    });
    await submitRatings(
      t.db,
      fan,
      {
        matchId: s.matchId,
        ratings: [{ playerId: s.odegaard, score: 6, comment: "고친 평" }],
      },
      { now: plus(200) },
    );
    expect(await t.db.matchRating.findFirstOrThrow()).toMatchObject({
      comment: "고친 평",
      commentStatus: "hidden",
      commentHiddenReason: "reports_threshold",
    });
  });
});
