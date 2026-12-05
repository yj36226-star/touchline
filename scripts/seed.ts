// 시드: `npm run seed` 한 번으로 빅6 1군 스쿼드 전원 데이터를 DB 에 넣는다 (2026-12-05 사용자 결정: 빅4 → 같은 날 빅6로 확대).
// 실패·누락은 콘솔 + logs/seed-*.json + docs/unmatched.md 로 남는다.
// 캐시(.cache/http)가 유효하면 외부 API 를 다시 부르지 않는다 (메인 추가 지시 F).
import path from "node:path";
import { createContext, step } from "./lib/context";
import { applyCrests, readCrestsFile, type CrestDb } from "./lib/crests";
import { EXCLUDED_FPL_STATUS, GOALKEEPERS_PER_CLUB, OUTFIELD_PER_CLUB, SEED_MODE, SEED_SELECT_OPTIONS, SEED_TARGET_CLUBS } from "./config";
import { refreshSeededFromBootstrap } from "./lib/refresh";
import { importContent } from "./lib/importContent";
import { selectSeedTargets } from "./lib/select";
import {
  resolveIdentities,
  syncApiFootball,
  syncClubProfiles,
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
    SEED_MODE === "all"
      ? `대상 구단 ${SEED_TARGET_CLUBS.join(", ")} / 1군 스쿼드 전원 (FPL 상태 ${EXCLUDED_FPL_STATUS.join("·")} 제외, 출전 0분 포함)`
      : `대상 구단 ${SEED_TARGET_CLUBS.join(", ")} / 구단별 골키퍼 ${GOALKEEPERS_PER_CLUB} + 필드 출전시간 상위 ${OUTFIELD_PER_CLUB}`,
  );

  const boot = await ctx.fpl.bootstrap();
  ctx.log.info("fpl", `bootstrap-static ${boot.cached ? "캐시 사용" : "새로 받음"} (선수 ${boot.data.elements.length}명)`);

  const clubIdByFpl = await syncClubs(ctx, boot.data);
  const season = (await step(ctx, "season-stats", () => syncSeasonStats(ctx, boot.data, boot.fetchedAt))) ?? "";
  await step(ctx, "fixtures", () => syncFixtures(ctx, clubIdByFpl));

  await step(ctx, "club-profile", () => syncClubProfiles(ctx, SEED_TARGET_CLUBS));

  const { targets, missingClubs, shortages, excluded } = selectSeedTargets(boot.data, SEED_SELECT_OPTIONS);
  for (const sh of shortages) ctx.log.warn("select", `${sh.club}: ${sh.kind} ${sh.wanted}명 필요, ${sh.got}명만 선정`);
  ctx.log.info("select", `팀을 떠나 제외 ${excluded.length}명: ${excluded.map((e) => `${e.web_name}(${e.status})`).join(", ")}`);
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
  // 기준 밖 기존 선수 포함 전원의 소속·포지션·FPL 상태를 맞춘다 (팀을 떠난 선수는 fplStatus 로 스쿼드에서 빠짐)
  await step(ctx, "refresh", () => refreshSeededFromBootstrap(ctx, boot.data, clubIdByFpl));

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
  // 구단 엠블럼: 저장소의 기록·파일만 DB 로 가져온다 (네트워크 없음. 받기는 crests:sync / update:weekly)
  await step(ctx, "crests", async () => {
    await applyCrests(
      ctx.db as unknown as CrestDb,
      await readCrestsFile(path.resolve(process.cwd(), "content")),
      path.resolve(process.cwd(), "public"),
      ctx.log,
    );
  });
  await step(ctx, "report", () =>
    writeUnmatchedReport(ctx, outcomes, photoMisses, new Map(boot.data.teams.map((t) => [t.id, t.short_name]))),
  );

  const shortById = new Map(boot.data.teams.map((t) => [t.id, t.short_name]));
  const failedFpl = new Set(outcomes.filter((o) => o.result.status !== "matched").map((o) => o.element.id));
  const seeded = await ctx.db.player.findMany({
    where: { fplId: { in: targets.map((t) => t.id) } },
    select: { fplId: true, position: true, photo: { select: { id: true } }, wikidataQid: true },
  });
  const perClub: Record<string, { players: number; GK: number; DEF: number; MID: number; FWD: number; zeroMinutes: number; photos: number; matchFailures: number }> = {};
  const elById = new Map(targets.map((t) => [t.id, t]));
  for (const p of seeded) {
    const el = elById.get(p.fplId!)!;
    const c = (perClub[shortById.get(el.team) ?? "?"] ??= { players: 0, GK: 0, DEF: 0, MID: 0, FWD: 0, zeroMinutes: 0, photos: 0, matchFailures: 0 });
    c.players++;
    c[p.position]++;
    if (el.minutes === 0) c.zeroMinutes++;
    if (p.photo) c.photos++;
    if (failedFpl.has(p.fplId!)) c.matchFailures++;
  }
  const summary = {
    season,
    mode: SEED_MODE,
    targets: targets.length,
    excludedLeft: excluded.length,
    players: await ctx.db.player.count(),
    matchedWikidata: await ctx.db.player.count({ where: { wikidataQid: { not: null } } }),
    matchFailures: outcomes.filter((o) => o.result.status !== "matched").length,
    withApiFootballId: await ctx.db.player.count({ where: { apiFootballId: { not: null } } }),
    photos: await ctx.db.photo.count(),
    careerStints: await ctx.db.careerStint.count(),
    matches: await ctx.db.match.count(),
    playerMatchStats: await ctx.db.playerMatchStat.count(),
    matchStatsWithTeams: await ctx.db.playerMatchStat.count({ where: { clubId: { not: null }, opponentClubId: { not: null } } }),
    seasonHistoryRows: await ctx.db.playerSeasonHistory.count(),
    clubProfiles: await ctx.db.clubProfile.count(),
    leagueSeasonStats: await ctx.db.fplSeasonStat.count({ where: { season } }),
    clubs: await ctx.db.club.count(),
    clubCrests: await ctx.db.clubCrest.count(),
  };
  console.log("\n=== 구단별 시드 결과 ===");
  console.table(perClub);
  const file = await ctx.log.save({ ...summary, perClub });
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
