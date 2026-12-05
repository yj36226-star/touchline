-- Phase 4d data: 구단 엠블럼 (2026-12-05 사용자 결정: 구단 엠블럼 허용, 리그 로고 금지)
-- 원본 기록은 content/crests/crests.json, 이미지는 public/crests/. 이 표는 화면용 사본이다.
-- CHECK: 원본 주소는 http(s), 이미지 경로는 /crests/ 아래 파일만 (외부 주소를 화면에 직접 쓰지 않게).
-- SQLite·Postgres 공통 문법, coalesce((...), FALSE) 로 감싼다 (phase1b 규칙).

-- CreateTable
CREATE TABLE "ClubCrest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clubId" INTEGER NOT NULL,
    "imagePath" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "sourcePageUrl" TEXT,
    "license" TEXT,
    "licenseUrl" TEXT,
    "author" TEXT,
    "restrictions" TEXT,
    "checkedAt" DATETIME NOT NULL,
    CONSTRAINT "ClubCrest_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClubCrest_check" CHECK (coalesce((
        ("imageUrl" LIKE 'https://_%' OR "imageUrl" LIKE 'http://_%')
        AND "imagePath" LIKE '/crests/%' AND "imagePath" NOT LIKE '%..%'
        AND "source" IN ('commons', 'premierleague')
        AND length(trim("sourceName")) > 0
    ), FALSE))
);

-- CreateIndex
CREATE UNIQUE INDEX "ClubCrest_clubId_key" ON "ClubCrest"("clubId");
