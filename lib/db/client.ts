import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "./generated/client";

// 개발 서버 핫 리로드 때 연결이 쌓이지 않도록 전역에 하나만 둔다.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// DATABASE_URL 이 libsql:// (또는 https://) 로 시작하면 배포용 Turso, 아니면 로컬 SQLite 파일이다.
// 두 쪽 모두 SQLite 문법이라 스키마·마이그레이션을 그대로 쓴다 (2026-12-09 사용자 결정, docs/decisions.md).
export function isRemoteDatabaseUrl(url: string): boolean {
  return /^(libsql|https?|wss?):\/\//i.test(url);
}

function createClient(): PrismaClient {
  const url = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
  if (isRemoteDatabaseUrl(url)) {
    const adapter = new PrismaLibSql({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    return new PrismaClient({ adapter });
  }
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
