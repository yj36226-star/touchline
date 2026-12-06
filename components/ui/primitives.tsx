// 공통 UI 조각. 서버 컴포넌트(상호작용 없음). 디자인 토큰은 app/globals.css(CLAUDE.md 11장).
import type { ReactNode } from "react";
import Link from "next/link";
import type { Analysis, ClubChip as ClubChipData } from "@/lib/view-models/common";
import { crestPath } from "@/lib/view-models/crests";
import { listTakenDownCrestShortNames } from "@/lib/db/queries/clubs";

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
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={headingId} className="text-[16px] font-bold">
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
    <p className={`flex items-center gap-2 rounded-[10px] bg-pending px-3.5 py-3 text-sm text-ink-muted ${className}`}>
      <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-ink-muted" />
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
  neutral: "bg-tile2 text-ink",
  accent: "bg-accent-soft text-accent",
  warn: "bg-warn-soft text-warn-ink",
  up: "bg-up-soft text-up-ink",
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
  return <span className="inline-block rounded-[3px] bg-warn-soft px-1.5 py-[3px] text-[12px] font-bold leading-none text-warn-ink">추정치</span>;
}

/** 사용자 승인 전 공식 */
export function DraftBadge() {
  return <span className="inline-block rounded-[3px] bg-ink px-1.5 py-[3px] text-[12px] font-bold leading-none text-bg">시안</span>;
}

/** 표본 부족 배지 (CLAUDE.md 9장) */
export function SampleBadge({ title }: { title?: string }) {
  return (
    <span title={title} className="inline-flex items-center rounded-[3px] bg-warn-soft px-1.5 py-[3px] text-[12px] font-bold leading-none text-warn-ink">
      표본 부족
    </span>
  );
}

/**
 * 구단 색상 칩 + 이름. 엠블럼 이미지 대신 (CLAUDE.md 3장).
 * href(빅6 구단 페이지)가 있으면 칩+이름 전체를 하나의 링크로, 밑줄은 이름에만 (club-page.md 1-2절).
 * 카드 전체가 이미 링크인 곳(선수 카드 등)에서는 link={false} 로 링크를 겹치지 않는다.
 */
/**
 * 구단 표시 기호: 엠블럼이 있으면 엠블럼(장식, 옆에 구단 이름이 있으므로 alt=""), 없으면 색상 칩.
 * 엠블럼은 색·모양을 바꾸지 않는다(상표 변형 금지). 칩은 엠블럼 상자 안 가운데에 둬 이름 시작 위치를 맞춘다.
 */
type ClubMarkProps = {
  club: Pick<ClubChipData, "shortName" | "color">;
  size: 16 | 20 | 24 | 28 | 32 | 40 | 48 | 64;
  chipSize?: 12 | 16;
};

/** 운영자가 DB 에서 "먼저 내린" 엠블럼은 색상 칩으로 (Phase 9 보충, 'use cache' 태그 clubs → 내리기 액션이 updateTag) */
export async function ClubMark(props: ClubMarkProps) {
  return <ClubMarkView {...props} takenDown={await listTakenDownCrestShortNames()} />;
}

/** ClubMark 의 그리기 부분 (동기). takenDown = 내린 구단 약칭 목록 */
export function ClubMarkView({ club, size, chipSize, takenDown }: ClubMarkProps & { takenDown?: readonly string[] }) {
  const src = crestPath(club.shortName, takenDown);
  if (src) {
    // 어두운 바탕에서 남색·검정 엠블럼(토트넘·뉴캐슬·풀럼 등)이 묻히지 않게 모든 엠블럼을 같은 밝은 받침 위에 둔다.
    // 받침 크기는 size 그대로라 줄 맞춤이 바뀌지 않는다. 엠블럼 자체 색·모양은 그대로(상표 변형 금지).
    const pad = Math.max(2, Math.round(size * 0.12));
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center bg-crest-plate"
        style={{ width: size, height: size, padding: pad, borderRadius: Math.max(3, Math.round(size * 0.22)) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- 저장소 안 작은 SVG, 최적화 서버 불필요 */}
        <img src={src} alt="" width={size - pad * 2} height={size - pad * 2} className="h-full w-full object-contain" />
      </span>
    );
  }
  const chip = chipSize ?? (size >= 24 ? 16 : 12);
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center" style={{ width: Math.max(size, chip), height: Math.max(size, chip) }}>
      <span className="inline-block rounded-[3px] border border-white/25" style={{ background: club.color, width: chip, height: chip }} />
    </span>
  );
}

export function ClubChip({
  club,
  size = "md",
  link = true,
  chipSize,
  markSize,
}: {
  club: ClubChipData;
  size?: "sm" | "md" | "lg";
  link?: boolean;
  /** 칩 사각형 크기만 바꿀 때 (머리말 16px) */
  chipSize?: 12 | 16;
  /** 엠블럼 크기를 따로 정할 때 (경기 행 20px, docs/design/crest.md 1절) */
  markSize?: 16 | 20 | 24;
}) {
  const text = size === "sm" ? "text-[13px]" : size === "lg" ? "text-[15px]" : "text-[14px]";
  const swatch = <ClubMark club={club} size={markSize ?? (size === "sm" ? 16 : size === "lg" ? 24 : 20)} chipSize={chipSize} />;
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
