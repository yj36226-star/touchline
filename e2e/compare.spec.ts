import { expect, test, type Page } from "@playwright/test";

// 선수 비교 스모크 (/compare?a=&b=). 특정 선수 이름에 기대지 않고 화면의 목록·추천 링크로 고른다.

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("두 선수를 골라 지표별 비교(가운데 지표 이름)·기준을 본다", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/compare");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("선수비교");
  await expect(page.getByText("준비 중")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "두 선수를 골라 주세요" }),
  ).toBeVisible();

  // 첫 번째 선수를 이름으로 검색해 고르면 바로 다시 불러온다 → 같은 포지션 추천
  const first = page.getByRole("combobox", { name: "첫 번째 선수" });
  await first.fill("사카");
  await page.getByRole("option", { name: /부카요 사카/ }).click();
  await expect(page).toHaveURL(/\/compare\?a=bukayo-saka/);
  await expect(
    page.getByRole("heading", { name: "비교할 선수를 한 명 더 골라 주세요" }),
  ).toBeVisible();
  await page
    .locator('main a[href^="/compare?a="][href*="&b="]')
    .first()
    .click();
  await expect(page).toHaveURL(/\/compare\?a=[^&]+&b=[^&]+/);

  await expect(
    page.getByRole("heading", { level: 2, name: "지표별 비교" }),
  ).toBeVisible();
  // 방사형 그래프는 없고, 지표 이름이 두 선수 값 사이 가운데에 있다
  await expect(page.locator("section#radar")).toHaveCount(0);
  const mid = page.locator("section#metrics li h3").first();
  const midBox = (await mid.boundingBox())!;
  const rowBox = (await page
    .locator("section#metrics li")
    .first()
    .boundingBox())!;
  expect(
    Math.abs(midBox.x + midBox.width / 2 - (rowBox.x + rowBox.width / 2)),
  ).toBeLessThan(40);
  await expect(
    page.getByRole("button", { name: "이 비교 링크 복사" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "비교 기준" }),
  ).toBeVisible();
  // 기준 표기: 최소 출전시간 + 90분당
  const basis = page.locator("section#basis");
  await expect(basis).toContainText("최소 출전시간");
  await expect(basis).toContainText("90분당");
  // 두 선수 카드: 출전시간 표기 + 선수 상세 링크
  const sides = page
    .getByRole("region", { name: "비교하는 두 선수" })
    .locator("article");
  await expect(sides).toHaveCount(2);
  for (const side of await sides.all()) {
    await expect(side).toContainText(
      /이번 시즌 [\d,]+분 출전|이번 시즌 기록 없음/,
    );
    await expect(side.locator('a[href^="/players/"]')).toBeVisible();
  }
  // 지표 행마다 두 선수 칸
  const rows = page.locator("section#metrics li");
  expect(await rows.count()).toBeGreaterThan(3);
  // 두 번째 목록은 같은 포지션만이라는 안내
  await expect(page.getByText(/같은 .+만 보여 줍니다\./)).toBeVisible();
  // 터치 영역 44px 이상: 비교하기 버튼, 선택 상자
  for (const el of [
    page.getByRole("button", { name: "비교하기" }),
    page.getByRole("combobox", { name: "첫 번째 선수" }),
    page.getByRole("combobox", { name: "두 번째 선수" }),
  ]) {
    const box = await el.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("다른 포지션을 고르면 이유와 함께 안내한다", async ({ page }) => {
  await page.goto("/compare?a=david-raya&b=viktor-gyokeres"); // 골키퍼 vs 공격수
  await expect(
    page.getByRole("heading", { name: "포지션이 달라 비교하지 않습니다" }),
  ).toBeVisible();
  await expect(page.getByText(/포지션마다 보는 지표와 비교군/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "지표별 비교" })).toHaveCount(
    0,
  );
  await noOverflow(page);
});

test("없는 선수 주소와 같은 선수 두 번은 안내 문구", async ({ page }) => {
  await page.goto("/compare?a=no-such-player&b=also-none");
  await expect(
    page.getByRole("heading", { name: "선수를 찾을 수 없습니다" }),
  ).toBeVisible();
  await page.goto("/compare?a=bukayo-saka&b=bukayo-saka");
  await expect(
    page.getByRole("heading", { name: "같은 선수를 두 번 골랐습니다" }),
  ).toBeVisible();
});

test("선수 상세의 '다른 선수와 비교하기'는 그 선수를 고른 비교 화면으로 간다", async ({
  page,
}) => {
  await page.goto("/clubs/arsenal");
  await page.locator('section#squad a[href^="/players/"]').first().click();
  await page.waitForURL(/\/players\/[^/]+$/);
  const slug = new URL(page.url()).pathname.split("/").pop();
  await page.getByRole("link", { name: "다른 선수와 비교하기" }).click();
  await expect(page).toHaveURL(new RegExp(`/compare\\?a=${slug}$`));
  await expect(page.locator('input[type="hidden"][name="a"]')).toHaveValue(
    slug!,
  );
});

test("검색 칸: 영문·구단으로도 찾고, 비교한 기록이 '최근 비교'에 남는다", async ({
  page,
}) => {
  await page.goto("/compare");
  const first = page.getByRole("combobox", { name: "첫 번째 선수" });
  await first.fill("odegaard");
  await expect(
    page.getByRole("option", { name: /마르틴 외데고르/ }),
  ).toBeVisible();
  await first.press("Enter");
  await expect(page).toHaveURL(/\/compare\?a=martin-odegaard/);
  const second = page.getByRole("combobox", { name: "두 번째 선수" });
  await second.fill("첼시");
  await page.getByRole("option", { name: /콜 파머/ }).click();
  await expect(page).toHaveURL(/a=martin-odegaard&b=cole-palmer/);
  await expect(
    page.getByRole("heading", { level: 2, name: "지표별 비교" }),
  ).toBeVisible();
  // 다시 들어오면 최근 비교 바로 가기, 빈 검색 칸에는 최근 고른 선수
  await page.goto("/compare");
  await expect(
    page.getByRole("link", { name: /마르틴 외데고르\s*vs\s*콜 파머/ }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "첫 번째 선수" }).click();
  await expect(page.getByText("최근 고른 선수")).toBeVisible();
  // 기록 지우기
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "기록 지우기" }).click();
  await expect(page.getByRole("heading", { name: "최근 비교" })).toHaveCount(0);
});
