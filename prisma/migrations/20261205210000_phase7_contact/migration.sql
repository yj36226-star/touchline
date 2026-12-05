-- Phase 7 frontend: 사이트 안 문의 양식 (2026-12-05 사용자 결정: 메일 주소 공개 대신 양식으로 받는다)
-- 저장은 서버 액션(app/contact/actions.ts)만. zod(lib/contact/rules.ts) 검증 + 아래 CHECK 두 겹으로 길이·값을 막는다.
-- IP 는 원문을 저장하지 않고 HMAC-SHA256 해시(64자 16진수)만 둔다.
-- CHECK 규칙은 phase1b 와 같다: SQLite·Postgres 공통 문법, coalesce((...), FALSE) 로 감싼다.

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "pageUrl" TEXT,
    "replyEmail" TEXT,
    "ipHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'received',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" DATETIME,
    CONSTRAINT "ContactMessage_check" CHECK (coalesce((
        "kind" IN ('error', 'correction', 'takedown', 'partnership', 'other')
        AND "status" IN ('received', 'done')
        AND length(trim("body")) > 0 AND length("body") <= 2000
        AND ("subject" IS NULL OR length("subject") <= 100)
        AND ("pageUrl" IS NULL OR length("pageUrl") <= 300)
        AND ("replyEmail" IS NULL OR (length("replyEmail") <= 254 AND "replyEmail" LIKE '%_@_%'))
        AND length("ipHash") = 64
        AND ("status" = 'received' OR "replyEmail" IS NULL)
    ), FALSE))
);

-- CreateIndex
CREATE INDEX "ContactMessage_ipHash_createdAt_idx" ON "ContactMessage"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "ContactMessage_createdAt_idx" ON "ContactMessage"("createdAt");
