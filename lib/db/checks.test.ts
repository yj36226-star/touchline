// 마이그레이션 CHECK 제약이 실제로 출처 없는 저장을 막는지, 빈 SQLite 에 마이그레이션을 모두 적용해 확인한다.
// (zod 를 거치지 않고 DB 에 직접 넣는 경우의 두 번째 방어선)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

const MIGRATIONS = path.resolve(__dirname, "../../prisma/migrations");

function freshDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  for (const dir of readdirSync(MIGRATIONS).filter((d) => /^\d+_/.test(d)).sort()) {
    db.exec(readFileSync(path.join(MIGRATIONS, dir, "migration.sql"), "utf8"));
  }
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(`INSERT INTO Club (id, nameKo, nameEn, shortName, color) VALUES (1, '아스널', 'Arsenal', 'ARS', '#EF0107')`);
  db.exec(`INSERT INTO Player (id, slug, nameEn, position, updatedAt) VALUES (1, 'p', 'P', 'MID', '2026-01-01')`);
  return db;
}

let db: DatabaseSync;
beforeEach(() => {
  db = freshDb();
});

const insertTransfer = (url: string | null, name = "공식") =>
  db
    .prepare(`INSERT INTO Transfer (playerId, date, type, sourceUrl, sourceName, fee, currency) VALUES (1, '2025-07-01', 'PERMANENT', ?, ?, NULL, NULL)`)
    .run(url, name);
const insertValuation = (v: Record<string, unknown>) =>
  db
    .prepare(
      `INSERT INTO Valuation (playerId, amount, amountLow, amountHigh, asOf, type, sourceUrl, sourceName, calcVersion) VALUES (1, ?, ?, ?, '2026-11-01', ?, ?, ?, ?)`,
    )
    .run(
      (v.amount ?? null) as number | null,
      (v.amountLow ?? null) as number | null,
      (v.amountHigh ?? null) as number | null,
      v.type as string,
      (v.sourceUrl ?? null) as string | null,
      (v.sourceName ?? null) as string | null,
      (v.calcVersion ?? null) as string | null,
    );
const insertIssue = (url: string) =>
  db
    .prepare(`INSERT INTO Issue (playerId, date, title, summary, status, sourceUrl, sourceName) VALUES (1, '2026-01-01', 't', 's', 'closed', ?, '공식')`)
    .run(url);
const insertPhoto = (license: string, author = "Ailura", page = "https://commons.wikimedia.org/wiki/File:a.jpg") =>
  db
    .prepare(
      `INSERT INTO Photo (playerId, imageUrl, author, license, fileName, sourcePageUrl, checkedAt) VALUES (1, 'https://upload.wikimedia.org/a.jpg', ?, ?, 'a.jpg', ?, '2026-12-05')`,
    )
    .run(author, license, page);

describe("DB CHECK 제약", () => {
  it("Transfer: http(s) 출처 URL 과 출처 이름이 있어야 저장", () => {
    expect(() => insertTransfer("https://arsenal.com/news")).not.toThrow();
    expect(() => insertTransfer(null)).toThrow();
    expect(() => insertTransfer("")).toThrow();
    expect(() => insertTransfer("ftp://x")).toThrow();
    expect(() => insertTransfer("https://x", " ")).toThrow();
  });

  it("Valuation press: 출처 URL·이름·금액 필수", () => {
    expect(() => insertValuation({ type: "press", amount: 1, sourceUrl: "https://e.com", sourceName: "매체" })).not.toThrow();
    expect(() => insertValuation({ type: "press", amount: 1, sourceName: "매체" })).toThrow();
    expect(() => insertValuation({ type: "press", amount: 1, sourceUrl: "https://e.com" })).toThrow();
    expect(() => insertValuation({ type: "press", sourceUrl: "https://e.com", sourceName: "매체" })).toThrow();
  });

  it("Valuation estimate: 계산 버전 + 범위(하한 ≤ 상한) 필수", () => {
    expect(() => insertValuation({ type: "estimate", amountLow: 1, amountHigh: 2, calcVersion: "v0" })).not.toThrow();
    expect(() => insertValuation({ type: "estimate", amountLow: 1, amountHigh: 2 })).toThrow();
    expect(() => insertValuation({ type: "estimate", amountLow: 3, amountHigh: 2, calcVersion: "v0" })).toThrow();
    expect(() => insertValuation({ type: "estimate", amount: 2, calcVersion: "v0" })).toThrow();
  });

  it("Valuation: 알 수 없는 유형 거부", () => {
    expect(() => insertValuation({ type: "rumor", amount: 1, sourceUrl: "https://e.com", sourceName: "x" })).toThrow();
  });

  it("Issue: 출처 URL 필수", () => {
    expect(() => insertIssue("https://premierleague.com/news/1")).not.toThrow();
    expect(() => insertIssue("")).toThrow();
  });

  it("Photo: 허용 라이선스·촬영자·커먼즈 원본만", () => {
    expect(() => insertPhoto("CC BY-SA 4.0")).not.toThrow();
    db.exec("DELETE FROM Photo");
    expect(() => insertPhoto("CC0 1.0")).not.toThrow();
    db.exec("DELETE FROM Photo");
    expect(() => insertPhoto("Public domain", "The White House")).not.toThrow(); // 2026-12-05 사용자 결정으로 허용
    db.exec("DELETE FROM Photo");
    expect(() => insertPhoto("CC BY-NC 2.0")).toThrow();
    expect(() => insertPhoto("CC BY whatever")).toThrow();
    expect(() => insertPhoto("Public domain", "\t\n")).toThrow();
    expect(() => insertPhoto("CC BY 4.0", "")).toThrow();
    expect(() => insertPhoto("CC BY 4.0", "x", "https://example.com/a")).toThrow();
  });

  it("QA 3번: zod 보다 느슨했던 부분을 막는다", () => {
    expect(() => insertTransfer("https://")).toThrow(); // 호스트 없음
    expect(() => insertTransfer("https:///path")).toThrow();
    expect(() => insertTransfer("https:// x y")).toThrow(); // 공백
    expect(() => insertTransfer("https://a.com", "\t\n")).toThrow(); // 탭·개행뿐인 이름
    expect(() => insertValuation({ type: "estimate", amountLow: -5, amountHigh: -1, calcVersion: "v0" })).toThrow();
    expect(() => insertValuation({ type: "estimate", amountLow: 1, amountHigh: 2, calcVersion: "\t" })).toThrow();
    expect(() => insertValuation({ type: "press", amount: 0, sourceUrl: "https://e.com", sourceName: "x" })).toThrow();
    expect(() =>
      db
        .prepare(`INSERT INTO Transfer (playerId, date, type, sourceUrl, sourceName) VALUES (1, '2025-07-01', 'XX', 'https://a.com', '공식')`)
        .run(),
    ).toThrow();
    expect(() =>
      db
        .prepare(`INSERT INTO Issue (playerId, date, title, summary, status, sourceUrl, sourceName) VALUES (1, '2026-01-01', 't', 's', 'rumor', 'https://a.com', '공식')`)
        .run(),
    ).toThrow();
    expect(() =>
      db
        .prepare(`INSERT INTO Issue (playerId, date, title, summary, status, sourceUrl, sourceName) VALUES (1, '2026-01-01', 't', ?, 'closed', 'https://a.com', '공식')`)
        .run("가".repeat(501)),
    ).toThrow();
    expect(() =>
      db
        .prepare(
          `INSERT INTO Photo (playerId, imageUrl, author, license, fileName, sourcePageUrl, checkedAt) VALUES (1, 'https://upload.wikimedia.org/a.jpg', 'A', 'CC BY 4.0', ' ', 'https://commons.wikimedia.org/wiki/File:a.jpg', '2026-12-05')`,
        )
        .run(),
    ).toThrow(); // fileName 빈 값
  });

  it("CHECK 제약이 테이블 정의에 남아 있다 (재생성 마이그레이션이 지우지 않았는지 감시)", () => {
    const sql = (name: string) =>
      (db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`).get(name) as { sql: string }).sql;
    expect(sql("Transfer")).toContain("Transfer_source_check");
    expect(sql("Valuation")).toContain("Valuation_type_check");
    expect(sql("Issue")).toContain("Issue_source_check");
    expect(sql("Photo")).toContain("Photo_license_check");
    expect(sql("Transfer")).toContain("Transfer_type_check");
    expect(sql("Issue")).toContain("Issue_status_check");
    expect(sql("Player")).toContain("Player_contract_check");
    expect(sql("CareerEvent")).toContain("CareerEvent_source_check");
    expect(sql("CareerEvent")).toContain("CareerEvent_target_check");
  });
});

describe("DB CHECK 제약 (Phase 1c)", () => {
  const setContract = (v: Record<string, unknown>) =>
    db
      .prepare(
        `UPDATE Player SET contractUntil = ?, contractUntilPrecision = ?, contractSourceUrl = ?, contractSourceName = ? WHERE id = 1`,
      )
      .run(
        (v.until ?? null) as string | null,
        (v.prec ?? null) as number | null,
        (v.url ?? null) as string | null,
        (v.name ?? null) as string | null,
      );
  const insertEvent = (v: Record<string, unknown>) =>
    db
      .prepare(
        `INSERT INTO CareerEvent (playerId, clubId, kind, date, endDate, title, summary, sourceUrl, sourceName) VALUES (?, ?, ?, '2026-10-01', ?, ?, NULL, ?, ?)`,
      )
      .run(
        (v.playerId === undefined ? 1 : v.playerId) as number | null,
        (v.clubId ?? null) as number | null,
        (v.kind ?? "injury") as string,
        (v.endDate ?? null) as string | null,
        (v.title ?? "부상") as string,
        (v.url === undefined ? "https://chelseafc.com/news/1" : v.url) as string | null,
        (v.name === undefined ? "구단 공식 발표" : v.name) as string | null,
      );

  it("Player 계약 만료일: 출처 URL·이름·정밀도(9·11) 없이 저장 불가", () => {
    expect(() => setContract({ until: "2028-06-30", prec: 11, url: "https://arsenal.com/news/x", name: "공식" })).not.toThrow();
    expect(() => setContract({ until: "2028-01-01", prec: 9, url: "https://arsenal.com/news/x", name: "공식" })).not.toThrow();
    expect(() => setContract({})).not.toThrow(); // 계약 정보 없음은 허용
    expect(() => setContract({ until: "2028-06-30", prec: 11 })).toThrow();
    expect(() => setContract({ until: "2028-06-30", prec: 11, url: "https://a.com" })).toThrow();
    expect(() => setContract({ until: "2028-06-30", prec: 11, url: "https://", name: "공식" })).toThrow();
    expect(() => setContract({ until: "2028-06-30", prec: 10, url: "https://a.com", name: "공식" })).toThrow();
    expect(() => setContract({ until: "2028-06-30", url: "https://a.com", name: "공식" })).toThrow();
  });

  it("CareerEvent: 출처·대상 필수, 감독 교체는 구단 필수, 종류 제한", () => {
    expect(() => insertEvent({})).not.toThrow();
    expect(() => insertEvent({ playerId: null, clubId: 1, kind: "manager_change", title: "감독 교체" })).not.toThrow();
    expect(() => insertEvent({ url: null })).toThrow();
    expect(() => insertEvent({ url: "" })).toThrow();
    expect(() => insertEvent({ name: "\t" })).toThrow();
    expect(() => insertEvent({ playerId: null })).toThrow();
    expect(() => insertEvent({ kind: "manager_change" })).toThrow(); // 구단 없음
    expect(() => insertEvent({ kind: "rumour" })).toThrow();
    expect(() => insertEvent({ endDate: "2026-09-01" })).toThrow();
    expect(() => insertEvent({ title: " " })).toThrow();
    expect(() => insertEvent({ title: "가".repeat(121) })).toThrow();
  });
});

describe("DB CHECK 제약 (Phase 4d 구단 엠블럼)", () => {
  const insertCrest = (v: { imagePath?: string; imageUrl?: string; source?: string; sourceName?: string }) =>
    db
      .prepare(`INSERT INTO ClubCrest (clubId, imagePath, source, sourceName, imageUrl, checkedAt) VALUES (1, ?, ?, ?, ?, '2026-12-05')`)
      .run(
        v.imagePath ?? "/crests/ARS.svg",
        v.source ?? "premierleague",
        v.sourceName ?? "프리미어리그",
        v.imageUrl ?? "https://resources.premierleague.com/premierleague/badges/t3.svg",
      );

  it("원본 주소 http(s)·경로는 /crests/ 아래·출처 종류 제한", () => {
    expect(() => insertCrest({})).not.toThrow();
    db.exec("DELETE FROM ClubCrest");
    expect(() => insertCrest({ imagePath: "https://evil.example/x.svg" })).toThrow();
    expect(() => insertCrest({ imagePath: "/crests/../x.svg" })).toThrow();
    expect(() => insertCrest({ imageUrl: "ftp://x" })).toThrow();
    expect(() => insertCrest({ source: "transfermarkt" })).toThrow();
    expect(() => insertCrest({ sourceName: " " })).toThrow();
  });
  it("구단 하나에 엠블럼 하나", () => {
    insertCrest({});
    expect(() => insertCrest({})).toThrow();
  });
});

describe("DB CHECK 제약: ContactMessage (Phase 7 문의)", () => {
  const H = "a".repeat(64);
  const insertContact = (v: { kind?: string; body?: string; subject?: string | null; replyEmail?: string | null; ipHash?: string; status?: string }) =>
    db
      .prepare(`INSERT INTO ContactMessage (kind, subject, body, pageUrl, replyEmail, ipHash, status) VALUES (?, ?, ?, NULL, ?, ?, ?)`)
      .run(v.kind ?? "error", v.subject ?? null, v.body ?? "숫자가 이상해요", v.replyEmail ?? null, v.ipHash ?? H, v.status ?? "received");

  it("정상 문의는 저장", () => {
    expect(() => insertContact({ replyEmail: "you@example.com" })).not.toThrow();
  });
  it("모르는 종류·상태, 빈 내용, 2,001자, 제목 101자는 막는다", () => {
    expect(() => insertContact({ kind: "rumor" })).toThrow();
    expect(() => insertContact({ status: "deleted" })).toThrow();
    expect(() => insertContact({ body: "   " })).toThrow();
    expect(() => insertContact({ body: "가".repeat(2001) })).toThrow();
    expect(() => insertContact({ subject: "a".repeat(101) })).toThrow();
  });
  it("IP 는 64자 해시만 (원문 IP 는 못 넣는다)", () => {
    expect(() => insertContact({ ipHash: "127.0.0.1" })).toThrow();
  });
  it("처리 완료 상태면 답장 메일이 남아 있으면 안 된다", () => {
    expect(() => insertContact({ status: "done", replyEmail: "you@example.com" })).toThrow();
    expect(() => insertContact({ status: "done" })).not.toThrow();
  });
});
