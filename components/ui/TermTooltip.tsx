// 용어 툴팁 (CLAUDE.md 9장: 영어 약어는 한국어 풀이 툴팁 + 지표 사전 연결).
// JS 없이 CSS(hover·focus)로 툴팁을 띄우고, 누르면 지표 사전 해당 항목으로 이동한다.
// 숨김은 display:none(hidden) 으로 한다. visibility 로 숨기면 화면 오른쪽 끝 용어의 툴팁이 모바일에서 가로 넘침을 만든다.
// 풀이는 지표 사전(content/glossary/terms.json)의 short 를 쓰고, 없으면 TERM_NAMES 이름표로 대신한다.
import Link from "next/link";
import { useId } from "react";
import { termTip } from "@/lib/view-models/terms";

/** 약어·용어의 한국어 이름 (정의가 아닌 이름표). 키는 지표 사전 앵커와 같다. */
export const TERM_NAMES: Record<string, { label: string; ko: string }> = {
  xg: { label: "xG", ko: "기대득점" },
  xa: { label: "xA", ko: "기대도움" },
  "attacking-points": { label: "공격포인트", ko: "골 + 도움" },
  "clean-sheet": { label: "무실점 경기", ko: "실점하지 않은 경기" },
  "per-90": { label: "90분당", ko: "90분 기준 환산" },
  percentile: { label: "백분위", ko: "같은 포지션 비교 순위" },
  "estimated-value": { label: "추정가치", ko: "Touchline 자체 추정 몸값" },
};

export function TermTooltip({
  termKey,
  children,
  short,
}: {
  termKey: string;
  children?: React.ReactNode;
  short?: string;
}) {
  const name = TERM_NAMES[termKey];
  // 같은 용어가 한 페이지에 여러 번 나와도 id 가 겹치지 않게
  const tipId = `term-tip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const tip = termTip(termKey);
  const heading = tip?.term ?? name?.label;
  const text = short ?? tip?.short ?? name?.ko ?? "지표 사전에서 보기";
  return (
    <span className="group relative inline-block">
      <Link
        href={`/glossary#${termKey}`}
        aria-describedby={tipId}
        className="cursor-help underline decoration-dotted decoration-1 underline-offset-4 hover:text-accent focus-visible:text-accent"
      >
        {children ?? name?.label ?? termKey}
      </Link>
      <span
        id={tipId}
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 hidden w-60 max-w-[70vw] rounded-lg bg-tile2 px-3 py-2 text-[13px] font-normal leading-snug text-ink shadow-lg ring-1 ring-surface-hover group-focus-within:block group-hover:block"
      >
        {heading ? <b className="mr-1">{heading}</b> : null}
        {text}
        <span className="mt-1 block text-[12px] text-head-muted">눌러서 지표 사전 보기</span>
      </span>
    </span>
  );
}

