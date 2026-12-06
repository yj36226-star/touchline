-- CreateTable
CREATE TABLE "PredictionVote" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "matchId" INTEGER NOT NULL,
    "pick" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PredictionVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PredictionVote_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- CHECK 규칙은 phase9_community 와 같다 (SQLite·Postgres 공통 문법, coalesce((...), FALSE))
    CONSTRAINT "PredictionVote_check" CHECK (coalesce((
        "pick" IN ('H', 'D', 'A')
    ), FALSE))
);

-- CreateIndex
CREATE INDEX "PredictionVote_matchId_idx" ON "PredictionVote"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "PredictionVote_userId_matchId_key" ON "PredictionVote"("userId", "matchId");
