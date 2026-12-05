// 선수 목록·검색·홈에서 쓰는 작은 카드 (사진 썸네일 또는 이니셜)
import Link from "next/link";
import type { PlayerSummaryView } from "@/lib/view-models/player";
import { ClubChip } from "@/components/ui/primitives";

export function PlayerCard({ player }: { player: PlayerSummaryView }) {
  const name = player.nameKo ?? player.nameEn;
  return (
    <Link
      href={`/players/${player.slug}`}
      className="card flex min-h-11 items-center gap-3 !p-3 no-underline transition-colors hover:border-accent"
    >
      {player.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={player.photoUrl}
          alt=""
          width={48}
          height={56}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-14 w-12 shrink-0 rounded-md bg-[#E8EBE4] object-cover object-top"
        />
      ) : (
        <span aria-hidden="true" className="flex h-14 w-12 shrink-0 items-center justify-center rounded-md bg-[#E8EBE4] font-num font-bold text-[#5B6472]">
          {player.initials}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[15px] font-bold text-ink">{name}</span>
        <span className="truncate text-[13px] text-ink-muted">
          {player.nameKo ? `${player.nameEn} · ` : ""}
          {player.positionLabel}
        </span>
        {player.club ? (
          <span className="text-ink">
            <ClubChip club={player.club} size="sm" />
          </span>
        ) : null}
      </span>
    </Link>
  );
}
