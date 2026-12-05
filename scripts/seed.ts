// 시드: `npm run seed` 한 번으로 빅4 주전급 선수 데이터를 DB 에 넣는다 (13-1 7번, 메인 추가 지시 A).
// 실패·누락은 콘솔 + logs/seed-*.json + docs/unmatched.md 로 남는다.
// 캐시(.cache/http)가 유효하면 외부 API 를 다시 부르지 않는다 (메인 추가 지시 F).
import { createContext, step } from "./lib/context";
import { GOALKEEPERS_PER_CLUB, MIN_FORWARDS_PER_CLUB, OUTFIELD_PER_CLUB, SEED_SELECT_OPTIONS, SEED_TARGET_CLUBS } from "./config";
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
  ctx.log.info(
    "seed",
    `대상 구단 ${SEED_TARGET_CLUBS.join(", ")} / 구단별 골키퍼 ${GOALKEEPERS_PER_CLUB} + 필드 출전시간 상위 ${OUTFIELD_PER_CLUB} (최소 공격수 ${MIN_FORWARDS_PER_CLUB})`,
  );

  const boot = await ctx.fpl.bootstrap();
  ctx.log.info("fpl", `bootstrap-static ${boot.cached ? "캐시 사용" : "새로 받음"} (선수 ${boot.data.elements.length}명)`);

  const clubIdByFpl = await syncClubs(ctx, boot.data);
  const season = (await step(ctx, "season-stats", () => syncSeasonStats(ctx, boot.data, boot.fetchedAt))) ?? "";
  await step(ctx, "fixtures", () => syncFixtures(ctx, clubIdByFpl));

  const { targets, missingClubs, shortages } = selectSeedTargets(boot.data, SEED_SELECT_OPTIONS);
  for (const sh of shortages) ctx.log.warn("select", `${sh.club}: ${sh.kind} ${sh.wanted}명 필요, ${sh.got}명만 선정`);
  // 기준에서 빠진 기존 선수는 지우지 않는다 (다른 화면·분석이 참조할 수 있음). 로그만 남긴다.
  const targetIds = new Set(targets.map((t) => t.id));
  for (const p of await ctx.db.player.findMany({ where: { fplId: { not: null } }, select: { slug: true, fplId: true } })) {
    if (!targetIds.has(p.fplId!)) ctx.log.warn("select", `${p.slug}: 현재 시드 기준 밖 (DB 에는 유지)`);
  }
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

  const positions = { GK: 0, DEF: 0, MID: 0, FWD: 0 } as Record<string, number>;
  for (const t of targets) positions[["", "GK", "DEF", "MID", "FWD"][t.element_type]]++;
  const summary = {
    season,
    targetPositions: `GK ${positions.GK} · DEF ${positions.DEF} · MID ${positions.MID} · FWD ${positions.FWD}`,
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
