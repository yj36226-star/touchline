// 게시판 테스트용 임시 DB: 빈 SQLite 파일에 마이그레이션을 모두 적용하고 Prisma 클라이언트를 붙인다.
// 외부 호출 없음. 테스트마다 새 파일이라 서로 섞이지 않는다.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../../db/generated/client";
import type { Viewer } from "../auth";
import type { AdminViewer } from "../adminAuth";

const MIGRATIONS = path.resolve(__dirname, "../../../prisma/migrations");

export interface TestDb {
  db: PrismaClient;
  file: string;
  close(): Promise<void>;
}

export function createTestDb(): TestDb {
  const dir = mkdtempSync(path.join(tmpdir(), "tl-community-"));
  const file = path.join(dir, "test.db");
  const raw = new DatabaseSync(file);
  for (const d of readdirSync(MIGRATIONS)
    .filter((x) => /^\d+_/.test(x))
    .sort()) {
    raw.exec(readFileSync(path.join(MIGRATIONS, d, "migration.sql"), "utf8"));
  }
  raw.close();
  const db = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: `file:${file}` }),
  });
  return {
    db,
    file,
    async close() {
      await db.$disconnect();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** 2026-12-06 12:00 KST */
export const NOW = new Date("2026-12-06T03:00:00.000Z");

export const ADMIN: AdminViewer = {
  name: "운영자1",
  sessionId: 1,
  loggedInAt: NOW,
};

export interface Seed {
  ars: number;
  tot: number;
  new: number;
  odegaard: number;
  rice: number;
  solanke: number;
  leftPlayer: number;
  matchId: number;
}

/**
 * 구단 3개(아스널·토트넘 = 빅6, 뉴캐슬 = 빅6 아님), 선수 4명, 미드필더 비교군 14명 시즌 기록, 끝난 경기 1개.
 * 외데가르드 90분 · 라이스 90분 · 메리노(leftPlayer, FPL 상태 u) 6분 · 솔란케(토트넘) 74분.
 */
export async function seedBasics(db: PrismaClient): Promise<Seed> {
  const ars = await db.club.create({
    data: {
      nameKo: "아스널",
      nameEn: "Arsenal",
      shortName: "ARS",
      color: "#EF0107",
    },
  });
  const tot = await db.club.create({
    data: {
      nameKo: "토트넘 홋스퍼",
      nameEn: "Tottenham",
      shortName: "TOT",
      color: "#132257",
    },
  });
  const nw = await db.club.create({
    data: {
      nameKo: "뉴캐슬",
      nameEn: "Newcastle",
      shortName: "NEW",
      color: "#241F20",
    },
  });
  const mk = (
    slug: string,
    nameKo: string,
    fplId: number,
    clubId: number,
    position: "MID" | "FWD",
    fplStatus = "a",
  ) =>
    db.player.create({
      data: {
        slug,
        nameKo,
        nameEn: slug,
        fplId,
        currentClubId: clubId,
        position,
        fplStatus,
      },
    });
  const odegaard = await mk(
    "odegaard",
    "마르틴 외데가르드",
    101,
    ars.id,
    "MID",
  );
  const rice = await mk("rice", "데클런 라이스", 102, ars.id, "MID");
  const left = await mk("merino", "미켈 메리노", 103, ars.id, "MID", "u");
  const solanke = await mk("solanke", "도미닉 솔란케", 201, tot.id, "FWD");

  const snapshotAt = new Date("2026-12-05T00:00:00.000Z");
  const base = {
    season: "2026/27",
    fplCode: 0,
    firstName: "x",
    secondName: "x",
    status: "a",
    starts: 10,
    yellowCards: 0,
    redCards: 0,
    cleanSheets: 0,
    goalsConceded: 0,
    saves: 0,
    snapshotAt,
  };
  // 미드필더 비교군 (외데가르드·라이스 포함 14명)
  for (let i = 0; i < 14; i++) {
    const fplId = i === 0 ? 101 : i === 1 ? 102 : 1000 + i;
    await db.fplSeasonStat.create({
      data: {
        ...base,
        fplId,
        fplCode: fplId,
        webName: `mid${i}`,
        fplTeamId: 1,
        position: "MID",
        minutes: 900 + i * 20,
        goals: i % 4,
        assists: i % 3,
        xg: 0.5 + i * 0.2,
        xa: i === 0 ? 3.36 : 0.4 + i * 0.1,
        xgi: 1 + i * 0.3,
        tackles: 10 + i,
        recoveries: 20 + i,
        clearancesBlocksInterceptions: 5 + i,
        defensiveContribution: i === 0 ? 50 : 60 + i * 5,
      },
    });
  }
  await db.fplSeasonStat.create({
    data: {
      ...base,
      fplId: 201,
      fplCode: 201,
      webName: "solanke",
      fplTeamId: 2,
      position: "FWD",
      minutes: 800,
      goals: 5,
      assists: 1,
      xg: 4.2,
      xa: 0.8,
      xgi: 5,
      tackles: 2,
      recoveries: 10,
      clearancesBlocksInterceptions: 3,
      defensiveContribution: 15,
    },
  });

  const match = await db.match.create({
    data: {
      date: new Date("2026-12-05T15:00:00.000Z"),
      gameweek: 14,
      homeClubId: ars.id,
      awayClubId: tot.id,
      homeScore: 2,
      awayScore: 1,
      finished: true,
    },
  });
  const stat = (
    playerId: number,
    clubId: number,
    minutes: number,
    xg: number,
    xa: number,
  ) =>
    db.playerMatchStat.create({
      data: {
        playerId,
        matchId: match.id,
        source: "fpl",
        minutes,
        xg,
        xa,
        clubId,
      },
    });
  await stat(odegaard.id, ars.id, 90, 0.2, 0.41);
  await stat(rice.id, ars.id, 90, 0.05, 0.07);
  await stat(left.id, ars.id, 0, 0, 0); // 벤치만 (출전 0분)
  await stat(solanke.id, tot.id, 74, 0.4, 0.08);

  return {
    ars: ars.id,
    tot: tot.id,
    new: nw.id,
    odegaard: odegaard.id,
    rice: rice.id,
    solanke: solanke.id,
    leftPlayer: left.id,
    matchId: match.id,
  };
}

let seq = 0;
/** 회원을 바로 만든다 (가입 절차는 auth.test.ts 에서 따로 검사) */
export async function makeUser(
  db: PrismaClient,
  opts: {
    nickname?: string;
    status?: "active" | "suspended";
    suspendedUntil?: Date;
  } = {},
): Promise<Viewer> {
  seq += 1;
  const nickname = opts.nickname ?? `회원${seq}`;
  const u = await db.user.create({
    data: {
      email: `u${seq}-${Date.now()}@example.com`,
      passwordHash:
        "$argon2id$v=19$m=19456,t=2,p=1$dGVzdHNhbHQ$dGVzdGhhc2h0ZXN0aGFzaA",
      nickname,
      ageConfirmedAt: NOW,
      termsAgreedAt: NOW,
      privacyAgreedAt: NOW,
      termsVersion: "test",
      status: opts.status ?? "active",
      suspendedUntil: opts.suspendedUntil ?? null,
    },
  });
  return {
    id: u.id,
    nickname: u.nickname,
    status: u.status,
    suspendedUntil: u.suspendedUntil,
    canWrite: u.status === "active",
  };
}
