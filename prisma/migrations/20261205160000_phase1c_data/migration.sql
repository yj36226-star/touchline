-- Phase 1c data
-- 1) Player: fplStatus(스쿼드 판별), 계약 만료일(content/contracts, 출처 필수) 추가
-- 2) ClubProfile: 구단 페이지용 위키데이터 정보(경기장·창단·감독, 값마다 출처 QID)
-- 3) PlayerSeasonHistory: FPL history_past 시즌 합계 (집계 안 된 지표는 null)
-- 4) PlayerMatchStat: wasHome·clubId·opponentClubId 추가 (Prisma 가 FK 추가 때문에 테이블 재생성. 이 테이블엔 CHECK 없음)
-- 5) CareerEvent: 커리어 사건(content/events, 구단 공식 발표 출처 필수)
--
-- 기존 필드는 바꾸거나 지우지 않는다 (추가만). CHECK 규칙은 phase1b 와 같다:
-- SQLite·Postgres 공통 문법, 모든 CHECK 를 coalesce((...), FALSE) 로 감싼다.
-- 아래 문자열 리터럴 안의 탭·줄바꿈 문자는 일부러 넣은 것이다.
-- Player 계약 CHECK 는 테이블 재생성 대신 마지막 ADD COLUMN 의 열 CHECK 로 건다 (다른 에이전트가 쓰는 Player 를 재생성하지 않기 위해).
-- 주의: Prisma 는 CHECK 를 모른다. 이후 Player·CareerEvent 를 재생성하는 마이그레이션은 CHECK 를 다시 넣어야 한다 (lib/db/checks.test.ts 가 감시).

-- AlterTable
ALTER TABLE "Player" ADD COLUMN "contractAnnouncedAt" DATETIME;
ALTER TABLE "Player" ADD COLUMN "contractSourceUrl" TEXT;
ALTER TABLE "Player" ADD COLUMN "contractUntil" DATETIME;
ALTER TABLE "Player" ADD COLUMN "contractUntilPrecision" INTEGER;
ALTER TABLE "Player" ADD COLUMN "fplStatus" TEXT;
ALTER TABLE "Player" ADD COLUMN "contractSourceName" TEXT
    CONSTRAINT "Player_contract_check" CHECK (coalesce((
        "contractUntil" IS NULL
        OR (((coalesce("contractSourceUrl", '') LIKE 'https://_%' OR coalesce("contractSourceUrl", '') LIKE 'http://_%')
            AND coalesce("contractSourceUrl", '') NOT LIKE 'https:///%' AND coalesce("contractSourceUrl", '') NOT LIKE 'http:///%'
            AND coalesce("contractSourceUrl", '') NOT LIKE '% %' AND coalesce("contractSourceUrl", '') NOT LIKE '%	%' AND coalesce("contractSourceUrl", '') NOT LIKE '%
%' AND coalesce("contractSourceUrl", '') NOT LIKE '%%')
            AND length(trim(replace(replace(replace(coalesce("contractSourceName", ''), '	', ''), '
', ''), '', ''))) > 0
            AND "contractUntilPrecision" IN (9, 11))
    ), FALSE));

-- CreateTable
CREATE TABLE "ClubProfile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clubId" INTEGER NOT NULL,
    "wikidataQid" TEXT NOT NULL,
    "foundedDate" DATETIME,
    "foundedPrecision" INTEGER,
    "stadiumQid" TEXT,
    "stadiumNameKo" TEXT,
    "stadiumNameEn" TEXT,
    "stadiumCapacity" INTEGER,
    "headCoachQid" TEXT,
    "headCoachNameKo" TEXT,
    "headCoachNameEn" TEXT,
    "headCoachSince" DATETIME,
    "headCoachSincePrecision" INTEGER,
    "officialWebsite" TEXT,
    "checkedAt" DATETIME NOT NULL,
    CONSTRAINT "ClubProfile_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlayerSeasonHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "season" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'fpl',
    "fplCode" INTEGER NOT NULL,
    "minutes" INTEGER NOT NULL,
    "starts" INTEGER,
    "goals" INTEGER NOT NULL,
    "assists" INTEGER NOT NULL,
    "xg" REAL,
    "xa" REAL,
    "xgi" REAL,
    "cleanSheets" INTEGER NOT NULL,
    "goalsConceded" INTEGER NOT NULL,
    "ownGoals" INTEGER NOT NULL,
    "penaltiesSaved" INTEGER NOT NULL,
    "penaltiesMissed" INTEGER NOT NULL,
    "yellowCards" INTEGER NOT NULL,
    "redCards" INTEGER NOT NULL,
    "saves" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL,
    "totalPoints" INTEGER NOT NULL,
    "tackles" INTEGER,
    "recoveries" INTEGER,
    "clearancesBlocksInterceptions" INTEGER,
    "defensiveContribution" INTEGER,
    CONSTRAINT "PlayerSeasonHistory_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CareerEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER,
    "clubId" INTEGER,
    "kind" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "endDate" DATETIME,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    CONSTRAINT "CareerEvent_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CareerEvent_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- 출처 필수 (구단 공식 발표): http(s) URL + 출처 이름
    CONSTRAINT "CareerEvent_source_check" CHECK (coalesce((
        ((coalesce("sourceUrl", '') LIKE 'https://_%' OR coalesce("sourceUrl", '') LIKE 'http://_%')
            AND coalesce("sourceUrl", '') NOT LIKE 'https:///%' AND coalesce("sourceUrl", '') NOT LIKE 'http:///%'
            AND coalesce("sourceUrl", '') NOT LIKE '% %' AND coalesce("sourceUrl", '') NOT LIKE '%	%' AND coalesce("sourceUrl", '') NOT LIKE '%
%' AND coalesce("sourceUrl", '') NOT LIKE '%%')
        AND length(trim(replace(replace(replace(coalesce("sourceName", ''), '	', ''), '
', ''), '', ''))) > 0
    ), FALSE)),
    -- 선수 사건이든 구단 사건이든 대상이 하나는 있어야 한다. 감독 교체는 구단 사건
    CONSTRAINT "CareerEvent_target_check" CHECK (coalesce((
        ("playerId" IS NOT NULL OR "clubId" IS NOT NULL)
        AND ("kind" <> 'manager_change' OR "clubId" IS NOT NULL)
    ), FALSE)),
    CONSTRAINT "CareerEvent_kind_check" CHECK (coalesce(("kind" IN ('manager_change', 'injury', 'suspension', 'other')), FALSE)),
    CONSTRAINT "CareerEvent_text_check" CHECK (coalesce((
        length(trim(replace(replace(replace(coalesce("title", ''), '	', ''), '
', ''), '', ''))) > 0 AND length("title") <= 120
        AND ("summary" IS NULL OR length("summary") <= 500)
        AND ("endDate" IS NULL OR "endDate" >= "date")
    ), FALSE))
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PlayerMatchStat" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "matchId" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "shots" INTEGER,
    "xg" REAL,
    "xa" REAL,
    "yellowCards" INTEGER NOT NULL DEFAULT 0,
    "redCards" INTEGER NOT NULL DEFAULT 0,
    "extra" TEXT,
    "wasHome" BOOLEAN,
    "clubId" INTEGER,
    "opponentClubId" INTEGER,
    CONSTRAINT "PlayerMatchStat_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlayerMatchStat_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlayerMatchStat_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PlayerMatchStat_opponentClubId_fkey" FOREIGN KEY ("opponentClubId") REFERENCES "Club" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PlayerMatchStat" ("assists", "extra", "goals", "id", "matchId", "minutes", "playerId", "redCards", "shots", "source", "xa", "xg", "yellowCards") SELECT "assists", "extra", "goals", "id", "matchId", "minutes", "playerId", "redCards", "shots", "source", "xa", "xg", "yellowCards" FROM "PlayerMatchStat";
DROP TABLE "PlayerMatchStat";
ALTER TABLE "new_PlayerMatchStat" RENAME TO "PlayerMatchStat";
CREATE INDEX "PlayerMatchStat_matchId_idx" ON "PlayerMatchStat"("matchId");
CREATE UNIQUE INDEX "PlayerMatchStat_playerId_matchId_source_key" ON "PlayerMatchStat"("playerId", "matchId", "source");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "ClubProfile_clubId_key" ON "ClubProfile"("clubId");

-- CreateIndex
CREATE INDEX "PlayerSeasonHistory_season_idx" ON "PlayerSeasonHistory"("season");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerSeasonHistory_playerId_season_source_key" ON "PlayerSeasonHistory"("playerId", "season", "source");

-- CreateIndex
CREATE INDEX "CareerEvent_playerId_date_idx" ON "CareerEvent"("playerId", "date");

-- CreateIndex
CREATE INDEX "CareerEvent_clubId_date_idx" ON "CareerEvent"("clubId", "date");

