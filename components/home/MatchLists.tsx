// 홈 "최근 경기 결과"·"예정 경기": DB 의 Match 만 쓴다 (실시간 API 없음). 오늘 경기는 TodayMatches 가 따로 보여 준다.
import { connection } from "next/server";
import Link from "next/link";
import {
  listResultsBefore,
  listUpcomingFrom,
  type MatchRow,
} from "@/lib/db/queries/matches";
import { kstDayRange } from "@/lib/view-models/links";
import { clubHref } from "@/lib/view-models/club-slugs";
import { ClubMark, NoData } from "@/components/ui/primitives";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

function kstDate(d: Date) {
  const k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return {
    key: `${k.getUTCFullYear()}-${k.getUTCMonth()}-${k.getUTCDate()}`,
    label: `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${WEEK[k.getUTCDay()]})`,
    time: `${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`,
  };
}

function groupByDay(matches: MatchRow[]) {
  const groups: { key: string; label: string; items: MatchRow[] }[] = [];
  for (const m of matches) {
    const d = kstDate(m.date);
    const last = groups[groups.length - 1];
    if (last && last.key === d.key) last.items.push(m);
    else groups.push({ key: d.key, label: d.label, items: [m] });
  }
  return groups;
}

function Team({
  club,
  right,
}: {
  club: MatchRow["homeClub"];
  right?: boolean;
}) {
  const href = clubHref(club.shortName);
  const name = (
    <span className="truncate text-[15px] font-bold">{club.nameKo}</span>
  );
  const body = right ? (
    <>
      <ClubMark club={club} size={28} />
      {name}
    </>
  ) : (
    <>
      {name}
      <ClubMark club={club} size={28} />
    </>
  );
  const cls = `flex min-w-0 items-center gap-2 ${right ? "justify-start" : "justify-end"}`;
  return href ? (
    <Link
      href={href}
      className={`${cls} min-h-11 text-ink no-underline hover:text-accent`}
    >
      {body}
    </Link>
  ) : (
    <div className={`${cls} min-h-11`}>{body}</div>
  );
}

export function MatchGroups({
  matches,
  mode,
  empty,
}: {
  matches: MatchRow[];
  mode: "result" | "upcoming";
  empty: string;
}) {
  if (matches.length === 0)
    return (
      <p className="m-0 text-[15px]">
        <NoData className="font-bold">{empty}</NoData>
      </p>
    );
  return (
    <div className="flex flex-col gap-3">
      {groupByDay(matches).map((g) => (
        <div key={g.key}>
          <h3 className="m-0 mb-1 text-[13px] font-bold text-ink-muted">
            {g.label}
          </h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {g.items.map((m) => (
              <li
                key={`${m.date.toISOString()}-${m.homeClub.shortName}`}
                className="grid grid-cols-[1fr_72px_1fr] items-center gap-2 shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none"
              >
                <Team club={m.homeClub} />
                <div className="text-center font-num">
                  {mode === "result" ? (
                    <span className="text-[20px] font-bold">
                      {m.homeScore}–{m.awayScore}
                    </span>
                  ) : (
                    <Link
                      href={`/predictions/${m.id}`}
                      aria-label={`${m.homeClub.nameKo} 대 ${m.awayClub.nameKo} 승부예측 보기`}
                      className="inline-flex min-h-11 flex-col items-center justify-center text-ink-muted no-underline hover:text-accent"
                    >
                      <time
                        dateTime={m.date.toISOString()}
                        className="text-[15px]"
                      >
                        {kstDate(m.date).time}
                      </time>
                      <span className="text-[11px] font-bold text-accent">
                        승부예측
                      </span>
                    </Link>
                  )}
                </div>
                <Team club={m.awayClub} right />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** 오늘(한국 날짜) 이전에 끝난 최근 경기 */
export async function RecentResults({ limit = 10 }: { limit?: number }) {
  await connection();
  const matches = await listResultsBefore(
    kstDayRange(new Date()).fromIso,
    limit,
  );
  return (
    <MatchGroups
      matches={matches}
      mode="result"
      empty="아직 끝난 경기가 없습니다"
    />
  );
}

/** 오늘 이후(내일부터) 예정 경기 */
export async function UpcomingMatches({ limit = 10 }: { limit?: number }) {
  await connection();
  const matches = await listUpcomingFrom(kstDayRange(new Date()).toIso, limit);
  return (
    <MatchGroups
      matches={matches}
      mode="upcoming"
      empty="예정된 경기가 없습니다"
    />
  );
}
