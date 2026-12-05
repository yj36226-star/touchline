-- Phase 9 data: 게시판(A 태그 토론판 · B 경기 후 평점 · C 분석 노트) + 운영자 (2026-12-05 사용자 결정).
-- 인터페이스: docs/community-interface.md. zod(lib/community/rules.ts) + 아래 CHECK 두 겹으로 길이·값을 막는다.
-- CHECK 규칙은 phase1b·phase7 과 같다: SQLite·Postgres 공통 문법, coalesce((...), FALSE) 로 감싼다.
-- 불리언 칸은 두 DB 에서 표현이 달라 CHECK 에 넣지 않는다.

-- ContactMessage: 상태를 2개(received·done) → 4개(+ reviewing 확인 중, replied 답장함)로 넓히고 운영자 메모 칸을 더한다.
-- SQLite 는 CHECK 를 고칠 수 없어 표를 다시 만든다 (데이터는 그대로 옮긴다).
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ContactMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "pageUrl" TEXT,
    "replyEmail" TEXT,
    "ipHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'received',
    "adminNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" DATETIME,
    CONSTRAINT "ContactMessage_check" CHECK (coalesce((
        "kind" IN ('error', 'correction', 'takedown', 'partnership', 'other')
        AND "status" IN ('received', 'reviewing', 'replied', 'done')
        AND length(trim("body")) > 0 AND length("body") <= 2000
        AND ("subject" IS NULL OR length("subject") <= 100)
        AND ("pageUrl" IS NULL OR length("pageUrl") <= 300)
        AND ("replyEmail" IS NULL OR (length("replyEmail") <= 254 AND "replyEmail" LIKE '%_@_%'))
        AND length("ipHash") = 64
        AND ("status" <> 'done' OR "replyEmail" IS NULL)
        AND ("adminNote" IS NULL OR length("adminNote") <= 1000)
    ), FALSE))
);
INSERT INTO "new_ContactMessage" ("id", "kind", "subject", "body", "pageUrl", "replyEmail", "ipHash", "status", "createdAt", "handledAt")
SELECT "id", "kind", "subject", "body", "pageUrl", "replyEmail", "ipHash", "status", "createdAt", "handledAt" FROM "ContactMessage";
DROP TABLE "ContactMessage";
ALTER TABLE "new_ContactMessage" RENAME TO "ContactMessage";
CREATE INDEX "ContactMessage_ipHash_createdAt_idx" ON "ContactMessage"("ipHash", "createdAt");
CREATE INDEX "ContactMessage_createdAt_idx" ON "ContactMessage"("createdAt");
PRAGMA foreign_keys=ON;

-- CreateTable
CREATE TABLE "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "ageConfirmedAt" DATETIME NOT NULL,
    "termsAgreedAt" DATETIME NOT NULL,
    "privacyAgreedAt" DATETIME NOT NULL,
    "termsVersion" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "suspendedUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_check" CHECK (coalesce((
        length("email") <= 254 AND "email" LIKE '%_@_%' AND "email" = lower("email")
        AND length("nickname") >= 2 AND length("nickname") <= 12
        AND "status" IN ('active', 'suspended', 'withdrawn')
        AND length("termsVersion") > 0
        AND length("passwordHash") > 20
    ), FALSE))
);

-- CreateTable
CREATE TABLE "UserAccount" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UserAccount_check" CHECK (coalesce((
        "provider" IN ('kakao', 'naver', 'google') AND length("providerAccountId") > 0
    ), FALSE))
);

-- CreateTable
CREATE TABLE "UserSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tokenHash" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Post" (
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
    "officialLinks" TEXT,
    "acceptedCommentId" INTEGER,
    "similarityKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Post_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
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

-- CreateTable
CREATE TABLE "PostTag" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "postId" INTEGER NOT NULL,
    "playerId" INTEGER,
    "clubId" INTEGER,
    CONSTRAINT "PostTag_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PostTag_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PostTag_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PostTag_check" CHECK (coalesce((
        ("playerId" IS NULL) <> ("clubId" IS NULL)
    ), FALSE))
);

-- CreateTable
CREATE TABLE "Comment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "postId" INTEGER NOT NULL,
    "parentId" INTEGER,
    "authorId" INTEGER,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'public',
    "hiddenReason" TEXT,
    "similarityKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Comment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Comment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Comment_check" CHECK (coalesce((
        length(trim("body")) > 0 AND length("body") <= 1000
        AND "status" IN ('public', 'hidden', 'deleted')
        AND ("status" <> 'hidden' OR "hiddenReason" IS NOT NULL)
        AND ("status" <> 'public' OR "hiddenReason" IS NULL)
        AND ("hiddenReason" IS NULL OR "hiddenReason" IN ('transfer_rumor_unverified', 'reports_threshold', 'personal_info_report', 'admin'))
    ), FALSE))
);

-- CreateTable
CREATE TABLE "EvidenceCard" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "postId" INTEGER,
    "commentId" INTEGER,
    "position" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "metricKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "value" REAL,
    "display" TEXT NOT NULL,
    "percentile" INTEGER,
    "poolMean" REAL,
    "poolMeanDisplay" TEXT NOT NULL,
    "poolSize" INTEGER NOT NULL,
    "poolDescription" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "lowSample" BOOLEAN NOT NULL,
    "ratingWithheld" BOOLEAN NOT NULL,
    "season" TEXT NOT NULL,
    "asOf" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EvidenceCard_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EvidenceCard_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EvidenceCard_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EvidenceCard_check" CHECK (coalesce((
        ("postId" IS NULL) <> ("commentId" IS NULL)
        AND length("metricKey") > 0 AND length("display") > 0 AND length("season") > 0
        AND ("percentile" IS NULL OR ("percentile" >= 0 AND "percentile" <= 100))
        AND "poolSize" >= 0 AND "minutes" >= 0 AND "position" >= 0
    ), FALSE))
);

-- CreateTable
CREATE TABLE "EvidenceJudgment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "postId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "verdict" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EvidenceJudgment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EvidenceJudgment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EvidenceJudgment_check" CHECK (coalesce((
        "verdict" IN ('sufficient', 'insufficient')
    ), FALSE))
);

-- CreateTable
CREATE TABLE "Like" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "targetType" TEXT NOT NULL,
    "targetId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Like_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Like_check" CHECK (coalesce((
        "targetType" IN ('post', 'comment', 'rating')
    ), FALSE))
);

-- CreateTable
CREATE TABLE "MatchRating" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "matchId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "comment" TEXT,
    "commentStatus" TEXT NOT NULL DEFAULT 'public',
    "commentHiddenReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MatchRating_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRating_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRating_check" CHECK (coalesce((
        "score" >= 1 AND "score" <= 10
        AND ("comment" IS NULL OR (length(trim("comment")) > 0 AND length("comment") <= 60))
        AND "commentStatus" IN ('public', 'hidden', 'deleted')
        AND ("commentStatus" <> 'hidden' OR "commentHiddenReason" IS NOT NULL)
    ), FALSE))
);

-- CreateTable
CREATE TABLE "Report" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "targetType" TEXT NOT NULL,
    "targetId" INTEGER NOT NULL,
    "reporterId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "detail" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME,
    CONSTRAINT "Report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Report_check" CHECK (coalesce((
        "targetType" IN ('post', 'comment', 'rating')
        AND "reason" IN ('rumor', 'abuse', 'privacy', 'spam', 'personal_info', 'other')
        AND ("detail" IS NULL OR length("detail") <= 200)
        AND "status" IN ('open', 'resolved')
    ), FALSE))
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actorType" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" INTEGER,
    "reason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_check" CHECK (coalesce((
        "actorType" IN ('admin', 'system', 'member') AND length("action") > 0 AND length("actorName") > 0
        AND ("reason" IS NULL OR length("reason") <= 500)
    ), FALSE))
);

-- CreateTable
CREATE TABLE "AuthAttempt" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "scope" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "ipHash" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthAttempt_check" CHECK (coalesce((
        "scope" IN ('admin', 'member') AND length("keyHash") = 64
    ), FALSE))
);

-- CreateTable
CREATE TABLE "AdminSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tokenHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "endedAt" DATETIME
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_nickname_key" ON "User"("nickname");

-- CreateIndex
CREATE INDEX "UserAccount_userId_idx" ON "UserAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserAccount_provider_providerAccountId_key" ON "UserAccount"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSession_tokenHash_key" ON "UserSession"("tokenHash");

-- CreateIndex
CREATE INDEX "UserSession_userId_idx" ON "UserSession"("userId");

-- CreateIndex
CREATE INDEX "UserSession_expiresAt_idx" ON "UserSession"("expiresAt");

-- CreateIndex
CREATE INDEX "Post_kind_status_createdAt_idx" ON "Post"("kind", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Post_authorId_createdAt_idx" ON "Post"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "PostTag_playerId_idx" ON "PostTag"("playerId");

-- CreateIndex
CREATE INDEX "PostTag_clubId_idx" ON "PostTag"("clubId");

-- CreateIndex
CREATE UNIQUE INDEX "PostTag_postId_playerId_key" ON "PostTag"("postId", "playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PostTag_postId_clubId_key" ON "PostTag"("postId", "clubId");

-- CreateIndex
CREATE INDEX "Comment_postId_createdAt_idx" ON "Comment"("postId", "createdAt");

-- CreateIndex
CREATE INDEX "Comment_authorId_createdAt_idx" ON "Comment"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "EvidenceCard_postId_idx" ON "EvidenceCard"("postId");

-- CreateIndex
CREATE INDEX "EvidenceCard_commentId_idx" ON "EvidenceCard"("commentId");

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceJudgment_postId_userId_key" ON "EvidenceJudgment"("postId", "userId");

-- CreateIndex
CREATE INDEX "Like_targetType_targetId_idx" ON "Like"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "Like_targetType_targetId_userId_key" ON "Like"("targetType", "targetId", "userId");

-- CreateIndex
CREATE INDEX "MatchRating_matchId_playerId_idx" ON "MatchRating"("matchId", "playerId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchRating_matchId_playerId_userId_key" ON "MatchRating"("matchId", "playerId", "userId");

-- CreateIndex
CREATE INDEX "Report_status_createdAt_idx" ON "Report"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Report_targetType_targetId_idx" ON "Report"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_targetType_targetId_reporterId_key" ON "Report"("targetType", "targetId", "reporterId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AuthAttempt_scope_keyHash_createdAt_idx" ON "AuthAttempt"("scope", "keyHash", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");

