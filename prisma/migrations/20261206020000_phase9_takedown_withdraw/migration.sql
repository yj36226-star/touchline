-- Phase 9 data 보충: 엠블럼·사진 "먼저 내리기" 표시, 닉네임 바꾼 시각, 탈퇴(회원 행 삭제) 때 평점·신고를 남기도록 SetNull.
-- 메인 기본값(2026-12-06): 닉네임 30일에 1번, 탈퇴는 비밀번호 확인 뒤 메일·비밀번호 해시·세션 즉시 삭제, 쓴 것은 "탈퇴 회원"으로 남김.
-- CHECK 규칙은 phase9_community 와 같다 (SQLite·Postgres 공통 문법, coalesce((...), FALSE)).

-- AlterTable
ALTER TABLE "Club" ADD COLUMN "crestTakenDownAt" DATETIME;
ALTER TABLE "Club" ADD COLUMN "crestTakedownReason" TEXT;
ALTER TABLE "Club" ADD COLUMN "crestTakedownBy" TEXT;

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN "takenDownAt" DATETIME;
ALTER TABLE "Photo" ADD COLUMN "takedownReason" TEXT;
ALTER TABLE "Photo" ADD COLUMN "takedownBy" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "nicknameChangedAt" DATETIME;

-- AlterTable: 운영자 글 표시. 지금까지 authorId 가 빈 글은 모두 운영자 공지였다 (탈퇴 기능이 없었음)
ALTER TABLE "Post" ADD COLUMN "byAdmin" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Post" SET "byAdmin" = true WHERE "authorId" IS NULL;

-- RedefineTables (userId·reporterId 를 비울 수 있게, 회원 삭제 시 SetNull)
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_MatchRating" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "matchId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "userId" INTEGER,
    "score" INTEGER NOT NULL,
    "comment" TEXT,
    "commentStatus" TEXT NOT NULL DEFAULT 'public',
    "commentHiddenReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MatchRating_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRating_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MatchRating_check" CHECK (coalesce((
        "score" >= 1 AND "score" <= 10
        AND ("comment" IS NULL OR (length(trim("comment")) > 0 AND length("comment") <= 60))
        AND "commentStatus" IN ('public', 'hidden', 'deleted')
        AND ("commentStatus" <> 'hidden' OR "commentHiddenReason" IS NOT NULL)
    ), FALSE))
);
INSERT INTO "new_MatchRating" ("id", "matchId", "playerId", "userId", "score", "comment", "commentStatus", "commentHiddenReason", "createdAt", "updatedAt")
SELECT "id", "matchId", "playerId", "userId", "score", "comment", "commentStatus", "commentHiddenReason", "createdAt", "updatedAt" FROM "MatchRating";
DROP TABLE "MatchRating";
ALTER TABLE "new_MatchRating" RENAME TO "MatchRating";
CREATE INDEX "MatchRating_matchId_playerId_idx" ON "MatchRating"("matchId", "playerId");
CREATE UNIQUE INDEX "MatchRating_matchId_playerId_userId_key" ON "MatchRating"("matchId", "playerId", "userId");

CREATE TABLE "new_Report" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "targetType" TEXT NOT NULL,
    "targetId" INTEGER NOT NULL,
    "reporterId" INTEGER,
    "reason" TEXT NOT NULL,
    "detail" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME,
    CONSTRAINT "Report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Report_check" CHECK (coalesce((
        "targetType" IN ('post', 'comment', 'rating')
        AND "reason" IN ('rumor', 'abuse', 'privacy', 'spam', 'personal_info', 'other')
        AND ("detail" IS NULL OR length("detail") <= 200)
        AND "status" IN ('open', 'resolved')
    ), FALSE))
);
INSERT INTO "new_Report" ("id", "targetType", "targetId", "reporterId", "reason", "detail", "status", "createdAt", "resolvedAt")
SELECT "id", "targetType", "targetId", "reporterId", "reason", "detail", "status", "createdAt", "resolvedAt" FROM "Report";
DROP TABLE "Report";
ALTER TABLE "new_Report" RENAME TO "Report";
CREATE INDEX "Report_status_createdAt_idx" ON "Report"("status", "createdAt");
CREATE INDEX "Report_targetType_targetId_idx" ON "Report"("targetType", "targetId");
CREATE UNIQUE INDEX "Report_targetType_targetId_reporterId_key" ON "Report"("targetType", "targetId", "reporterId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
