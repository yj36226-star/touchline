// update-* 스크립트가 같이 쓰는 갱신 단계.
import type { FplBootstrap } from "../../lib/sources/fpl";
import { positionFromElementType } from "../../lib/sources/fpl";
import type { Position } from "../../lib/db/generated/enums";
import { SEED_SELECT_OPTIONS, SEED_TARGET_CLUBS } from "../config";
import { isSquadMember } from "../../lib/league/squad";
import type { Ctx } from "./context";
import { selectSeedTargets } from "./select";
import {
  resolveIdentities,
  syncPhotos,
  syncPlayerHistories,
  syncWikidataProfiles,
  upsertPlayers,
  type IdentityOutcome,
  type PhotoMiss,
} from "./steps";

/** 이미 시드된 선수의 소속·포지션을 bootstrap 값으로 맞춘다 (추가 호출 없음). */
export async function refreshSeededFromBootstrap(ctx: Ctx, boot: FplBootstrap, clubIdByFpl: Map<number, number>) {
  const byId = new Map(boot.elements.map((e) => [e.id, e]));
  const players = await ctx.db.player.findMany({ where: { fplId: { not: null } } });
  for (const p of players) {
    const e = byId.get(p.fplId!);
    if (!e) {
      ctx.log.warn("refresh", `${p.slug}: bootstrap 에 없음 (리그를 떠났을 수 있음)`);
      continue;
    }
    const currentClubId = clubIdByFpl.get(e.team) ?? null;
    const position = positionFromElementType(e.element_type) as Position;
    if (currentClubId !== p.currentClubId || position !== p.position || e.status !== p.fplStatus) {
      await ctx.db.player.update({ where: { id: p.id }, data: { currentClubId, position, fplStatus: e.status } });
      ctx.log.info("refresh", `${p.slug}: 소속·포지션·FPL 상태 갱신`);
    }
    if (!isSquadMember(e.status)) ctx.log.warn("refresh", `${p.slug}: FPL 상태 ${e.status} (팀을 떠남·자격 없음) → 구단 스쿼드에서 빠짐, DB 에는 유지`);
  }
}

/** 시드 기준(빅4 1군 스쿼드 전원)에 새로 들어온 선수만 시드한다 (새 영입 등). 빠진 선수는 지우지 않는다. */
export async function seedNewTargets(ctx: Ctx, boot: FplBootstrap, clubIdByFpl: Map<number, number>) {
  const { targets } = selectSeedTargets(boot, SEED_SELECT_OPTIONS);
  const known = new Set((await ctx.db.player.findMany({ select: { fplId: true } })).map((p) => p.fplId));
  const fresh = targets.filter((t) => !known.has(t.id));
  if (fresh.length === 0) {
    ctx.log.info("new-targets", "새 시드 대상 없음");
    return { outcomes: [] as IdentityOutcome[], photoMisses: [] as PhotoMiss[] };
  }
  ctx.log.info("new-targets", `새 시드 대상 ${fresh.length}명: ${fresh.map((t) => t.web_name).join(", ")}`);
  const clubQidByFplTeam = new Map(
    (await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } })).map((c) => [c.fplTeamId!, c.wikidataQid]),
  );
  const outcomes = await resolveIdentities(ctx, fresh, clubQidByFplTeam);
  const players = await upsertPlayers(ctx, outcomes, clubIdByFpl);
  await syncPlayerHistories(ctx, players);
  const { photosWanted } = await syncWikidataProfiles(ctx, { playerIds: players.map((p) => p.id) });
  const photoMisses = await syncPhotos(ctx, photosWanted);
  return { outcomes, photoMisses };
}

export async function clubIdMapFromDb(ctx: Ctx): Promise<Map<number, number>> {
  return new Map(
    (await ctx.db.club.findMany({ where: { fplTeamId: { not: null } } })).map((c) => [c.fplTeamId!, c.id]),
  );
}

export async function targetClubIds(ctx: Ctx): Promise<number[]> {
  return (await ctx.db.club.findMany({ where: { shortName: { in: [...SEED_TARGET_CLUBS] }, fplTeamId: { not: null } } })).map(
    (c) => c.id,
  );
}
