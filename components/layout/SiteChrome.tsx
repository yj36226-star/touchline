// 공통 머리(내비·검색)와 꼬리(데이터 출처 페이지 링크 한 줄, 전체 목록은 /sources). 광고 영역 없음 (CLAUDE.md 1·2장).
import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, NavList } from "./NavLinks";
import { PlayerSearchForm } from "./PlayerSearchForm";
import { ExpandAllEvidence } from "./ExpandAllEvidence";

export function SiteHeader() {
  return (
    <header className="bg-bg">
      {/* 넓은 화면: 로고 · 메뉴 · 근거 모두 펼치기 · 검색 한 줄 (높이 60px, 시안 B). 좁은 화면: 로고+버튼 / 메뉴(가로 스크롤) / 검색 */}
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2 lg:min-h-[60px] lg:flex-nowrap lg:px-4 lg:py-1">
        <Link
          href="/"
          className="order-1 inline-flex min-h-11 flex-col justify-center text-ink no-underline hover:text-accent"
        >
          <span className="font-logo text-[27px] leading-none font-black tracking-[0.06em] uppercase">
            Touchline
          </span>
          {/* 경기장 터치라인(흰 석회선) 같은 가는 선 하나 */}
          <span
            aria-hidden="true"
            className="mt-[3px] block h-[2px] w-full bg-ink"
          />
        </Link>
        <nav
          aria-label="주요 메뉴"
          className="order-3 -mx-2 w-[calc(100%+1rem)] overflow-x-auto px-2 lg:order-2 lg:mx-0 lg:w-auto lg:flex-1 lg:overflow-visible lg:px-0"
        >
          <Suspense fallback={<NavList pathname={null} />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="order-2 ml-auto lg:order-3 lg:ml-0">
          <Suspense fallback={null}>
            <ExpandAllEvidence />
          </Suspense>
        </div>
        <div className="order-4 w-full lg:w-[280px] lg:shrink-0">
          <PlayerSearchForm variant="header" />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer>
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-10 pt-6 text-[13px] leading-relaxed text-ink-muted">
        <Link
          href="/sources"
          className="inline-flex min-h-11 items-center text-ink underline underline-offset-2 hover:text-accent"
        >
          데이터 출처·라이선스
        </Link>
        <span>
          광고 없음 · 경기 후 분석 · 구단 엠블럼의 권리는 각 구단에 있습니다
        </span>
      </div>
    </footer>
  );
}
