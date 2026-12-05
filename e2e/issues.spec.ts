import { expect, test } from "@playwright/test";

// 이슈 모음 스모크 (/issues). 이슈가 0건이어도(공식 발표·확인된 사실만 수동 등록) 화면이 자연스러워야 한다.

test("이슈 모음: 0건이면 안내 문구, 있으면 구단·상태 거르기와 출처 링크", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/issues");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("이슈 모음");
  await expect(page.getByText("준비 중")).toHaveCount(0);

  const empty = page.getByRole("heading", { level: 2, name: "등록된 이슈가 아직 없습니다" });
  if (await empty.isVisible()) {
    await expect(page.getByText("공식 발표나 확인된 사실만")).toBeVisible();
  } else {
    // 구단 7개(전체 + 빅6) · 상태 3개 · 정렬 2개
    await expect(page.getByRole("navigation", { name: "구단 (선수 현재 소속)" }).getByRole("link")).toHaveCount(7);
    await expect(page.getByRole("navigation", { name: "상태" }).getByRole("link")).toHaveCount(3);
    // 각 항목: 상태 배지 + 날짜 + 선수 링크 + 출처 링크(새 탭)
    const first = page.locator("section#issues article").first();
    await expect(first).toContainText(/진행 중|종결/);
    await expect(first).toContainText(/\d{4}\.\d{2}\.\d{2}/);
    await expect(first.locator('a[href^="/players/"]')).toBeVisible();
    await expect(first.locator('a[target="_blank"]')).toHaveAttribute("rel", /noopener/);
    // 거르기는 주소로
    await page.getByRole("navigation", { name: "상태" }).getByRole("link", { name: /^종결/ }).click();
    await expect(page).toHaveURL(/status=closed/);
    await expect(page.getByRole("navigation", { name: "상태" }).locator('[aria-current="page"]')).toContainText("종결");
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("이슈 모음: 모르는 거르기 값은 무시하고 깨지지 않는다", async ({ page }) => {
  const res = await page.goto("/issues?club=%3Cscript%3E&status=rumor&sort=zzz");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("이슈 모음");
});
