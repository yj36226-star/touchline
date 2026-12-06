// 승부예측 목록 (/predictions): 예정 경기마다 터치라인의 추정 확률. 계산은 lib/league/prediction.ts.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { actualOutcome, outcomeLabel } from "@/lib/league/review";
import {
  backtest,
  outcomeOf,
  isDone,
  predictMatch,
  type PredMatch,
} from "@/lib/league/prediction";
import { ClubMark, NoData } from "@/components/ui/primitives";
import { PREDICTION_NOTE, ProbBar } from "@/components/predictions/parts";
import { formatDateTime } from "@/components/community/format";

export const metadata: Metadata = {
  title: "승부예측",
  description: "예정된 프리미어리그 경기의 승·무·패 추정 확률과 근거",
};

async function List() {
  await connection();
  const now = new Date();
  const league = await getLeagueClubData();
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const upcoming = league.matches
    .filter(
      (m) =>
        !isDone(m, now) && m.date.getTime() > now.getTime() - 130 * 60 * 1000,
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 12);
  const all: PredMatch[] = league.matches;
  const recent = league.matches
    .filter((m) => isDone(m, now))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 10)
    .flatMap((m) => {
      const pred = predictMatch(m.homeClubId, m.awayClubId, all, m.date, now);
      const home = clubs.get(m.homeClubId);
      const away = clubs.get(m.awayClubId);
      if (!pred || !home || !away) return [];
      const predicted = outcomeOf(pred);
      const actual = actualOutcome(
        m.homeScore as number,
        m.awayScore as number,
      );
      return [{ m, home, away, predicted, actual, hit: predicted === actual }];
    });
  const bt = backtest(all, now);
  return (
    <>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2">
        {upcoming.map((m) => {
          const home = clubs.get(m.homeClubId);
          const away = clubs.get(m.awayClubId);
          if (!home || !away) return null;
          const pred = predictMatch(
            m.homeClubId,
            m.awayClubId,
            all,
            m.date,
            now,
          );
          return (
            <li key={m.id} className="rounded-[10px] bg-tile2 p-4">
              <p className="m-0 mb-2 text-[13px] text-ink-muted">
                <time dateTime={m.date.toISOString()}>
                  {formatDateTime(m.date)}
                </time>
                {m.gameweek ? ` · ${m.gameweek}라운드` : ""}
              </p>
              <Link
                href={`/predictions/${m.id}`}
                className="mb-3 grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-3 text-ink no-underline hover:text-accent"
              >
                <span className="flex items-center justify-end gap-2 text-right font-bold">
                  {home.nameKo}
                  <ClubMark club={home} size={32} />
                </span>
                <span className="text-[13px] text-ink-muted">vs</span>
                <span className="flex items-center gap-2 font-bold">
                  <ClubMark club={away} size={32} />
                  {away.nameKo}
                </span>
              </Link>
              {pred ? (
                <ProbBar
                  p={pred}
                  home={home.nameKo}
                  away={away.nameKo}
                  size="sm"
                />
              ) : (
                <p className="m-0 text-[14px]">
                  <NoData>시즌 초반이라 예측하지 않습니다</NoData>
                </p>
              )}
              <Link
                href={`/predictions/${m.id}`}
                className="mt-2 inline-flex min-h-11 items-center text-[14px] font-bold text-accent"
              >
                근거와 댓글 보기 →
              </Link>
            </li>
          );
        })}
      </ul>
      {upcoming.length === 0 ? (
        <p className="m-0">
          <NoData className="font-bold">예정된 경기가 없습니다.</NoData>
        </p>
      ) : null}
      {bt.hitRate !== null ? (
        <p className="m-0 mt-4 text-[14px] leading-relaxed">
          <b>이 예측은 얼마나 맞았나</b> — 올 시즌 이미 끝난 {bt.games}경기를
          &quot;그 경기 직전까지의 기록&quot;만으로 다시 예측해 보니 승·무·패
          방향이 맞은 비율은{" "}
          <b className="font-num">{Math.round(bt.hitRate * 100)}%</b>
          였습니다. 매번 &quot;홈 승&quot;으로 찍으면{" "}
          <span className="font-num">
            {Math.round((bt.baselineHomeRate ?? 0) * 100)}%
          </span>
          , 무작정 찍으면 약 33%입니다. 축구는 번복이 잦아 이 정도가 한계에
          가깝습니다.
        </p>
      ) : null}
      {recent.length ? (
        <div className="mt-6">
          <h2 className="m-0 mb-1 text-[18px] font-bold">
            최근 끝난 경기, 예측은 맞았나
          </h2>
          <p className="m-0 mb-2 text-[13px] text-ink-muted">
            각 경기 직전까지의 기록으로 다시 계산한 예측입니다. 경기를 누르면
            빗나간 이유를 기록으로 확인할 수 있습니다.
          </p>
          <ul className="m-0 grid list-none gap-1 p-0">
            {recent.map(({ m, home, away, predicted, actual, hit }) => (
              <li key={m.id}>
                <Link
                  href={`/predictions/${m.id}`}
                  className="grid min-h-11 grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[10px] bg-tile2 px-3 py-2 text-ink no-underline hover:bg-surface-hover"
                >
                  <b
                    className={`inline-grid h-7 w-14 place-items-center rounded text-[13px] ${hit ? "bg-up-soft text-up-ink" : "bg-warn/20 text-warn"}`}
                  >
                    {hit ? "적중" : "빗나감"}
                  </b>
                  <span className="min-w-0 truncate font-bold">
                    {home.nameKo}{" "}
                    <span className="font-num">
                      {m.homeScore}–{m.awayScore}
                    </span>{" "}
                    {away.nameKo}
                  </span>
                  <span className="text-right text-[13px] text-ink-muted">
                    예측 {outcomeLabel(predicted)}
                    {hit ? "" : ` · 결과 ${outcomeLabel(actual)}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

export default function PredictionsPage() {
  return (
    <div className="board">
      <section
        aria-labelledby="pred-h"
        className="card col-span-12 flex flex-col gap-4"
      >
        <h1 id="pred-h" className="m-0 text-[28px] font-bold">
          승부예측
        </h1>
        <p className="m-0 max-w-[70ch] text-[15px] leading-relaxed text-ink-muted">
          {PREDICTION_NOTE}
        </p>
        <Suspense
          fallback={<p className="m-0 text-ink-muted">예측을 불러오는 중…</p>}
        >
          <List />
        </Suspense>
      </section>
    </div>
  );
}
