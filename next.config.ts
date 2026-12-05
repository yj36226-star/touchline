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
  // 선수 사진: 위키미디어 커먼즈 썸네일을 브라우저가 바로 받는다 (최적화 서버를 거치지 않음).
  // 최적화 서버가 여러 페이지의 사진을 한꺼번에 커먼즈에서 받아 오면 upload.wikimedia.org 가 429 를 돌려줬다.
  // 주소는 lib/view-models/photo.ts commonsImageSrc 가 커먼즈 호스트만 통과시키고 표준 폭 썸네일로 맞춘다.
  // remotePatterns 를 두지 않아 /_next/image 는 외부 주소를 받지 않는다.
  images: {
    unoptimized: true,
  },
  // 운영자 화면은 검색에 나오지 않게 (Phase 9). 페이지 메타 noindex 에 더해 머리글로도 알린다.
  async headers() {
    return [{ source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }];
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
