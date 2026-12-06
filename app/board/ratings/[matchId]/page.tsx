// 경기 평점 표 (/board/ratings/[matchId], 시안 b-view). 팬 평점(1~10) · 분포 · 공감 많은 한 줄 평을
// 그 경기 터치라인 기록(출전시간·xGI)과 나란히 둔다. 팬 평점은 분석이 아님을 늘 적는다.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import {
  getMatchRatingBoard,
  listRatingComments,
} from "@/lib/community/ratings";
import { FAN_RATING_NOTE } from "@/lib/community/labels";
import { LikeButton, ReportButton } from "@/components/community/Interactive";
import { BoardTabs, CrestImg, TextBody } from "@/components/community/parts";
import {
  Distribution,
  WindowLabel,
  scoreText,
} from "@/components/community/ratingParts";
import {
  formatCount,
  formatDateTime,
  pickParam,
  positiveInt,
} from "@/components/community/format";
import { requestMember } from "@/components/community/data";

export const metadata: Metadata = { title: "경기 후 평점" };

function q(
  matchId: number,
  side: number,
  player: number | null,
  csort: string,
) {
  const p = new URLSearchParams();
  if (side) p.set("side", String(side));
  if (player) p.set("player", String(player));
  if (csort !== "likes") p.set("csort", csort);
  const s = p.toString();
  return `/board/ratings/${matchId}${s ? `?${s}` : ""}`;
}

async function BoardArea({
  params,
  searchParams,
}: {
  params: PageProps<"/board/ratings/[matchId]">["params"];
  searchParams: PageProps<"/board/ratings/[matchId]">["searchParams"];
}) {
  const [{ matchId: raw }, sp] = await Promise.all([params, searchParams]);
  const matchId = positiveInt(raw);
  if (!matchId) notFound();
  const viewer = await requestMember();
  const now = new Date();
  const res = await getMatchRatingBoard(prisma, matchId, {
    viewerId: viewer?.id ?? null,
    now,
  });
  if (!res.ok) notFound();
  const b = res.data;
  const m = b.match;
  const sideIdx = pickParam(sp.side, ["0", "1"] as const, "0") === "1" ? 1 : 0;
  const side = b.sides[sideIdx];
  const playerId = positiveInt(sp.player) ?? side.players[0]?.playerId ?? null;
  const selected =
    side.players.find((p) => p.playerId === playerId) ??
    b.sides.flatMap((s) => s.players).find((p) => p.playerId === playerId) ??
    null;
  const csort = pickParam(sp.csort, ["likes", "latest"] as const, "likes");
  const comments = selected
    ? await listRatingComments(prisma, {
        matchId,
        playerId: selected.playerId,
        sort: csort,
        viewerId: viewer?.id ?? null,
        pageSize: 20,
      })
    : null;
  const myCount = Object.keys(b.myRatings).length;

  return (
    <>
      <section className="card col-span-12" aria-labelledby="rb-h">
        <BoardTabs active="ratings" />
        <h1 id="rb-h" className="sr-only">
          {m.home.nameKo} {scoreText(m)} {m.away.nameKo} 경기 후 평점
        </h1>
        <p className="mt-4 mb-1.5 text-[13px] text-ink-muted">
          <Link
            href={
              m.gameweek ? `/board/ratings?gw=${m.gameweek}` : "/board/ratings"
            }
            className="text-ink-muted"
          >
            경기 후 평점
          </Link>
          {m.gameweek ? ` · ${m.gameweek}라운드` : ""}
        </p>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-center">
          <div className="flex flex-col items-center gap-2">
            <CrestImg shortName={m.home.shortName} size={48} />
            <strong>{m.home.nameKo}</strong>
          </div>
          <div>
            <span className="num block text-[clamp(40px,5vw,56px)] leading-none font-bold">
              {scoreText(m)}
            </span>
            <p className="m-0 mt-1 text-[13px] text-ink-muted">
              {formatDateTime(m.date)} 킥오프
            </p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <CrestImg shortName={m.away.shortName} size={48} />
            <strong>{m.away.nameKo}</strong>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {m.window.state === "open" && !b.statsPending ? (
            <Link href={`/board/ratings/${m.matchId}/rate`} className="cm-btn">
              {myCount ? "내 평점 고치기" : "내 평점 매기기"}
            </Link>
          ) : null}
          <WindowLabel
            window={m.window}
            now={now}
            participants={m.participants}
          />
        </div>
        {b.statsPending ? (
          <p className="cm-note mt-4 text-center" role="status">
            기록 확정 전입니다. 선수 기록은 경기 종료 2~4시간 뒤 들어오고, 그
            뒤에 평점을 매길 수 있습니다.
          </p>
        ) : null}
      </section>

      <section
        className="card col-span-12 board:col-span-8"
        aria-labelledby="rb-t"
      >
        <h2 id="rb-t" className="m-0 mb-3 text-[16px] font-bold">
          {side.club.nameKo} 선수{" "}
          <span className="text-[13px] font-normal text-ink-muted">
            팬 평점(1~10)과 터치라인 기록을 나란히
          </span>
        </h2>
        <nav className="cm-seg mb-3" aria-label="구단">
          {b.sides.map((s, i) => (
            <Link
              key={s.club.id}
              href={q(matchId, i, null, csort)}
              aria-current={i === sideIdx ? "true" : undefined}
            >
              {s.club.nameKo}
            </Link>
          ))}
        </nav>
        {side.players.length ? (
          <div className="overflow-x-auto">
            <table
              className="cm-table min-w-[640px]"
              data-testid="rating-table"
            >
              <thead>
                <tr>
                  <th scope="col">선수</th>
                  <th scope="col" className="r">
                    출전
                  </th>
                  <th scope="col" className="r">
                    팬 평점
                  </th>
                  <th scope="col">분포</th>
                  <th scope="col" className="r">
                    이 경기 xGI
                  </th>
                  <th scope="col">공감 많은 한 줄 평</th>
                </tr>
              </thead>
              <tbody>
                {side.players.map((p) => (
                  <tr
                    key={p.playerId}
                    className={
                      p.playerId === selected?.playerId ? "sel" : undefined
                    }
                    aria-current={
                      p.playerId === selected?.playerId ? "true" : undefined
                    }
                  >
                    <td>
                      <Link
                        href={q(matchId, sideIdx, p.playerId, csort)}
                        className="inline-flex min-h-11 items-center font-bold text-ink no-underline hover:text-accent"
                      >
                        {p.name}
                      </Link>
                      <br />
                      <small className="text-ink-muted">
                        {p.positionDetail ?? p.position}
                      </small>
                    </td>
                    <td className="r">{p.minutes}분</td>
                    <td className="r">
                      <span className="num text-[22px] font-bold">
                        {p.fanAverage === null ? "—" : p.fanAverage.toFixed(1)}
                      </span>
                      <br />
                      <small className="text-ink-muted">
                        {formatCount(p.count)}명
                      </small>
                    </td>
                    <td>
                      <Distribution counts={p.distribution} />
                    </td>
                    <td className="r">
                      {p.xgi === null ? "—" : p.xgi.toFixed(2)}
                    </td>
                    <td className="max-w-[28ch] text-[14px] whitespace-normal text-ink-muted">
                      {p.topComment?.comment ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="cm-note">
            {b.statsPending
              ? "기록 확정 전이라 선수 목록이 아직 없습니다."
              : "이 경기에 뛴 선수 기록이 없습니다."}
          </p>
        )}
        <p className="m-0 mt-2 text-[13px] text-ink-muted">
          {FAN_RATING_NOTE} · 교체로 짧게 뛴 선수도 평점을 받습니다 (출전 안 한
          선수는 목록에 없음) · 경기 기록: FPL 공개 데이터(경기 종료 2~4시간 뒤
          확정)
        </p>
      </section>

      <aside
        className="card col-span-12 board:col-span-4 board:self-start"
        aria-labelledby="rb-c"
      >
        {selected && comments ? (
          <>
            <h2 id="rb-c" className="m-0 mb-2 text-[16px] font-bold">
              {selected.name} 한 줄 평{" "}
              <span className="text-[13px] font-normal text-ink-muted">
                {formatCount(comments.total)}개
              </span>
            </h2>
            <nav className="cm-seg mb-2" aria-label="정렬">
              <Link
                href={q(matchId, sideIdx, selected.playerId, "likes")}
                aria-current={csort === "likes" ? "true" : undefined}
              >
                공감순
              </Link>
              <Link
                href={q(matchId, sideIdx, selected.playerId, "latest")}
                aria-current={csort === "latest" ? "true" : undefined}
              >
                최신순
              </Link>
            </nav>
            {comments.items.length ? (
              <ul className="cm-cmts">
                {comments.items.map((c) =>
                  c.comment === null ? (
                    <li
                      key={c.ratingId}
                      className="cm-cmt"
                      data-testid="rating-comment-hidden"
                    >
                      <div className="who">
                        <b>가려진 한 줄 평</b>
                      </div>
                      <p className="cm-gone">
                        {c.hidden?.reasonLabel ?? "가려진 한 줄 평"}
                      </p>
                    </li>
                  ) : (
                    <li key={c.ratingId} className="cm-cmt">
                      <div className="who">
                        <b>{c.nickname ?? "탈퇴 회원"}</b>
                        <span className="cm-lab ex num">평점 {c.score}</span>
                        {c.hidden ? (
                          <span className="cm-lab w">
                            가려짐 (나에게만 보임)
                          </span>
                        ) : null}
                      </div>
                      <p className="cm-cmt-body">
                        <TextBody segments={c.commentSegments} />
                      </p>
                      <div className="cm-mini">
                        <LikeButton
                          targetType="rating"
                          targetId={c.ratingId}
                          liked={c.viewer.liked}
                          count={c.likeCount}
                          variant="mini"
                        />
                        {viewer && !c.viewer.isAuthor ? (
                          <ReportButton
                            targetType="rating"
                            targetId={c.ratingId}
                            variant="mini"
                          />
                        ) : null}
                      </div>
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <p className="cm-note">아직 한 줄 평이 없습니다.</p>
            )}
            {selected ? (
              <p className="m-0 mt-3 text-[13px] text-ink-muted">
                평점 참여 {formatCount(selected.count)}명 · 팬 평균{" "}
                {selected.fanAverage?.toFixed(1) ?? "—"}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <h2 id="rb-c" className="m-0 mb-2 text-[16px] font-bold">
              한 줄 평
            </h2>
            <p className="cm-note">선수를 고르면 한 줄 평이 보입니다.</p>
          </>
        )}
      </aside>
    </>
  );
}

export default function MatchRatingPage(
  props: PageProps<"/board/ratings/[matchId]">,
) {
  return (
    <div className="board">
      <Suspense
        fallback={
          <div
            className="card col-span-12 h-80 animate-pulse"
            aria-busy="true"
          />
        }
      >
        <BoardArea params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
