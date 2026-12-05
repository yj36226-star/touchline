// API-Football 무료 플랜 클라이언트 (CLAUDE.md 4·10장).
// - 하루 100회. SourceLog 의 실제 네트워크 호출 수(캐시 제외)로 예산을 추적하고, 90% 에 도달하면 멈춘다.
// - 무료 플랜 하루 기준은 UTC 0시 초기화로 계산한다.
// - 키(API_FOOTBALL_KEY)가 없으면 클라이언트를 만들지 않는다 → 시드는 이 단계를 건너뛰고 로그를 남긴다.
// - 응답은 반드시 캐시한다. 테스트는 픽스처만 쓴다.
import { z } from "zod";
import { fetchJson, HttpError, type HttpClientConfig } from "./http";

export const API_FOOTBALL_BASE = "https://v3.football.api-sports.io";
export const API_FOOTBALL_DAILY_LIMIT = 100;
export const API_FOOTBALL_STOP_RATIO = 0.9;
export const PREMIER_LEAGUE_ID = 39;

const HOUR = 60 * 60 * 1000;
export const API_FOOTBALL_TTL = {
  teamFixtures: 12 * HOUR,
  /** 끝난 경기의 선수 기록은 바뀌지 않으므로 길게 캐시 */
  fixturePlayers: 30 * 24 * HOUR,
} as const;

/** 오늘(UTC) 쓴 실제 호출 수를 알려 주는 저장소. scripts 에서는 SourceLog 테이블. */
export interface BudgetStore {
  countSince(source: "api-football", since: Date): Promise<number>;
}

export class BudgetExceededError extends Error {
  constructor(
    readonly used: number,
    readonly cap: number,
  ) {
    super(`API-Football 오늘 예산 도달: ${used}/${cap}회 (하루 ${API_FOOTBALL_DAILY_LIMIT}회의 ${API_FOOTBALL_STOP_RATIO * 100}%)`);
    this.name = "BudgetExceededError";
  }
}

export class ApiFootballError extends Error {
  constructor(
    message: string,
    readonly errors: unknown,
  ) {
    super(message);
    this.name = "ApiFootballError";
  }
}

export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function budgetCap(limit = API_FOOTBALL_DAILY_LIMIT, ratio = API_FOOTBALL_STOP_RATIO): number {
  return Math.floor(limit * ratio);
}

export function createBudgetGuard(store: BudgetStore, now: () => Date = () => new Date(), cap = budgetCap()) {
  return {
    cap,
    async used(): Promise<number> {
      return store.countSince("api-football", utcDayStart(now()));
    },
    async remaining(): Promise<number> {
      return Math.max(0, cap - (await this.used()));
    },
    /** 네트워크 호출 직전에 부른다. 예산이 없으면 BudgetExceededError. */
    async check(): Promise<void> {
      const used = await this.used();
      if (used >= cap) throw new BudgetExceededError(used, cap);
    },
  };
}
export type BudgetGuard = ReturnType<typeof createBudgetGuard>;

// ---- 우선순위 큐 ----

export interface QueueTask {
  key: string;
  /** 작을수록 먼저. 예: 0 = 주요 선수(빅4) 구단 일정, 1 = 최근 경기 선수 기록, 2 = 나머지 */
  priority: number;
  run: () => Promise<void>;
}

export interface QueueResult {
  done: string[];
  failed: { key: string; error: string }[];
  /** 예산이 떨어져 못 한 작업. 다음 날 다시 한다. */
  deferred: string[];
}

/**
 * 우선순위 순으로 작업을 실행한다. 예산 초과가 나면 남은 작업을 모두 deferred 로 돌린다.
 * 같은 우선순위는 넣은 순서를 지킨다.
 */
export async function runPriorityQueue(tasks: QueueTask[], budget: Pick<BudgetGuard, "check">): Promise<QueueResult> {
  const ordered = tasks.map((t, i) => ({ t, i })).sort((a, b) => a.t.priority - b.t.priority || a.i - b.i);
  const result: QueueResult = { done: [], failed: [], deferred: [] };
  for (let n = 0; n < ordered.length; n++) {
    const { t } = ordered[n];
    try {
      await budget.check();
      await t.run();
      result.done.push(t.key);
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        result.deferred.push(...ordered.slice(n).map((x) => x.t.key));
        break;
      }
      result.failed.push({ key: t.key, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return result;
}

// ---- 응답 스키마 ----

const envelope = z.object({
  errors: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]),
  response: z.array(z.unknown()),
});

export const afFixtureSchema = z.object({
  fixture: z.object({
    id: z.number().int(),
    date: z.string(),
    status: z.object({ short: z.string() }),
  }),
  league: z.object({ id: z.number().int(), season: z.number().int(), round: z.string().nullish() }),
  teams: z.object({
    home: z.object({ id: z.number().int(), name: z.string() }),
    away: z.object({ id: z.number().int(), name: z.string() }),
  }),
  goals: z.object({ home: z.number().int().nullable(), away: z.number().int().nullable() }),
});
export type AfFixture = z.infer<typeof afFixtureSchema>;

const n = z.number().nullable().optional();
const s = z.union([z.string(), z.number()]).nullable().optional();

export const afFixturePlayersSchema = z.object({
  team: z.object({ id: z.number().int(), name: z.string() }),
  players: z.array(
    z.object({
      player: z.object({ id: z.number().int(), name: z.string() }),
      statistics: z.array(
        z.object({
          games: z.object({ minutes: n, substitute: z.boolean().nullish() }).partial(),
          goals: z.object({ total: n, assists: n }).partial(),
          shots: z.object({ total: n, on: n }).partial(),
          passes: z.object({ total: n, key: n, accuracy: s }).partial(),
          dribbles: z.object({ attempts: n, success: n }).partial(),
          tackles: z.object({ total: n, interceptions: n }).partial(),
          duels: z.object({ total: n, won: n }).partial(),
          cards: z.object({ yellow: n, red: n }).partial(),
        }),
      ),
    }),
  ),
});
export type AfFixturePlayers = z.infer<typeof afFixturePlayersSchema>;

export interface AfPlayerMatchLine {
  apiFootballPlayerId: number;
  apiFootballTeamId: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number | null;
  yellowCards: number;
  redCards: number;
  extra: {
    shotsOnTarget: number | null;
    passesTotal: number | null;
    passesKey: number | null;
    /** API-Football 은 패스 성공 '개수'를 accuracy 에 넣는 경우가 있어 원값을 그대로 둔다 */
    passesAccuracyRaw: string | null;
    dribblesAttempts: number | null;
    dribblesSuccess: number | null;
    tackles: number | null;
    interceptions: number | null;
    duelsTotal: number | null;
    duelsWon: number | null;
  };
}

const num = (v: number | null | undefined) => (typeof v === "number" ? v : null);

/** /fixtures/players 응답 → 선수별 경기 기록. 출전하지 않은 선수(minutes 없음)는 뺀다. */
export function flattenFixturePlayers(teams: AfFixturePlayers[]): AfPlayerMatchLine[] {
  const out: AfPlayerMatchLine[] = [];
  for (const t of teams) {
    for (const p of t.players) {
      const st = p.statistics[0];
      if (!st) continue;
      const minutes = num(st.games.minutes);
      if (!minutes) continue;
      out.push({
        apiFootballPlayerId: p.player.id,
        apiFootballTeamId: t.team.id,
        minutes,
        goals: num(st.goals.total) ?? 0,
        assists: num(st.goals.assists) ?? 0,
        shots: num(st.shots.total) ?? 0,
        yellowCards: num(st.cards.yellow) ?? 0,
        redCards: num(st.cards.red) ?? 0,
        extra: {
          shotsOnTarget: num(st.shots.on),
          passesTotal: num(st.passes.total),
          passesKey: num(st.passes.key),
          passesAccuracyRaw: st.passes.accuracy == null ? null : String(st.passes.accuracy),
          dribblesAttempts: num(st.dribbles.attempts),
          dribblesSuccess: num(st.dribbles.success),
          tackles: num(st.tackles.total),
          interceptions: num(st.tackles.interceptions),
          duelsTotal: num(st.duels.total),
          duelsWon: num(st.duels.won),
        },
      });
    }
  }
  return out;
}

export function parseEnvelope(data: unknown, label: string): unknown[] {
  const env = envelope.parse(data);
  const errs = Array.isArray(env.errors) ? env.errors : Object.keys(env.errors);
  // API-Football 은 키 오류·요금제 제한·분당 한도를 HTTP 200 + errors 로 알려 준다
  if (errs.length > 0) throw new ApiFootballError(`API-Football ${label} 오류: ${JSON.stringify(env.errors)}`, env.errors);
  return env.response;
}

export function createApiFootballClient(cfg: HttpClientConfig, key: string, budget: BudgetGuard) {
  if (!key) throw new Error("API_FOOTBALL_KEY 가 없습니다.");

  async function get(pathAndQuery: string, ttlMs: number, label: string): Promise<unknown[]> {
    try {
      const r = await fetchJson(cfg, "api-football", `${API_FOOTBALL_BASE}${pathAndQuery}`, {
        ttlMs,
        headers: { "x-apisports-key": key },
        // 예산을 아끼기 위해 재시도는 1번만. 매 시도 전에 예산을 확인한다.
        retries: 1,
        beforeNetwork: () => budget.check(),
      });
      return parseEnvelope(r.data, label);
    } catch (err) {
      if (err instanceof HttpError && err.status === 429) throw new BudgetExceededError(-1, budget.cap);
      throw err;
    }
  }

  return {
    async teamFixtures(teamId: number, season: number): Promise<AfFixture[]> {
      const rows = await get(
        `/fixtures?league=${PREMIER_LEAGUE_ID}&season=${season}&team=${teamId}`,
        API_FOOTBALL_TTL.teamFixtures,
        "fixtures",
      );
      return z.array(afFixtureSchema).parse(rows);
    },
    async fixturePlayers(fixtureId: number): Promise<AfPlayerMatchLine[]> {
      const rows = await get(`/fixtures/players?fixture=${fixtureId}`, API_FOOTBALL_TTL.fixturePlayers, "fixtures/players");
      return flattenFixturePlayers(z.array(afFixturePlayersSchema).parse(rows));
    },
  };
}
export type ApiFootballClient = ReturnType<typeof createApiFootballClient>;
