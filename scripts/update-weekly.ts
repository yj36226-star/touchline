// 주 1회: 위키데이터(프로필·소속 이력·빅4 구단 정보)·커먼즈(사진 라이선스)를 새로 확인하고 매칭을 다시 돌린다 (CLAUDE.md 10장).
// 시드 대상 선수만 조회한다. bootstrap 은 캐시(일일 갱신본)를 쓴다.
// 선수 사진은 커먼즈 후보 중 더 나은 한 장을 고른다(Phase 8, scripts/lib/photos.ts).
// 구단 엠블럼(Phase 4d)도 주 1회 확인한다. 바뀌었을 때만 받는다. CI(Actions)는 저장소에 쓸 수 없어 바뀜만 알린다.
import path from "node:path";
import { createContext, step } from "./lib/context";
import { applyCrests, crestClubsFrom, readCrestsFile, syncCrests, todayKst, writeCrestsFile, type CrestDb } from "./lib/crests";
import { applyNameOverrides } from "./lib/importContent";
import { improvePhotos, summarizeImprove } from "./lib/photos";
import { clubIdMapFromDb } from "./lib/refresh";
import { SEED_TARGET_CLUBS } from "./config";
import {
  resolveIdentities,
  syncClubProfiles,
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
  // 사진: P18 대표 사진을 기준으로, 커먼즈 후보 중 더 나은 현재 구단 사진이 있으면 바꾼다 (Phase 8, npm run photos:improve 와 같은 단계)
  if (profile) {
    const r = await step(ctx, "photos", () => improvePhotos(ctx, { p18: profile.photosWanted, force: true }));
    if (r) {
      misses = r.misses;
      const s = summarizeImprove(r.results);
      ctx.log.info("photos", `바뀜 ${s.changed} · 유지 ${s.kept} · 사진 없음 ${s.none} · 현재 소속팀 사진 ${s.clubPhotoAfter}/${s.players}`);
    }
  }
  await step(ctx, "crests", async () => {
    const content = path.resolve(process.cwd(), "content");
    const publicDir = path.resolve(process.cwd(), "public");
    const dryRun = process.env.CI === "true";
    const dbClubs = await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } });
    const r = await syncCrests(
      { http: ctx.http, commons: ctx.commons, wikidata: ctx.wikidata, publicDir, today: todayKst(), log: ctx.log },
      crestClubsFrom(dbClubs, boot.data.teams, ctx.log),
      await readCrestsFile(content),
      { force: false, dryRun },
    );
    if (!dryRun) await writeCrestsFile(content, r.manifest);
    const count = (s: string) => r.results.filter((x) => x.status === s).length;
    ctx.log.info(
      "crests",
      `받음 ${count("downloaded")} · 그대로 ${count("unchanged")} · 바뀜(CI, 미반영) ${count("changed-dry-run")} · 내림 ${count("disabled")} · 실패 ${count("failed")}`,
    );
    await applyCrests(ctx.db as unknown as CrestDb, r.manifest, publicDir, ctx.log);
  });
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
