import { defineConfig, devices } from "@playwright/test";

// 주요 페이지 스모크 테스트 (CLAUDE.md 5장). 모바일 390px + 데스크톱.
// 작업 폴더(worktree)가 여럿이면 3000 번을 다른 폴더 서버가 쓰고 있을 수 있다 → E2E_PORT 로 바꾼다.
const port = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
