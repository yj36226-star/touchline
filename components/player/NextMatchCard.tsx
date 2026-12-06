// 선수 페이지 오른쪽 "다음 경기": 소속 구단의 가장 가까운 예정 경기와 승부예측 연결 (2026-12-07 선수 페이지 시안).
// 소속이 없거나 예정 경기가 없으면 아무것도 그리지 않는다.
import Link from "next/link";
import { connection } from "next/server";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { isDone } from "@/lib/league/prediction";
import { formatDateTime } from "@/components/community/format";
import { SectionCard } from "@/components/ui/primitives";

export async function NextMatchCard({ clubId }: { clubId: number | null }) {
  await connection();
  if (clubId === null) return null;
  const now = new Date();
  const league = await getLeagueClubData();
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const next = league.matches
    .filter(
      (m) =>
        (m.homeClubId === clubId || m.awayClubId === clubId) &&
        !isDone(m, now) &&
        m.date.getTime() > now.getTime(),
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime())[0];
  if (!next) return null;
  const home = clubs.get(next.homeClubId);
  const away = clubs.get(next.awayClubId);
  if (!home || !away) return null;
  return (
    <SectionCard id="next-match" title="다음 경기">
      <p className="m-0 text-[13px] text-ink-muted">
        <time dateTime={next.date.toISOString()}>
          {formatDateTime(next.date)}
        </time>
        {next.gameweek ? ` · ${next.gameweek}라운드` : ""}
      </p>
      <p className="m-0 text-[18px] font-bold">
        {home.nameKo} <span className="text-ink-muted">vs</span> {away.nameKo}
      </p>
      <Link
        href={`/predictions/${next.id}`}
        className="inline-flex min-h-11 w-fit items-center rounded-[10px] bg-accent px-4 text-[15px] font-bold text-on-accent no-underline hover:bg-accent-hover"
      >
        이 경기 승부예측 →
      </Link>
    </SectionCard>
  );
}
