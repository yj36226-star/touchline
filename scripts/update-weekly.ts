// 주 1회: 위키데이터(프로필·소속 이력·빅4 구단 정보)·커먼즈(사진 라이선스)를 새로 확인하고 매칭을 다시 돌린다 (CLAUDE.md 10장).
// 시드 대상 선수만 조회한다. bootstrap 은 캐시(일일 갱신본)를 쓴다.
import { createContext, step } from "./lib/context";
import { applyNameOverrides } from "./lib/importContent";
import { clubIdMapFromDb } from "./lib/refresh";
import { SEED_TARGET_CLUBS } from "./config";
import {
  resolveIdentities,
  syncClubProfiles,
  syncPhotos,
  syncWikidataProfiles,
  upsertPlayers,
  writeUnmatchedReport,
  type PhotoMiss,
} from "./lib/steps";

async function main() {
  const ctx = createContext("update-weekly");
  const boot = await ctx.fpl.bootstrap();
  const clubIdByFpl = await clubIdMapFromDb(ctx);
  const seeded = await ctx.db.player.findMany({ where: { fplId: { not: null } }, select: { fplId: true } });
  const ids = new Set(seeded.map((p) => p.fplId));
  const elements = boot.data.elements.filter((e) => ids.has(e.id));
  const clubQidByFplTeam = new Map(
    (await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } })).map((c) => [c.fplTeamId!, c.wikidataQid]),
  );

  const outcomes = (await step(ctx, "identity", () => resolveIdentities(ctx, elements, clubQidByFplTeam))) ?? [];
  if (outcomes.length) await upsertPlayers(ctx, outcomes, clubIdByFpl);
  const profile = await step(ctx, "wikidata", () => syncWikidataProfiles(ctx, { force: true }));
  // 위키데이터 라벨로 nameKo 가 덮였으므로 보정을 다시 적용한다
  await step(ctx, "names", () => applyNameOverrides(ctx));
  await step(ctx, "club-profile", () => syncClubProfiles(ctx, SEED_TARGET_CLUBS, { force: true }));
  let misses: PhotoMiss[] = [];
  if (profile) misses = (await step(ctx, "photos", () => syncPhotos(ctx, profile.photosWanted, { force: true }))) ?? [];
  await step(ctx, "report", () =>
    writeUnmatchedReport(ctx, outcomes, misses, new Map(boot.data.teams.map((t) => [t.id, t.short_name]))),
  );
  const file = await ctx.log.save();
  console.log(`로그: ${file}`);
  await ctx.db.$disconnect();
  if (ctx.log.counters.stepFailures) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
