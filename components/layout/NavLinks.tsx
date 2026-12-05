"use client";
// 상단 내비. 현재 위치에 aria-current 를 붙이기 위해서만 클라이언트 컴포넌트로 둔다.
// usePathname 은 동적 경로의 앱 셸 프리렌더 때 값이 없으므로 SiteHeader 에서 Suspense 로 감싸고,
// 대체 화면으로 같은 링크(현재 위치 표시만 없음)를 보여준다.
import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV_ITEMS = [
  { href: "/players", label: "선수" },
  { href: "/compare", label: "선수 비교" },
  { href: "/issues", label: "이슈 아카이브" },
  { href: "/value", label: "가성비 랭킹" },
  { href: "/glossary", label: "지표 사전" },
] as const;

export function NavList({ pathname }: { pathname: string | null }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-1 p-0 text-[15px] font-medium">
      {NAV_ITEMS.map((item) => {
        const active = pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-md px-2.5 no-underline hover:text-white ${active ? "text-white underline decoration-2 underline-offset-8" : "text-[#B8C0CC]"}`}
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
