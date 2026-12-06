import { randomBytes } from "node:crypto";
import { hashSync } from "@node-rs/argon2";
import { defineConfig, devices } from "@playwright/test";

// 주요 페이지 스모크 테스트 (CLAUDE.md 5장). 모바일 390px + 데스크톱.
// 작업 폴더(worktree)가 여럿이면 3000 번을 다른 폴더 서버가 쓰고 있을 수 있다 → E2E_PORT 로 바꾼다.
const port = Number(process.env.E2E_PORT ?? 3000);

// 운영자 로그인 e2e: 실행마다 새로 만든 시험용 비밀번호를 쓰고, 그 해시만 테스트 서버 환경 변수로 넘긴다.
// 실제 운영자 비밀번호·해시는 쓰지 않는다. 일꾼(worker)은 이 환경 변수를 물려받아 같은 비밀번호를 쓴다.
process.env.E2E_ADMIN_PASSWORD ??= `e2e-${randomBytes(12).toString("hex")}`;
const adminHash = Buffer.from(hashSync(process.env.E2E_ADMIN_PASSWORD)).toString("base64");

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
    // 운영자 해시를 넘겨야 하므로 이미 떠 있는 서버를 다시 쓰지 않는다 (E2E_PORT 를 비워 둘 것)
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ADMIN_PASSWORD_HASH: adminHash, ADMIN_NAME: "e2e 운영자" },
  },
});
