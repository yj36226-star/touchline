import { randomBytes } from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "dotenv";
import { expect, test, type Browser, type Page } from "@playwright/test";

// 게시판 화면 보충 (Phase 9 보충, docs/community-interface.md 3-1·3-9).
//  1) 내 정보: 내가 쓴 글 → 닉네임 바꾸기(30일 1번) → 탈퇴(확인 단계·비밀번호 다시 입력) → 글은 "탈퇴 회원"
//  2) 분석 노트 "분석만 보기 / 의견만 보기"
//  3) 운영자 문의 함: 삭제 요청 → 엠블럼·선수 사진 먼저 내리기(사유 필수) → 색상 칩·이니셜 아바타 → 되돌리기
// 테스트가 만든 회원·글·문의는 끝나면 지우고, 내린 표시는 되돌린다 (메일 "e2e-…@example.com").
config({ path: ".env.local", quiet: true });
const dbFile = path.resolve((process.env.DATABASE_URL ?? "file:./prisma/dev.db").replace(/^file:/, ""));

function withDb<T>(fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbFile);
  try {
    db.exec("PRAGMA foreign_keys = ON");
    return fn(db);
  } finally {
    db.close();
  }
}

const tag = () => Array.from(randomBytes(6), (b) => String.fromCharCode(97 + (b % 26))).join("");
const madeEmails: string[] = [];
const madePostIds: number[] = [];
const madeContactIds: number[] = [];
const PASSWORD = "e2e-password-1234";

test.afterAll(() => {
  withDb((db) => {
    if (madePostIds.length) {
      const pm = madePostIds.map(() => "?").join(",");
      db.prepare(`DELETE FROM Post WHERE id IN (${pm})`).run(...madePostIds);
    }
    if (madeEmails.length) {
      const em = madeEmails.map(() => "?").join(",");
      db.prepare(`DELETE FROM User WHERE email IN (${em})`).run(...madeEmails);
    }
    if (madeContactIds.length) {
      const cm = madeContactIds.map(() => "?").join(",");
      db.prepare(`DELETE FROM ContactMessage WHERE id IN (${cm})`).run(...madeContactIds);
    }
  });
});

async function freshPage(browser: Browser) {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 250) + 1}` } });
  return ctx.newPage();
}

async function signUp(page: Page) {
  const t = tag();
  const email = `e2e-${t}@example.com`;
  const nickname = `e2e_${t}`;
  madeEmails.push(email);
  await page.goto("/signup?next=/board");
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1, { timeout: 30_000 });
  await page.getByLabel("메일 주소", { exact: true }).fill(email);
  await page.getByLabel("닉네임", { exact: true }).fill(nickname);
  await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await page.getByLabel("비밀번호 한 번 더").fill(PASSWORD);
  await page.getByLabel(/만 14세 이상입니다/).check();
  await page.getByLabel(/이용약관/).check();
  await page.getByLabel(/개인정보 수집·이용/).check();
  await page.waitForTimeout(3_200);
  await page.getByRole("button", { name: "가입하기" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/board", { timeout: 30_000 });
  return { email, nickname };
}

/** 글을 DB 에 바로 넣는다 (글쓰기 화면은 community.spec.ts 가 시험한다) */
function insertPost(email: string | null, p: { kind: "board" | "note"; title: string; label?: "analysis" | "opinion" }): number {
  return withDb((db) => {
    const user = email ? (db.prepare(`SELECT id FROM User WHERE email = ?`).get(email) as { id: number } | undefined) : undefined;
    const now = new Date().toISOString().replace("Z", "+00:00");
    const r = db
      .prepare(
        `INSERT INTO Post (kind, category, title, body, status, label, isNotice, authorId, byAdmin, similarityKey, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, 'public', ?, 0, ?, 0, ?, ?, ?)`,
      )
      .run(p.kind, p.kind === "board" ? "discussion" : null, p.title, "e2e 시험 본문입니다.", p.label ?? "opinion", user?.id ?? null, `e2e${p.title}`, now, now);
    const id = Number(r.lastInsertRowid);
    madePostIds.push(id);
    return id;
  });
}

test("내 정보: 내가 쓴 글 → 닉네임 바꾸기(30일 1번) → 탈퇴(확인·비밀번호) → 글은 탈퇴 회원", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "DB 를 바꾸므로 데스크톱 한 번만");
  test.setTimeout(180_000);
  const page = await freshPage(browser);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { email } = await signUp(page);

  // 내가 쓴 글
  const title = `e2e 내 글 ${tag()}`;
  const postId = insertPost(email, { kind: "board", title });
  await page.goto("/me");
  await expect(page.getByTestId("my-posts")).toContainText(title, { timeout: 30_000 });
  await expect(page.getByTestId("my-posts")).toContainText("1개");

  // 닉네임 바꾸기 → 메뉴에 새 닉네임, 바로 30일 안내
  const newNick = `e2n_${tag()}`;
  await page.getByLabel("새 닉네임").fill(newNick);
  await page.getByRole("button", { name: "닉네임 바꾸기" }).click();
  await expect(page.getByTestId("nickname-ok")).toContainText(newNick, { timeout: 30_000 });
  await expect(page.getByTestId("nickname-blocked")).toContainText("30일에 한 번");
  await expect(page.getByTestId("me-nickname")).toHaveText(newNick);
  await expect(page.getByTestId("member-menu")).toContainText(newNick);

  // 탈퇴: 열기 → 확인 체크 없이 → 막힘 / 틀린 비밀번호 → 막힘 / 맞으면 탈퇴 완료
  await page.getByTestId("withdraw-open").click();
  const form = page.getByTestId("withdraw-form");
  await expect(form).toContainText("글은 '탈퇴 회원'으로 남고 메일·비밀번호는 바로 지워집니다");
  await form.getByLabel("비밀번호 다시 입력").fill(PASSWORD);
  await form.getByRole("button", { name: "탈퇴 확정" }).click();
  await expect(form.getByText("체크해 주세요.")).toBeVisible();
  await form.getByLabel("비밀번호 다시 입력").fill("wrong-password-9999");
  await form.getByLabel(/위 내용을 확인했고 탈퇴합니다/).check();
  await form.getByRole("button", { name: "탈퇴 확정" }).click();
  await expect(form.getByText("비밀번호가 맞지 않습니다.")).toBeVisible({ timeout: 30_000 });
  await form.getByLabel("비밀번호 다시 입력").fill(PASSWORD);
  await form.getByLabel(/위 내용을 확인했고 탈퇴합니다/).check();
  await form.getByRole("button", { name: "탈퇴 확정" }).click();
  await expect(page).toHaveURL(/\/me\/bye$/, { timeout: 30_000 });
  await expect(page.getByTestId("withdraw-done")).toBeVisible();

  // 회원 행은 지워지고(메일 없음), 글은 남아 "탈퇴 회원"
  expect(withDb((db) => db.prepare(`SELECT COUNT(*) AS n FROM User WHERE email = ?`).get(email) as { n: number }).n).toBe(0);
  await page.goto(`/board/posts/${postId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByText("탈퇴 회원").first()).toBeVisible();
  // 로그아웃된 상태: /me 는 로그인으로
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login\?next=%2Fme|\/login\?next=\/me/);
  expect(errors).toEqual([]);
});

test("분석 노트: 분석만 보기 / 의견만 보기", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "DB 를 바꾸므로 데스크톱 한 번만");
  test.setTimeout(120_000);
  const page = await freshPage(browser);
  const { email } = await signUp(page);
  const a = `e2e 분석 노트 ${tag()}`;
  const o = `e2e 의견 노트 ${tag()}`;
  insertPost(email, { kind: "note", title: a, label: "analysis" });
  insertPost(email, { kind: "note", title: o, label: "opinion" });

  await page.goto("/board/notes?sort=latest");
  const filter = page.getByTestId("note-label-filter");
  await expect(filter.getByRole("link")).toHaveText(["모두", "분석만 보기", "의견만 보기"]);
  const list = page.getByTestId("post-list");
  await expect(list).toContainText(a);
  await expect(list).toContainText(o);

  await filter.getByRole("link", { name: "분석만 보기" }).click();
  await expect(page).toHaveURL(/label=analysis/);
  await expect(filter.getByRole("link", { name: "분석만 보기" })).toHaveAttribute("aria-current", "true");
  await expect(list).toContainText(a);
  await expect(list).not.toContainText(o);

  await filter.getByRole("link", { name: "의견만 보기" }).click();
  await expect(page).toHaveURL(/label=opinion/);
  await expect(list).toContainText(o);
  await expect(list).not.toContainText(a);
});

test.describe("운영자: 엠블럼·선수 사진 먼저 내리기", () => {
  test.afterAll(() => {
    // 시험이 중간에 멈춰도 내린 표시가 남지 않게
    withDb((db) => {
      db.prepare(`UPDATE Club SET crestTakenDownAt = NULL, crestTakedownReason = NULL, crestTakedownBy = NULL WHERE shortName = 'ARS'`).run();
      db.prepare(
        `UPDATE Photo SET takenDownAt = NULL, takedownReason = NULL, takedownBy = NULL WHERE playerId = (SELECT id FROM Player WHERE slug = 'bukayo-saka')`,
      ).run();
    });
  });

  test("문의 함 삭제 요청 → 먼저 내리기(사유 필수) → 색상 칩·이니셜 아바타 → 되돌리기", async ({ browser }, info) => {
    test.skip(info.project.name !== "desktop", "DB 를 바꾸므로 데스크톱 한 번만");
    test.setTimeout(240_000);
    const contactId = withDb((db) => {
      const r = db
        .prepare(`INSERT INTO ContactMessage (kind, subject, body, ipHash, status, createdAt) VALUES ('takedown', ?, ?, '${"e".repeat(64)}', 'received', ?)`)
        .run(`e2e 삭제 요청 ${tag()}`, "e2e 시험: 엠블럼과 선수 사진을 내려 주세요.", new Date().toISOString().replace("Z", "+00:00"));
      return Number(r.lastInsertRowid);
    });
    madeContactIds.push(contactId);

    const admin = await freshPage(browser);
    const errors: string[] = [];
    admin.on("pageerror", (e) => errors.push(e.message));
    await admin.goto("/admin/login");
    await admin.getByLabel("비밀번호").fill(process.env.E2E_ADMIN_PASSWORD ?? "");
    await admin.getByRole("button", { name: "로그인" }).click();
    await expect(admin.getByTestId("admin-dashboard")).toBeVisible({ timeout: 30_000 });

    // 처음: 엠블럼·사진이 보인다
    const guest = await freshPage(browser);
    await guest.goto("/clubs/arsenal");
    await expect(guest.locator('#club img[src^="/crests/ARS"]:visible')).toBeVisible({ timeout: 30_000 });
    await guest.goto("/players/bukayo-saka");
    await expect(guest.getByRole("img", { name: /이름 머리글자 그림/ })).toHaveCount(0);

    // 문의 함: 손으로 하는 안내 대신 버튼
    await admin.goto(`/admin/inbox?status=all&id=${contactId}`);
    const box = admin.getByTestId("takedown-box");
    await expect(box).toBeVisible({ timeout: 30_000 });
    const form = box.getByTestId("takedown-form");

    // 엠블럼: 사유 없이 → 막힘, 사유 적고 → 내림
    await form.getByText("구단 엠블럼", { exact: true }).click();
    await form.getByTestId("takedown-target").selectOption("ARS");
    await form.getByRole("button", { name: "먼저 내리기" }).click();
    await expect(form.getByRole("alert")).toBeVisible();
    await form.getByLabel(/처리 사유/).fill("e2e 시험: 권리자 삭제 요청 확인 전 먼저 내림");
    await form.getByRole("button", { name: "먼저 내리기" }).click();
    await expect(form.getByRole("status")).toContainText("엠블럼을 내렸습니다", { timeout: 30_000 });
    await expect(box.getByTestId("takedown-list")).toContainText("아스널");

    // 선수 사진
    await form.getByText("선수 사진", { exact: true }).click();
    await form.getByTestId("takedown-target").selectOption("bukayo-saka");
    await form.getByLabel(/처리 사유/).fill("e2e 시험: 사진 권리자 요청");
    await form.getByRole("button", { name: "먼저 내리기" }).click();
    await expect(form.getByRole("status")).toContainText("이니셜 아바타", { timeout: 30_000 });
    await expect(box.getByTestId("takedown-list")).toContainText("부카요 사카");

    // 화면: 엠블럼 → 색상 칩, 사진 → 이니셜 아바타
    await guest.goto("/clubs/arsenal");
    await expect(guest.locator("#club h1")).toBeVisible({ timeout: 30_000 });
    await expect(guest.locator('#club img[src^="/crests/ARS"]')).toHaveCount(0);
    await guest.goto("/players/bukayo-saka");
    await expect(guest.getByRole("img", { name: /이름 머리글자 그림/ }).first()).toBeVisible({ timeout: 30_000 });

    // 처리 기록
    await admin.goto("/admin/reports?view=log");
    await expect(admin.getByTestId("audit-log")).toContainText("엠블럼 먼저 내리기");
    await expect(admin.getByTestId("audit-log")).toContainText("선수 사진 먼저 내리기");

    // 되돌리기 (사유 필수)
    await admin.goto(`/admin/inbox?status=all&id=${contactId}`);
    const rows = admin.getByTestId("takedown-row");
    for (const name of ["아스널", "부카요 사카"]) {
      const row = rows.filter({ hasText: name });
      await row.getByRole("button", { name: "되돌리기" }).click();
      await row.getByLabel(/되돌리는 사유/).fill("e2e 시험: 확인 결과 문제없음");
      await row.getByRole("button", { name: "되돌리기 확정" }).click();
      await expect(rows.filter({ hasText: name })).toHaveCount(0, { timeout: 30_000 });
    }
    await guest.goto("/clubs/arsenal");
    await expect(guest.locator('#club img[src^="/crests/ARS"]:visible')).toBeVisible({ timeout: 30_000 });
    await guest.goto("/players/bukayo-saka");
    await expect(guest.getByRole("img", { name: /이름 머리글자 그림/ })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test("내 정보: 손님은 로그인으로, 모바일에서 가로 넘침 없음(탈퇴 완료 화면)", async ({ page }) => {
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto("/me/bye");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("탈퇴가 끝났습니다");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
