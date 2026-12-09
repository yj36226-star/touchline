"use client";
// 상단 내비. 현재 위치에 aria-current 를 붙이기 위해서만 클라이언트 컴포넌트로 둔다.
// usePathname 은 동적 경로의 앱 셸 프리렌더 때 값이 없으므로 SiteHeader 에서 Suspense 로 감싸고,
// 대체 화면으로 같은 링크(현재 위치 표시만 없음)를 보여준다.
import Link from "next/link";
import { usePathname } from "next/navigation";

// 순서: 구단 → 선수 → 선수 비교 → 이슈 모음 → 게시판 → 승부예측 (2026-12-07 사용자 요청: 메뉴가 많아 지표사전은 뺌, 푸터 링크로만 연다). 모바일 가로 스크롤 메뉴도 같은 목록을 쓴다.
export const NAV_ITEMS = [
  { href: "/clubs", label: "구단" },
  { href: "/players", label: "선수" },
  { href: "/compare", label: "선수비교" },
  { href: "/issues", label: "이슈모음" },
  // 게시판 결정: 시안 board/*.html
  { href: "/board", label: "게시판" },
  { href: "/predictions", label: "승부예측" },
] as const;

export function NavList({ pathname }: { pathname: string | null }) {
  return (
    // 좁은 화면: 한 줄 가로 스크롤(줄바꿈 없음, 사용자 결정 Q5). 넓은 화면은 로고 옆 한 줄
    <ul className="m-0 flex w-max list-none flex-nowrap gap-x-0.5 p-0 pr-2 text-[15px] xl:w-auto xl:pr-0">
      {NAV_ITEMS.map((item) => {
        const active =
          pathname !== null &&
          (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`tab-sk inline-flex min-h-11 items-center whitespace-nowrap px-2.5 font-bold xl:px-3 no-underline hover:text-ink ${active ? "bg-coral text-on-coral" : "text-ink-muted hover:bg-tile2"}`}
            >
              <span className="inline-block skew-x-[14deg]">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavLinks() {
  return <NavList pathname={usePathname()} />;
}
