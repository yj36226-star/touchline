import { expect, test } from "@playwright/test";

test("홈이 한국어로 렌더링된다", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Touchline");
});
