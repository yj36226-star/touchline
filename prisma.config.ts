import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// CLAUDE.md 3장: 환경 변수는 .env.local 만 사용한다.
config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx scripts/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
