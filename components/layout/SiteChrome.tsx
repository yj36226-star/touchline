// 공통 머리(내비·검색)와 꼬리(데이터 출처 전체 표기). 광고 영역 없음 (CLAUDE.md 1·2장).
import Link from "next/link";
import { Suspense } from "react";
import { FX_AS_OF, FX_SOURCE_NAME, FX_SOURCE_URL, KRW_PER_EUR } from "@/lib/analysis/config";
import { NavLinks, NavList } from "./NavLinks";
import { PlayerSearchForm } from "./PlayerSearchForm";
import { ExpandAllEvidence } from "./ExpandAllEvidence";

export function SiteHeader() {
  return (
    <header className="bg-bg">
      {/* 넓은 화면: 로고 · 메뉴 · 근거 모두 펼치기 · 검색 한 줄 (높이 60px, 시안 B). 좁은 화면: 로고+버튼 / 메뉴(가로 스크롤) / 검색 */}
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2 lg:min-h-[60px] lg:flex-nowrap lg:px-4 lg:py-1">
        <Link href="/" className="order-1 inline-flex min-h-11 flex-col justify-center text-ink no-underline hover:text-accent">
          <span className="font-logo text-[27px] leading-none font-black tracking-[0.06em] uppercase">Touchline</span>
          {/* 경기장 터치라인(흰 석회선) 같은 가는 선 하나 */}
          <span aria-hidden="true" className="mt-[3px] block h-[2px] w-full bg-ink" />
        </Link>
        <nav aria-label="주요 메뉴" className="order-3 -mx-2 w-[calc(100%+1rem)] overflow-x-auto px-2 lg:order-2 lg:mx-0 lg:w-auto lg:flex-1 lg:overflow-visible lg:px-0">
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
      <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 pb-12 pt-8 text-[13px] leading-relaxed text-ink-muted">
        <h2 className="text-[14px] font-bold text-ink">데이터 출처</h2>
        <ul className="m-0 grid list-none gap-x-8 gap-y-1 p-0 md:grid-cols-2">
          <li>
            경기·시즌 기록: <a className="text-ink underline underline-offset-2 hover:text-accent" href="https://fantasy.premierleague.com/" rel="noopener noreferrer" target="_blank">Fantasy Premier League 공개 데이터</a>
          </li>
          <li>
            생년월일·국적·소속 이력: <a className="text-ink underline underline-offset-2 hover:text-accent" href="https://www.wikidata.org/" rel="noopener noreferrer" target="_blank">위키데이터</a> (CC0, 커뮤니티 편집이라 오류가 있을 수 있음)
          </li>
          <li>
            선수 사진: <a className="text-ink underline underline-offset-2 hover:text-accent" href="https://commons.wikimedia.org/" rel="noopener noreferrer" target="_blank">Wikimedia Commons</a> 자유 라이선스 (촬영자·라이선스는 각 사진에 표기)
          </li>
          <li>세부 기록 보충: API-Football (무료 플랜) · 일정 보조: football-data.org</li>
          <li>이적료: 구단 공식 발표 등 출처 링크 · 언론 보도 시장가치: 보도 출처와 날짜 표기</li>
          <li>추정가치: Touchline 자체 계산 (항상 &lsquo;추정치&rsquo; 표시)</li>
          <li>
            금액 원화 환산:{" "}
            <a className="text-ink underline underline-offset-2 hover:text-accent" href={FX_SOURCE_URL} rel="noopener noreferrer" target="_blank">
              {FX_SOURCE_NAME}
            </a>{" "}
            {FX_AS_OF} 고정값 (1유로 = {KRW_PER_EUR.toLocaleString("ko-KR")}원)
          </li>
          <li>이슈·논란: 구단·리그 공식 발표와 확인된 사실만</li>
          <li>구단 엠블럼: 프리미어리그가 공개 제공하는 구단 배지 이미지 (확인일 2026-12-05). 엠블럼의 권리는 각 구단에 있습니다.</li>
        </ul>
        <p className="m-0">Touchline은 광고 없이 운영합니다. 실시간 중계는 하지 않으며 경기 후 분석에 집중합니다.</p>
      </div>
    </footer>
  );
}
