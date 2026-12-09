// 공통 머리(내비·검색)와 꼬리(데이터 출처 페이지 링크 한 줄, 전체 목록은 /sources). 배팅 광고 금지, 일반 광고 자리는 나중에 (CLAUDE.md 1·2장).
import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, NavList } from "./NavLinks";
import { PlayerSearchForm } from "./PlayerSearchForm";
import { ExpandAllEvidence } from "./ExpandAllEvidence";
import { MemberMenu, MemberMenuFallback } from "./MemberMenu";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="site-header bg-bg">
      {/* 넓은 화면: 로고 · 메뉴 · 근거 모두 펼치기 · 검색 한 줄 (높이 60px, 시안 B). 좁은 화면: 로고+버튼 / 메뉴(가로 스크롤) / 검색 */}
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2 xl:min-h-[60px] xl:flex-nowrap xl:px-4 xl:py-1">
        <Link
          href="/"
          className="order-1 inline-flex min-h-11 flex-col justify-center text-ink no-underline hover:text-accent"
        >
          <span className="font-logo text-[27px] leading-none font-black tracking-[0.06em] uppercase italic">
            Touch<span className="text-coral-ink">line</span>
          </span>
          {/* 경기장 터치라인(석회선) 같은 가는 선 하나 */}
          <span
            aria-hidden="true"
            className="mt-[3px] block h-[2px] w-full bg-ink"
          />
        </Link>
        <nav
          aria-label="주요 메뉴"
          className="order-3 -mx-2 w-[calc(100%+1rem)] overflow-x-auto px-2 xl:order-2 xl:mx-0 xl:w-auto xl:flex-1 xl:overflow-visible xl:px-0"
        >
          <Suspense fallback={<NavList pathname={null} />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="order-2 ml-auto flex items-center gap-1 xl:order-3 xl:ml-0">
          <Suspense fallback={null}>
            <ExpandAllEvidence />
          </Suspense>
          <ThemeToggle />
          {/* 로그인/닉네임 (Phase 9). 쿠키를 읽는 부분만 요청 때 그린다 */}
          <Suspense fallback={<MemberMenuFallback />}>
            <MemberMenu />
          </Suspense>
        </div>
        <div className="order-4 w-full xl:w-[250px] xl:shrink-0">
          <PlayerSearchForm variant="header" />
        </div>
      </div>
    </header>
  );
}

// 꼬리: 한 줄 안내 (2026-12-07 사용자 승인 시안 docs/design/variants/predict/common.html).
// 예전 4열(약 400px)은 상단 메뉴와 같은 링크를 되풀이해서 줄였다. 문의는 메일 주소 대신 사이트 안 양식(/contact),
// 이용약관·개인정보처리방침(초안)은 약관 줄에, 구단 엠블럼 권리 안내는 맨 아래 작은 글씨로 남긴다.
const FOOTER_LINKS: { href: string; label: string }[] = [
  { href: "/glossary", label: "지표사전" },
  { href: "/value/method", label: "추정가치 계산 방법" },
  { href: "/sources", label: "데이터 출처·라이선스" },
];

const linkClass =
  "inline-flex min-h-11 items-center text-ink-muted no-underline hover:text-accent hover:underline";

export function SiteFooter() {
  return (
    <footer className="site-footer mt-6 border-t border-line bg-footer">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 pt-3 text-[13px] text-ink-muted sm:px-8">
        <p className="m-0">
          © 2026 Touchline · 배팅 광고 없음 · 공식 발표와 확인된 사실만 ·
          숫자마다 근거 표시
        </p>
        <div className="flex flex-wrap items-center gap-x-4">
          <nav aria-label="분석 기준" className="flex flex-wrap gap-x-4">
            {FOOTER_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={linkClass}>
                {l.label}
              </Link>
            ))}
          </nav>
          <nav aria-label="약관" className="flex flex-wrap gap-x-4">
            <Link href="/terms" className={linkClass}>
              이용약관
            </Link>
            <Link href="/privacy" className={`${linkClass} font-bold`}>
              개인정보처리방침
            </Link>
          </nav>
          <Link
            href="/contact"
            className={`${linkClass} font-bold text-accent`}
          >
            문의하기 <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <p className="mx-auto m-0 max-w-[1680px] px-4 pb-4 pt-1 text-[12px] leading-relaxed text-ink-muted sm:px-8">
        기록: FPL 공개 데이터 · 인물 정보: 위키데이터 · 사진: Wikimedia Commons
        자유 라이선스 · 구단 엠블럼의 권리는 각 구단에 있습니다. Touchline은
        프리미어리그·각 구단과 관계가 없습니다.
      </p>
    </footer>
  );
}
