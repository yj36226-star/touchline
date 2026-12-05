// PWA manifest (CLAUDE.md 2장: 웹 먼저, 반응형 + PWA)
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "플레이어 렌즈 — 프리미어리그 선수 스카우팅 리포트",
    short_name: "플레이어 렌즈",
    description: "프리미어리그 선수 한 명을 깊게 이해하는 한국어 분석 사이트. 광고 없음.",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F5F6F2",
    theme_color: "#0E1726",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
