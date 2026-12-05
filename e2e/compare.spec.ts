import { expect, test, type Page } from "@playwright/test";

// 선수 비교 스모크 (/compare?a=&b=). 특정 선수 이름에 기대지 않고 화면의 목록·추천 링크로 고른다.

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("두 선수를 골라 지표별 비교·겹친 방사형 그래프·기준을 본다", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/compare");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("선수 비교");
  await expect(page.getByText("준비 중")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "두 선수를 골라 주세요" })).toBeVisible();

  // 첫 번째 선수만 골라 제출 → 같은 포지션 추천
  await page.getByLabel("첫 번째 선수", { exact: true }).selectOption({ index: 1 });
  await page.getByRole("button", { name: "비교하기" }).click();
  await expect(page).toHaveURL(/\/compare\?a=[^&]+/);
  await expect(page.getByRole("heading", { name: "비교할 선수를 한 명 더 골라 주세요" })).toBeVisible();
  await page.locator('main a[href^="/compare?a="][href*="&b="]').first().click();
  await expect(page).toHaveURL(/\/compare\?a=[^&]+&b=[^&]+/);

  await expect(page.getByRole("heading", { level: 2, name: "지표별 비교" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /맞춤 방사형 그래프$/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "비교 기준" })).toBeVisible();
  // 기준 표기: 최소 출전시간 + 90분당
  const basis = page.locator("section#basis");
  await expect(basis).toContainText("최소 출전시간");
  await expect(basis).toContainText("90분당");
  // 두 선수 카드: 출전시간 표기 + 선수 상세 링크
  const sides = page.getByRole("region", { name: "비교하는 두 선수" }).locator("article");
  await expect(sides).toHaveCount(2);
  for (const side of await sides.all()) {
    await expect(side).toContainText(/이번 시즌 [\d,]+분 출전|이번 시즌 기록 없음/);
    await expect(side.locator('a[href^="/players/"]')).toBeVisible();
  }
  // 지표 행마다 두 선수 칸
  const rows = page.locator("section#metrics li");
  expect(await rows.count()).toBeGreaterThan(3);
  // 두 번째 목록은 같은 포지션만이라는 안내
  await expect(page.getByText(/같은 .+만 보여 줍니다\./)).toBeVisible();
  // 터치 영역 44px 이상: 비교하기 버튼, 선택 상자
  for (const el of [page.getByRole("button", { name: "비교하기" }), page.getByLabel("첫 번째 선수", { exact: true }), page.getByLabel("두 번째 선수", { exact: true })]) {
    const box = await el.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("다른 포지션을 고르면 이유와 함께 안내한다", async ({ page }) => {
  await page.goto("/compare");
  const options = await page.getByLabel("첫 번째 선수", { exact: true }).locator("option").evaluateAll((els) =>
    els.map((e) => ({ value: (e as HTMLOptionElement).value, text: e.textContent ?? "" })),
  );
  const gk = options.find((o) => o.value && o.text.endsWith("골키퍼"));
  const fwd = options.find((o) => o.value && /공격수|스트라이커|센터포워드/.test(o.text) && !o.text.endsWith("골키퍼"));
  expect(gk && fwd).toBeTruthy();
  await page.goto(`/compare?a=${gk!.value}&b=${fwd!.value}`);
  await expect(page.getByRole("heading", { name: "포지션이 달라 비교하지 않습니다" })).toBeVisible();
  await expect(page.getByText(/포지션마다 보는 지표와 비교군/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "지표별 비교" })).toHaveCount(0);
  await noOverflow(page);
});

test("없는 선수 주소와 같은 선수 두 번은 안내 문구", async ({ page }) => {
  await page.goto("/compare?a=no-such-player&b=also-none");
  await expect(page.getByRole("heading", { name: "선수를 찾을 수 없습니다" })).toBeVisible();
  await page.goto("/compare");
  const first = await page.getByLabel("첫 번째 선수", { exact: true }).locator("option").nth(1).getAttribute("value");
  await page.goto(`/compare?a=${first}&b=${first}`);
  await expect(page.getByRole("heading", { name: "같은 선수를 두 번 골랐습니다" })).toBeVisible();
});

test("선수 상세의 '다른 선수와 비교하기'는 그 선수를 고른 비교 화면으로 간다", async ({ page }) => {
  await page.goto("/clubs/arsenal");
  await page.locator('section#squad a[href^="/players/"]').first().click();
  await page.waitForURL(/\/players\/[^/]+$/);
  const slug = new URL(page.url()).pathname.split("/").pop();
  await page.getByRole("link", { name: "다른 선수와 비교하기" }).click();
  await expect(page).toHaveURL(new RegExp(`/compare\\?a=${slug}$`));
  await expect(page.getByLabel("첫 번째 선수", { exact: true })).toHaveValue(slug!);
});
