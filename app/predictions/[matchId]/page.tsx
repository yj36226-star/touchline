// 승부예측 상세 (/predictions/[matchId]): 승·무·패 추정 확률, 기대 득점, 근거 표, 그리고 댓글.
// 끝난 경기는 "그 경기 직전까지의 기록"으로 다시 계산한 예측과 실제 결과를 나란히 보여 준다.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { leagueStandings } from "@/lib/view-models/club";
import {
  isDone,
  outcomeOf,
  predictMatch,
  type Outcome,
  type TeamForm,
} from "@/lib/league/prediction";
import { ensureMatchThread } from "@/lib/community/matchThread";
import { listComments } from "@/lib/community/posts";
import { Comments } from "@/components/community/Comments";
import {
  loadTagOptions,
  requestMember,
  withWhen,
} from "@/components/community/data";
import {
  formatDateTime,
  pickParam,
  positiveInt,
} from "@/components/community/format";
import { NoData } from "@/components/ui/primitives";
import {
  FormChips,
  PREDICTION_NOTE,
  ProbBar,
  TeamHead,
} from "@/components/predictions/parts";

export const metadata: Metadata = { title: "승부예측 상세" };

const f2 = (v: number | null) => (v === null ? "—" : v.toFixed(2));
const idx = (v: number) => v.toFixed(2);
const OUTCOME_LABEL: Record<Outcome, string> = {
  H: "홈 승",
  D: "무승부",
  A: "원정 승",
};

function Row({
  label,
  a,
  b,
  hint,
}: {
  label: string;
  a: React.ReactNode;
  b: React.ReactNode;
  hint?: string;
}) {
  return (
    <tr>
      <td className="!text-right font-num">{a}</td>
      <th scope="row" className="!text-center !font-normal">
        {label}
        {hint ? (
          <span className="block text-[12px] text-ink-muted">{hint}</span>
        ) : null}
      </th>
      <td className="font-num">{b}</td>
    </tr>
  );
}

function BasisTable({
  home,
  away,
  homeName,
  awayName,
  rank,
}: {
  home: TeamForm;
  away: TeamForm;
  homeName: string;
  awayName: string;
  rank: Map<number, { rank: number; points: number; played: number }>;
}) {
  const hr = rank.get(home.clubId);
  const ar = rank.get(away.clubId);
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label="예측 근거 표 (가로로 스크롤)"
      tabIndex={0}
    >
      <table className="data-table w-full border-collapse text-[15px]">
        <caption className="sr-only">
          {homeName}과 {awayName}의 예측 근거 비교
        </caption>
        <thead>
          <tr>
            <th scope="col" className="!text-right">
              {homeName}
            </th>
            <th scope="col" className="!text-center">
              항목
            </th>
            <th scope="col">{awayName}</th>
          </tr>
        </thead>
        <tbody>
          <Row
            label="순위 · 승점"
            a={hr ? `${hr.rank}위 · ${hr.points}점` : "—"}
            b={ar ? `${ar.rank}위 · ${ar.points}점` : "—"}
            hint="우리 계산, 확정 경기만"
          />
          <Row
            label="경기당 득점"
            a={f2(home.goalsForPerGame)}
            b={f2(away.goalsForPerGame)}
            hint="시즌 전체"
          />
          <Row
            label="경기당 실점"
            a={f2(home.goalsAgainstPerGame)}
            b={f2(away.goalsAgainstPerGame)}
            hint="시즌 전체"
          />
          <Row
            label="이 장소 경기당 득점"
            a={`${f2(home.venueForPerGame)} (홈 ${home.venueGames}경기)`}
            b={`${f2(away.venueForPerGame)} (원정 ${away.venueGames}경기)`}
          />
          <Row
            label="이 장소 경기당 실점"
            a={f2(home.venueAgainstPerGame)}
            b={f2(away.venueAgainstPerGame)}
          />
          <Row
            label="최근 5경기"
            a={<FormChips last5={home.last5} />}
            b={<FormChips last5={away.last5} />}
            hint="오래된 것 → 최근"
          />
          <Row
            label="공격력 지수"
            a={idx(home.attack)}
            b={idx(away.attack)}
            hint="1.00 = 리그 평균, 높을수록 강함"
          />
          <Row
            label="수비 지수"
            a={idx(home.defense)}
            b={idx(away.defense)}
            hint="1.00 = 리그 평균, 낮을수록 실점이 적음"
          />
        </tbody>
      </table>
    </div>
  );
}

async function Detail({
  params,
  searchParams,
}: {
  params: PageProps<"/predictions/[matchId]">["params"];
  searchParams: PageProps<"/predictions/[matchId]">["searchParams"];
}) {
  const [{ matchId: raw }, sp] = await Promise.all([params, searchParams]);
  const matchId = positiveInt(raw);
  if (!matchId) notFound();
  const viewer = await requestMember();
  const now = new Date();
  const league = await getLeagueClubData();
  const match = league.matches.find((m) => m.id === matchId);
  if (!match) notFound();
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const home = clubs.get(match.homeClubId);
  const away = clubs.get(match.awayClubId);
  if (!home || !away) notFound();

  const done = isDone(match, now);
  const pred = predictMatch(
    match.homeClubId,
    match.awayClubId,
    league.matches,
    match.date,
    now,
  );
  const standings = new Map(
    leagueStandings(league).map((r) => [
      r.clubId,
      { rank: r.rank, points: r.points, played: r.played },
    ]),
  );

  const title = `${home.nameKo} vs ${away.nameKo} 승부예측`;
  const threadId = await ensureMatchThread(prisma, matchId, title);
  const sort = pickParam(sp.sort, ["latest", "likes"] as const, "latest");
  const [comments, tagOpts, total] = await Promise.all([
    listComments(prisma, threadId, { sort, viewerId: viewer?.id ?? null }),
    loadTagOptions(),
    prisma.comment.count({ where: { postId: threadId, status: "public" } }),
  ]);

  const actual: Outcome | null = done
    ? (match.homeScore as number) > (match.awayScore as number)
      ? "H"
      : match.homeScore === match.awayScore
        ? "D"
        : "A"
    : null;
  const predicted = pred ? outcomeOf(pred) : null;

  return (
    <>
      <section
        aria-labelledby="pd-h"
        className="card col-span-12 flex flex-col gap-5 board:col-span-7"
      >
        <p className="m-0 text-[13px] text-ink-muted">
          <Link href="/predictions" className="text-ink-muted">
            승부예측
          </Link>
          {" · "}
          <time dateTime={match.date.toISOString()}>
            {formatDateTime(match.date)}
          </time>
          {match.gameweek ? ` · ${match.gameweek}라운드` : ""}
        </p>
        <h1 id="pd-h" className="sr-only">
          {title}
        </h1>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <TeamHead club={home} side="홈" />
          <div className="text-center">
            {done ? (
              <span className="font-num text-[40px] leading-none font-bold">
                {match.homeScore}–{match.awayScore}
              </span>
            ) : (
              <span className="text-[22px] text-ink-muted">vs</span>
            )}
          </div>
          <TeamHead club={away} side="원정" />
        </div>

        {pred ? (
          <>
            <ProbBar p={pred} home={home.nameKo} away={away.nameKo} />
            <dl className="m-0 grid grid-cols-1 gap-3 text-[15px] sm:grid-cols-3">
              <div className="rounded-[10px] bg-tile2 p-3">
                <dt className="text-[13px] text-ink-muted">예상 득점</dt>
                <dd className="m-0 font-num text-[20px] font-bold">
                  {pred.expectedHomeGoals.toFixed(1)} :{" "}
                  {pred.expectedAwayGoals.toFixed(1)}
                </dd>
              </div>
              <div className="rounded-[10px] bg-tile2 p-3">
                <dt className="text-[13px] text-ink-muted">
                  가장 가능성 큰 점수
                </dt>
                <dd className="m-0 font-num text-[20px] font-bold">
                  {pred.likelyScore.home}–{pred.likelyScore.away}
                  <small className="ml-1.5 text-[13px] font-normal text-ink-muted">
                    약 {pred.likelyScore.percent}%
                  </small>
                </dd>
              </div>
              <div className="rounded-[10px] bg-tile2 p-3">
                <dt className="text-[13px] text-ink-muted">참고한 경기</dt>
                <dd className="m-0 font-num text-[20px] font-bold">
                  {pred.sampleGames}경기
                  {pred.confidence === "low" ? (
                    <small className="ml-1.5 text-[13px] font-normal text-warn">
                      표본 부족
                    </small>
                  ) : null}
                </dd>
              </div>
            </dl>
            {done && predicted && actual ? (
              <p
                className={`m-0 rounded-[10px] p-3 text-[15px] ${predicted === actual ? "bg-up-soft text-up-ink" : "bg-tile2"}`}
              >
                <b>예측 점검</b> — 경기 직전 기록으로 계산한 예측은{" "}
                <b>{OUTCOME_LABEL[predicted]}</b>, 실제 결과는{" "}
                <b>{OUTCOME_LABEL[actual]}</b>
                {predicted === actual
                  ? "으로 방향이 맞았습니다."
                  : "이어서 빗나갔습니다."}
              </p>
            ) : null}
            <div>
              <h2 className="m-0 mb-2 text-[16px] font-bold">예측 근거</h2>
              <BasisTable
                home={pred.home}
                away={pred.away}
                homeName={home.nameKo}
                awayName={away.nameKo}
                rank={standings}
              />
            </div>
            <div className="text-[14px] leading-relaxed text-ink-muted">
              <h2 className="m-0 mb-1 text-[16px] font-bold text-ink">
                어떻게 계산했나
              </h2>
              <ol className="m-0 grid gap-1 pl-5">
                <li>
                  끝난 경기의 득점·실점으로 구단마다 공격력·수비력 지수를
                  만듭니다(리그 평균 = 1.00). 시즌 전체, 홈/원정 따로, 최근
                  5경기를 섞고, 경기 수가 적으면 평균 쪽으로 끌어당깁니다.
                </li>
                <li>
                  두 구단의 지수와 리그 평균 득점(홈{" "}
                  {pred.leagueHomeGoals.toFixed(2)}, 원정{" "}
                  {pred.leagueAwayGoals.toFixed(2)})으로 이 경기의 기대 득점을
                  만듭니다. 홈 구단은 평균적으로 원정보다{" "}
                  {pred.homeAdvantage.toFixed(2)}배 득점합니다.
                </li>
                <li>
                  기대 득점으로 득점 분포(푸아송)를 만들어 겹쳐서 승·무·패
                  확률을 구합니다.
                </li>
                <li>
                  선수 부상·결장, 상대 전적, 일정 피로, 배당은 반영하지
                  않습니다.
                </li>
              </ol>
            </div>
          </>
        ) : (
          <p className="m-0">
            <NoData className="font-bold">
              시즌 초반이라 쓸 수 있는 경기가 적어 예측하지 않습니다.
            </NoData>
          </p>
        )}
        <p className="m-0 text-[13px] text-ink-muted">{PREDICTION_NOTE}</p>
      </section>

      <section
        aria-labelledby="pd-comments"
        className="card col-span-12 board:col-span-5 board:self-start"
      >
        <h2 id="pd-comments" className="m-0 mb-1 text-[18px] font-bold">
          이 경기 예측, 어떻게 보세요?
        </h2>
        <p className="m-0 mb-3 text-[14px] text-ink-muted">
          내 예상과 이유를 댓글로 남겨 보세요. 숫자로 말하고 싶다면 선수 근거
          카드를 붙일 수 있습니다.
        </p>
        <Comments
          postId={threadId}
          comments={withWhen(comments, now)}
          total={total}
          sort={sort}
          loggedIn={Boolean(viewer)}
          canWrite={Boolean(viewer?.canWrite)}
          canAccept={false}
          kind="board"
          players={tagOpts.players}
        />
      </section>
    </>
  );
}

export default function PredictionDetailPage(
  props: PageProps<"/predictions/[matchId]">,
) {
  return (
    <div className="board">
      <Suspense
        fallback={
          <div className="card col-span-12 text-ink-muted">
            예측을 불러오는 중…
          </div>
        }
      >
        <Detail params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
