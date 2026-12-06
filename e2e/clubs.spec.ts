import { expect, test } from "@playwright/test";

const CLUBS = [
  ["/clubs/arsenal", "아스널"],
  ["/clubs/chelsea", "첼시"],
  ["/clubs/liverpool", "리버풀"],
  ["/clubs/manchester-city", "맨체스터 시티"],
  ["/clubs/manchester-united", "맨체스터 유나이티드"],
  ["/clubs/tottenham-hotspur", "토트넘 홋스퍼"],
] as const;

// 구단 페이지 스모크 (docs/design/club-page.md). 모바일 390px·데스크톱 둘 다.
test("빅6 구단 페이지가 섹션·선수단·순위와 함께 렌더링된다 (선수 자료가 아직 없는 구단도 깨지지 않음)", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [href, name] of CLUBS) {
    const res = await page.goto(href);
    expect(res?.status(), href).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }), href).toHaveText(
      name,
    );
    for (const title of [
      "이 팀을 읽는 단서",
      /^선수단 \d+명$/,
      "기준·출처",
    ]) {
      await expect(
        page.getByRole("heading", { level: 2, name: title }),
        `${href} ${title}`,
      ).toBeVisible();
    }
    for (const title of ["순위", "최근 경기"]) {
      await expect(
        page.getByRole("heading", { level: 3, name: title }),
        `${href} ${title}`,
      ).toBeVisible();
    }
    // 선수 자료가 들어온 구단만 선수단 세부를 본다 (토트넘·맨시티는 data 가 넣는 중: 0명이면 빈 상태 문구)
    const squadTitle =
      (await page
        .getByRole("heading", { level: 2, name: /^선수단 \d+명$/ })
        .textContent()) ?? "";
    const squadCount = Number(squadTitle.match(/\d+/)?.[0] ?? 0);
    if (squadCount === 0) {
      await expect(
        page.getByText("선수단 정보를 준비하고 있습니다."),
        href,
      ).toBeVisible();
    } else {
      // 포지션 탭 5개(전체·골키퍼·수비수·미드필더·공격수), 전체는 상위 10명까지
      for (const pos of ["전체", "골키퍼", "수비수", "미드필더", "공격수"]) {
        await expect(page.getByRole("tab", { name: new RegExp(`^${pos}`) }), `${href} ${pos}`).toBeVisible();
      }
      expect(await page.locator("section#squad tbody tr").count(), href).toBeLessThanOrEqual(10);
      await page.getByRole("tab", { name: /^수비수/ }).click();
      await expect(page.getByRole("tab", { name: /^수비수/ })).toHaveAttribute("aria-selected", "true");
      // 선수단 선수 이름은 선수 상세로 링크
      await expect(
        page.locator('section#squad a[href^="/players/"]').first(),
        href,
      ).toBeVisible();
    }
    // 구단 지표·이슈는 탭으로 번갈아 본다
    await expect(page.getByRole("tab", { name: "구단 지표" }), href).toBeVisible();
    await page.getByRole("tab", { name: /^소속 선수 이슈/ }).click();
    await expect(page.getByRole("tabpanel", { name: /소속 선수 이슈/ }), href).toBeVisible();
    // 순위표: 이 구단 행 표시 + 자체 계산 안내
    await expect(
      page.locator('tr[aria-current="true"]').first(),
      href,
    ).toContainText(name);
    await expect(
      page.getByText("공식 순위와 다를 수 있습니다").first(),
      href,
    ).toBeVisible();
    // 바로가기 띠
    await expect(
      page.getByRole("navigation", { name: "구단 페이지 바로가기" }),
      href,
    ).toBeVisible();
    // 머리말 이미지는 저장소 안 구단 엠블럼만 (2026-12-05 사용자 결정, 리그 로고·외부 주소 금지)
    const headerImgs = await page
      .locator("section#club img")
      .evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
    expect(headerImgs.length, href).toBeGreaterThan(0);
    for (const src of headerImgs)
      expect(src, href).toMatch(/^\/crests\/[A-Z]{3}\.svg$/);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, href).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("구단 목록은 빅6 카드 6장이고 각 구단 페이지로 간다", async ({ page }) => {
  await page.goto("/clubs");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("구단");
  const cards = page.locator('main a[href^="/clubs/"]');
  await expect(cards).toHaveCount(6);
  await cards.first().click();
  await expect(page).toHaveURL(/\/clubs\/[a-z-]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("홈 순위 상위 5팀: 구단 페이지 링크는 빅6만, 최대 5개", async ({
  page,
}) => {
  await page.goto("/");
  const links = page.locator('#browse a[href^="/clubs/"]');
  expect(await links.count()).toBeLessThanOrEqual(5);
});

test("상단 내비에 구단 메뉴가 있다", async ({ page }) => {
  await page.goto("/clubs/arsenal");
  const nav = page.getByRole("navigation", { name: "주요 메뉴" });
  await expect(nav.getByRole("link", { name: "구단" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("선수 상세의 구단 이름은 구단 페이지로 링크된다", async ({ page }) => {
  await page.goto("/clubs/arsenal");
  const first = page.locator('section#squad a[href^="/players/"]').first();
  await first.click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.locator(
      'main section[aria-label="선수 기본 정보"] a[href="/clubs/arsenal"]',
    ),
  ).toBeVisible();
});

test("빅6 밖 구단 주소는 찾을 수 없음 화면과 빅6 링크", async ({ page }) => {
  await page.goto("/clubs/no-such-club");
  await expect(
    page.getByRole("heading", { name: "페이지를 찾을 수 없습니다" }),
  ).toBeVisible();
  await expect(page.locator('main a[href="/clubs/liverpool"]')).toBeVisible();
  await expect(
    page.locator('main a[href="/clubs/tottenham-hotspur"]'),
  ).toBeVisible();
  await expect(
    page.locator('main a[href="/clubs/manchester-city"]'),
  ).toBeVisible();
});
