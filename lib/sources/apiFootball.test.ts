import { describe, expect, it } from "vitest";
import { fixture } from "./__fixtures__/load";
import { fakeHttp } from "./__fixtures__/fakeHttp";
import {
  ApiFootballError,
  BudgetExceededError,
  budgetCap,
  createApiFootballClient,
  createBudgetGuard,
  flattenFixturePlayers,
  afFixturePlayersSchema,
  runPriorityQueue,
  utcDayStart,
  type BudgetStore,
} from "./apiFootball";
import type { CallLogger } from "./http";

/** 가짜 SourceLog: http 로거가 남긴 실제 호출을 세서 예산에 반영한다 */
function memoryBudget(initial = 0) {
  const calls: Date[] = Array.from({ length: initial }, () => new Date(Date.UTC(2026, 11, 5, 1)));
  const store: BudgetStore = { countSince: async (_s, since) => calls.filter((d) => d >= since).length };
  const logger: CallLogger = { log: (e) => void (e.source === "api-football" && !e.cached && calls.push(new Date(Date.UTC(2026, 11, 5, 12)))) };
  return { store, logger, calls };
}

describe("예산", () => {
  it("하루 100회의 90% = 90회에서 멈춘다", () => {
    expect(budgetCap()).toBe(90);
  });

  it("UTC 0시 기준으로 센다", async () => {
    expect(utcDayStart(new Date("2026-12-05T23:59:00+09:00")).toISOString()).toBe("2026-12-05T00:00:00.000Z");
    const store: BudgetStore = {
      countSince: async (_s, since) => [new Date("2026-12-04T23:00:00Z"), new Date("2026-12-05T01:00:00Z")].filter((d) => d >= since).length,
    };
    const g = createBudgetGuard(store, () => new Date("2026-12-05T12:00:00Z"));
    expect(await g.used()).toBe(1);
    expect(await g.remaining()).toBe(89);
  });

  it("도달하면 BudgetExceededError", async () => {
    const g = createBudgetGuard({ countSince: async () => 90 });
    await expect(g.check()).rejects.toBeInstanceOf(BudgetExceededError);
  });
});

describe("우선순위 큐", () => {
  it("우선순위 순으로 실행하고, 예산이 떨어지면 나머지를 미룬다", async () => {
    const order: string[] = [];
    let used = 0;
    const budget = {
      check: async () => {
        if (used >= 2) throw new BudgetExceededError(used, 2);
      },
    };
    const task = (key: string, priority: number) => ({
      key,
      priority,
      run: async () => {
        used++;
        order.push(key);
      },
    });
    const r = await runPriorityQueue([task("나머지", 2), task("주요1", 0), task("주요2", 0), task("최근경기", 1)], budget);
    expect(order).toEqual(["주요1", "주요2"]);
    expect(r.deferred).toEqual(["최근경기", "나머지"]);
  });

  it("한 작업이 실패해도 다음 작업을 계속한다", async () => {
    const r = await runPriorityQueue(
      [
        { key: "a", priority: 0, run: async () => { throw new Error("boom"); } },
        { key: "b", priority: 0, run: async () => {} },
      ],
      { check: async () => {} },
    );
    expect(r.failed[0]).toMatchObject({ key: "a", error: "boom" });
    expect(r.done).toEqual(["b"]);
  });
});

describe("API-Football 클라이언트 (픽스처)", () => {
  it("키를 헤더로 보내고, 출전한 선수만 돌려준다", async () => {
    const b = memoryBudget();
    const h = fakeHttp([{ body: fixture("api-football-fixture-players.json") }]);
    h.cfg.logger = b.logger;
    const af = createApiFootballClient(h.cfg, "test-key", createBudgetGuard(b.store, () => new Date(Date.UTC(2026, 11, 5, 12))));
    const lines = await af.fixturePlayers(1000001);
    expect((h.calls[0].init?.headers as Record<string, string>)["x-apisports-key"]).toBe("test-key");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ apiFootballPlayerId: 37127, minutes: 90, goals: 1, shots: 3 });
    expect(lines[0].extra.passesKey).toBe(4);
    expect(b.calls).toHaveLength(1);
  });

  it("캐시된 응답은 예산을 쓰지 않는다", async () => {
    const b = memoryBudget();
    const h = fakeHttp([{ body: fixture("api-football-fixture-players.json") }]);
    h.cfg.logger = b.logger;
    const af = createApiFootballClient(h.cfg, "k", createBudgetGuard(b.store, () => new Date(Date.UTC(2026, 11, 5, 12))));
    await af.fixturePlayers(1);
    await af.fixturePlayers(1);
    expect(h.calls).toHaveLength(1);
    expect(b.calls).toHaveLength(1);
  });

  it("예산이 없으면 네트워크를 부르지 않는다", async () => {
    const b = memoryBudget(90);
    const h = fakeHttp([{ body: fixture("api-football-fixture-players.json") }]);
    const af = createApiFootballClient(h.cfg, "k", createBudgetGuard(b.store, () => new Date(Date.UTC(2026, 11, 5, 12))));
    await expect(af.fixturePlayers(1)).rejects.toBeInstanceOf(BudgetExceededError);
    expect(h.calls).toHaveLength(0);
  });

  it("HTTP 200 + errors 는 오류로 처리한다 (요금제 제한 등)", async () => {
    const h = fakeHttp([{ body: fixture("api-football-error.json") }]);
    const af = createApiFootballClient(h.cfg, "k", createBudgetGuard({ countSince: async () => 0 }));
    await expect(af.fixturePlayers(1)).rejects.toBeInstanceOf(ApiFootballError);
  });

  it("429 는 재시도로 예산을 태우지 않고 예산 초과로 본다", async () => {
    const h = fakeHttp([{ status: 429 }, { status: 429 }]);
    const af = createApiFootballClient(h.cfg, "k", createBudgetGuard({ countSince: async () => 0 }));
    await expect(af.teamFixtures(42, 2026)).rejects.toBeInstanceOf(BudgetExceededError);
    expect(h.calls.length).toBeLessThanOrEqual(2);
  });

  it("키가 없으면 만들지 않는다", () => {
    expect(() => createApiFootballClient(fakeHttp([]).cfg, "", createBudgetGuard({ countSince: async () => 0 }))).toThrow();
  });

  it("flattenFixturePlayers: 기록이 비면 null 로 둔다", () => {
    const parsed = afFixturePlayersSchema.parse({
      team: { id: 1, name: "T" },
      players: [
        {
          player: { id: 2, name: "P" },
          statistics: [{ games: { minutes: 10 }, goals: {}, shots: {}, passes: {}, dribbles: {}, tackles: {}, duels: {}, cards: {} }],
        },
      ],
    });
    const [l] = flattenFixturePlayers([parsed]);
    expect(l.goals).toBe(0);
    expect(l.extra.passesTotal).toBeNull();
  });
});
