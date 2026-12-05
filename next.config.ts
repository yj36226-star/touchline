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
  // 선수 사진: 위키미디어 커먼즈 파일만 next/image 로 최적화한다 (CLAUDE.md 2장 사진 규칙).
  // DB 의 Photo.imageUrl 은 upload.wikimedia.org(원본) 또는 thumb.wikimedia.org(썸네일) 의 /wikipedia/commons/ 경로다.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/commons/**" },
      { protocol: "https", hostname: "thumb.wikimedia.org", pathname: "/wikipedia/commons/**" },
    ],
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
