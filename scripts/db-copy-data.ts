// 로컬 SQLite(prisma/dev.db)의 "공개 자료" 표를 배포용 DB(DATABASE_URL, Turso 등)로 복사한다. 처음 한 번 쓴다.
//   npm run db:copy-data              대상 DB 가 비어 있을 때만 복사
//   npm run db:copy-data -- --replace 대상의 같은 표를 비우고 다시 복사
// - 회원·글·댓글·문의·운영자 기록 같은 사용자 자료는 절대 복사하지 않는다 (아래 SKIP).
// - 먼저 npm run db:migrate:remote 로 표를 만들어 둬야 한다.
import "./lib/loadEnv";
import Database from "better-sqlite3";
import { createClient, type InArgs } from "@libsql/client";

const SOURCE = process.env.SOURCE_DB ?? "prisma/dev.db";
const url = process.env.TURSO_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL 이 없습니다. .env.local 을 확인하세요.");
if (!/^(libsql|https?|wss?|file):/i.test(url) || url.replace(/^file:/, "") === SOURCE) {
  throw new Error("대상 DATABASE_URL 이 원본과 같거나 형식이 맞지 않습니다.");
}
const replace = process.argv.includes("--replace");

// 사용자 자료와 내부 표: 복사 금지
const SKIP = new Set([
  "User", "UserAccount", "UserSession", "Post", "PostTag", "Comment",
  "EvidenceCard", "EvidenceJudgment", "Like", "PredictionVote", "MatchRating",
  "Report", "AuditLog", "AuthAttempt", "AdminSession", "ContactMessage",
  "_prisma_migrations", "_tl_migrations", "sqlite_sequence",
]);

const src = new Database(SOURCE, { readonly: true });
const dst = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

const all = (
  src.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as { name: string }[]
)
  .map((r) => r.name)
  .filter((n) => !SKIP.has(n));

// 외래 키 순서(부모 먼저)로 정렬
function order(tables: string[]): string[] {
  const deps = new Map<string, string[]>();
  for (const t of tables) {
    const fks = src.prepare(`PRAGMA foreign_key_list("${t}")`).all() as { table: string }[];
    deps.set(t, fks.map((f) => f.table).filter((p) => p !== t && tables.includes(p)));
  }
  const out: string[] = [];
  const seen = new Set<string>();
  const visit = (t: string) => {
    if (seen.has(t)) return;
    seen.add(t);
    for (const p of deps.get(t) ?? []) visit(p);
    out.push(t);
  };
  tables.forEach(visit);
  return out;
}

async function main() {
  const tables = order(all);
  const existing = Number(
    (await dst.execute(`SELECT count(*) AS n FROM "Player"`)).rows[0]?.n ?? 0,
  );
  if (existing > 0 && !replace) {
    throw new Error(`대상 DB 에 선수가 이미 ${existing}명 있습니다. 덮어쓰려면 --replace 를 붙이세요.`);
  }
  if (replace) {
    for (const t of [...tables].reverse()) await dst.execute(`DELETE FROM "${t}"`);
  }
  for (const t of tables) {
    const cols = (src.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[]).map(
      (c) => c.name,
    );
    const rows = src.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(",")} FROM "${t}"`).all() as Record<string, unknown>[];
    const sql = `INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${cols.map(() => "?").join(",")})`;
    for (let i = 0; i < rows.length; i += 100) {
      await dst.batch(
        rows.slice(i, i + 100).map((r) => ({ sql, args: cols.map((c) => r[c]) as InArgs })),
        "write",
      );
    }
    console.log(`✔ ${t}: ${rows.length}행`);
  }
  console.log(`끝: 표 ${tables.length}개 복사 (사용자 자료 표 ${SKIP.size - 3}종은 건너뜀)`);
}

main()
  .catch((e) => {
    console.error("복사 실패:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => {
    src.close();
    dst.close();
  });
