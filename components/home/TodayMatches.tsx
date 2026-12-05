// 홈 "오늘 경기": DB 의 Match 만 쓴다 (실시간 API 호출 없음, 스코어 지연 허용).
// 오늘 날짜는 요청 시각이 필요하므로 connection() 뒤에 읽고, 페이지에서는 Suspense 로 감싼다.
import { connection } from "next/server";
import { listMatchesBetween, type MatchRow } from "@/lib/db/queries/matches";
import { NAVER_EPL_SCHEDULE_URL, kstDayRange } from "@/lib/view-models/links";
import { formatShortDate } from "@/lib/view-models/format";
import { clubHref } from "@/lib/view-models/club-slugs";
import { ClubChip, ExternalLink, NoData } from "@/components/ui/primitives";

function kstTime(d: Date): string {
  const k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return `${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}

export function TodayMatchList({ matches, dayLabel }: { matches: MatchRow[]; dayLabel: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[13px] text-ink-muted">{dayLabel} (한국 시간) · 점수는 늦게 반영될 수 있습니다</p>
      {matches.length === 0 ? (
        <p className="m-0 text-[15px]">
          <NoData>오늘 경기 정보 없음</NoData>
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {matches.map((m) => (
            <li key={`${m.date.toISOString()}-${m.homeClub.shortName}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#ECEEE8] pt-2 text-[14px]">
              <span className="font-num text-ink-muted">
                {formatShortDate(m.date)} {kstTime(m.date)}
              </span>
              <ClubChip club={{ ...m.homeClub, href: clubHref(m.homeClub.shortName) }} size="sm" markSize={20} />
              <span className="font-num font-bold">
                {m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} – ${m.awayScore}` : "vs"}
              </span>
              <ClubChip club={{ ...m.awayClub, href: clubHref(m.awayClub.shortName) }} size="sm" markSize={20} />
              <span className="text-[12px] text-ink-muted">{m.finished ? "종료" : m.homeScore !== null ? "진행 중(지연)" : "예정"}</span>
            </li>
          ))}
        </ul>
      )}
      <ExternalLink href={NAVER_EPL_SCHEDULE_URL} className="inline-flex min-h-11 items-center font-bold">
        네이버 스포츠에서 중계·실시간 점수 보기
      </ExternalLink>
    </div>
  );
}

export async function TodayMatches() {
  await connection();
  const range = kstDayRange(new Date());
  const matches = await listMatchesBetween(range.fromIso, range.toIso);
  return <TodayMatchList matches={matches} dayLabel={range.label} />;
}
