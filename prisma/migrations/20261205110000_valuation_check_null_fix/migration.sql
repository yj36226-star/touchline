-- Valuation CHECK 수정: SQLite 의 CHECK 는 결과가 NULL 이면 통과시킨다.
-- 이전 제약은 sourceUrl 이 NULL 일 때 ("sourceUrl" LIKE ...) 가 NULL 이 되어 press 행이 출처 없이 저장될 수 있었다.
-- coalesce 로 NULL 을 빈 문자열로 바꿔 항상 참/거짓이 되게 한다. (lib/db/checks.test.ts 가 검증)
-- 주의: Prisma 스키마는 CHECK 를 모른다. Valuation 을 재생성하는 이후 마이그레이션은 이 CHECK 를 다시 넣어야 한다.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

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
            AND (coalesce("sourceUrl", '') LIKE 'https://%' OR coalesce("sourceUrl", '') LIKE 'http://%')
            AND length(trim(coalesce("sourceName", ''))) > 0
            AND "amount" IS NOT NULL)
        OR
        ("type" = 'estimate'
            AND length(trim(coalesce("calcVersion", ''))) > 0
            AND "amountLow" IS NOT NULL
            AND "amountHigh" IS NOT NULL
            AND coalesce("amountLow" <= "amountHigh", 0))
    )
);
INSERT INTO "new_Valuation" SELECT * FROM "Valuation";
DROP TABLE "Valuation";
ALTER TABLE "new_Valuation" RENAME TO "Valuation";
CREATE INDEX "Valuation_playerId_type_idx" ON "Valuation"("playerId", "type");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
