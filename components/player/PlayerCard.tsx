// 선수 목록·검색·홈에서 쓰는 작은 카드 (사진 썸네일 또는 이니셜)
import Image from "next/image";
import Link from "next/link";
import type { PlayerSummaryView } from "@/lib/view-models/player";
import { ClubChip } from "@/components/ui/primitives";

/** showClub=false: 구단별로 묶인 목록에서 카드마다 구단 칩을 반복하지 않는다 */
export function PlayerCard({ player, showClub = true }: { player: PlayerSummaryView; showClub?: boolean }) {
  const name = player.nameKo ?? player.nameEn;
  return (
    <Link
      href={`/players/${player.slug}`}
      className="flex min-h-11 items-center gap-3 rounded-[10px] bg-tile2 p-3 no-underline transition-colors hover:bg-surface-hover"
    >
      {player.photoUrl ? (
        <Image
          src={player.photoUrl}
          alt=""
          width={48}
          height={56}
          unoptimized
          className="h-14 w-12 shrink-0 rounded-md bg-card object-cover object-[50%_15%] photo-tone"
        />
      ) : (
        <span aria-hidden="true" className="flex h-14 w-12 shrink-0 items-center justify-center rounded-md bg-card font-num font-bold text-avatar-ink">
          {player.initials}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[15px] font-bold text-ink">{name}</span>
        <span className="truncate text-[13px] text-ink-muted">
          {player.nameKo ? `${player.nameEn} · ` : ""}
          {player.positionLabel}
        </span>
        {showClub && player.club ? (
          <span className="text-ink">
            <ClubChip club={player.club} size="sm" link={false} />
          </span>
        ) : null}
      </span>
    </Link>
  );
}
