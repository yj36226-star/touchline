import { expect, test } from "@playwright/test";

// 이용약관·개인정보처리방침 초안 스모크: 초안 배지, 차례, 운영자 확인 자리, 꼬리 링크, 개인 메일 없음, 모바일 넘침.
const pages = [
  { path: "/privacy", h1: "개인정보처리방침", other: "/terms" },
  { path: "/terms", h1: "이용약관", other: "/privacy" },
];

for (const p of pages) {
  test(`약관: ${p.h1} 초안이 열리고 배지·차례·자리 표시가 있다`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(p.path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);
    await expect(page.getByRole("note").filter({ hasText: "초안 — 공개 전 운영자 확인 필요" })).toBeVisible();
    // noindex 는 하지 않는다
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);

    // 차례 링크는 본문 칸으로 이어진다
    const toc = page.getByRole("navigation", { name: "차례" }).getByRole("link");
    expect(await toc.count()).toBeGreaterThanOrEqual(7);
    const first = await toc.first().getAttribute("href");
    await expect(page.locator(first ?? "#none")).toHaveCount(1);

    // 운영자 확인 자리는 남기고, 메일 주소는 본문에 없다
    const main = page.locator("main");
    await expect(main.getByText(/운영자 이름 — 사용자 확인 필요/)).toBeVisible();
    expect(await main.innerText()).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);

    await expect(main.getByRole("link", { name: p.other === "/terms" ? "이용약관" : "개인정보처리방침" }).last()).toHaveAttribute("href", p.other);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("약관: 꼬리 맨 아래 줄에 이용약관·개인정보처리방침 링크(터치 44px)", async ({ page }) => {
  await page.goto("/sources");
  const nav = page.getByRole("contentinfo").getByRole("navigation", { name: "약관" });
  for (const [name, href] of [
    ["이용약관", "/terms"],
    ["개인정보처리방침", "/privacy"],
  ]) {
    const link = nav.getByRole("link", { name });
    await expect(link).toHaveAttribute("href", href);
    expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await nav.getByRole("link", { name: "개인정보처리방침" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
});
