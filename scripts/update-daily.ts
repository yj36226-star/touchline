// 매일 1회 (한국 시간 새벽): bootstrap-static → 구단·리그 전체 시즌 합계·일정 갱신,
// 시드 선수 소속·포지션 갱신, 출전시간 상위에 새로 든 선수 시드, content 가져오기 (CLAUDE.md 10장).
import { createContext, step } from "./lib/context";
import { importContent } from "./lib/importContent";
import { refreshSeededFromBootstrap, seedNewTargets, targetClubIds } from "./lib/refresh";
import { syncApiFootball, syncClubs, syncFixtures, syncSeasonStats } from "./lib/steps";

async function main() {
  const ctx = createContext("update-daily");
  const boot = await ctx.fpl.bootstrap();
  ctx.log.info("fpl", `bootstrap-static ${boot.cached ? "캐시 사용" : "새로 받음"}`);
  const clubIdByFpl = await syncClubs(ctx, boot.data);
  const season = await step(ctx, "season-stats", () => syncSeasonStats(ctx, boot.data, boot.fetchedAt));
  await step(ctx, "fixtures", () => syncFixtures(ctx, clubIdByFpl));
  await step(ctx, "refresh", () => refreshSeededFromBootstrap(ctx, boot.data, clubIdByFpl));
  await step(ctx, "new-targets", () => seedNewTargets(ctx, boot.data, clubIdByFpl));
  if (season) {
    const clubs = await targetClubIds(ctx);
    await step(ctx, "api-football", () => syncApiFootball(ctx, season, clubs));
  }
  await step(ctx, "content", () => importContent(ctx));
  const file = await ctx.log.save();
  console.log(`로그: ${file}`);
  await ctx.db.$disconnect();
  if (ctx.log.counters.stepFailures) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
