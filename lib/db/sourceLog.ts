// SourceLog 테이블 기반 호출 기록·예산 저장소 (CLAUDE.md 7장 SourceLog, 10장 API 예산).
import type { BudgetStore } from "../sources/apiFootball";
import type { CallLogger } from "../sources/http";
import type { PrismaClient } from "./generated/client";

type Db = Pick<PrismaClient, "sourceLog">;

/**
 * 외부 호출을 SourceLog 에 남긴다. 캐시 적중은 api-football 만 남긴다
 * (예산 계산에는 쓰지 않지만 "캐시로 아낀 호출"을 확인할 수 있게). 나머지 소스의 캐시 적중은 기록하지 않는다.
 */
export function prismaCallLogger(db: Db): CallLogger {
  return {
    async log(e) {
      if (e.cached && e.source !== "api-football") return;
      await db.sourceLog.create({
        data: { source: e.source, endpoint: e.endpoint.slice(0, 300), status: e.status, cached: e.cached },
      });
    },
  };
}

export function prismaBudgetStore(db: Db): BudgetStore {
  return {
    countSince(source, since) {
      return db.sourceLog.count({ where: { source, cached: false, calledAt: { gte: since } } });
    },
  };
}
