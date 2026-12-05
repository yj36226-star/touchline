import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // AGENTS.md 는 "CLAUDE.md 를 읽어라" 한 줄만 둔다 (CLAUDE.md 14장).
  // next dev 가 AGENTS.md 에 블록을 자동으로 다시 쓰지 않게 끈다.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
