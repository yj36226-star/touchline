// 프리미어리그 순위 (우리 계산, 확정 경기만). 전체 20팀 표는 /standings, 홈은 위 5팀만 LeagueTop 으로 보여 준다.
import Link from "next/link";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { buildLeagueTable } from "@/lib/view-models/club";
import { ClubMark, NoData } from "@/components/ui/primitives";

export async function LeagueTable() {
  const league = await getLeagueClubData();
  const table = buildLeagueTable(league);
  if (!table) {
    return (
      <p className="m-0">
        <NoData className="font-bold">시즌 시작 전이라 순위가 없습니다.</NoData>
      </p>
    );
  }
  return (
    <>
      <div
        className="overflow-x-auto"
        role="region"
        aria-label="프리미어리그 순위표 (가로로 스크롤)"
        tabIndex={0}
      >
        <table className="data-table w-full border-collapse [&_td]:text-[15px]">
          <caption className="sr-only">
            프리미어리그 20개 구단 순위 ({table.gameweekText})
          </caption>
          <thead>
            <tr>
              <th scope="col" className="!text-right">
                순위
              </th>
              <th scope="col">구단</th>
              <th scope="col" className="!text-right">
                경기
              </th>
              <th scope="col" className="!text-right">
                승
              </th>
              <th scope="col" className="!text-right">
                무
              </th>
              <th scope="col" className="!text-right">
                패
              </th>
              <th scope="col" className="!text-right">
                득실
              </th>
              <th scope="col" className="!text-right">
                승점
              </th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.club.shortName}>
                <td className="!text-right font-num">{r.rank}</td>
                <td>
                  {r.club.href ? (
                    <Link
                      href={r.club.href}
                      className="inline-flex min-h-11 items-center gap-2.5 font-bold text-ink no-underline hover:text-accent"
                    >
                      <ClubMark club={r.club} size={28} />
                      {r.club.nameKo}
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-11 items-center gap-2.5">
                      <ClubMark club={r.club} size={28} />
                      {r.club.nameKo}
                    </span>
                  )}
                </td>
                <td className="!text-right font-num">{r.played}</td>
                <td className="!text-right font-num">{r.won}</td>
                <td className="!text-right font-num">{r.drawn}</td>
                <td className="!text-right font-num">{r.lost}</td>
                <td
                  className={`!text-right font-num ${r.goalDiffText.startsWith("+") ? "text-up" : r.goalDiffText.startsWith("−") ? "text-warn" : ""}`}
                >
                  {r.goalDiffText}
                </td>
                <td className="!text-right font-num !text-[22px] font-bold">
                  {r.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-[13px] text-ink-muted">
        {table.gameweekText} · 빅6 구단 이름을 누르면 선수단 전원을 볼 수
        있습니다.
      </p>
    </>
  );
}

/** 홈용: 위 5팀만, 구단 이름은 빅6만 링크 */
export async function LeagueTop({ count = 5 }: { count?: number }) {
  const league = await getLeagueClubData();
  const table = buildLeagueTable(league);
  if (!table) {
    return (
      <p className="m-0">
        <NoData className="font-bold">시즌 시작 전이라 순위가 없습니다.</NoData>
      </p>
    );
  }
  return (
    <ol className="m-0 list-none p-0" aria-label={`순위 위 ${count}팀`}>
      {table.rows.slice(0, count).map((r) => (
        <li
          key={r.club.shortName}
          className="grid min-h-11 grid-cols-[24px_1fr_auto] items-center gap-2.5 shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none"
        >
          <span className="font-num text-ink-muted">{r.rank}</span>
          {r.club.href ? (
            <Link
              href={r.club.href}
              className="inline-flex min-h-11 items-center gap-2.5 font-bold text-ink no-underline hover:text-accent"
            >
              <ClubMark club={r.club} size={28} />
              {r.club.nameKo}
            </Link>
          ) : (
            <span className="inline-flex min-h-11 items-center gap-2.5">
              <ClubMark club={r.club} size={28} />
              {r.club.nameKo}
            </span>
          )}
          <b className="font-num text-[18px]">{r.points}</b>
        </li>
      ))}
    </ol>
  );
}
