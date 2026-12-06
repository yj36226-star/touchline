// 공통 머리(내비·검색)와 꼬리(데이터 출처 페이지 링크 한 줄, 전체 목록은 /sources). 배팅 광고 금지, 일반 광고 자리는 나중에 (CLAUDE.md 1·2장).
import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, NavList } from "./NavLinks";
import { PlayerSearchForm } from "./PlayerSearchForm";
import { ExpandAllEvidence } from "./ExpandAllEvidence";
import { MemberMenu, MemberMenuFallback } from "./MemberMenu";

export function SiteHeader() {
  return (
    <header className="site-header bg-bg">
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
        <div className="order-2 ml-auto flex items-center gap-1 lg:order-3 lg:ml-0">
          <Suspense fallback={null}>
            <ExpandAllEvidence />
          </Suspense>
          {/* 로그인/닉네임 (Phase 9). 쿠키를 읽는 부분만 요청 때 그린다 */}
          <Suspense fallback={<MemberMenuFallback />}>
            <MemberMenu />
          </Suspense>
        </div>
        <div className="order-4 w-full lg:w-[280px] lg:shrink-0">
          <PlayerSearchForm variant="header" />
        </div>
      </div>
    </header>
  );
}

// 꼬리: 여러 칸 안내(2026-12-05 사용자 요청, 다른 사이트를 그대로 따르지 않고 우리 구성으로).
// 문의는 메일 주소 대신 사이트 안 양식(/contact)으로 받는다(2026-12-05 사용자 결정, 개인 메일 금지).
// 이용약관·개인정보처리방침(초안)은 맨 아래 줄에 작은 글씨로 둔다(2026-12-05 게시판·회원 결정).
const FOOTER_COLUMNS: {
  title: string;
  links: { href: string; label: string }[];
}[] = [
  {
    title: "둘러보기",
    links: [
      { href: "/clubs", label: "구단" },
      { href: "/players", label: "선수" },
      { href: "/compare", label: "선수 비교" },
      { href: "/issues", label: "이슈 모음" },
    ],
  },
  {
    title: "분석 기준",
    links: [
      { href: "/glossary", label: "지표 사전" },
      { href: "/value/method", label: "추정가치 계산 방법" },
      { href: "/sources", label: "데이터 출처·라이선스" },
    ],
  },
];

const PRINCIPLES = [
  "배팅 광고 없음",
  "공식 발표와 확인된 사실만",
  "숫자마다 근거 표시",
  "경기 후 분석 (실시간 중계 없음)",
];

export function SiteFooter() {
  return (
    <footer className="site-footer mt-6 border-t border-white/10 bg-[#070C17]">
      <div className="mx-auto grid max-w-[1680px] grid-cols-2 gap-x-6 gap-y-6 px-4 pb-6 pt-10 lg:gap-8 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr] sm:px-8">
        <div className="col-span-2 flex flex-col gap-3 lg:col-span-1">
          <Link
            href="/"
            className="inline-flex min-h-11 w-fit items-center no-underline"
          >
            <span className="font-logo text-[26px] font-black uppercase leading-none tracking-[0.04em] text-ink">
              Touchline
            </span>
          </Link>
          <p className="m-0 max-w-[34ch] text-[14px] leading-relaxed text-ink-muted">
            프리미어리그 선수 한 명을 깊게 읽는 한국어 스카우팅 리포트.
          </p>
        </div>
        {FOOTER_COLUMNS.map((col) => (
          <nav
            key={col.title}
            aria-label={col.title}
            className="flex flex-col gap-1"
          >
            <h2 className="m-0 mb-1 text-[12px] font-bold tracking-[0.08em] text-ink-muted">
              {col.title}
            </h2>
            {col.links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="inline-flex min-h-11 w-fit items-center text-[14px] text-ink no-underline hover:text-accent hover:underline"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        ))}
        <div className="col-span-2 flex flex-col gap-1 lg:col-span-1">
          <h2 className="m-0 mb-1 text-[12px] font-bold tracking-[0.08em] text-ink-muted">
            운영 원칙
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[14px] text-ink">
            {PRINCIPLES.map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-px w-3 bg-ink-muted" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        {/* 문의 칸 (시안 B 꼬리: 설명 한 줄 + "문의하기 →" 테두리 버튼) */}
        <div className="col-span-2 flex flex-col gap-1 lg:col-span-1">
          <h2 className="m-0 mb-1 text-[12px] font-bold tracking-[0.08em] text-ink-muted">
            문의
          </h2>
          <p className="m-0 mb-3 text-[14px] leading-relaxed text-ink-muted">
            오류 제보·데이터 정정·엠블럼/사진 삭제 요청을 받습니다.
          </p>
          <Link
            href="/contact"
            className="inline-flex min-h-11 w-fit items-center gap-2 border border-accent px-4 text-[14px] font-bold text-accent no-underline hover:bg-accent-soft"
          >
            문의하기 <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <div className="mx-auto flex max-w-[1680px] flex-col gap-1 border-t border-white/10 px-4 py-5 text-[12px] leading-relaxed text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="m-0">
          기록: FPL 공개 데이터 · 인물 정보: 위키데이터 · 사진: Wikimedia
          Commons 자유 라이선스 · 구단 엠블럼의 권리는 각 구단에 있습니다.
          Touchline은 프리미어리그·각 구단과 관계가 없습니다.
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4">
          <nav aria-label="약관" className="flex items-center gap-x-4">
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center text-ink-muted no-underline hover:text-accent hover:underline"
            >
              이용약관
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center font-bold text-ink-muted no-underline hover:text-accent hover:underline"
            >
              개인정보처리방침
            </Link>
          </nav>
          <p className="m-0">© 2026 Touchline</p>
        </div>
      </div>
    </footer>
  );
}
