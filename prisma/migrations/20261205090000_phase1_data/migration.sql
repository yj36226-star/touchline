-- Phase 1 data: Player 세부 포지션·FPL code, 리그 전체 시즌 합계 테이블, 출처 강제 CHECK 제약
-- 주의: Prisma 스키마는 CHECK 제약을 표현하지 못한다. 이후 마이그레이션이 Transfer·Valuation·Issue 테이블을
-- 다시 만들면(redefine) CHECK 가 사라질 수 있으니, 그런 마이그레이션은 아래 CHECK 를 다시 넣어야 한다.
-- lib/db/checks.test.ts 가 CHECK 존재를 검사한다.

-- AlterTable
ALTER TABLE "Player" ADD COLUMN "fplCode" INTEGER;
ALTER TABLE "Player" ADD COLUMN "positionDetail" TEXT;

-- CreateTable
CREATE TABLE "FplSeasonStat" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "season" TEXT NOT NULL,
    "fplId" INTEGER NOT NULL,
    "fplCode" INTEGER NOT NULL,
    "webName" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "secondName" TEXT NOT NULL,
    "fplTeamId" INTEGER NOT NULL,
    "position" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "starts" INTEGER NOT NULL,
    "goals" INTEGER NOT NULL,
    "assists" INTEGER NOT NULL,
    "xg" REAL NOT NULL,
    "xa" REAL NOT NULL,
    "xgi" REAL NOT NULL,
    "yellowCards" INTEGER NOT NULL,
    "redCards" INTEGER NOT NULL,
    "cleanSheets" INTEGER NOT NULL,
    "goalsConceded" INTEGER NOT NULL,
    "saves" INTEGER NOT NULL,
    "tackles" INTEGER,
    "recoveries" INTEGER,
    "clearancesBlocksInterceptions" INTEGER,
    "defensiveContribution" INTEGER,
    "birthDate" DATETIME,
    "snapshotAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "FplSeasonStat_season_position_minutes_idx" ON "FplSeasonStat"("season", "position", "minutes");

-- CreateIndex
CREATE UNIQUE INDEX "FplSeasonStat_season_fplId_key" ON "FplSeasonStat"("season", "fplId");

-- CreateIndex
CREATE UNIQUE INDEX "Player_fplCode_key" ON "Player"("fplCode");


-- 출처 강제: Transfer·Valuation·Issue 를 CHECK 제약과 함께 다시 만든다 (SQLite 는 ALTER 로 CHECK 추가 불가)
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_Transfer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "fromClubId" INTEGER,
    "toClubId" INTEGER,
    "date" DATETIME NOT NULL,
    "fee" REAL,
    "currency" TEXT,
    "type" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    CONSTRAINT "Transfer_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Transfer_fromClubId_fkey" FOREIGN KEY ("fromClubId") REFERENCES "Club" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Transfer_toClubId_fkey" FOREIGN KEY ("toClubId") REFERENCES "Club" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Transfer_source_check" CHECK (
        ("sourceUrl" LIKE 'https://%' OR "sourceUrl" LIKE 'http://%')
        AND length(trim("sourceName")) > 0
    ),
    CONSTRAINT "Transfer_fee_check" CHECK ("fee" IS NULL OR ("fee" >= 0 AND "currency" IS NOT NULL))
);
INSERT INTO "new_Transfer" SELECT * FROM "Transfer";
DROP TABLE "Transfer";
ALTER TABLE "new_Transfer" RENAME TO "Transfer";
CREATE INDEX "Transfer_playerId_idx" ON "Transfer"("playerId");

CREATE TABLE "new_Valuation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "amount" REAL,
    "amountLow" REAL,
    "amountHigh" REAL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "asOf" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "sourceName" TEXT,
    "calcVersion" TEXT,
    CONSTRAINT "Valuation_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- press(언론 보도): 출처 URL·출처 이름·금액 필수
    -- estimate(자체 추정): 계산 버전 + 범위(하한 ≤ 상한) 필수
    CONSTRAINT "Valuation_type_check" CHECK (
        ("type" = 'press'
            AND ("sourceUrl" LIKE 'https://%' OR "sourceUrl" LIKE 'http://%')
            AND length(trim(coalesce("sourceName", ''))) > 0
            AND "amount" IS NOT NULL)
        OR
        ("type" = 'estimate'
            AND length(trim(coalesce("calcVersion", ''))) > 0
            AND "amountLow" IS NOT NULL
            AND "amountHigh" IS NOT NULL
            AND "amountLow" <= "amountHigh")
    )
);
INSERT INTO "new_Valuation" SELECT * FROM "Valuation";
DROP TABLE "Valuation";
ALTER TABLE "new_Valuation" RENAME TO "Valuation";
CREATE INDEX "Valuation_playerId_type_idx" ON "Valuation"("playerId", "type");

CREATE TABLE "new_Issue" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "outcome" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    CONSTRAINT "Issue_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Issue_source_check" CHECK (
        ("sourceUrl" LIKE 'https://%' OR "sourceUrl" LIKE 'http://%')
        AND length(trim("sourceName")) > 0
    )
);
INSERT INTO "new_Issue" SELECT * FROM "Issue";
DROP TABLE "Issue";
ALTER TABLE "new_Issue" RENAME TO "Issue";
CREATE INDEX "Issue_playerId_idx" ON "Issue"("playerId");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
