// 홈 "오늘의 프리미어리그 경기": DB 의 Match 만 쓴다 (실시간 API 호출 없음, 스코어 지연 허용).
// 오늘 날짜는 요청 시각이 필요하므로 connection() 뒤에 읽고, 페이지에서는 Suspense 로 감싼다.
import { connection } from "next/server";
import { listMatchesBetween, type MatchRow } from "@/lib/db/queries/matches";
import { NAVER_EPL_SCHEDULE_URL, kstDayRange } from "@/lib/view-models/links";
import { clubHref } from "@/lib/view-models/club-slugs";
import Link from "next/link";
import { ClubMark, ExternalLink, NoData } from "@/components/ui/primitives";

function kstTime(d: Date): string {
  const k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return `${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}

export function TodayMatchList({
  matches,
  dayLabel,
  now = new Date(),
}: {
  matches: MatchRow[];
  dayLabel: string;
  now?: Date;
}) {
  return (
    <div className="flex flex-col gap-3">
      {matches.length === 0 ? (
        <p className="m-0 text-[15px]">
          <NoData className="font-bold">오늘 경기 정보 없음</NoData>
        </p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 xl:grid-cols-4">
          {matches.map((m) => {
            const scored = m.homeScore !== null && m.awayScore !== null;
            // FPL 은 보너스 확정 뒤에야 finished 를 켠다. 점수가 있고 킥오프 2시간 10분이 지났으면 끝난 경기로 본다.
            const over =
              m.finished ||
              (scored && now.getTime() - m.date.getTime() > 130 * 60 * 1000);
            const status = over ? "종료" : scored ? "진행 중(지연)" : "예정";
            return (
              <li
                key={`${m.date.toISOString()}-${m.homeClub.shortName}`}
                className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-[10px] bg-tile2 px-3 py-3 text-center"
              >
                <TeamCell club={m.homeClub} />
                <div className="min-w-[88px]">
                  <span className="font-num text-[32px] leading-none font-bold sm:text-[40px]">
                    {scored ? `${m.homeScore}–${m.awayScore}` : "vs"}
                  </span>
                  <p className="m-0 mt-1.5 text-[13px] text-ink-muted">
                    <time dateTime={m.date.toISOString()} className="font-num">
                      {kstTime(m.date)}
                    </time>
                    {" · "}
                    {status}
                  </p>
                  <Link
                    href={`/predictions/${m.id}`}
                    className="mt-1 inline-flex min-h-11 items-center text-[13px] font-bold text-accent"
                  >
                    {over ? "예측 점검" : "승부예측"}
                  </Link>
                </div>
                <TeamCell club={m.awayClub} />
              </li>
            );
          })}
        </ul>
      )}
      <ExternalLink
        href={NAVER_EPL_SCHEDULE_URL}
        className="inline-flex min-h-12 items-center justify-center rounded-[10px] bg-tile2 font-bold !text-ink !no-underline hover:bg-surface-hover"
      >
        네이버 스포츠에서 중계·실시간 점수 보기
      </ExternalLink>
      <p className="m-0 text-[13px] text-ink-muted">
        {dayLabel} (한국 시간) · 점수는 늦게 반영될 수 있습니다. 선수별 기록은
        경기 종료 2~4시간 뒤 갱신.
      </p>
    </div>
  );
}

function TeamCell({ club }: { club: MatchRow["homeClub"] }) {
  const href = clubHref(club.shortName);
  const inner = (
    <>
      <span className="sm:hidden">
        <ClubMark club={club} size={40} />
      </span>
      <span className="hidden sm:inline-flex">
        <ClubMark club={club} size={64} />
      </span>
      <strong className="text-[15px] leading-tight sm:text-[17px]">
        {club.nameKo}
      </strong>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="flex min-h-11 flex-col items-center gap-2 text-ink no-underline hover:text-accent"
    >
      {inner}
    </Link>
  ) : (
    <div className="flex flex-col items-center gap-2">{inner}</div>
  );
}

export async function TodayMatches() {
  await connection();
  const now = new Date();
  const range = kstDayRange(now);
  const matches = await listMatchesBetween(range.fromIso, range.toIso);
  return <TodayMatchList matches={matches} dayLabel={range.label} now={now} />;
}
