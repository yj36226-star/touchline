// 엠블럼·선수 사진 "먼저 내리기" (Phase 9 보충)
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyPhotoTakedown,
  listTakedowns,
  restoreCrest,
  restorePhoto,
  takeDownCrest,
  takeDownPhoto,
} from "./takedown";
import { upsertPhoto } from "../db/writes";
import { visiblePhoto, withVisiblePhoto } from "../db/takedowns";
import { crestPath } from "../view-models/crests";
import { syncPhotos } from "../../scripts/lib/steps";
import { applyCrests } from "../../scripts/lib/crests";
import {
  ADMIN,
  createTestDb,
  NOW,
  seedBasics,
  type Seed,
  type TestDb,
} from "./__tests__/testDb";

let t: TestDb;
let s: Seed;
const PHOTO = {
  imageUrl: "https://upload.wikimedia.org/a.jpg",
  author: "촬영자",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  fileName: "Odegaard 2025.jpg",
  sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Odegaard_2025.jpg",
  checkedAt: NOW,
};
beforeEach(async () => {
  t = createTestDb();
  s = await seedBasics(t.db);
  await t.db.photo.create({ data: { playerId: s.odegaard, ...PHOTO } });
  await t.db.club.update({
    where: { id: s.ars },
    data: { wikidataQid: "Q9617" },
  });
});
afterEach(async () => {
  await t.close();
});

describe("권한·사유", () => {
  it("운영자 세션이 없으면 ADMIN_REQUIRED, 사유가 없으면 VALIDATION, 아무것도 바뀌지 않음", async () => {
    for (const r of [
      await takeDownPhoto(t.db, null, {
        playerSlug: "odegaard",
        reason: "삭제 요청",
      }),
      await restorePhoto(t.db, null, {
        playerSlug: "odegaard",
        reason: "삭제 요청",
      }),
      await takeDownCrest(t.db, null, {
        clubSlug: "arsenal",
        reason: "삭제 요청",
      }),
      await restoreCrest(t.db, null, {
        clubSlug: "arsenal",
        reason: "삭제 요청",
      }),
      await listTakedowns(t.db, null),
    ])
      expect(!r.ok && r.code).toBe("ADMIN_REQUIRED");
    const noReason = await takeDownPhoto(t.db, ADMIN, {
      playerSlug: "odegaard",
      reason: " ",
    });
    expect(!noReason.ok && noReason.code).toBe("VALIDATION");
    expect((await t.db.photo.findFirstOrThrow()).takenDownAt).toBeNull();
    expect(await t.db.auditLog.count()).toBe(0);
  });
});

describe("선수 사진", () => {
  it("내리면 표시·사유·처리자·기록이 남고, 화면 조회 결과는 null(이니셜 아바타)", async () => {
    const r = await takeDownPhoto(
      t.db,
      ADMIN,
      { playerSlug: "odegaard", reason: "촬영자 삭제 요청 (문의 #3)" },
      { now: NOW },
    );
    expect(r.ok && r.data).toEqual({
      slug: "odegaard",
      fileName: PHOTO.fileName,
      alreadyTakenDown: false,
    });
    const row = await t.db.photo.findFirstOrThrow();
    expect(row).toMatchObject({
      takenDownAt: NOW,
      takedownReason: "촬영자 삭제 요청 (문의 #3)",
      takedownBy: "운영자1",
    });
    expect(
      await t.db.auditLog.findFirstOrThrow({
        where: { action: "photo_takedown" },
      }),
    ).toMatchObject({
      actorType: "admin",
      actorName: "운영자1",
      targetType: "player",
      targetId: s.odegaard,
    });

    // lib/db/queries 가 쓰는 변환
    const player = await t.db.player.findUniqueOrThrow({
      where: { slug: "odegaard" },
      include: { photo: { select: { imageUrl: true, takenDownAt: true } } },
    });
    expect(withVisiblePhoto(player).photo).toBeNull();
    expect(visiblePhoto({ imageUrl: "x", takenDownAt: null })).toEqual({
      imageUrl: "x",
    });

    const again = await takeDownPhoto(t.db, ADMIN, {
      playerSlug: "odegaard",
      reason: "또 요청",
    });
    expect(again.ok && again.data.alreadyTakenDown).toBe(true);
    const list = await listTakedowns(t.db, ADMIN);
    expect(list.ok && list.data.photos.map((p) => p.slug)).toEqual([
      "odegaard",
    ]);
  });

  it("되돌리기: 표시를 지우고 기록, 내리지 않은 사진·사진 없는 선수·없는 선수는 거절", async () => {
    await takeDownPhoto(t.db, ADMIN, {
      playerSlug: "odegaard",
      reason: "삭제 요청",
    });
    const r = await restorePhoto(t.db, ADMIN, {
      playerSlug: "odegaard",
      reason: "요청 철회 확인",
    });
    expect(r.ok).toBe(true);
    expect(await t.db.photo.findFirstOrThrow()).toMatchObject({
      takenDownAt: null,
      takedownReason: null,
      takedownBy: null,
    });
    expect(
      await t.db.auditLog.count({
        where: { action: "photo_restore", reason: "요청 철회 확인" },
      }),
    ).toBe(1);

    const notDown = await restorePhoto(t.db, ADMIN, {
      playerSlug: "odegaard",
      reason: "사유 있음",
    });
    expect(!notDown.ok && notDown.code).toBe("VALIDATION");
    const noPhoto = await takeDownPhoto(t.db, ADMIN, {
      playerSlug: "rice",
      reason: "사유 있음",
    });
    expect(!noPhoto.ok && noPhoto.code).toBe("NOT_FOUND");
    const nobody = await takeDownPhoto(t.db, ADMIN, {
      playerSlug: "nobody",
      reason: "사유 있음",
    });
    expect(!nobody.ok && nobody.code).toBe("NOT_FOUND");
  });

  it("터미널 명령(photos:takedown)도 같은 함수: 처리자 이름이 남는다", async () => {
    const r = await applyPhotoTakedown(
      t.db,
      { name: "터미널(운영자)" },
      { playerSlug: "ODEGAARD", reason: "삭제 요청" },
      NOW,
    );
    expect(r.ok).toBe(true);
    expect((await t.db.photo.findFirstOrThrow()).takedownBy).toBe(
      "터미널(운영자)",
    );
  });
});

describe("수집 스크립트가 내림을 덮어쓰지 않는다", () => {
  beforeEach(async () => {
    await takeDownPhoto(
      t.db,
      ADMIN,
      { playerSlug: "odegaard", reason: "삭제 요청" },
      { now: NOW },
    );
  });

  it("upsertPhoto 는 내린 사진을 바꾸지 않는다", async () => {
    await upsertPhoto(t.db, {
      playerId: s.odegaard,
      ...PHOTO,
      fileName: "New.jpg",
      imageUrl: "https://upload.wikimedia.org/new.jpg",
    });
    expect(await t.db.photo.findFirstOrThrow()).toMatchObject({
      fileName: PHOTO.fileName,
      takenDownAt: NOW,
    });
    // 내리지 않은 선수는 그대로 들어간다
    await upsertPhoto(t.db, {
      playerId: s.rice,
      ...PHOTO,
      fileName: "Rice.jpg",
    });
    expect(await t.db.photo.count()).toBe(2);
  });

  it("주간 사진 갱신(syncPhotos)은 내린 선수를 건너뛴다: 라이선스가 바뀌어도 지우지 않고, 새 파일로도 바꾸지 않는다", async () => {
    const logs: string[] = [];
    const log = {
      info: (_: string, m: string) => logs.push(m),
      warn: (_: string, m: string) => logs.push(m),
      count: () => undefined,
    };
    const rejected = {
      db: t.db,
      log,
      commons: {
        imageInfo: async () =>
          new Map([
            ["Odegaard 2025.jpg", { rejected: "license", license: "CC BY-NC" }],
          ]),
      },
    };
    await syncPhotos(
      rejected as never,
      new Map([[s.odegaard, "Odegaard 2025.jpg"]]),
    );
    expect(await t.db.photo.findFirst()).toMatchObject({
      playerId: s.odegaard,
      takenDownAt: NOW,
    });

    const fresh = {
      ...rejected,
      commons: {
        imageInfo: async () =>
          new Map([
            ["Other.jpg", { photo: { ...PHOTO, fileName: "Other.jpg" } }],
          ]),
      },
    };
    await syncPhotos(fresh as never, new Map([[s.odegaard, "Other.jpg"]]));
    expect(await t.db.photo.findFirst()).toMatchObject({
      fileName: PHOTO.fileName,
      takenDownAt: NOW,
    });
    expect(logs.some((m) => m.includes("운영자가 내린 사진"))).toBe(true);
  });
});

describe("구단 엠블럼", () => {
  it("빅6 주소·약칭 둘 다로 내리고, 화면은 crestPath(약칭, 내린 목록) 으로 색상 칩", async () => {
    const r = await takeDownCrest(
      t.db,
      ADMIN,
      { clubSlug: "arsenal", reason: "상표권자 삭제 요청" },
      { now: NOW },
    );
    expect(r.ok && r.data).toEqual({
      shortName: "ARS",
      alreadyTakenDown: false,
    });
    const nw = await takeDownCrest(
      t.db,
      ADMIN,
      { clubSlug: "new", reason: "삭제 요청" },
      { now: NOW },
    );
    expect(nw.ok && nw.data.shortName).toBe("NEW");
    expect(
      await t.db.club.findUniqueOrThrow({ where: { id: s.ars } }),
    ).toMatchObject({
      crestTakenDownAt: NOW,
      crestTakedownReason: "상표권자 삭제 요청",
      crestTakedownBy: "운영자1",
    });
    expect(
      await t.db.auditLog.count({ where: { action: "crest_takedown" } }),
    ).toBe(2);

    const down = (
      await t.db.club.findMany({
        where: { crestTakenDownAt: { not: null } },
        select: { shortName: true },
      })
    ).map((c) => c.shortName);
    expect(crestPath("ARS", down)).toBeNull();
    // 저장소 기록에 엠블럼이 있는 구단: 내린 목록이 없으면 그대로 보인다
    expect(crestPath("ARS")).not.toBeNull();
    expect(crestPath("CHE", down)).toBe(crestPath("CHE"));

    const unknown = await takeDownCrest(t.db, ADMIN, {
      clubSlug: "XYZ",
      reason: "삭제 요청",
    });
    expect(!unknown.ok && unknown.code).toBe("NOT_FOUND");
  });

  it("되돌리기 + crests 스크립트(applyCrests)는 내림 표시를 건드리지 않는다", async () => {
    await takeDownCrest(
      t.db,
      ADMIN,
      { clubSlug: "ARS", reason: "삭제 요청" },
      { now: NOW },
    );
    const log = { info: () => undefined, warn: () => undefined };
    await applyCrests(
      t.db as never,
      { version: 1, entries: [] } as never,
      "/nonexistent",
      log,
    );
    expect(
      (await t.db.club.findUniqueOrThrow({ where: { id: s.ars } }))
        .crestTakenDownAt,
    ).toEqual(NOW);

    const r = await restoreCrest(t.db, ADMIN, {
      clubSlug: "arsenal",
      reason: "요청 철회",
    });
    expect(r.ok).toBe(true);
    expect(
      (await t.db.club.findUniqueOrThrow({ where: { id: s.ars } }))
        .crestTakenDownAt,
    ).toBeNull();
    const again = await restoreCrest(t.db, ADMIN, {
      clubSlug: "arsenal",
      reason: "요청 철회",
    });
    expect(!again.ok && again.code).toBe("VALIDATION");
  });
});
