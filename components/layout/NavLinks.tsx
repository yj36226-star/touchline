"use client";
// 상단 내비. 현재 위치에 aria-current 를 붙이기 위해서만 클라이언트 컴포넌트로 둔다.
// usePathname 은 동적 경로의 앱 셸 프리렌더 때 값이 없으므로 SiteHeader 에서 Suspense 로 감싸고,
// 대체 화면으로 같은 링크(현재 위치 표시만 없음)를 보여준다.
import Link from "next/link";
import { usePathname } from "next/navigation";

// 순서: 구단 → 선수 → 이슈 모음 → 지표 사전 (2026-12-05 사용자 요청). 모바일 가로 스크롤 메뉴도 같은 목록을 쓴다.
// "선수 비교"는 사용자가 순서에 넣지 않아 일단 맨 뒤에 둔다 (사용자 답 대기).
export const NAV_ITEMS = [
  { href: "/clubs", label: "구단" },
  { href: "/players", label: "선수" },
  { href: "/issues", label: "이슈 모음" },
  { href: "/glossary", label: "지표 사전" },
  { href: "/compare", label: "선수 비교" },
  // 게시판은 맨 뒤 (2026-12-05 게시판 결정, 시안 board/*.html)
  { href: "/board", label: "게시판" },
] as const;

export function NavList({ pathname }: { pathname: string | null }) {
  return (
    // 좁은 화면: 한 줄 가로 스크롤(줄바꿈 없음, 사용자 결정 Q5). 넓은 화면은 로고 옆 한 줄
    <ul className="m-0 flex w-max list-none flex-nowrap gap-x-0.5 p-0 pr-2 text-[15px] font-medium lg:w-auto lg:pr-0">
      {NAV_ITEMS.map((item) => {
        const active = pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 no-underline hover:text-ink ${active ? "bg-tile2 text-ink" : "text-ink-muted"}`}
            >
              {item.label}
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
