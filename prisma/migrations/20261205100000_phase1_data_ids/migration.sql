-- Phase 1 data: API-Football 연결 ID, 소속 이력 날짜 정밀도, 사진 라이선스 URL·파일명, 사진 라이선스 CHECK
-- 주의: Photo 를 재생성하는 이후 마이그레이션은 Photo_license_check 를 다시 넣어야 한다.
-- AlterTable
ALTER TABLE "Club" ADD COLUMN "apiFootballTeamId" INTEGER;

-- AlterTable
ALTER TABLE "Match" ADD COLUMN "apiFootballFixtureId" INTEGER;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CareerStint" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "clubId" INTEGER NOT NULL,
    "startDate" DATETIME,
    "startPrecision" INTEGER,
    "endDate" DATETIME,
    "endPrecision" INTEGER,
    "type" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'wikidata',
    CONSTRAINT "CareerStint_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CareerStint_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_CareerStint" ("clubId", "endDate", "id", "playerId", "startDate", "type") SELECT "clubId", "endDate", "id", "playerId", "startDate", "type" FROM "CareerStint";
DROP TABLE "CareerStint";
ALTER TABLE "new_CareerStint" RENAME TO "CareerStint";
CREATE INDEX "CareerStint_playerId_idx" ON "CareerStint"("playerId");
CREATE TABLE "new_Photo" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "playerId" INTEGER NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "licenseUrl" TEXT,
    "fileName" TEXT NOT NULL,
    "sourcePageUrl" TEXT NOT NULL,
    "checkedAt" DATETIME NOT NULL,
    CONSTRAINT "Photo_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- 사진 규칙 (CLAUDE.md 2·3장): 허용 라이선스 + 촬영자 + 원본 링크 필수
    CONSTRAINT "Photo_license_check" CHECK (
        ("license" = 'CC0 1.0' OR "license" LIKE 'CC BY %' OR "license" LIKE 'CC BY-SA %')
        AND "license" NOT LIKE '%NC%' AND "license" NOT LIKE '%ND%'
        AND length(trim("author")) > 0
        AND "sourcePageUrl" LIKE 'https://commons.wikimedia.org/%'
        AND "imageUrl" LIKE 'https://%'
    )
);
INSERT INTO "new_Photo" ("author", "checkedAt", "id", "imageUrl", "license", "playerId", "sourcePageUrl") SELECT "author", "checkedAt", "id", "imageUrl", "license", "playerId", "sourcePageUrl" FROM "Photo";
DROP TABLE "Photo";
ALTER TABLE "new_Photo" RENAME TO "Photo";
CREATE UNIQUE INDEX "Photo_playerId_key" ON "Photo"("playerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Club_apiFootballTeamId_key" ON "Club"("apiFootballTeamId");

-- CreateIndex
CREATE UNIQUE INDEX "Match_apiFootballFixtureId_key" ON "Match"("apiFootballFixtureId");

