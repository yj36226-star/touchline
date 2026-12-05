import { expect, test, type Page } from "@playwright/test";

// 금액 원화 표시 검사 (2026-12-05 사용자 결정: 화면의 모든 금액은 원, €·£·"M" 단위 금지).
// 전 페이지(고정 페이지 + 구단 전체 + 선수 전체)의 글자·접근성 라벨에 유로·파운드 기호와
// "12M"·"850K" 같은 영어 금액 단위가 없는지 본다. 화면 폭과 무관한 검사라 데스크톱에서만 돈다.

const STATIC_PAGES = ["/", "/players", "/clubs", "/compare", "/issues", "/value/method", "/glossary"];

/** 금지 표기: 통화 기호, 숫자 바로 뒤 M·K 단위 (예: "€12M", "12 M", "850K") */
const FORBIDDEN = [/[€£]/, /\d\s?[MK]\b/];

/** 화면에 보이는 글자 + 숨은 툴팁 글자 + aria-label·title (스크립트·스타일 제외) */
async function pageText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll("script, style, noscript, template").forEach((n) => n.remove());
    const attrs = Array.from(document.querySelectorAll("[aria-label], [title]")).flatMap((el) => [
      el.getAttribute("aria-label") ?? "",
      el.getAttribute("title") ?? "",
    ]);
    return [body.textContent ?? "", ...attrs, document.title].join("\n");
  });
}

function offending(text: string): string[] {
  return FORBIDDEN.flatMap((re) => {
    const g = new RegExp(re.source, "g");
    return Array.from(text.matchAll(g)).map((m) => text.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, " "));
  });
}

async function linksUnder(page: Page, path: string, prefix: string): Promise<string[]> {
  await page.goto(path);
  const hrefs = await page.locator(`a[href^="${prefix}"]`).evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return Array.from(new Set(hrefs.map((h) => h.split("#")[0].split("?")[0]))).filter((h) => h.split("/").length === 3);
}

test.describe("금액은 원으로만 표시", () => {
  test.skip(({ isMobile }) => isMobile, "글자 검사라 데스크톱에서만");
  test.setTimeout(300_000);

  test("고정 페이지와 구단 페이지 전체", async ({ page }) => {
    const clubs = await linksUnder(page, "/clubs", "/clubs/");
    expect(clubs.length).toBeGreaterThanOrEqual(4);
    const bad: string[] = [];
    for (const path of [...STATIC_PAGES, ...clubs]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBeLessThan(400);
      bad.push(...offending(await pageText(page)).map((s) => `${path}: …${s}…`));
    }
    expect(bad).toEqual([]);
  });

  test("선수 상세 페이지 전체", async ({ page }) => {
    await page.route(/\.(png|jpe?g|webp|svg)(\?|$)/i, (r) => r.abort());
    const players = await linksUnder(page, "/players", "/players/");
    expect(players.length).toBeGreaterThan(50);
    const bad: string[] = [];
    for (const path of players) {
      const res = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(res?.status(), path).toBeLessThan(400);
      bad.push(...offending(await pageText(page)).map((s) => `${path}: …${s}…`));
    }
    expect(bad).toEqual([]);
  });

  test("금액 옆 환산 표기와 푸터 ECB 출처 링크", async ({ page }) => {
    // 가성비 순위 페이지(/value)는 2026-12-05 사용자 결정으로 삭제. 환산 표기는 계산 방법 페이지에서 확인한다.
    await page.goto("/value/method");
    await expect(page.getByText("환산 · ECB 기준환율 2026-12-04").first()).toBeVisible();
    // 출처 전체 목록은 꼬리가 아니라 /sources 페이지에 있다 (2026-12-05 사용자 요청).
    await page.goto("/sources");
    const ecb = page.getByRole("main").getByRole("link", { name: /유럽중앙은행\(ECB\) 기준환율/ });
    await expect(ecb).toHaveAttribute("href", /ecb\.europa\.eu/);
  });
});
