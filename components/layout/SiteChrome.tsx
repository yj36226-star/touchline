// 공통 머리(내비·검색)와 꼬리(데이터 출처 전체 표기). 광고 영역 없음 (CLAUDE.md 1·2장).
import Link from "next/link";
import { Suspense } from "react";
import { FX_AS_OF, FX_SOURCE_NAME, FX_SOURCE_URL, KRW_PER_EUR } from "@/lib/analysis/config";
import { NavLinks, NavList } from "./NavLinks";
import { PlayerSearchForm } from "./PlayerSearchForm";

export function SiteHeader() {
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-baseline gap-2 text-white no-underline">
          <span className="font-num text-[22px] font-bold tracking-wide">Player Lens</span>
          <span className="text-[13px] text-[#B8C0CC]">플레이어 렌즈</span>
        </Link>
        <nav aria-label="주요 메뉴" className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-1 sm:basis-auto sm:overflow-visible sm:px-0">
          <Suspense fallback={<NavList pathname={null} />}>
            <NavLinks />
          </Suspense>
        </nav>
        <PlayerSearchForm variant="header" />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-4 border-t border-line">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-6 text-[13px] leading-relaxed text-ink-muted sm:px-8">
        <h2 className="text-[14px] font-bold text-ink">데이터 출처</h2>
        <ul className="m-0 grid list-none gap-x-8 gap-y-1 p-0 md:grid-cols-2">
          <li>
            경기·시즌 기록: <a className="text-accent underline underline-offset-2" href="https://fantasy.premierleague.com/" rel="noopener noreferrer" target="_blank">Fantasy Premier League 공개 데이터</a>
          </li>
          <li>
            생년월일·국적·소속 이력: <a className="text-accent underline underline-offset-2" href="https://www.wikidata.org/" rel="noopener noreferrer" target="_blank">위키데이터</a> (CC0, 커뮤니티 편집이라 오류가 있을 수 있음)
          </li>
          <li>
            선수 사진: <a className="text-accent underline underline-offset-2" href="https://commons.wikimedia.org/" rel="noopener noreferrer" target="_blank">Wikimedia Commons</a> 자유 라이선스 (촬영자·라이선스는 각 사진에 표기)
          </li>
          <li>세부 기록 보충: API-Football (무료 플랜) · 일정 보조: football-data.org</li>
          <li>이적료: 구단 공식 발표 등 출처 링크 · 언론 보도 시장가치: 보도 출처와 날짜 표기</li>
          <li>추정가치: 플레이어 렌즈 자체 계산 (항상 &lsquo;추정치&rsquo; 표시)</li>
          <li>
            금액 원화 환산:{" "}
            <a className="text-accent underline underline-offset-2" href={FX_SOURCE_URL} rel="noopener noreferrer" target="_blank">
              {FX_SOURCE_NAME}
            </a>{" "}
            {FX_AS_OF} 고정값 (1유로 = {KRW_PER_EUR.toLocaleString("ko-KR")}원)
          </li>
          <li>이슈·논란: 구단·리그 공식 발표와 확인된 사실만</li>
          <li>구단 엠블럼: 프리미어리그가 공개 제공하는 구단 배지 이미지 (확인일 2026-12-05). 엠블럼의 권리는 각 구단에 있습니다.</li>
        </ul>
        <p className="m-0">플레이어 렌즈는 광고 없이 운영합니다. 실시간 중계는 하지 않으며 경기 후 분석에 집중합니다.</p>
      </div>
    </footer>
  );
}
