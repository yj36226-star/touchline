// FPL 공개 데이터 클라이언트 (CLAUDE.md 4장).
// 공식 개방 API가 아니므로 요청은 최소화하고 캐싱한다. 수익화 전 이용조건 확인 필요.
import { z } from "zod";
import { createThrottle, fetchJson, type HttpClientConfig } from "./http";

export const FPL_BASE = "https://fantasy.premierleague.com/api";

const HOUR = 60 * 60 * 1000;

/** 캐시 유효 시간. bootstrap-static(약 2MB)은 하루 1~2회만 호출한다. */
export const FPL_TTL = {
  bootstrap: 20 * HOUR,
  elementSummary: 12 * HOUR,
  fixtures: 1 * HOUR,
  eventLive: 30 * 60 * 1000,
} as const;

/**
 * FPL 실제 호출 사이 최소 간격 (QA 5번). element-summary 를 선수마다 연속으로 부르지 않도록.
 * 100명이면 첫 시드에 약 2.5분. 캐시 적중은 기다리지 않는다.
 */
export const FPL_MIN_INTERVAL_MS = 1500;

// FPL 은 xG 같은 소수 값을 문자열("0.45")로 준다.
const decimal = z.union([z.string(), z.number()]).transform((v) => {
  const n = typeof v === "number" ? v : Number.parseFloat(v);
  return Number.isFinite(n) ? n : 0;
});
const optInt = z.number().int().nullish().transform((v) => v ?? null);

export const fplElementSchema = z.object({
  id: z.number().int(),
  code: z.number().int(),
  first_name: z.string(),
  second_name: z.string(),
  web_name: z.string(),
  known_name: z.string().nullish(),
  team: z.number().int(),
  element_type: z.number().int(),
  status: z.string(),
  birth_date: z.string().nullish(),
  minutes: z.number().int(),
  starts: z.number().int().default(0),
  goals_scored: z.number().int(),
  assists: z.number().int(),
  expected_goals: decimal,
  expected_assists: decimal,
  expected_goal_involvements: decimal,
  yellow_cards: z.number().int(),
  red_cards: z.number().int(),
  clean_sheets: z.number().int().default(0),
  goals_conceded: z.number().int().default(0),
  saves: z.number().int().default(0),
  tackles: optInt,
  recoveries: optInt,
  clearances_blocks_interceptions: optInt,
  defensive_contribution: optInt,
});
export type FplElement = z.infer<typeof fplElementSchema>;

export const fplTeamSchema = z.object({
  id: z.number().int(),
  code: z.number().int(),
  name: z.string(),
  short_name: z.string(),
});
export type FplTeam = z.infer<typeof fplTeamSchema>;

export const fplEventSchema = z.object({
  id: z.number().int(),
  deadline_time: z.string(),
  finished: z.boolean(),
  is_current: z.boolean(),
});

export const bootstrapSchema = z.object({
  events: z.array(fplEventSchema),
  teams: z.array(fplTeamSchema),
  elements: z.array(fplElementSchema),
});
export type FplBootstrap = z.infer<typeof bootstrapSchema>;

export const fplHistoryRowSchema = z.object({
  element: z.number().int(),
  fixture: z.number().int(),
  opponent_team: z.number().int(),
  was_home: z.boolean(),
  kickoff_time: z.string(),
  team_h_score: z.number().int().nullable(),
  team_a_score: z.number().int().nullable(),
  round: z.number().int(),
  minutes: z.number().int(),
  goals_scored: z.number().int(),
  assists: z.number().int(),
  yellow_cards: z.number().int(),
  red_cards: z.number().int(),
  starts: z.number().int().default(0),
  expected_goals: decimal,
  expected_assists: decimal,
  saves: z.number().int().default(0),
  clean_sheets: z.number().int().default(0),
  goals_conceded: z.number().int().default(0),
  tackles: optInt,
  recoveries: optInt,
  clearances_blocks_interceptions: optInt,
  defensive_contribution: optInt,
  bonus: z.number().int().default(0),
  total_points: z.number().int().default(0),
});
export type FplHistoryRow = z.infer<typeof fplHistoryRowSchema>;

/** element-summary 의 history_past: 지난 프리미어리그 시즌별 합계 (그 시즌 소속 구단 정보는 없다) */
export const fplHistoryPastRowSchema = z.object({
  season_name: z.string().regex(/^\d{4}\/\d{2}$/),
  element_code: z.number().int(),
  total_points: z.number().int().default(0),
  minutes: z.number().int(),
  goals_scored: z.number().int(),
  assists: z.number().int(),
  clean_sheets: z.number().int().default(0),
  goals_conceded: z.number().int().default(0),
  own_goals: z.number().int().default(0),
  penalties_saved: z.number().int().default(0),
  penalties_missed: z.number().int().default(0),
  yellow_cards: z.number().int(),
  red_cards: z.number().int(),
  saves: z.number().int().default(0),
  bonus: z.number().int().default(0),
  starts: z.number().int().default(0),
  expected_goals: decimal.default(0),
  expected_assists: decimal.default(0),
  expected_goal_involvements: decimal.default(0),
  tackles: optInt,
  recoveries: optInt,
  clearances_blocks_interceptions: optInt,
  defensive_contribution: optInt,
});
export type FplHistoryPastRow = z.infer<typeof fplHistoryPastRowSchema>;

export const elementSummarySchema = z.object({
  history: z.array(fplHistoryRowSchema),
  history_past: z.array(fplHistoryPastRowSchema).default([]),
});
export type FplElementSummary = z.infer<typeof elementSummarySchema>;

export const fplFixtureSchema = z.object({
  id: z.number().int(),
  event: z.number().int().nullable(),
  kickoff_time: z.string().nullable(),
  team_h: z.number().int(),
  team_a: z.number().int(),
  team_h_score: z.number().int().nullable(),
  team_a_score: z.number().int().nullable(),
  finished: z.boolean(),
  finished_provisional: z.boolean().default(false),
  started: z.boolean().nullable().default(false),
});
export type FplFixture = z.infer<typeof fplFixtureSchema>;

export const eventLiveSchema = z.object({
  elements: z.array(
    z.object({
      id: z.number().int(),
      stats: z.object({
        minutes: z.number().int(),
        goals_scored: z.number().int(),
        assists: z.number().int(),
        yellow_cards: z.number().int(),
        red_cards: z.number().int(),
        expected_goals: decimal,
        expected_assists: decimal,
      }),
      explain: z.array(z.object({ fixture: z.number().int() })).default([]),
    }),
  ),
});
export type FplEventLive = z.infer<typeof eventLiveSchema>;

/** FPL element_type → 포지션 4분류 */
export function positionFromElementType(t: number): "GK" | "DEF" | "MID" | "FWD" {
  switch (t) {
    case 1:
      return "GK";
    case 2:
      return "DEF";
    case 3:
      return "MID";
    case 4:
      return "FWD";
    default:
      throw new Error(`알 수 없는 FPL element_type: ${t}`);
  }
}

/** 첫 라운드 마감일로 시즌 이름을 만든다. 예: 2026-08-21 → "2026/27" */
export function seasonFromBootstrap(b: Pick<FplBootstrap, "events">): string {
  const first = b.events[0];
  if (!first) throw new Error("bootstrap-static 에 events 가 없습니다.");
  const d = new Date(first.deadline_time);
  const y = d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}

/**
 * FPL 이 지표를 집계하기 시작한 시즌 (history_past 에서 그 전 시즌은 0 으로 온다 → 0 이 아니라 null 로 저장).
 * 2026-12-05 캐시된 element-summary 응답으로 확인: xG·xA·선발은 2022/23, 수비 기여는 2024/25,
 * 태클·볼 회수·CBI 는 2025/26 부터 값이 있다.
 */
export const FPL_METRIC_FIRST_SEASON = {
  expected: "2022/23",
  starts: "2022/23",
  defensiveContribution: "2024/25",
  defensiveDetail: "2025/26",
} as const;

/** "2022/23" 형식 시즌 비교 (시작 연도 기준). a 가 b 이후(같음 포함)면 true */
export function seasonAtLeast(a: string, b: string): boolean {
  return Number(a.slice(0, 4)) >= Number(b.slice(0, 4));
}

export function currentGameweek(b: Pick<FplBootstrap, "events">): number | null {
  return b.events.find((e) => e.is_current)?.id ?? null;
}

export function createFplClient(cfg: HttpClientConfig, minIntervalMs = FPL_MIN_INTERVAL_MS) {
  const beforeNetwork = createThrottle(cfg, minIntervalMs);
  return {
    async bootstrap(opts: { force?: boolean } = {}) {
      const r = await fetchJson(cfg, "fpl", `${FPL_BASE}/bootstrap-static/`, {
        ttlMs: FPL_TTL.bootstrap,
        force: opts.force,
        timeoutMs: 30_000,
        beforeNetwork,
      });
      return { data: bootstrapSchema.parse(r.data), cached: r.cached, fetchedAt: new Date(r.fetchedAt) };
    },
    async elementSummary(id: number, opts: { force?: boolean } = {}) {
      const r = await fetchJson(cfg, "fpl", `${FPL_BASE}/element-summary/${id}/`, {
        ttlMs: FPL_TTL.elementSummary,
        force: opts.force,
        beforeNetwork,
      });
      return { data: elementSummarySchema.parse(r.data), cached: r.cached };
    },
    async fixtures(opts: { force?: boolean } = {}) {
      const r = await fetchJson(cfg, "fpl", `${FPL_BASE}/fixtures/`, { ttlMs: FPL_TTL.fixtures, force: opts.force, beforeNetwork });
      return { data: z.array(fplFixtureSchema).parse(r.data), cached: r.cached };
    },
    async eventLive(gw: number, opts: { force?: boolean } = {}) {
      const r = await fetchJson(cfg, "fpl", `${FPL_BASE}/event/${gw}/live/`, {
        ttlMs: FPL_TTL.eventLive,
        force: opts.force,
        beforeNetwork,
      });
      return { data: eventLiveSchema.parse(r.data), cached: r.cached };
    },
  };
}
export type FplClient = ReturnType<typeof createFplClient>;
