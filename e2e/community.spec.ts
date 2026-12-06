import { randomBytes } from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "dotenv";
import { expect, test, type Browser, type Page } from "@playwright/test";

// 게시판·운영자 화면 흐름 (Phase 9).
//  1) 가입 → 글쓰기(선수 태그) → 다른 회원이 신고 → 운영자가 "가림 유지" → 손님에게는 가려진 글
//  2) 경기 후 평점: 한 사람이 같은 선수에 두 번 내도 1표(고치기)
//  3) 분석 노트: 근거 카드(DB 수치) 붙이기 → 글에 카드 표시, "지금 수치 보기"
// 테스트가 만든 회원·글·평점·가짜 경기는 끝나면 지운다 (메일 "e2e-…@example.com", 경기 fplFixtureId 음수).
config({ path: ".env.local", quiet: true });
const dbFile = path.resolve(
  (process.env.DATABASE_URL ?? "file:./prisma/dev.db").replace(/^file:/, ""),
);

function withDb<T>(fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbFile);
  try {
    db.exec("PRAGMA foreign_keys = ON");
    return fn(db);
  } finally {
    db.close();
  }
}

// 글자만 쓴다 (숫자가 길게 이어지면 닉네임 규칙이 전화번호로 본다)
const tag = () =>
  Array.from(randomBytes(6), (b) => String.fromCharCode(97 + (b % 26))).join(
    "",
  );
const madeEmails: string[] = [];

function cleanupUsers() {
  if (!madeEmails.length) return;
  withDb((db) => {
    const marks = madeEmails.map(() => "?").join(",");
    const ids = (
      db
        .prepare(`SELECT id FROM User WHERE email IN (${marks})`)
        .all(...madeEmails) as { id: number }[]
    ).map((r) => r.id);
    if (!ids.length) return;
    const idm = ids.map(() => "?").join(",");
    const postIds = (
      db
        .prepare(`SELECT id FROM Post WHERE authorId IN (${idm})`)
        .all(...ids) as { id: number }[]
    ).map((r) => r.id);
    if (postIds.length) {
      const pm = postIds.map(() => "?").join(",");
      db.prepare(
        `DELETE FROM Report WHERE targetType = 'post' AND targetId IN (${pm})`,
      ).run(...postIds);
      db.prepare(`DELETE FROM Post WHERE id IN (${pm})`).run(...postIds);
    }
    db.prepare(`DELETE FROM Comment WHERE authorId IN (${idm})`).run(...ids);
    db.prepare(`DELETE FROM PredictionVote WHERE userId IN (${idm})`).run(
      ...ids,
    );
    db.prepare(`DELETE FROM User WHERE id IN (${idm})`).run(...ids);
  });
}

test.afterAll(() => cleanupUsers());

/** 서로 다른 IP 로 보낸다 (가입·로그인 횟수 제한에 테스트끼리 걸리지 않게) */
async function freshPage(browser: Browser) {
  const ctx = await browser.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 250) + 1}`,
    },
  });
  return ctx.newPage();
}

async function signUp(page: Page) {
  const t = tag();
  const email = `e2e-${t}@example.com`;
  const nickname = `e2e_${t}`;
  madeEmails.push(email);
  await page.goto("/signup?next=/board");
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1, {
    timeout: 30_000,
  });
  await page.getByLabel("메일 주소", { exact: true }).fill(email);
  await page.getByLabel("닉네임", { exact: true }).fill(nickname);
  await page.getByLabel("비밀번호", { exact: true }).fill("e2e-password-1234");
  await page.getByLabel("비밀번호 한 번 더").fill("e2e-password-1234");
  await page.getByLabel(/만 14세 이상입니다/).check();
  await page.getByLabel(/이용약관/).check();
  await page.getByLabel(/개인정보 수집·이용/).check();
  // 화면을 연 뒤 3초 안의 제출은 자동 프로그램으로 거른다
  await page.waitForTimeout(3_200);
  await page.getByRole("button", { name: "가입하기" }).click();
  await expect(page).toHaveURL((u) => u.pathname === "/board", {
    timeout: 30_000,
  });
  await expect(page.getByTestId("member-menu")).toContainText(nickname);
  return { email, nickname };
}

test("게시판: 가입 → 글쓰기(태그) → 신고 → 운영자 가림 → 손님에게 가려진 글", async ({
  browser,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "흐름 시험은 데스크톱 한 번만 (DB 를 바꾸므로)",
  );
  test.setTimeout(180_000);
  const errors: string[] = [];

  // 1) 글쓴이 가입 → 토론판 글쓰기 (선수 태그)
  const author = await freshPage(browser);
  author.on("pageerror", (e) => errors.push(e.message));
  await signUp(author);
  await author.goto("/board/write");
  const title = `e2e 시험 글 ${tag()}`;
  await author.getByLabel(/^제목/).fill(title);
  await author.getByLabel(/선수·구단 태그/).fill("사카");
  await author.getByRole("button", { name: /\+ 선수 부카요 사카/ }).click();
  await expect(author.getByRole("list", { name: "붙인 태그" })).toContainText(
    "부카요 사카",
  );
  await author
    .getByLabel(/^내용/)
    .fill("오른쪽에서 안으로 파고드는 움직임이 이번 경기에서 특히 좋았습니다.");
  await author.getByLabel(/게시판 규칙/).check();
  await author.getByRole("button", { name: "올리기" }).click();
  await expect(author).toHaveURL(/\/board\/posts\/\d+$/, { timeout: 30_000 });
  const postUrl = author.url();
  await expect(author.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(author.getByTestId("post-body")).toContainText(
    "파고드는 움직임",
  );

  // 선수 페이지 "팬 토론" 칸에 제목이 보인다
  await author.goto("/players/bukayo-saka");
  await expect(author.getByTestId("fan-talk")).toContainText(title, {
    timeout: 30_000,
  });

  // 2) 다른 회원이 신고
  const reporter = await freshPage(browser);
  reporter.on("pageerror", (e) => errors.push(e.message));
  await signUp(reporter);
  await reporter.goto(postUrl);
  await reporter
    .getByRole("button", { name: "신고", exact: true })
    .first()
    .click();
  await reporter.getByRole("radio", { name: /찌라시·거짓 소문/ }).check();
  await reporter.getByRole("button", { name: "신고 보내기" }).click();
  await expect(reporter.getByText(/신고를 접수했습니다/)).toBeVisible();

  // 3) 운영자: 로그인 → 신고 목록 → 가림 유지(사유 필수)
  const admin = await freshPage(browser);
  admin.on("pageerror", (e) => errors.push(e.message));
  const resp = await admin.goto("/admin/login");
  expect(resp?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(admin.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  // 공개 머리·메뉴는 보이지 않는다
  await expect(admin.locator(".site-header")).toBeHidden();
  await admin.getByLabel("비밀번호").fill(process.env.E2E_ADMIN_PASSWORD ?? "");
  await admin.getByRole("button", { name: "로그인" }).click();
  await expect(admin.getByTestId("admin-dashboard")).toBeVisible({
    timeout: 30_000,
  });
  await expect(admin.getByTestId("ops-badge")).toHaveText("운영");

  await admin.goto("/admin/reports");
  const row = admin
    .getByTestId("report-list")
    .getByRole("link", { name: new RegExp(title) });
  await row.click();
  await expect(admin.getByTestId("report-target")).toContainText(title);
  const resolver = admin.getByTestId("report-resolver");
  // 사유 없이 처리하면 막힌다
  await resolver.getByRole("radio", { name: /가림 유지/ }).check();
  await resolver.getByRole("button", { name: "처리하기" }).click();
  await expect(resolver.getByRole("alert")).toBeVisible();
  await resolver.getByLabel(/처리 사유/).fill("e2e 시험: 거짓 정보 신고 확인");
  await resolver.getByRole("button", { name: "처리하기" }).click();
  await expect(resolver.getByRole("status")).toContainText("처리했습니다");

  // 처리 기록에 남는다
  await admin.goto("/admin/reports?view=log");
  await expect(admin.getByTestId("audit-log")).toContainText(
    "e2e 시험: 거짓 정보 신고 확인",
  );

  // 4) 손님에게는 가려진 글, 글쓴이에게는 사유 안내
  const guest = await freshPage(browser);
  await guest.goto(postUrl);
  await expect(guest.getByTestId("post-hidden")).toBeVisible();
  await expect(guest.getByText(title)).toHaveCount(0);
  await author.goto(postUrl);
  await expect(author.getByTestId("post-hidden-author")).toBeVisible();

  expect(errors).toEqual([]);
});

test.describe("경기 후 평점", () => {
  let matchId = 0;
  const fixture = -Math.floor(Math.random() * 1_000_000) - 1;

  test.beforeAll(() => {
    // 3시간 전 킥오프한 가짜 경기(아스널-첼시): 종료 2시간 뒤 계산 → 30분 전에 평점이 열림
    const kickoff = new Date(Date.now() - 3 * 60 * 60 * 1000)
      .toISOString()
      .replace("Z", "+00:00");
    withDb((db) => {
      const r = db
        .prepare(
          `INSERT INTO Match (fplFixtureId, date, gameweek, homeClubId, awayClubId, homeScore, awayScore, finished) VALUES (?, ?, NULL, 1, 6, 2, 1, 1)`,
        )
        .run(fixture, kickoff);
      matchId = Number(r.lastInsertRowid);
      const ins = db.prepare(
        `INSERT INTO PlayerMatchStat (playerId, matchId, source, minutes, goals, assists, xg, xa, clubId) VALUES (?, ?, 'fpl', ?, 0, 0, 0.3, 0.1, 1)`,
      );
      ins.run(28, matchId, 90); // 사카
      ins.run(3, matchId, 75); // 외데고르
      ins.run(5, matchId, 5); // 하베르츠 교체 5분 → 짧게 뛰어도 평점 대상
    });
  });

  test.afterAll(() => {
    withDb((db) => {
      db.prepare(`DELETE FROM Match WHERE fplFixtureId = ?`).run(fixture);
    });
  });

  test("평점: 1인 1표 — 다시 내면 고쳐지고 참여 수는 그대로", async ({
    browser,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "DB 를 바꾸므로 데스크톱 한 번만",
    );
    test.setTimeout(120_000);
    const page = await freshPage(browser);
    await signUp(page);
    await page.goto(`/board/ratings/${matchId}/rate`);
    const players = page.getByTestId("rate-player");
    await expect(players).toHaveCount(3); // 5분 뛴 교체 선수도 포함
    const saka = players.filter({ hasText: "부카요 사카" });
    await saka.getByRole("radio", { name: "7점" }).check();
    await saka.getByLabel(/한 줄 평/).fill("오른쪽에서 꾸준히 위협");
    await page.getByRole("button", { name: "평점 저장" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "평점 1개를 저장했습니다" }),
    ).toBeVisible();

    // 같은 선수에 다시 → 고치기
    await saka.getByRole("radio", { name: "9점" }).check();
    await page.getByRole("button", { name: "평점 저장" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "평점 1개를 저장했습니다" }),
    ).toBeVisible();

    // 두 번째 저장 결과는 DB 로 확인 (같은 안내 문장이 이미 떠 있으므로)
    const email = madeEmails.at(-1)!;
    const scores = () =>
      withDb((db) =>
        (
          db
            .prepare(
              `SELECT r.score FROM MatchRating r JOIN User u ON u.id = r.userId WHERE r.matchId = ? AND r.playerId = 28 AND u.email = ?`,
            )
            .all(matchId, email) as { score: number }[]
        ).map((r) => r.score),
      );
    await expect.poll(scores, { timeout: 15_000 }).toEqual([9]);

    // 평점 표: 팬 평균 9.0, 1명, "팬 평점은 분석이 아닙니다" 문장
    await page.goto(`/board/ratings/${matchId}`);
    const table = page.getByTestId("rating-table");
    await expect(table).toContainText("9.0");
    await expect(table).toContainText("1명");
    await expect(
      page.getByText(/터치라인 분석이 아닙니다/).first(),
    ).toBeVisible();
  });
});

test("분석 노트: 근거 카드를 DB 수치에서 골라 붙이면 글에 카드가 보인다", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "DB 를 바꾸므로 데스크톱 한 번만");
  test.setTimeout(120_000);
  const page = await freshPage(browser);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signUp(page);
  await page.goto("/board/write?kind=note");
  const title = `e2e 노트 ${tag()}`;
  await page.getByLabel(/^제목/).fill(title);
  await page
    .getByLabel(/^본문/)
    .fill("사카는 오른쪽에서 기회를 많이 만든다. 근거1 참고.");
  const picker = page.getByTestId("evidence-picker");
  await picker.getByLabel(/선수 이름/).fill("사카");
  await picker.getByRole("button", { name: /부카요 사카/ }).click();
  const attach = picker.getByRole("button", { name: /카드 붙이기/ }).first();
  await expect(attach).toBeVisible({ timeout: 30_000 });
  await attach.click();
  await expect(page.getByTestId("evidence-card")).toHaveCount(1);
  await page.getByLabel(/게시판 규칙/).check();
  await page.getByRole("button", { name: "올리기" }).click();
  await expect(page).toHaveURL(/\/board\/posts\/\d+$/, { timeout: 30_000 });
  const card = page.getByTestId("evidence-card").first();
  await expect(card).toContainText("부카요 사카");
  await card.getByRole("button", { name: "지금 수치 보기" }).click();
  await expect(card).toContainText("지금 수치:");
  expect(errors).toEqual([]);
});

test("게시판 화면: 탭 3개, 모바일에서 가로 넘침 없음, 손님 글쓰기는 로그인으로", async ({
  page,
}) => {
  await page.goto("/board");
  const tabs = page
    .getByRole("navigation", { name: "게시판 종류" })
    .getByRole("link");
  await expect(tabs).toHaveText(["토론판", "경기 후 평점", "분석 노트"]);
  await expect(
    page.getByRole("link", { name: "게시판" }).first(),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.goto("/board/write");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("가입: '모두 동의' 한 번으로 세 동의 칸이 켜지고, 하나를 끄면 '모두 동의'도 꺼진다", async ({
  page,
}) => {
  await page.goto("/signup?next=/board");
  const all = page.getByLabel("모두 동의합니다");
  const boxes = [
    page.getByLabel(/만 14세 이상입니다/),
    page.locator("#su-agreeTerms"),
    page.locator("#su-agreePrivacy"),
  ];
  await all.check();
  for (const b of boxes) await expect(b).toBeChecked();
  await boxes[1].uncheck();
  await expect(all).not.toBeChecked();
  await boxes[1].check();
  await expect(all).toBeChecked();
  await all.uncheck();
  for (const b of boxes) await expect(b).not.toBeChecked();
});

test("승부예측: 예정 경기 예측과 근거를 보고, 가입한 회원이 댓글을 남긴다", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.goto("/predictions");
  const cards = page.locator("main li").filter({ hasText: "근거와 댓글 보기" });
  await expect(cards.first()).toBeVisible();
  await page.getByRole("link", { name: "끝난 경기 점검" }).click();
  await expect(page.getByText(/터치라인 모델은 얼마나 맞았나/)).toBeVisible();
  await page.getByRole("link", { name: /예정 경기$|라운드 예정$/ }).click();
  await expect(cards.first().getByRole("img")).toHaveAttribute(
    "aria-label",
    /승 \d+%, 무승부 \d+%/,
  );
  await cards
    .first()
    .getByRole("link", { name: /근거와 댓글 보기/ })
    .click();
  await expect(page).toHaveURL(/\/predictions\/\d+$/);
  const detailUrl = page.url();
  await expect(page.getByRole("heading", { name: "예측 근거" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "어떻게 계산했나" }),
  ).toBeVisible();
  await expect(page.getByText(/베팅을 권하지 않습니다/).first()).toBeVisible();
  // 손님은 댓글을 쓸 수 없고 로그인 안내가 보인다
  await expect(page.getByText("댓글은 회원만 남길 수 있습니다.")).toBeVisible();

  await signUp(page);
  await page.goto(detailUrl);
  const text = `e2e 예측 댓글 ${tag()}`;
  const box = page.getByRole("textbox", { name: "댓글 쓰기" });
  await box.fill(text);
  await page.waitForTimeout(3_200);
  await page
    .locator("form")
    .filter({ has: box })
    .locator('button[type="submit"]')
    .click();
  await expect(page.getByText(text)).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.getByText(text)).toBeVisible();
  // 게시판 목록에는 승부예측 댓글방이 나오지 않는다
  await page.goto("/board");
  await expect(page.locator("main").getByText(/승부예측$/)).toHaveCount(0);
});

test("승부예측: 끝난 경기는 경기 후 점검(예측 vs 결과, 빗나간 이유)과 최근 점검 목록이 보인다", async ({
  page,
}) => {
  await page.goto("/predictions?tab=done");
  await expect(
    page.getByRole("heading", { name: /끝난 경기 점검/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "점검 →" }).first().click();
  await expect(page).toHaveURL(/\/predictions\/\d+$/);
  const review = page.locator(
    "section#review-h, section[aria-labelledby='review-h']",
  );
  await expect(
    review.getByRole("heading", { name: /경기 후 점검/ }),
  ).toBeVisible();
  await expect(review).toContainText(/터치라인은 실제 결과에/);
  await expect(review).toContainText(/확인하지 못했습니다/);
  await expect(review.locator("li").first()).toBeVisible();
});

test("승부예측: 손님은 로그인 안내, 회원은 한 번 고르면 팬 비율이 열리고 다시 눌러 바꿀 수 있다", async ({
  browser,
}) => {
  const page = await freshPage(browser);
  await page.goto("/predictions");
  const card = page
    .locator("main li")
    .filter({ hasText: "근거와 댓글 보기" })
    .first();
  await expect(
    card.getByRole("button", { name: /승$/ }).first(),
  ).toBeDisabled();
  await expect(card.getByText("회원만 고를 수 있습니다.")).toBeVisible();

  await card.getByRole("link", { name: /근거와 댓글 보기/ }).click();
  await expect(page).toHaveURL(/\/predictions\/\d+$/);
  const detailUrl = page.url();
  await signUp(page);
  await page.goto(detailUrl);
  const group = page.getByRole("group", { name: /내 예상/ });
  await expect(
    page.getByText(
      /내 예상을 고르면 팬 투표가 열립니다|투표한 팬이 아직 없습니다/,
    ),
  ).toBeVisible();
  await group.getByRole("button").first().click();
  await expect(group.getByRole("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(group.getByRole("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // 팬 비율이 열렸다 (자리표시 문구가 사라지고 팬 투표 줄에 막대가 생긴다)
  await expect(page.getByText(/팬 투표가 열립니다/)).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: /승 \d+%, 무승부 \d+%/ }),
  ).toHaveCount(2);
  await group.getByRole("button").nth(1).click();
  await expect(group.getByRole("button").nth(1)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(group.getByRole("button").first()).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});
