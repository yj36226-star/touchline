import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Noto_Sans_KR, Space_Grotesk } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/layout/SiteChrome";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  preload: false,
});

// 로고 글자 전용 (머리 로고·홈 제호 "TOUCHLINE"). 경기장 전광판·안내판 느낌의 좁고 굵은 글꼴.
// Google Fonts 의 "Big Shoulders Display" 는 지금 "Big Shoulders" 한 가족(표시용 크기 축 포함)으로 합쳐져 있다.
// 라틴 글자 한 벌만 받는다 (2026-12-05 사용자 요청). 2026-12-07 중계 그래픽 시안으로 제목·큰 숫자에도 쓰려고 700·800·900 셋을 받는다.
const logoFont = Big_Shoulders({
  variable: "--font-logo-face",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Touchline — 프리미어리그 선수 스카우팅 리포트",
    template: "%s · Touchline",
  },
  description: "프리미어리그 선수 한 명을 깊게 이해하는 한국어 분석 사이트. 배팅 광고 없음.",
  applicationName: "Touchline",
  appleWebApp: { capable: true, title: "Touchline", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#08080C",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      data-theme="night"
      suppressHydrationWarning
      className={`${notoSansKr.variable} ${spaceGrotesk.variable} ${logoFont.variable} h-full antialiased`}
    >
      <head>
        {/* 첫 그림 전에 저장된 밤/낮을 입힌다 (깜빡임 방지). 값은 day|night 둘 중 하나만 받는다 */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('tl-theme');if(t==='day'||t==='night')document.documentElement.dataset.theme=t}catch(e){}",
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:text-bg focus:px-4 focus:py-3 "
        >
          본문으로 건너뛰기
        </a>
        <SiteHeader />
        <main id="main" className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-2 px-2 pb-2 lg:pt-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
