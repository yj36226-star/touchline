// 경기 후 평점(B) 공통 조각 — 시안 board/b-list.html, b-view.html. 서버 화면 전용(상호작용 없음, 엠블럼이 내린 목록을 읽음).
import Link from "next/link";
import type { RatingMatchItem, RatingWindow } from "@/lib/community/ratings";
import { CrestImg } from "./parts";
import { formatCount, formatShortDateTime, remainingText } from "./format";

export function WindowLabel({
  window,
  now,
  participants,
}: {
  window: RatingWindow;
  now: Date;
  participants?: number;
}) {
  const n =
    participants !== undefined ? ` · 참여 ${formatCount(participants)}명` : "";
  if (window.state === "open")
    return (
      <span className="cm-lab ok whitespace-normal">
        평점 열림 · {remainingText(window.closesAt, now)}
        {n}
      </span>
    );
  if (window.state === "before")
    return (
      <span className="cm-lab ex whitespace-normal">
        경기 전·경기 중 · {formatShortDateTime(window.opensAt)} 이후 열림
      </span>
    );
  return <span className="cm-lab ex">마감{n}</span>;
}

/** 점수가 있으면 "2 : 1", 없으면 킥오프 시각 "21:30" (한국 시간) */
export function scoreText(
  m: Pick<RatingMatchItem, "homeScore" | "awayScore" | "date">,
): string {
  if (m.homeScore !== null && m.awayScore !== null)
    return `${m.homeScore} : ${m.awayScore}`;
  return formatShortDateTime(m.date).slice(6);
}

export function MatchLine({ m, now }: { m: RatingMatchItem; now: Date }) {
  return (
    <li className="bg-tile2 px-3.5 pt-1.5 pb-3">
      <Link
        href={`/board/ratings/${m.matchId}`}
        className="group grid min-h-16 grid-cols-[1fr_88px_1fr] items-center gap-2 font-bold text-ink no-underline"
      >
        <span className="flex items-center gap-2">
          <CrestImg shortName={m.home.shortName} size={24} />
          {m.home.nameKo}
        </span>
        <span className="num text-center text-[24px] group-hover:text-accent">
          {scoreText(m)}
        </span>
        <span className="flex flex-row-reverse items-center gap-2 text-right">
          <CrestImg shortName={m.away.shortName} size={24} />
          {m.away.nameKo}
        </span>
      </Link>
      <p className="m-0 flex flex-wrap items-center gap-2.5 text-[13px] text-ink-muted">
        <WindowLabel
          window={m.window}
          now={now}
          participants={
            m.window.state === "before" ? undefined : m.participants
          }
        />
        {m.window.state === "before" ? (
          <span>경기 중에는 평점·글을 받지 않습니다</span>
        ) : null}
      </p>
    </li>
  );
}

/** 평점 분포 막대 (1~10점). 가장 많은 점수 강조 */
export function Distribution({ counts }: { counts: number[] }) {
  const max = Math.max(0, ...counts);
  if (max === 0)
    return <span className="text-[13px] text-ink-muted">아직 없음</span>;
  const top = counts.indexOf(max) + 1;
  return (
    <div
      className="cm-dist"
      role="img"
      aria-label={`평점 분포: 가장 많은 점수 ${top}점 (${formatCount(max)}명)`}
    >
      {counts.map((c, i) => (
        <i
          key={i}
          className={c === max ? "hi" : ""}
          style={{ height: `${Math.max(4, Math.round((c / max) * 100))}%` }}
        />
      ))}
    </div>
  );
}
