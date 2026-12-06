-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Post" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "category" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'public',
    "hiddenReason" TEXT,
    "label" TEXT NOT NULL DEFAULT 'opinion',
    "isNotice" BOOLEAN NOT NULL DEFAULT false,
    "authorId" INTEGER,
    "byAdmin" BOOLEAN NOT NULL DEFAULT false,
    "officialLinks" TEXT,
    "acceptedCommentId" INTEGER,
    "similarityKey" TEXT NOT NULL,
    "matchId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Post_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Post_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- 표를 다시 만들면 CHECK 가 사라지므로 phase9_community 의 Post_check 를 그대로 다시 넣는다
    CONSTRAINT "Post_check" CHECK (coalesce((
        "kind" IN ('board', 'note')
        AND (("kind" = 'board' AND "category" IN ('discussion', 'question', 'column')) OR ("kind" = 'note' AND "category" IS NULL))
        AND length(trim("title")) >= 2 AND length("title") <= 80
        AND length(trim("body")) > 0
        AND (("kind" = 'board' AND length("body") <= 5000) OR ("kind" = 'note' AND length("body") <= 10000))
        AND "status" IN ('public', 'hidden', 'deleted')
        AND ("status" <> 'hidden' OR "hiddenReason" IS NOT NULL)
        AND ("status" <> 'public' OR "hiddenReason" IS NULL)
        AND ("hiddenReason" IS NULL OR "hiddenReason" IN ('transfer_rumor_unverified', 'reports_threshold', 'personal_info_report', 'admin'))
        AND "label" IN ('opinion', 'analysis')
    ), FALSE))
);
INSERT INTO "new_Post" ("acceptedCommentId", "authorId", "body", "byAdmin", "category", "createdAt", "hiddenReason", "id", "isNotice", "kind", "label", "officialLinks", "similarityKey", "status", "title", "updatedAt") SELECT "acceptedCommentId", "authorId", "body", "byAdmin", "category", "createdAt", "hiddenReason", "id", "isNotice", "kind", "label", "officialLinks", "similarityKey", "status", "title", "updatedAt" FROM "Post";
DROP TABLE "Post";
ALTER TABLE "new_Post" RENAME TO "Post";
CREATE UNIQUE INDEX "Post_matchId_key" ON "Post"("matchId");
CREATE INDEX "Post_kind_status_createdAt_idx" ON "Post"("kind", "status", "createdAt");
CREATE INDEX "Post_authorId_createdAt_idx" ON "Post"("authorId", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
