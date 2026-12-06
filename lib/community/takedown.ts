// 엠블럼·선수 사진 "먼저 내리기" (Phase 9 보충, 메인 기본값 2026-12-06).
// 배포 뒤에는 서버가 저장소 파일(content/crests, public/crests)을 바꿀 수 없을 수 있으므로 DB 에 내림 표시를 둔다.
//  - 엠블럼: Club.crestTakenDownAt·사유·처리자 → 화면은 색상 칩 (lib/view-models/crests.ts crestPath 의 두 번째 인자)
//  - 사진: Photo.takenDownAt·사유·처리자 → 화면 조회 함수(lib/db/queries)가 사진 대신 null → 이니셜 아바타
// 수집 스크립트(주간 사진 갱신·사진 고르기·crests)는 이 칸을 건드리지 않는다. 되돌리기는 운영자만, 모두 처리 기록을 남긴다.
// 이 파일은 DB 만 다룬다. 서버 액션은 성공 뒤 revalidateTag("players")·revalidateTag("clubs") 로 캐시된 화면을 새로 그린다.
import { BIG6_CLUBS } from "../view-models/club-slugs";
import type { AdminViewer } from "./adminAuth";
import { audit, type DbOrTx } from "./core";
import { FAILURES, fail, ok, type Result } from "./result";
import { adminReasonSchema } from "./rules";

/** 처리한 사람. 운영자 화면이면 운영자 이름, 터미널 명령이면 "터미널(이름)" */
export interface TakedownActor {
  name: string;
}

export interface TakedownState {
  takenDownAt: Date;
  reason: string;
  by: string;
}

export interface CrestTakedownRow extends TakedownState {
  clubId: number;
  shortName: string;
  nameKo: string;
}

export interface PhotoTakedownRow extends TakedownState {
  playerId: number;
  slug: string;
  name: string;
  fileName: string;
}

function parseReason(reason: unknown) {
  const r = adminReasonSchema.safeParse(reason);
  if (!r.success) {
    const message = r.error.issues[0]?.message ?? "처리 사유를 적어 주세요.";
    return fail("VALIDATION", message, { reason: message });
  }
  return r.data;
}

/** 빅6 주소(arsenal) 또는 약칭(ARS·NEW 등)으로 구단을 찾는다. 빅6 이 아닌 구단 엠블럼도 경기 행에 나오므로 약칭도 받는다 */
async function findClub(db: DbOrTx, clubSlug: string) {
  const key = String(clubSlug ?? "").trim();
  if (!key) return null;
  const big6 = BIG6_CLUBS.find((c) => c.slug === key.toLowerCase());
  const select = {
    id: true,
    shortName: true,
    nameKo: true,
    crestTakenDownAt: true,
  } as const;
  if (big6)
    return db.club.findUnique({
      where: { wikidataQid: big6.wikidataQid },
      select,
    });
  const rows = await db.club.findMany({
    where: { shortName: key.toUpperCase() },
    select,
    take: 2,
  });
  return rows.length === 1 ? rows[0] : null;
}

// ---------------------------------------------------------------- 엠블럼

export async function applyCrestTakedown(
  db: DbOrTx,
  actor: TakedownActor,
  input: { clubSlug: string; reason: string },
  now = new Date(),
): Promise<Result<{ shortName: string; alreadyTakenDown: boolean }>> {
  const reason = parseReason(input?.reason);
  if (typeof reason !== "string") return reason;
  const club = await findClub(db, input?.clubSlug);
  if (!club) return FAILURES.notFound("구단");
  if (club.crestTakenDownAt)
    return ok({ shortName: club.shortName, alreadyTakenDown: true });
  await db.club.update({
    where: { id: club.id },
    data: {
      crestTakenDownAt: now,
      crestTakedownReason: reason,
      crestTakedownBy: actor.name,
    },
  });
  await audit(db, {
    actorType: "admin",
    actorName: actor.name,
    action: "crest_takedown",
    targetType: "club",
    targetId: club.id,
    reason,
    at: now,
  });
  return ok({ shortName: club.shortName, alreadyTakenDown: false });
}

export async function applyCrestRestore(
  db: DbOrTx,
  actor: TakedownActor,
  input: { clubSlug: string; reason: string },
  now = new Date(),
): Promise<Result<{ shortName: string }>> {
  const reason = parseReason(input?.reason);
  if (typeof reason !== "string") return reason;
  const club = await findClub(db, input?.clubSlug);
  if (!club) return FAILURES.notFound("구단");
  if (!club.crestTakenDownAt)
    return fail("VALIDATION", "내린 엠블럼이 아닙니다.");
  await db.club.update({
    where: { id: club.id },
    data: {
      crestTakenDownAt: null,
      crestTakedownReason: null,
      crestTakedownBy: null,
    },
  });
  await audit(db, {
    actorType: "admin",
    actorName: actor.name,
    action: "crest_restore",
    targetType: "club",
    targetId: club.id,
    reason,
    at: now,
  });
  return ok({ shortName: club.shortName });
}

// ---------------------------------------------------------------- 선수 사진

async function findPlayerPhoto(db: DbOrTx, playerSlug: string) {
  const slug = String(playerSlug ?? "")
    .trim()
    .toLowerCase();
  if (!slug) return null;
  return db.player.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      photo: { select: { id: true, fileName: true, takenDownAt: true } },
    },
  });
}

export async function applyPhotoTakedown(
  db: DbOrTx,
  actor: TakedownActor,
  input: { playerSlug: string; reason: string },
  now = new Date(),
): Promise<
  Result<{ slug: string; fileName: string; alreadyTakenDown: boolean }>
> {
  const reason = parseReason(input?.reason);
  if (typeof reason !== "string") return reason;
  const p = await findPlayerPhoto(db, input?.playerSlug);
  if (!p) return FAILURES.notFound("선수");
  if (!p.photo)
    return fail("NOT_FOUND", "이 선수는 사진이 없습니다 (이미 이니셜 아바타).");
  if (p.photo.takenDownAt)
    return ok({
      slug: p.slug,
      fileName: p.photo.fileName,
      alreadyTakenDown: true,
    });
  await db.photo.update({
    where: { id: p.photo.id },
    data: { takenDownAt: now, takedownReason: reason, takedownBy: actor.name },
  });
  await audit(db, {
    actorType: "admin",
    actorName: actor.name,
    action: "photo_takedown",
    targetType: "player",
    targetId: p.id,
    reason: `${p.photo.fileName} · ${reason}`,
    at: now,
  });
  return ok({
    slug: p.slug,
    fileName: p.photo.fileName,
    alreadyTakenDown: false,
  });
}

export async function applyPhotoRestore(
  db: DbOrTx,
  actor: TakedownActor,
  input: { playerSlug: string; reason: string },
  now = new Date(),
): Promise<Result<{ slug: string }>> {
  const reason = parseReason(input?.reason);
  if (typeof reason !== "string") return reason;
  const p = await findPlayerPhoto(db, input?.playerSlug);
  if (!p) return FAILURES.notFound("선수");
  if (!p.photo?.takenDownAt) return fail("VALIDATION", "내린 사진이 아닙니다.");
  await db.photo.update({
    where: { id: p.photo.id },
    data: { takenDownAt: null, takedownReason: null, takedownBy: null },
  });
  await audit(db, {
    actorType: "admin",
    actorName: actor.name,
    action: "photo_restore",
    targetType: "player",
    targetId: p.id,
    reason,
    at: now,
  });
  return ok({ slug: p.slug });
}

// ---------------------------------------------------------------- 운영자 함수 (운영자 세션 필수)

export const takeDownCrest = (
  db: DbOrTx,
  admin: AdminViewer | null,
  input: { clubSlug: string; reason: string },
  ctx: { now?: Date } = {},
) =>
  admin
    ? applyCrestTakedown(db, admin, input, ctx.now)
    : Promise.resolve(FAILURES.adminRequired());

export const restoreCrest = (
  db: DbOrTx,
  admin: AdminViewer | null,
  input: { clubSlug: string; reason: string },
  ctx: { now?: Date } = {},
) =>
  admin
    ? applyCrestRestore(db, admin, input, ctx.now)
    : Promise.resolve(FAILURES.adminRequired());

export const takeDownPhoto = (
  db: DbOrTx,
  admin: AdminViewer | null,
  input: { playerSlug: string; reason: string },
  ctx: { now?: Date } = {},
) =>
  admin
    ? applyPhotoTakedown(db, admin, input, ctx.now)
    : Promise.resolve(FAILURES.adminRequired());

export const restorePhoto = (
  db: DbOrTx,
  admin: AdminViewer | null,
  input: { playerSlug: string; reason: string },
  ctx: { now?: Date } = {},
) =>
  admin
    ? applyPhotoRestore(db, admin, input, ctx.now)
    : Promise.resolve(FAILURES.adminRequired());

/** 문의 함·되돌리기 화면용: 지금 내려 둔 엠블럼·사진 (운영자 세션 필수) */
export async function listTakedowns(
  db: DbOrTx,
  admin: AdminViewer | null,
): Promise<Result<{ crests: CrestTakedownRow[]; photos: PhotoTakedownRow[] }>> {
  if (!admin) return FAILURES.adminRequired();
  return ok(await loadTakedowns(db));
}

/** 내려 둔 목록 (터미널 명령용, 권한 검사 없음) */
export async function loadTakedowns(
  db: DbOrTx,
): Promise<{ crests: CrestTakedownRow[]; photos: PhotoTakedownRow[] }> {
  const [clubs, photos] = await Promise.all([
    db.club.findMany({
      where: { crestTakenDownAt: { not: null } },
      orderBy: { crestTakenDownAt: "desc" },
      select: {
        id: true,
        shortName: true,
        nameKo: true,
        crestTakenDownAt: true,
        crestTakedownReason: true,
        crestTakedownBy: true,
      },
    }),
    db.photo.findMany({
      where: { takenDownAt: { not: null } },
      orderBy: { takenDownAt: "desc" },
      select: {
        fileName: true,
        takenDownAt: true,
        takedownReason: true,
        takedownBy: true,
        player: {
          select: { id: true, slug: true, nameKo: true, nameEn: true },
        },
      },
    }),
  ]);
  return {
    crests: clubs.map((c) => ({
      clubId: c.id,
      shortName: c.shortName,
      nameKo: c.nameKo,
      takenDownAt: c.crestTakenDownAt!,
      reason: c.crestTakedownReason ?? "",
      by: c.crestTakedownBy ?? "",
    })),
    photos: photos.map((p) => ({
      playerId: p.player.id,
      slug: p.player.slug,
      name: p.player.nameKo ?? p.player.nameEn,
      fileName: p.fileName,
      takenDownAt: p.takenDownAt!,
      reason: p.takedownReason ?? "",
      by: p.takedownBy ?? "",
    })),
  };
}
