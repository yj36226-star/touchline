// 빅4 구단 카드 (/clubs 목록, 홈 "구단 둘러보기"). 카드 전체가 구단 페이지 링크.
// 위쪽 6px 구단색 띠만 쓰고 엠블럼·로고 이미지는 쓰지 않는다 (CLAUDE.md 3장, club-page.md 8절).
import Link from "next/link";
import type { ClubCardView } from "@/lib/view-models/club";

export function ClubCard({ club }: { club: ClubCardView }) {
  return (
    <Link
      href={`/clubs/${club.slug}`}
      className="card flex h-full min-h-11 flex-col gap-1.5 overflow-hidden !p-0 text-ink no-underline transition-colors hover:border-accent"
    >
      <span aria-hidden="true" className="block h-1.5 w-full" style={{ background: club.color }} />
      <span className="flex flex-col gap-1.5 px-5 pb-5 pt-3">
        <span className="flex items-baseline gap-2">
          <span className="text-[20px] font-black">{club.nameKo}</span>
          <span className="font-num text-[13px] font-bold text-ink-muted">{club.shortName}</span>
        </span>
        <span className="font-num text-[14px]">{club.standingText}</span>
        <span className="text-[13px] text-ink-muted">{club.managerText}</span>
      </span>
    </Link>
  );
}

export function ClubCardGrid({ clubs }: { clubs: ClubCardView[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
      {clubs.map((c) => (
        <li key={c.slug}>
          <ClubCard club={c} />
        </li>
      ))}
    </ul>
  );
}
