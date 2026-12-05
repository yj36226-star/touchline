// 시드: `npm run seed` 한 번으로 빅4 주전급 선수 데이터를 DB 에 넣는다 (13-1 7번, 메인 추가 지시 A).
// 실패·누락은 콘솔 + logs/seed-*.json + docs/unmatched.md 로 남는다.
// 캐시(.cache/http)가 유효하면 외부 API 를 다시 부르지 않는다 (메인 추가 지시 F).
import { createContext, step } from "./lib/context";
import { EXCLUDED_FPL_STATUS, PLAYERS_PER_CLUB, SEED_TARGET_CLUBS } from "./config";
import { importContent } from "./lib/importContent";
import { selectSeedTargets } from "./lib/select";
import {
  resolveIdentities,
  syncApiFootball,
  syncClubs,
  syncFixtures,
  syncPhotos,
  syncPlayerHistories,
  syncSeasonStats,
  syncWikidataProfiles,
  upsertPlayers,
  writeUnmatchedReport,
  type PhotoMiss,
} from "./lib/steps";

async function main() {
  const ctx = createContext("seed");
  ctx.log.info("seed", `대상 구단 ${SEED_TARGET_CLUBS.join(", ")} / 구단별 출전시간 상위 ${PLAYERS_PER_CLUB}명`);

  const boot = await ctx.fpl.bootstrap();
  ctx.log.info("fpl", `bootstrap-static ${boot.cached ? "캐시 사용" : "새로 받음"} (선수 ${boot.data.elements.length}명)`);

  const clubIdByFpl = await syncClubs(ctx, boot.data);
  const season = (await step(ctx, "season-stats", () => syncSeasonStats(ctx, boot.data, boot.fetchedAt))) ?? "";
  await step(ctx, "fixtures", () => syncFixtures(ctx, clubIdByFpl));

  const { targets, missingClubs } = selectSeedTargets(boot.data, {
    clubs: SEED_TARGET_CLUBS,
    perClub: PLAYERS_PER_CLUB,
    excludedStatus: EXCLUDED_FPL_STATUS,
  });
  for (const c of missingClubs) ctx.log.error("select", `FPL 에 대상 구단 ${c} 없음`);
  ctx.log.info("select", `시드 대상 ${targets.length}명: ${targets.map((t) => t.web_name).join(", ")}`);

  const teamById = new Map(boot.data.teams.map((t) => [t.id, t]));
  const clubQidByFplTeam = new Map(
    (await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } })).map((c) => [c.fplTeamId!, c.wikidataQid]),
  );
  const outcomes = (await step(ctx, "identity", () => resolveIdentities(ctx, targets, clubQidByFplTeam))) ??
    targets.map((element) => ({ element, result: { status: "unmatched" as const, reason: "매칭 단계 실패" }, displayName: null }));
  const players = await upsertPlayers(ctx, outcomes, clubIdByFpl);

  await step(ctx, "history", () => syncPlayerHistories(ctx, players));
  const profile = await step(ctx, "wikidata", () => syncWikidataProfiles(ctx, { playerIds: players.map((p) => p.id) }));
  let photoMisses: PhotoMiss[] = [];
  if (profile) photoMisses = (await step(ctx, "photos", () => syncPhotos(ctx, profile.photosWanted))) ?? [];

  const targetClubIds = SEED_TARGET_CLUBS.map((s) => [...teamById.values()].find((t) => t.short_name === s))
    .filter((t) => !!t)
    .map((t) => clubIdByFpl.get(t!.id)!)
    .filter(Boolean);
  if (season) await step(ctx, "api-football", () => syncApiFootball(ctx, season, targetClubIds));
  await step(ctx, "content", () => importContent(ctx));
  await step(ctx, "report", () =>
    writeUnmatchedReport(ctx, outcomes, photoMisses, new Map(boot.data.teams.map((t) => [t.id, t.short_name]))),
  );

  const summary = {
    season,
    players: await ctx.db.player.count(),
    matchedWikidata: await ctx.db.player.count({ where: { wikidataQid: { not: null } } }),
    matchFailures: outcomes.filter((o) => o.result.status !== "matched").length,
    withApiFootballId: await ctx.db.player.count({ where: { apiFootballId: { not: null } } }),
    photos: await ctx.db.photo.count(),
    careerStints: await ctx.db.careerStint.count(),
    matches: await ctx.db.match.count(),
    playerMatchStats: await ctx.db.playerMatchStat.count(),
    leagueSeasonStats: await ctx.db.fplSeasonStat.count({ where: { season } }),
    clubs: await ctx.db.club.count(),
  };
  const file = await ctx.log.save(summary);
  console.log("\n=== 시드 결과 ===");
  console.table(summary);
  console.log(`로그: ${file}`);
  await ctx.db.$disconnect();
  if (ctx.log.counters.stepFailures) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
