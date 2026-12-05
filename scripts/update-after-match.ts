// 경기 종료 후 (2시간 간격 cron): 최근 끝난 경기의 시드 선수 기록을 갱신한다 (CLAUDE.md 10장).
// - fixtures 를 새로 받아 Match 를 갱신하고, 새로 끝났거나 기록이 빠진 경기만 골라
//   그 경기에 소속 구단이 뛴 시드 선수의 element-summary 를 다시 받는다 (대상 선수만, 경기 후 1회).
// - 갱신된 선수 slug 를 출력한다 (페이지 재생성 ISR 연결은 frontend 단계).
import { isSquadMember } from "../lib/league/squad";
import { AFTER_MATCH_LOOKBACK_HOURS } from "./config";
import { createContext, step } from "./lib/context";
import { clubIdMapFromDb, targetClubIds } from "./lib/refresh";
import { syncApiFootball, syncFixtures, syncPlayerHistories } from "./lib/steps";

async function main() {
  const ctx = createContext("update-after-match");
  const clubIdByFpl = await clubIdMapFromDb(ctx);
  if (clubIdByFpl.size === 0) throw new Error("구단 데이터가 없습니다. 먼저 npm run seed 를 실행하세요.");

  const since = new Date(Date.now() - AFTER_MATCH_LOOKBACK_HOURS * 3600_000);
  const before = new Map(
    (await ctx.db.match.findMany({ where: { date: { gte: since } }, select: { fplFixtureId: true, finished: true } })).map((m) => [
      m.fplFixtureId,
      m.finished,
    ]),
  );
  await syncFixtures(ctx, clubIdByFpl, { force: true });

  const recent = await ctx.db.match.findMany({ where: { finished: true, date: { gte: since } } });
  const players = await ctx.db.player.findMany({
    where: { fplId: { not: null }, currentClubId: { not: null } },
    include: { matchStats: { where: { source: "fpl" }, select: { matchId: true } } },
  });
  const affected = new Map<number, { id: number; fplId: number; slug: string }>();
  const matchIds: number[] = [];
  for (const m of recent) {
    const newlyFinished = before.get(m.fplFixtureId) !== true;
    // 팀을 떠난 선수(FPL u·n)는 빼고, 그 경기 두 팀 스쿼드만
    const involved = players.filter(
      (p) => isSquadMember(p.fplStatus) && (p.currentClubId === m.homeClubId || p.currentClubId === m.awayClubId),
    );
    const missing = involved.filter((p) => !p.matchStats.some((s) => s.matchId === m.id));
    const toUpdate = newlyFinished ? involved : missing;
    if (toUpdate.length) matchIds.push(m.id);
    for (const p of toUpdate) affected.set(p.id, { id: p.id, fplId: p.fplId!, slug: p.slug });
  }

  if (affected.size === 0) {
    ctx.log.info("after-match", `최근 ${AFTER_MATCH_LOOKBACK_HOURS}시간 안에 새로 끝난 대상 경기 없음`);
  } else {
    ctx.log.info("after-match", `경기 ${matchIds.length}개, 선수 ${affected.size}명 갱신`);
    await step(ctx, "history", () => syncPlayerHistories(ctx, [...affected.values()], { force: true }));
    const season = await ctx.db.fplSeasonStat.findFirst({ orderBy: { snapshotAt: "desc" }, select: { season: true } });
    if (season) {
      const clubs = await targetClubIds(ctx);
      await step(ctx, "api-football", () => syncApiFootball(ctx, season.season, clubs, { onlyMatchIds: matchIds }));
    }
    console.log(`갱신된 선수: ${[...affected.values()].map((p) => p.slug).join(", ")}`);
  }
  const file = await ctx.log.save({ updatedPlayers: [...affected.values()].map((p) => p.slug), matchIds });
  console.log(`로그: ${file}`);
  await ctx.db.$disconnect();
  if (ctx.log.counters.stepFailures) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
