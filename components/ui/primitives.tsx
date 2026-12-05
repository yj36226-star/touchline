// 공통 UI 조각. 서버 컴포넌트(상호작용 없음). 디자인 토큰은 app/globals.css(CLAUDE.md 11장).
import type { ReactNode } from "react";
import Link from "next/link";
import type { Analysis, ClubChip as ClubChipData } from "@/lib/view-models/common";

/** 섹션 카드: 제목(h2) + 오른쪽 보조 문구 */
export function SectionCard({
  id,
  title,
  aside,
  children,
  className = "",
}: {
  id?: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={`card flex flex-col gap-4 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-[22px] font-black">
          {title}
        </h2>
        {aside ? <div className="text-[13px] text-ink-muted">{aside}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** 데이터가 없을 때 */
export function NoData({ children = "정보 없음", className = "" }: { children?: ReactNode; className?: string }) {
  return <span className={`text-ink-muted ${className}`}>{children}</span>;
}

/** 분석 결과가 아직 없을 때 (analysis 모듈 연결 전) */
export function PendingNote({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <p className={`flex items-center gap-2 rounded-[10px] bg-[#F3F4F0] px-3.5 py-3 text-sm text-ink-muted ${className}`}>
      <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-[#8A93A0]" />
      <span>
        <b className="font-bold text-ink">분석 준비 중</b>
        {children ? <> · {children}</> : null}
      </span>
    </p>
  );
}

/** 분석 결과가 없을 때의 짧은 상태 글: 준비 중 / 정보 없음(이유) */
export function AnalysisStatus({ value }: { value: Analysis<unknown> }) {
  if (value.status === "pending") return <span className="text-ink-muted">분석 준비 중</span>;
  if (value.status === "empty") return <span className="text-ink-muted">{value.reason ?? "정보 없음"}</span>;
  return null;
}

type BadgeTone = "neutral" | "accent" | "warn" | "up";
const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: "bg-[#EEF0EA] text-ink",
  accent: "bg-[#E6ECFB] text-accent",
  warn: "bg-[#FDECDF] text-[#9A3412]",
  up: "bg-[#E7F4EA] text-[#166534]",
};

export function Badge({ tone = "neutral", children, className = "" }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[13px] font-bold leading-none ${BADGE_TONE[tone]} ${className}`}>
      {children}
    </span>
  );
}

/** "추정치" 라벨 — 추정가치는 어디서든 이 배지와 함께 나온다 (CLAUDE.md 3장) */
export function EstimateBadge() {
  return <span className="rounded bg-[#EEF0EA] px-1.5 py-0.5 text-[11px] font-bold text-ink-muted">추정치</span>;
}

/** 사용자 승인 전 공식 */
export function DraftBadge() {
  return <span className="rounded bg-[#FDECDF] px-1.5 py-0.5 text-[11px] font-bold text-[#9A3412]">시안</span>;
}

/** 표본 부족 배지 (CLAUDE.md 9장) */
export function SampleBadge({ title }: { title?: string }) {
  return (
    <span title={title} className="inline-flex items-center rounded-full bg-[#FDECDF] px-2 py-0.5 text-[12px] font-bold text-[#9A3412]">
      표본 부족
    </span>
  );
}

/**
 * 구단 색상 칩 + 이름. 엠블럼 이미지 대신 (CLAUDE.md 3장).
 * href(빅4 구단 페이지)가 있으면 칩+이름 전체를 하나의 링크로, 밑줄은 이름에만 (club-page.md 1-2절).
 * 카드 전체가 이미 링크인 곳(선수 카드 등)에서는 link={false} 로 링크를 겹치지 않는다.
 */
export function ClubChip({
  club,
  size = "md",
  link = true,
  chipSize,
}: {
  club: ClubChipData;
  size?: "sm" | "md" | "lg";
  link?: boolean;
  /** 칩 사각형 크기만 바꿀 때 (머리말 16px) */
  chipSize?: 12 | 16;
}) {
  const text = size === "sm" ? "text-[13px]" : size === "lg" ? "text-[15px]" : "text-[14px]";
  const box = (chipSize ?? 12) === 16 ? "h-4 w-4" : "h-3 w-3";
  const swatch = <span aria-hidden="true" className={`inline-block ${box} shrink-0 rounded-[3px] border border-black/10`} style={{ background: club.color }} />;
  if (link && club.href) {
    return (
      <Link href={club.href} className={`group inline-flex min-h-11 items-center gap-1.5 font-bold text-ink no-underline ${text}`}>
        {swatch}
        <span className="underline decoration-1 underline-offset-2 group-hover:decoration-2 group-hover:text-accent">{club.nameKo}</span>
      </Link>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold ${text}`}>
      {swatch}
      {club.nameKo}
    </span>
  );
}

/** 외부 링크 (새 탭, rel 보안 속성) */
export function ExternalLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`text-accent underline underline-offset-2 hover:decoration-2 ${className}`}>
      {children}
      <span className="sr-only"> (새 탭에서 열림)</span>
    </a>
  );
}
