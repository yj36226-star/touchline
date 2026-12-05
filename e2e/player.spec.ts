import { expect, test } from "@playwright/test";

// 선수 상세 스모크: 시드된 선수 전원의 상세 페이지가 오류 없이 렌더링되는지 (모바일 390px·데스크톱 둘 다).
test("시드된 선수 전원의 상세 페이지가 렌더링된다", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/players");
  // 목록은 Suspense 로 스트리밍되므로 카드가 나올 때까지 기다린다
  await expect(page.locator('main a[href^="/players/"]').first()).toBeVisible();
  const hrefs = await page.locator('main a[href^="/players/"]').evaluateAll((as) => [
    ...new Set(as.map((a) => a.getAttribute("href")!).filter((h) => /^\/players\/[a-z0-9-]+$/.test(h))),
  ]);
  expect(hrefs.length).toBeGreaterThanOrEqual(20);

  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  for (const href of hrefs) {
    const res = await page.goto(href);
    expect(res?.status(), href).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }), href).toBeVisible();
    for (const title of ["핵심 지표", "커리어 타임라인", "스카우팅 리포트", "이슈 · 논란 아카이브", "최근 5경기 기록"]) {
      await expect(page.getByRole("heading", { level: 2, name: title }), `${href} ${title}`).toBeVisible();
    }
    // 추정가치 자리는 항상 "추정치" 라벨과 함께
    await expect(page.getByText("추정치", { exact: true }).first(), href).toBeVisible();
    // 사진 또는 이니셜 아바타 중 하나
    const photo = page.locator("figure img, figure [role=img]");
    await expect(photo.first(), href).toBeVisible();
    // 페이지가 가로로 넘치지 않는다 (표·차트만 자체 스크롤)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, href).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("사진이 있으면 촬영자·라이선스·원본 링크 캡션이 붙는다", async ({ page }) => {
  await page.goto("/players/david-raya");
  const caption = page.locator("figure figcaption").first();
  await expect(caption).toContainText("사진:");
  await expect(caption.getByRole("link", { name: /Wikimedia Commons/ })).toHaveAttribute("href", /commons\.wikimedia\.org/);
  await expect(caption).toContainText(/CC/);
});

test("사진이 없는 선수는 이니셜 아바타", async ({ page }) => {
  await page.goto("/players/cole-palmer");
  await expect(page.getByRole("img", { name: /이니셜 아바타/ })).toBeVisible();
});

test("없는 선수는 찾을 수 없음 화면", async ({ page }) => {
  await page.goto("/players/no-such-player");
  await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없습니다" })).toBeVisible();
});

test("검색하면 결과 목록이 나온다", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox").last();
  await search.fill("파머");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/players\?q=/);
  await expect(page.getByRole("link", { name: /콜 파머/ })).toBeVisible();
});

test("근거 보기·용어 툴팁은 키보드로 쓸 수 있다", async ({ page }) => {
  await page.goto("/players/martin-odegaard");
  const term = page.getByRole("link", { name: "기대득점" }).first();
  await term.focus();
  await expect(page.getByRole("tooltip").filter({ hasText: "기대득점" }).first()).toBeVisible();
  await expect(term).toHaveAttribute("href", "/glossary#xg");
});

test("주요 메뉴 페이지가 열린다", async ({ page }) => {
  for (const [href, h1] of [
    ["/compare", "선수 비교"],
    ["/issues", "이슈 아카이브"],
    ["/value", "가성비 랭킹"],
    ["/glossary", "지표 사전"],
  ] as const) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
  }
});

test("홈의 오늘 경기에는 네이버 중계 링크가 있다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "오늘 경기" })).toBeVisible();
  await expect(page.getByRole("link", { name: /네이버 스포츠/ })).toHaveAttribute("href", /naver\.com/);
});
