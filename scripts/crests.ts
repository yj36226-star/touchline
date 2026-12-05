// 구단 엠블럼 (Phase 4d).
//   npm run crests:sync [-- --force]     출처 확인, 바뀐 것만 받아 public/crests/·content/crests/crests.json 갱신 → DB 적용
//   npm run crests:apply                  네트워크 없이 기록 → DB·파일 정리 (내린 구단 파일 삭제)
//   npm run crests:takedown -- ARS "사유"  한 구단 내리기 (삭제 요청 대응): 기록 enabled=false → 파일·DB 행 삭제
// 받은 파일과 기록은 저장소에 커밋한다 (화면은 public/crests/ 파일만 쓴다).
import path from "node:path";
import { createContext } from "./lib/context";
import {
  applyCrests,
  crestClubsFrom,
  readCrestsFile,
  syncCrests,
  takedownCrest,
  todayKst,
  writeCrestsFile,
  type CrestDb,
} from "./lib/crests";

const CONTENT = path.resolve(process.cwd(), "content");
const PUBLIC = path.resolve(process.cwd(), "public");

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const ctx = createContext(`crests-${cmd ?? "help"}`);
  const db = ctx.db as unknown as CrestDb;
  try {
    if (cmd === "sync") {
      const boot = await ctx.fpl.bootstrap();
      const dbClubs = await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } });
      const clubs = crestClubsFrom(dbClubs, boot.data.teams, ctx.log);
      const before = await readCrestsFile(CONTENT);
      const r = await syncCrests(
        { http: ctx.http, commons: ctx.commons, wikidata: ctx.wikidata, publicDir: PUBLIC, today: todayKst(), log: ctx.log },
        clubs,
        before,
        { force: args.includes("--force") },
      );
      await writeCrestsFile(CONTENT, r.manifest);
      console.table(r.results.map((x) => ({ 구단: x.shortName, 결과: x.status, 출처: x.source ?? "-", 메모: x.notes.join(" / ") })));
      await applyCrests(db, r.manifest, PUBLIC, ctx.log);
      if (r.results.some((x) => x.status === "failed")) process.exitCode = 1;
    } else if (cmd === "apply") {
      const r = await applyCrests(db, await readCrestsFile(CONTENT), PUBLIC, ctx.log);
      console.log(`표시 ${r.shown.length}개, 표시 안 함 ${r.hidden.length}개 ${r.hidden.join(" ")}`);
    } else if (cmd === "takedown") {
      const [shortName, ...reason] = args;
      if (!shortName || reason.length === 0) throw new Error('사용법: npm run crests:takedown -- ARS "삭제 요청 사유"');
      const next = takedownCrest(await readCrestsFile(CONTENT), shortName.toUpperCase(), reason.join(" "), todayKst());
      await writeCrestsFile(CONTENT, next);
      await applyCrests(db, next, PUBLIC, ctx.log);
      console.log(`${shortName.toUpperCase()} 엠블럼을 내렸습니다. content/crests/crests.json 과 public/crests/ 변경을 커밋하세요.`);
    } else {
      console.log("사용법: tsx scripts/crests.ts sync [--force] | apply | takedown <약칭> <사유>");
      process.exitCode = 1;
    }
  } finally {
    await ctx.log.save();
    await ctx.db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
