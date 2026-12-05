import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR, Space_Grotesk } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  preload: false,
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "플레이어 렌즈 — 프리미어리그 선수 스카우팅 리포트",
    template: "%s · 플레이어 렌즈",
  },
  description: "프리미어리그 선수 한 명을 깊게 이해하는 한국어 분석 사이트. 광고 없음.",
  applicationName: "플레이어 렌즈",
  appleWebApp: { capable: true, title: "플레이어 렌즈", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0E1726",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} ${spaceGrotesk.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-3 focus:text-ink"
        >
          본문으로 건너뛰기
        </a>
        <SiteHeader />
        <main id="main" className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
