-- Phase 1b data
-- 1) Player.nationalTeam / nationalTeamQid 추가 (대표팀 기준 국적, 2026-12-05 사용자 결정)
-- 2) 출처·사진 CHECK 강화 (QA 3번): 호스트 없는 URL·공백 섞인 URL 거부, 탭·개행뿐인 이름 거부,
--    estimate 음수 범위 거부, enum 컬럼(Transfer.type, Issue.status) 값 제한, Photo 라이선스 형식·fileName 필수
-- 3) Photo 라이선스에 퍼블릭 도메인 추가 (2026-12-05 사용자 결정)
--
-- CHECK 식은 SQLite·Postgres 공통 문법만 쓴다: LIKE, IN, coalesce, trim(1인자), replace, length, TRUE/FALSE.
-- (PRAGMA 와 테이블 재생성은 SQLite 전용이라 Postgres 전환 때 마이그레이션은 새로 만들고 CHECK 식만 옮긴다.)
-- 모든 CHECK 를 coalesce((...), FALSE) 로 감싼다: 결과가 NULL 이면 CHECK 를 통과시키는 문제(이전 Valuation 버그) 방지.
-- 아래 문자열 리터럴 안의 탭·줄바꿈 문자는 일부러 넣은 것이다 (두 DB 모두 char()/chr() 함수가 달라서).
-- 주의: Prisma 스키마는 CHECK 를 모른다. 이 테이블들을 재생성하는 이후 마이그레이션은 CHECK 를 다시 넣어야 한다 (lib/db/checks.test.ts 가 감시).

-- AlterTable
ALTER TABLE "Player" ADD COLUMN "nationalTeam" TEXT;
ALTER TABLE "Player" ADD COLUMN "nationalTeamQid" TEXT;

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
    CONSTRAINT "Transfer_source_check" CHECK (coalesce((
        ((coalesce("sourceUrl", '') LIKE 'https://_%' OR coalesce("sourceUrl", '') LIKE 'http://_%')
            AND coalesce("sourceUrl", '') NOT LIKE 'https:///%' AND coalesce("sourceUrl", '') NOT LIKE 'http:///%'
            AND coalesce("sourceUrl", '') NOT LIKE '% %' AND coalesce("sourceUrl", '') NOT LIKE '%	%' AND coalesce("sourceUrl", '') NOT LIKE '%
%' AND coalesce("sourceUrl", '') NOT LIKE '%%')
        AND length(trim(replace(replace(replace(coalesce("sourceName", ''), '	', ''), '
', ''), '', ''))) > 0
    ), FALSE)),
    CONSTRAINT "Transfer_fee_check" CHECK (coalesce((
        ("fee" IS NULL OR ("fee" >= 0 AND "currency" IS NOT NULL))
        AND ("currency" IS NULL OR length("currency") = 3)
    ), FALSE)),
    CONSTRAINT "Transfer_type_check" CHECK (coalesce(("type" IN ('PERMANENT', 'LOAN', 'FREE')), FALSE))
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
    -- press(언론 보도): 출처 URL·출처 이름·금액(> 0) 필수
    -- estimate(자체 추정): 계산 버전 + 범위(0 ≤ 하한 ≤ 상한) 필수, 중앙값은 있으면 > 0
    CONSTRAINT "Valuation_type_check" CHECK (coalesce((
        ("type" = 'press'
            AND ((coalesce("sourceUrl", '') LIKE 'https://_%' OR coalesce("sourceUrl", '') LIKE 'http://_%')
            AND coalesce("sourceUrl", '') NOT LIKE 'https:///%' AND coalesce("sourceUrl", '') NOT LIKE 'http:///%'
            AND coalesce("sourceUrl", '') NOT LIKE '% %' AND coalesce("sourceUrl", '') NOT LIKE '%	%' AND coalesce("sourceUrl", '') NOT LIKE '%
%' AND coalesce("sourceUrl", '') NOT LIKE '%%')
            AND length(trim(replace(replace(replace(coalesce("sourceName", ''), '	', ''), '
', ''), '', ''))) > 0
            AND "amount" IS NOT NULL AND "amount" > 0)
        OR
        ("type" = 'estimate'
            AND length(trim(replace(replace(replace(coalesce("calcVersion", ''), '	', ''), '
', ''), '', ''))) > 0
            AND "amountLow" IS NOT NULL AND "amountHigh" IS NOT NULL
            AND "amountLow" >= 0 AND "amountLow" <= "amountHigh"
            AND ("amount" IS NULL OR "amount" > 0))
    ), FALSE)),
    CONSTRAINT "Valuation_currency_check" CHECK (coalesce((length("currency") = 3), FALSE))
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
    CONSTRAINT "Issue_source_check" CHECK (coalesce((
        ((coalesce("sourceUrl", '') LIKE 'https://_%' OR coalesce("sourceUrl", '') LIKE 'http://_%')
            AND coalesce("sourceUrl", '') NOT LIKE 'https:///%' AND coalesce("sourceUrl", '') NOT LIKE 'http:///%'
            AND coalesce("sourceUrl", '') NOT LIKE '% %' AND coalesce("sourceUrl", '') NOT LIKE '%	%' AND coalesce("sourceUrl", '') NOT LIKE '%
%' AND coalesce("sourceUrl", '') NOT LIKE '%%')
        AND length(trim(replace(replace(replace(coalesce("sourceName", ''), '	', ''), '
', ''), '', ''))) > 0
    ), FALSE)),
    -- 자체 작성 요약은 500자 이하 (기사 본문 복사 방지, zod 와 같은 기준)
    CONSTRAINT "Issue_content_check" CHECK (coalesce((
        length(trim(replace(replace(replace(coalesce("title", ''), '	', ''), '
', ''), '', ''))) > 0 AND length("title") <= 120
        AND length(trim(replace(replace(replace(coalesce("summary", ''), '	', ''), '
', ''), '', ''))) > 0 AND length("summary") <= 500
        AND ("outcome" IS NULL OR length("outcome") <= 300)
    ), FALSE)),
    CONSTRAINT "Issue_status_check" CHECK (coalesce(("status" IN ('ongoing', 'closed')), FALSE))
);
INSERT INTO "new_Issue" SELECT * FROM "Issue";
DROP TABLE "Issue";
ALTER TABLE "new_Issue" RENAME TO "Issue";
CREATE INDEX "Issue_playerId_idx" ON "Issue"("playerId");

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
    -- 사진 규칙 (CLAUDE.md 2·3장): 허용 라이선스(CC0·CC BY·CC BY-SA·퍼블릭 도메인) + 촬영자(또는 출처 기관) + 원본 링크 + 파일명 필수
    CONSTRAINT "Photo_license_check" CHECK (coalesce((
        ("license" IN ('CC0 1.0', 'Public domain')
            OR "license" LIKE 'CC BY _._' OR "license" LIKE 'CC BY _._ __' OR "license" LIKE 'CC BY _._ ___'
            OR "license" LIKE 'CC BY-SA _._' OR "license" LIKE 'CC BY-SA _._ __' OR "license" LIKE 'CC BY-SA _._ ___')
        AND length(trim(replace(replace(replace(coalesce("author", ''), '	', ''), '
', ''), '', ''))) > 0
        AND length(trim(replace(replace(replace(coalesce("fileName", ''), '	', ''), '
', ''), '', ''))) > 0
        AND "sourcePageUrl" LIKE 'https://commons.wikimedia.org/wiki/File:_%'
        AND "imageUrl" LIKE 'https://_%' AND "imageUrl" NOT LIKE '% %'
        AND ("licenseUrl" IS NULL OR ((coalesce("licenseUrl", '') LIKE 'https://_%' OR coalesce("licenseUrl", '') LIKE 'http://_%')
            AND coalesce("licenseUrl", '') NOT LIKE 'https:///%' AND coalesce("licenseUrl", '') NOT LIKE 'http:///%'
            AND coalesce("licenseUrl", '') NOT LIKE '% %' AND coalesce("licenseUrl", '') NOT LIKE '%	%' AND coalesce("licenseUrl", '') NOT LIKE '%
%' AND coalesce("licenseUrl", '') NOT LIKE '%%'))
    ), FALSE))
);
INSERT INTO "new_Photo" SELECT * FROM "Photo";
DROP TABLE "Photo";
ALTER TABLE "new_Photo" RENAME TO "Photo";
CREATE UNIQUE INDEX "Photo_playerId_key" ON "Photo"("playerId");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
