// 게시판 표의 DB CHECK 제약이 zod 를 거치지 않은 저장도 막는지 (두 번째 방어선). 빈 SQLite 에 마이그레이션을 모두 적용해 확인한다.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

const MIGRATIONS = path.resolve(__dirname, "../../prisma/migrations");
let db: DatabaseSync;

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  for (const dir of readdirSync(MIGRATIONS)
    .filter((d) => /^\d+_/.test(d))
    .sort())
    db.exec(readFileSync(path.join(MIGRATIONS, dir, "migration.sql"), "utf8"));
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(
    `INSERT INTO Club (id, nameKo, nameEn, shortName, color) VALUES (1, '아스널', 'Arsenal', 'ARS', '#EF0107')`,
  );
  db.exec(
    `INSERT INTO Player (id, slug, nameEn, position, updatedAt) VALUES (1, 'p', 'P', 'MID', '2026-01-01')`,
  );
  db.exec(
    `INSERT INTO Match (id, date, homeClubId, awayClubId, finished) VALUES (1, '2026-12-05', 1, 1, 1)`,
  );
  db.exec(
    `INSERT INTO User (id, email, passwordHash, nickname, ageConfirmedAt, termsAgreedAt, privacyAgreedAt, termsVersion, updatedAt)
     VALUES (1, 'a@example.com', '$argon2id$v=19$m=19456,t=2,p=1$xxxxxxxx', '회원1', '2026-12-06', '2026-12-06', '2026-12-06', 'v1', '2026-12-06')`,
  );
});

const run =
  (sql: string, ...args: (string | number | null)[]) =>
  () =>
    db.prepare(sql).run(...args);
const user = (email: string, nickname: string, status = "active") =>
  run(
    `INSERT INTO User (email, passwordHash, nickname, ageConfirmedAt, termsAgreedAt, privacyAgreedAt, termsVersion, status, updatedAt)
     VALUES (?, '$argon2id$v=19$m=19456,t=2,p=1$xxxxxxxx', ?, '2026-12-06', '2026-12-06', '2026-12-06', 'v1', ?, '2026-12-06')`,
    email,
    nickname,
    status,
  );
const post = (
  kind: string,
  category: string | null,
  title: string,
  body: string,
  status = "public",
  hiddenReason: string | null = null,
) =>
  run(
    `INSERT INTO Post (kind, category, title, body, status, hiddenReason, authorId, similarityKey, updatedAt) VALUES (?, ?, ?, ?, ?, ?, 1, 'k', '2026-12-06')`,
    kind,
    category,
    title,
    body,
    status,
    hiddenReason,
  );

describe("게시판 DB CHECK", () => {
  it("User: 메일 소문자·형식, 닉네임 2~12자, 상태 값", () => {
    expect(user("b@example.com", "회원2")).not.toThrow();
    expect(user("B@example.com", "회원3")).toThrow();
    expect(user("no-at", "회원4")).toThrow();
    expect(user("c@example.com", "한")).toThrow();
    expect(user("d@example.com", "회원5", "king")).toThrow();
    expect(user("b@example.com", "회원6")).toThrow(); // 같은 메일
    expect(user("e@example.com", "회원2")).toThrow(); // 같은 닉네임
  });

  it("Post: 형식·분류 짝, 제목·본문 길이, 가림이면 사유 필수, 공개면 사유 없음", () => {
    expect(post("board", "discussion", "제목입니다", "본문")).not.toThrow();
    expect(post("note", null, "노트 제목", "본문")).not.toThrow();
    expect(post("board", null, "분류 없음", "본문")).toThrow();
    expect(post("note", "column", "노트에 분류", "본문")).toThrow();
    expect(post("board", "rumor", "이적설 분류", "본문")).toThrow();
    expect(post("board", "discussion", "x", "본문")).toThrow();
    expect(
      post("board", "discussion", "제목입니다", "가".repeat(5001)),
    ).toThrow();
    expect(post("note", null, "제목입니다", "가".repeat(10000))).not.toThrow();
    expect(
      post("board", "discussion", "제목입니다", "본문", "hidden", null),
    ).toThrow();
    expect(
      post("board", "discussion", "제목입니다", "본문", "public", "admin"),
    ).toThrow();
    expect(
      post("board", "discussion", "제목입니다", "본문", "hidden", "made_up"),
    ).toThrow();
  });

  it("PostTag: 선수와 구단 중 하나만", () => {
    post("board", "discussion", "제목입니다", "본문")();
    expect(
      run(`INSERT INTO PostTag (postId, playerId) VALUES (1, 1)`),
    ).not.toThrow();
    expect(
      run(`INSERT INTO PostTag (postId, playerId, clubId) VALUES (1, 1, 1)`),
    ).toThrow();
    expect(run(`INSERT INTO PostTag (postId) VALUES (1)`)).toThrow();
  });

  it("EvidenceCard: 글·댓글 중 하나에만, 백분위 0~100", () => {
    post("board", "discussion", "제목입니다", "본문")();
    const card = (
      postId: number | null,
      commentId: number | null,
      pct: number | null,
    ) =>
      run(
        `INSERT INTO EvidenceCard (postId, commentId, position, playerId, metricKey, label, value, display, percentile, poolMeanDisplay, poolSize, poolDescription, minutes, lowSample, ratingWithheld, season, asOf)
         VALUES (?, ?, 0, 1, 'xa_p90', '90분당 xA', 0.29, '0.29', ?, '0.13', 117, '미드필더', 1060, 0, 0, '2026/27', '2026-12-05')`,
        postId,
        commentId,
        pct,
      );
    expect(card(1, null, 95)).not.toThrow();
    expect(card(null, null, 95)).toThrow();
    expect(card(1, null, 101)).toThrow();
  });

  it("MatchRating: 1~10, 한 줄 평 60자, (경기·선수·회원) 유일", () => {
    const rate = (score: number, comment: string | null, userId = 1) =>
      run(
        `INSERT INTO MatchRating (matchId, playerId, userId, score, comment, updatedAt) VALUES (1, 1, ?, ?, ?, '2026-12-06')`,
        userId,
        score,
        comment,
      );
    expect(rate(0, null)).toThrow();
    expect(rate(11, null)).toThrow();
    expect(rate(7, "가".repeat(61))).toThrow();
    expect(rate(7, "가".repeat(60))).not.toThrow();
    expect(rate(8, null)).toThrow(); // 같은 회원 두 번째
  });

  it("Report: 사유 6가지·한 사람 한 번", () => {
    const rep = (reason: string) =>
      run(
        `INSERT INTO Report (targetType, targetId, reporterId, reason) VALUES ('post', 1, 1, ?)`,
        reason,
      );
    expect(rep("hate")).toThrow();
    expect(rep("personal_info")).not.toThrow();
    expect(rep("abuse")).toThrow();
  });

  it("ContactMessage: 4단계 상태, 종결이면 답장 메일 없음, 메모 1,000자", () => {
    const c = (
      status: string,
      email: string | null,
      note: string | null = null,
    ) =>
      run(
        `INSERT INTO ContactMessage (kind, body, replyEmail, ipHash, status, adminNote) VALUES ('error', '내용', ?, ?, ?, ?)`,
        email,
        "a".repeat(64),
        status,
        note,
      );
    for (const st of ["received", "reviewing", "replied"])
      expect(c(st, "x@example.com")).not.toThrow();
    expect(c("done", null)).not.toThrow();
    expect(c("done", "x@example.com")).toThrow();
    expect(c("closed", null)).toThrow();
    expect(c("received", null, "가".repeat(1001))).toThrow();
  });

  it("AuthAttempt·AuditLog: 값 범위", () => {
    expect(
      run(
        `INSERT INTO AuthAttempt (scope, keyHash, ipHash, success) VALUES ('root', ?, 'x', 0)`,
        "a".repeat(64),
      ),
    ).toThrow();
    expect(
      run(
        `INSERT INTO AuthAttempt (scope, keyHash, ipHash, success) VALUES ('admin', 'short', 'x', 0)`,
      ),
    ).toThrow();
    expect(
      run(
        `INSERT INTO AuditLog (actorType, actorName, action) VALUES ('robot', 'x', 'hide')`,
      ),
    ).toThrow();
  });
});
