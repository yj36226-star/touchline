// 배포용 DB(Turso 등 libSQL)에 prisma/migrations 의 SQL 을 순서대로 적용한다.
//   npm run db:migrate:remote            아직 안 한 마이그레이션만 적용
//   npm run db:migrate:remote -- --list  적용 상태만 보여 준다
// - 대상은 TURSO_DATABASE_URL(없으면 DATABASE_URL) + TURSO_AUTH_TOKEN. prisma migrate deploy 는 libSQL 주소를 못 읽어서 이 스크립트가 대신한다.
// - 적용한 이름은 _tl_migrations 표에 남긴다. 한 번 적용한 마이그레이션은 다시 실행하지 않는다.
import "./lib/loadEnv";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL 이 없습니다. .env.local 을 확인하세요.");
const listOnly = process.argv.includes("--list");

const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
const dir = join(process.cwd(), "prisma", "migrations");
const names = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

async function main() {
  await client.execute(
    `CREATE TABLE IF NOT EXISTS "_tl_migrations" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" TEXT NOT NULL)`,
  );
  const done = new Set(
    (await client.execute(`SELECT name FROM "_tl_migrations"`)).rows.map((r) =>
      String(r.name),
    ),
  );
  let applied = 0;
  for (const name of names) {
    if (done.has(name)) {
      console.log(`· 이미 적용: ${name}`);
      continue;
    }
    if (listOnly) {
      console.log(`○ 아직 안 함: ${name}`);
      continue;
    }
    const sql = readFileSync(join(dir, name, "migration.sql"), "utf8");
    await client.executeMultiple(sql);
    await client.execute({
      sql: `INSERT INTO "_tl_migrations" (name, appliedAt) VALUES (?, ?)`,
      args: [name, new Date().toISOString()],
    });
    console.log(`✔ 적용: ${name}`);
    applied += 1;
  }
  console.log(`끝: 새로 적용 ${applied}개`);
}

main()
  .catch((e) => {
    console.error("마이그레이션 실패:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => client.close());
