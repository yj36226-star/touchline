// 수집 스크립트 공통 실행 환경: DB, HTTP 설정(캐시·SourceLog), 소스 클라이언트, 실행 로그.
import "./loadEnv";
import { prisma } from "../../lib/db/client";
import { prismaBudgetStore, prismaCallLogger } from "../../lib/db/sourceLog";
import {
  createApiFootballClient,
  createBudgetGuard,
  type ApiFootballClient,
  type BudgetGuard,
} from "../../lib/sources/apiFootball";
import { createCommonsClient } from "../../lib/sources/commons";
import { createFplClient } from "../../lib/sources/fpl";
import { defaultHttpConfig } from "../../lib/sources/http";
import { createWikidataClient } from "../../lib/sources/wikidata";
import { createRunLog, type RunLog } from "./runLog";

export function createContext(name: string) {
  const log: RunLog = createRunLog(name);
  const http = defaultHttpConfig({ logger: prismaCallLogger(prisma) });
  const budget: BudgetGuard = createBudgetGuard(prismaBudgetStore(prisma));
  const key = process.env.API_FOOTBALL_KEY?.trim() ?? "";
  const apiFootball: ApiFootballClient | null = key ? createApiFootballClient(http, key, budget) : null;
  return {
    name,
    db: prisma,
    http,
    log,
    fpl: createFplClient(http),
    wikidata: createWikidataClient(http),
    commons: createCommonsClient(http),
    apiFootball,
    budget,
  };
}
export type Ctx = ReturnType<typeof createContext>;

/** 단계 하나가 실패해도 다음 단계를 계속하도록 감싼다. 실패는 로그에 남는다. */
export async function step<T>(ctx: Ctx, name: string, fn: () => Promise<T>): Promise<T | null> {
  const t0 = Date.now();
  try {
    const r = await fn();
    ctx.log.info(name, `완료 (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    return r;
  } catch (err) {
    ctx.log.error(name, `실패: ${err instanceof Error ? err.message : String(err)}`, {
      stack: err instanceof Error ? err.stack : undefined,
    });
    ctx.log.count("stepFailures");
    return null;
  }
}
