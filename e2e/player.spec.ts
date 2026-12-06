import { expect, test, type Page } from "@playwright/test";

/** /players 목록의 선수 상세 주소 전부 (시드 데이터가 바뀌어도 특정 선수에 의존하지 않게) */
async function playerHrefs(page: Page): Promise<string[]> {
  await page.goto("/players");
  // 목록은 Suspense 로 스트리밍되므로 카드가 나올 때까지 기다린다
  await expect(page.locator('main a[href^="/players/"]').first()).toBeVisible();
  return page
    .locator('main a[href^="/players/"]')
    .evaluateAll((as) => [
      ...new Set(
        as
          .map((a) => a.getAttribute("href")!)
          .filter((h) => /^\/players\/[a-z0-9-]+$/.test(h)),
      ),
    ]);
}

/** 조건에 맞는 첫 선수 페이지로 간다. 없으면 null */
async function findPlayer(
  page: Page,
  hrefs: string[],
  match: (page: Page) => Promise<boolean>,
): Promise<string | null> {
  for (const href of hrefs) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (await match(page)) return href;
  }
  return null;
}

const photoLocator = (page: Page) => page.locator("main figure img").first();
const avatarLocator = (page: Page) =>
  page.getByRole("img", { name: /이름 머리글자 그림/ });

// 선수 상세 스모크: 시드된 선수 전원의 상세 페이지가 오류 없이 렌더링되는지 (모바일 390px·데스크톱 둘 다).
test("시드된 선수 전원의 상세 페이지가 렌더링된다", async ({ page }) => {
  test.setTimeout(600_000);
  const hrefs = await playerHrefs(page);
  expect(hrefs.length).toBeGreaterThanOrEqual(20);

  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  for (const href of hrefs) {
    const res = await page.goto(href);
    expect(res?.status(), href).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }), href).toBeVisible();
    for (const title of [
      "핵심 지표",
      "커리어 흐름",
      "선수 평가",
      "이슈 · 논란 모음",
      "최근 5경기 기록",
    ]) {
      await expect(
        page.getByRole("heading", { level: 2, name: title }),
        `${href} ${title}`,
      ).toBeVisible();
    }
    // 추정가치 자리는 항상 "추정치" 라벨과 함께, 공식 승인 전이라 "시안"도
    await expect(
      page.getByText("추정치", { exact: true }).first(),
      href,
    ).toBeVisible();
    await expect(
      page.getByText("시안", { exact: true }).first(),
      href,
    ).toBeVisible();
    // 분석이 연결돼 "분석 준비 중" 자리가 남지 않는다 (데이터가 없으면 "정보 없음"과 이유)
    await expect(page.getByText("분석 준비 중"), href).toHaveCount(0);
    // 사진 또는 이니셜 아바타 중 하나
    const photo = page.locator("figure img, figure [role=img]");
    await expect(photo.first(), href).toBeVisible();
    // 페이지가 가로로 넘치지 않는다 (표·차트만 자체 스크롤)
    // (모바일 에뮬레이션에서는 넘치면 innerWidth 도 함께 커지므로 clientWidth 와 비교한다)
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, href).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("사진이 있으면 촬영자·라이선스·원본 링크 캡션이 붙고 커먼즈 썸네일을 직접 받는다", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const href = await findPlayer(
    page,
    await playerHrefs(page),
    async (p) => (await photoLocator(p).count()) > 0,
  );
  test.skip(href === null, "사진이 있는 선수가 없음");
  // 이미지 최적화 서버를 거치지 않는다 (여러 페이지가 한꺼번에 커먼즈에 몰려 429 를 받던 문제)
  await expect(photoLocator(page)).toHaveAttribute(
    "src",
    /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//,
  );
  const caption = page.locator("main figure figcaption").first();
  await expect(caption).toContainText("사진:");
  await expect(
    caption.getByRole("link", { name: /Wikimedia Commons/ }),
  ).toHaveAttribute("href", /commons\.wikimedia\.org/);
  // 라이선스 이름 (CC0·CC BY·CC BY-SA·퍼블릭 도메인 중 하나)
  await expect(caption).toContainText(/CC|Public domain/i);
});

test("사진이 없는 선수는 이니셜 아바타", async ({ page }) => {
  test.setTimeout(300_000);
  // 시드에 사진 없는 선수가 없으면 건너뛴다 (아바타 렌더링은 components/player/sections.test.ts 단위 테스트가 확인)
  const href = await findPlayer(
    page,
    await playerHrefs(page),
    async (p) => (await avatarLocator(p).count()) > 0,
  );
  test.skip(href === null, "사진이 없는 선수가 없음");
  await expect(avatarLocator(page)).toBeVisible();
  await expect(page.locator("main figure figcaption").first()).toContainText(
    "이니셜",
  );
});

test("추정가치의 계산 방법 링크는 공개 페이지로 간다", async ({ page }) => {
  const [first] = await playerHrefs(page);
  await page.goto(first);
  const link = page.getByRole("link", { name: "계산 방법" }).first();
  await expect(link).toHaveAttribute("href", "/value/method");
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "추정가치 계산 방법",
  );
  await expect(
    page.getByRole("heading", { level: 2, name: /공식/ }),
  ).toBeVisible();
  await expect(
    page.locator("main").getByText("시안", { exact: true }).first(),
  ).toBeVisible();
});

test("없는 선수는 찾을 수 없음 화면", async ({ page }) => {
  await page.goto("/players/no-such-player");
  await expect(
    page.getByRole("heading", { name: "페이지를 찾을 수 없습니다" }),
  ).toBeVisible();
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
  const [first] = await playerHrefs(page);
  await page.goto(first);
  const term = page.locator('main a[href="/glossary#xg"]').first();
  await term.focus();
  await expect(
    page.getByRole("tooltip").filter({ hasText: "기대득점" }).first(),
  ).toBeVisible();
  // "근거 보기" 펼침은 키보드(Enter)로 열린다
  const summary = page.locator("main details > summary").first();
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("main details").first()).toHaveAttribute(
    "open",
    "",
  );
});

test("주요 메뉴 페이지가 열린다", async ({ page }) => {
  for (const [href, h1] of [
    ["/clubs", "구단"],
    ["/compare", "선수비교"],
    ["/issues", "이슈모음"],
    ["/value/method", "추정가치 계산 방법"],
    ["/glossary", "지표사전"],
  ] as const) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(h1);
  }
});

test("홈의 오늘 경기에는 네이버 중계 링크가 있다", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 2, name: "오늘의 프리미어리그 경기" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /네이버 스포츠/ }),
  ).toHaveAttribute("href", /naver\.com/);
});

test("홈 구성(시안 B): 검색 → 오늘 경기 → 구단별 선수 둘러보기 → 이번 주 주목할 선수 → 출전시간", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.locator("section#featured").getByText("선정 기준").first(),
  ).toBeVisible();
  await expect(
    page.locator("section#featured").getByText("분석 준비 중"),
  ).toHaveCount(0);
  const ids = await page
    .locator("main section[id]")
    .evaluateAll((els) => els.map((el) => el.id));
  expect(
    ids.filter((id) => ["today", "browse", "featured", "sample"].includes(id)),
  ).toEqual(["today", "browse", "featured", "sample"]);
  // 검색창은 구단 둘러보기보다 위에 있다
  const searchY = (await page
    .locator("main")
    .getByRole("searchbox")
    .first()
    .boundingBox())!.y;
  const browseY = (await page.locator("section#browse").boundingBox())!.y;
  expect(searchY).toBeLessThan(browseY);
  // 구단 둘러보기는 빅6 순위표, 구단 이름이 구단 페이지로 간다
  await expect(page.locator('section#browse a[href^="/clubs/"]')).toHaveCount(
    6,
  );
});

test("홈: 프리미어리그 순위 20팀(빅6만 링크) + 최근 경기 결과 + 예정 경기", async ({
  page,
}) => {
  await page.goto("/");
  const rows = page.locator("section#browse tbody tr");
  await expect(rows).toHaveCount(20);
  await expect(
    page.locator("section#browse").getByRole("columnheader", { name: "경기" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "프리미어리그 순위" }),
  ).toBeVisible();
  const results = page.locator("section#results");
  await expect(
    results.getByRole("heading", { level: 2, name: "최근 경기 결과" }),
  ).toBeVisible();
  await expect(results.locator("li").first()).toContainText(/\d+–\d+/);
  const upcoming = page.locator("section#upcoming");
  await expect(
    upcoming.getByRole("heading", { level: 2, name: "예정 경기" }),
  ).toBeVisible();
  await expect(upcoming.locator("li").first().locator("time")).toHaveText(
    /^\d{2}:\d{2}$/,
  );
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("근거 모두 펼치기 버튼 하나로 선수 화면의 근거를 한꺼번에 열고 닫는다", async ({
  page,
}) => {
  const [first] = await playerHrefs(page);
  await page.goto(first);
  const button = page.getByRole("button", { name: "근거 모두 펼치기" });
  await expect(button).toBeVisible();
  const details = page.locator("main details[data-evidence]");
  const total = await details.count();
  expect(total).toBeGreaterThan(3);
  await button.click();
  await expect(page.locator("main details[data-evidence][open]")).toHaveCount(
    total,
  );
  await page.getByRole("button", { name: "근거 모두 접기" }).click();
  await expect(page.locator("main details[data-evidence][open]")).toHaveCount(
    0,
  );
});

test("가성비 순위는 삭제됐다: 메뉴·홈·사이트 안 링크가 없고 /value 는 찾을 수 없음", async ({
  page,
}) => {
  for (const path of ["/", "/value/method", "/glossary"]) {
    await page.goto(path);
    await expect(page.locator('a[href="/value"]'), path).toHaveCount(0);
    await expect(
      page
        .getByRole("navigation", { name: "주요 메뉴" })
        .getByRole("link", { name: "가성비 순위" }),
    ).toHaveCount(0);
  }
  await page.goto("/");
  await expect(page.locator("section#value-top")).toHaveCount(0);
  const res = await page.goto("/value");
  expect(res?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "페이지를 찾을 수 없습니다" }),
  ).toBeVisible();
});

test("상단 메뉴 순서: 구단 → 선수 → 선수 비교 → 이슈 모음 → 게시판 → 승부예측 (지표사전은 메뉴에 없음)", async ({
  page,
}) => {
  await page.goto("/glossary");
  const labels = await page
    .getByRole("navigation", { name: "주요 메뉴" })
    .getByRole("link")
    .allTextContents();
  expect(labels.map((t) => t.trim())).toEqual([
    "구단",
    "선수",
    "선수비교",
    "이슈모음",
    "게시판",
    "승부예측",
  ]);
});
