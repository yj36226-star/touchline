// 운영자 화면 묶음 (/admin, Phase 9 운영자 시안 A 관제 보드).
// 공개 화면과 헷갈리지 않게: 공개 머리·꼬리를 감추고(globals.css [data-admin-shell]) 맨 위 주황 띠 + "운영" 배지.
// 주소는 메뉴·검색에 나오지 않는다: noindex(여기) + X-Robots-Tag 머리글(next.config.ts).
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "운영", template: "%s · 운영 · Touchline" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div data-admin-shell className="flex flex-col gap-2">
      <p className="m-0 -mx-2 bg-warn px-4 py-1.5 text-center text-[13px] font-bold text-on-accent">
        운영자 화면 · 공개 화면이 아닙니다 · 모든 처리는 누가·언제·왜 기록됩니다
      </p>
      {children}
    </div>
  );
}
