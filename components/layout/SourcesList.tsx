// 데이터 출처 전체 목록. /sources 페이지에서 보여 준다 (2026-12-05 사용자 요청: 모든 페이지 꼬리에서 빼고 한 줄 링크로).
import Link from "next/link";
import {
  FX_AS_OF,
  FX_SOURCE_NAME,
  FX_SOURCE_URL,
  KRW_PER_EUR,
} from "@/lib/analysis/config";

export function SourcesList() {
  return (
    <ul className="m-0 grid list-none gap-x-8 gap-y-1 p-0 md:grid-cols-2">
      <li>
        경기·시즌 기록:{" "}
        <a
          className="text-ink underline underline-offset-2 hover:text-accent"
          href="https://fantasy.premierleague.com/"
          rel="noopener noreferrer"
          target="_blank"
        >
          Fantasy Premier League 공개 데이터
        </a>
      </li>
      <li>
        생년월일·국적·소속 이력:{" "}
        <a
          className="text-ink underline underline-offset-2 hover:text-accent"
          href="https://www.wikidata.org/"
          rel="noopener noreferrer"
          target="_blank"
        >
          위키데이터
        </a>{" "}
        (CC0, 커뮤니티 편집이라 오류가 있을 수 있음)
      </li>
      <li>
        선수 사진:{" "}
        <a
          className="text-ink underline underline-offset-2 hover:text-accent"
          href="https://commons.wikimedia.org/"
          rel="noopener noreferrer"
          target="_blank"
        >
          Wikimedia Commons
        </a>{" "}
        자유 라이선스 (촬영자·라이선스는 각 선수 화면 사진에 표기, 모든 사진은 사이트 톤에 맞게 색을 보정해 표시)
      </li>
      <li>
        세부 기록 보충: API-Football (무료 플랜) · 일정 보조: football-data.org
      </li>
      <li>
        이적료: 구단 공식 발표 등 출처 링크 · 언론 보도 시장가치: 보도 출처와
        날짜 표기
      </li>
      <li>추정가치: Touchline 자체 계산 (항상 &lsquo;추정치&rsquo; 표시)</li>
      <li>
        금액 원화 환산:{" "}
        <a
          className="text-ink underline underline-offset-2 hover:text-accent"
          href={FX_SOURCE_URL}
          rel="noopener noreferrer"
          target="_blank"
        >
          {FX_SOURCE_NAME}
        </a>{" "}
        {FX_AS_OF} 고정값 (1유로 = {KRW_PER_EUR.toLocaleString("ko-KR")}원)
      </li>
      <li>이슈·논란: 구단·리그 공식 발표와 확인된 사실만</li>
      <li>
        구단 엠블럼: 프리미어리그가 공개 제공하는 구단 배지 이미지 (확인일
        2026-12-05). 엠블럼의 권리는 각 구단에 있습니다. 권리자의 삭제 요청은{" "}
        <Link
          className="text-ink underline underline-offset-2 hover:text-accent"
          href="/contact?kind=takedown"
        >
          문의 양식(삭제 요청)
        </Link>
        으로 받고, 확인 즉시 내립니다.
      </li>
    </ul>
  );
}
