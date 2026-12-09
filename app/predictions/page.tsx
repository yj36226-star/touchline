// 승부예측 (/predictions): "터치라인 vs 팬". 예정 경기마다 터치라인의 추정 확률과 팬 투표를 나란히 두고,
// 내가 고른 뒤에야 팬 비율이 열린다. 끝난 경기는 누가 맞혔는지, 랭킹은 적중률로만 매긴다 (점수·보상 없음).
// 시안: docs/design/variants/predict/predict.html
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import {
  backtest,
  isDone,
  outcomeOf,
  predictMatch,
  type PredMatch,
  type Prediction,
} from "@/lib/league/prediction";
import {
  buildFanBoard,
  countVotes,
  fanPercents,
  majorityPick,
  resultOf,
  ROUND_MIN_GAMES,
  SEASON_MIN_GAMES,
  type Pick,
} from "@/lib/league/fan";
import { getVoteViews, listVotesForBoard } from "@/lib/league/votes";
import { outcomeLabel } from "@/lib/league/review";
import { ClubMark, NoData } from "@/components/ui/primitives";
import { CompareRows, PREDICTION_NOTE } from "@/components/predictions/parts";
import { VoteBox } from "@/components/predictions/VoteBox";
import { SignupNudge } from "@/components/community/SignupNudge";
import { requestMember } from "@/components/community/data";
import { formatDateTime, pickParam } from "@/components/community/format";

export const metadata: Metadata = {
  title: "승부예측",
  description:
    "터치라인의 추정 확률과 팬 투표를 나란히 보고, 내 예상을 골라 보세요",
};

const TABS = [
  { key: "upcoming", label: "예정 경기" },
  { key: "done", label: "끝난 경기 점검" },
  { key: "mine", label: "내 기록" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const kstDay = (d: Date) =>
  new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const dayLabel = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}.${String(d.getUTCDate()).padStart(2, "0")}(${"일월화수목금토"[d.getUTCDay()]})`;
};
const href = (q: { tab?: Tab; day?: string | null; rank?: string }) => {
  const p = new URLSearchParams();
  if (q.tab && q.tab !== "upcoming") p.set("tab", q.tab);
  if (q.day) p.set("day", q.day);
  if (q.rank && q.rank !== "round") p.set("rank", q.rank);
  const s = p.toString();
  return `/predictions${s ? `?${s}` : ""}`;
};

function Pill({
  kind,
  children,
}: {
  kind: "hit" | "miss" | "neutral";
  children: React.ReactNode;
}) {
  const cls =
    kind === "hit"
      ? "bg-up-soft text-up-ink"
      : kind === "miss"
        ? "bg-warn-soft text-warn-ink"
        : "bg-tile2 text-ink-muted";
  return (
    <span
      className={`inline-flex min-h-7 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-bold ${cls}`}
    >
      {children}
    </span>
  );
}

async function Body({
  searchParams,
}: {
  searchParams: PageProps<"/predictions">["searchParams"];
}) {
  const [sp, viewer] = await Promise.all([searchParams, requestMember()]);
  const tab = pickParam(
    sp.tab,
    ["upcoming", "done", "mine"] as const,
    "upcoming",
  ) as Tab;
  const rankScope = pickParam(sp.rank, ["round", "season"] as const, "round");
  const now = new Date();
  const league = await getLeagueClubData();
  const clubs = new Map(league.clubs.map((c) => [c.id, c]));
  const all: PredMatch[] = league.matches;
  const modelFor = (m: {
    homeClubId: number;
    awayClubId: number;
    date: Date;
  }): Prediction | null =>
    predictMatch(m.homeClubId, m.awayClubId, all, m.date, now);
  // 터치라인의 예상 결과를 경기마다 미리 계산해 둔다 (화면·랭킹이 같은 값을 쓴다)
  const modelPicks = new Map<number, Pick | null>(
    league.matches.map((m) => {
      const p = modelFor(m);
      return [m.id, p ? outcomeOf(p) : null] as const;
    }),
  );
  const modelPick = (id: number): Pick | null => modelPicks.get(id) ?? null;

  const doneMatches = league.matches
    .filter((m) => isDone(m, now))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  const upcomingAll = league.matches
    .filter(
      (m) =>
        !isDone(m, now) && m.date.getTime() > now.getTime() - 130 * 60 * 1000,
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const upcoming = upcomingAll.slice(0, 20);
  const days = [...new Set(upcoming.map((m) => kstDay(m.date)))];
  const day = days.includes(String(sp.day)) ? String(sp.day) : null;
  const shown = day ? upcoming.filter((m) => kstDay(m.date) === day) : upcoming;
  const upcomingRound = upcoming[0]?.gameweek ?? null;

  const votes = await listVotesForBoard(prisma);
  const fanMatches = league.matches.map((m) => ({
    id: m.id,
    gameweek: m.gameweek,
    date: m.date,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
  }));
  const lastRound =
    doneMatches.find((m) => m.gameweek !== null)?.gameweek ?? null;
  const roundBoard = buildFanBoard({
    matches: fanMatches,
    votes,
    modelPick,
    gameweek: lastRound,
  });
  const seasonBoard = buildFanBoard({
    matches: fanMatches,
    votes,
    modelPick,
    gameweek: null,
  });
  const board =
    rankScope === "round" && lastRound !== null ? roundBoard : seasonBoard;
  const me = viewer ? (seasonBoard.all.get(viewer.id) ?? null) : null;
  const myRound = viewer ? (roundBoard.all.get(viewer.id) ?? null) : null;
  const bt = backtest(all, now);

  const viewMap = await getVoteViews(
    prisma,
    shown.map((m) => m.id),
    viewer?.id ?? null,
    now,
  );
  const nextPath = href({ tab, day });

  const myVotes = viewer ? votes.filter((v) => v.userId === viewer.id) : [];

  return (
    <>
      <section
        aria-labelledby="pred-h"
        className="card col-span-12 flex flex-col gap-3"
      >
        <h1 id="pred-h" className="m-0 text-[28px] font-bold">
          승부예측{" "}
          <span className="text-[16px] font-normal text-ink-muted">
            터치라인 vs 팬
          </span>
        </h1>
        <p className="m-0 max-w-[70ch] text-[15px] leading-relaxed text-ink-muted">
          내 예상을 고르면 터치라인의 계산과 다른 팬의 선택이 나란히 보입니다.
          경기가 끝나면 누가 맞혔는지 정리합니다. 배당·베팅·포인트는 없습니다.
        </p>
        <nav aria-label="승부예측 보기">
          <ul className="m-0 flex list-none gap-1 overflow-x-auto p-0">
            {TABS.map((t) => (
              <li key={t.key}>
                <Link
                  href={href({ tab: t.key })}
                  aria-current={t.key === tab ? "page" : undefined}
                  className="flex min-h-11 items-center whitespace-nowrap rounded-lg px-3.5 font-medium text-ink-muted no-underline hover:text-ink aria-[current=page]:bg-tile2 aria-[current=page]:font-bold aria-[current=page]:text-ink"
                >
                  {t.key === "upcoming" && upcomingRound
                    ? `${upcomingRound}라운드 예정`
                    : t.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <section
        className="card col-span-12 flex flex-col gap-3 board:col-span-8"
        aria-label={TABS.find((t) => t.key === tab)?.label}
      >
        {tab === "upcoming" ? (
          <>
            {days.length > 1 ? (
              <ul
                className="m-0 flex list-none flex-wrap gap-1 p-0"
                aria-label="날짜"
              >
                <li>
                  <Link
                    href={href({ tab })}
                    aria-current={!day ? "page" : undefined}
                    className="inline-flex min-h-9 -skew-x-[14deg] items-center bg-tile2 px-4 text-[14px] text-ink-muted no-underline aria-[current=page]:bg-accent aria-[current=page]:font-bold aria-[current=page]:text-on-accent"
                  >
                    <span className="inline-flex items-center skew-x-[14deg]">
                      전체
                    </span>
                  </Link>
                </li>
                {days.map((d) => (
                  <li key={d}>
                    <Link
                      href={href({ tab, day: d })}
                      aria-current={day === d ? "page" : undefined}
                      className="inline-flex min-h-9 -skew-x-[14deg] items-center bg-tile2 px-4 text-[14px] text-ink-muted no-underline aria-[current=page]:bg-accent aria-[current=page]:font-bold aria-[current=page]:text-on-accent"
                    >
                      <span className="inline-flex items-center skew-x-[14deg]">
                        {dayLabel(d)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 xl:grid-cols-2">
              {shown.map((m) => {
                const home = clubs.get(m.homeClubId);
                const away = clubs.get(m.awayClubId);
                if (!home || !away) return null;
                const pred = modelFor(m);
                const v = viewMap.get(m.id);
                const fan = v?.counts ? fanPercents(v.counts) : null;
                const maj = v?.counts ? majorityPick(v.counts) : null;
                const modelP = pred ? outcomeOf(pred) : null;
                return (
                  <li key={m.id} className="grid gap-3 rounded-xl bg-tile2 p-4">
                    <div className="flex justify-between gap-2 text-[13px] text-ink-muted">
                      <span>
                        <time dateTime={m.date.toISOString()}>
                          {formatDateTime(m.date)}
                        </time>
                        {m.gameweek ? ` · ${m.gameweek}라운드` : ""}
                      </span>
                      <span>
                        참여{" "}
                        <b className="font-num text-ink">
                          {(v?.total ?? 0).toLocaleString("ko-KR")}
                        </b>
                        명
                      </span>
                    </div>
                    <Link
                      href={`/predictions/${m.id}`}
                      className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2 font-bold text-ink no-underline hover:text-accent"
                    >
                      <span className="flex items-center justify-end gap-2 text-right">
                        {home.nameKo}
                        <ClubMark club={home} size={32} />
                      </span>
                      <span className="text-[13px] font-normal text-ink-muted">
                        vs
                      </span>
                      <span className="flex items-center gap-2">
                        <ClubMark club={away} size={32} />
                        {away.nameKo}
                      </span>
                    </Link>
                    <CompareRows
                      model={pred}
                      fan={fan}
                      fanTotal={v?.total ?? 0}
                      home={home.nameKo}
                      away={away.nameKo}
                      hidden={(v?.total ?? 0) > 0 && !v?.counts}
                    />
                    <VoteBox
                      matchId={m.id}
                      homeName={home.nameKo}
                      awayName={away.nameKo}
                      myPick={v?.myPick ?? null}
                      open={v?.open ?? true}
                      loggedIn={Boolean(viewer)}
                      canWrite={Boolean(viewer?.canWrite)}
                      next={nextPath}
                    />
                    <p className="m-0 text-[13px] text-ink-muted">
                      {maj && modelP ? (
                        maj === modelP ? (
                          <>
                            터치라인과 팬이 <b className="text-ink">같은 쪽</b>
                            을 봅니다 ·{" "}
                          </>
                        ) : (
                          <b className="text-warn">
                            터치라인과 팬의 생각이 갈립니다 ·{" "}
                          </b>
                        )
                      ) : null}
                      <Link
                        href={`/predictions/${m.id}`}
                        className="font-bold text-accent"
                      >
                        근거와 댓글 보기 →
                      </Link>
                    </p>
                  </li>
                );
              })}
            </ul>
            {shown.length === 0 ? (
              <p className="m-0">
                <NoData className="font-bold">예정된 경기가 없습니다.</NoData>
              </p>
            ) : null}
            <p className="m-0 text-[13px] text-ink-muted">
              투표는 킥오프 전까지 바꿀 수 있고 그 뒤에는 잠깁니다. 팬 투표
              비율은 내가 고른 뒤(또는 킥오프 뒤)에 열립니다. 남의 선택에
              끌려가지 않도록 한 것입니다.
            </p>
          </>
        ) : tab === "done" ? (
          <DoneTable
            matches={doneMatches.slice(0, 30)}
            clubs={clubs}
            votes={votes}
            modelPick={modelPick}
            bt={bt}
          />
        ) : (
          <MyRecord
            viewer={Boolean(viewer)}
            myVotes={myVotes}
            matches={league.matches}
            clubs={clubs}
            modelPick={modelPick}
          />
        )}
      </section>

      <aside
        className="card col-span-12 flex flex-col gap-3 board:col-span-4 board:self-start"
        aria-labelledby="side-h"
      >
        <h2 id="side-h" className="m-0 text-[16px] font-bold">
          내 예측 기록
        </h2>
        {viewer ? (
          <>
            <dl className="m-0 grid grid-cols-3 gap-2">
              <Kpi
                label={me ? `적중 (${me.hits}/${me.total})` : "적중"}
                value={me ? `${Math.round(me.rate * 100)}%` : "—"}
              />
              <Kpi label="연속 적중" value={me ? String(me.streak) : "—"} />
              <Kpi
                label="터치라인 대비"
                value={
                  me
                    ? me.hits - me.modelHits > 0
                      ? `+${me.hits - me.modelHits}`
                      : String(me.hits - me.modelHits)
                    : "—"
                }
              />
            </dl>
            <p className="m-0 text-[13px] text-ink-muted">
              {me
                ? `같은 ${me.total}경기에서 터치라인 모델은 ${me.modelHits}번 맞혔습니다. 시즌 랭킹은 ${SEASON_MIN_GAMES}경기부터 오릅니다.`
                : "아직 끝난 경기에 투표한 기록이 없습니다. 위에서 예정 경기를 골라 보세요."}
            </p>
          </>
        ) : (
          <p className="m-0 rounded-[10px] bg-tile2 p-3 text-[14px] text-ink-muted">
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="font-bold text-accent underline"
            >
              로그인
            </Link>
            하면 내 적중률과 연속 적중을 볼 수 있습니다.
          </p>
        )}
        <h2 className="m-0 mt-3 text-[16px] font-bold">
          랭킹{" "}
          <span className="text-[13px] font-normal text-ink-muted">
            · 적중률{" "}
            {rankScope === "round" && lastRound
              ? `· ${lastRound}라운드`
              : "· 시즌"}
          </span>
        </h2>
        <ul className="m-0 flex list-none gap-1 p-0">
          {(
            [
              ["round", "이번 라운드"],
              ["season", "시즌"],
            ] as const
          ).map(([k, l]) => (
            <li key={k}>
              <Link
                href={href({ tab, day, rank: k })}
                aria-current={rankScope === k ? "page" : undefined}
                className="inline-flex min-h-9 -skew-x-[14deg] items-center bg-tile2 px-4 text-[14px] text-ink-muted no-underline aria-[current=page]:bg-accent aria-[current=page]:font-bold aria-[current=page]:text-on-accent"
              >
                <span className="inline-flex items-center skew-x-[14deg]">
                  {l}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {board.rows.length === 0 ? (
          <p className="m-0 text-[14px]">
            <NoData>
              {rankScope === "round"
                ? `이번 라운드에 ${ROUND_MIN_GAMES}경기 이상 맞힌 기록이 쌓이면 순위가 나옵니다.`
                : `${SEASON_MIN_GAMES}경기 이상 투표한 회원이 생기면 순위가 나옵니다.`}
            </NoData>
          </p>
        ) : (
          <ol className="m-0 list-none p-0">
            {board.rows.slice(0, 10).map((r, i) => {
              const mine = viewer?.id === r.userId;
              return (
                <li
                  key={r.userId}
                  className={`grid min-h-12 grid-cols-[28px_1fr_auto_auto] items-center gap-2.5 border-t border-line first:border-t-0 ${mine ? "-mx-2 rounded-lg bg-accent-soft px-2" : ""}`}
                >
                  <span className="text-center font-num text-[16px] font-bold text-ink-muted">
                    {i + 1}
                  </span>
                  <span className="truncate">
                    <span
                      aria-hidden="true"
                      className="mr-2 inline-grid h-[30px] w-[30px] place-items-center rounded-full bg-tile2 font-num text-[13px] font-bold text-ink-muted"
                    >
                      {r.nickname.slice(0, 1)}
                    </span>
                    {r.nickname}
                  </span>
                  <b className="font-num">
                    {r.hits}/{r.total}
                  </b>
                  {r.vs === "beat" ? (
                    <Pill kind="hit">모델 격파</Pill>
                  ) : r.vs === "tie" ? (
                    <Pill kind="neutral">모델과 동률</Pill>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ol>
        )}
        <p className="m-0 text-[13px] text-ink-muted">
          터치라인 모델:{" "}
          {board.modelTotal ? `${board.modelHits}/${board.modelTotal}` : "—"}{" "}
          (투표가 있었던 경기 기준). &quot;모델 격파&quot;는 같은 경기에서
          터치라인보다 많이 맞힌 회원입니다.
          {myRound &&
          rankScope === "round" &&
          !board.rows.some((r) => r.userId === viewer?.id)
            ? ` 내 ${lastRound}라운드 기록: ${myRound.hits}/${myRound.total} (${ROUND_MIN_GAMES}경기부터 순위에 오릅니다).`
            : ""}
        </p>
      </aside>

      <section className="card col-span-12" aria-label="안내">
        <p className="m-0 text-[13px] leading-relaxed text-ink-muted">
          {PREDICTION_NOTE}
        </p>
      </section>
    </>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] bg-tile2 p-3">
      <dd className="m-0 font-num text-[26px] leading-tight font-bold">
        {value}
      </dd>
      <dt className="text-[12px] text-ink-muted">{label}</dt>
    </div>
  );
}

type ClubMap = Map<
  number,
  { id: number; nameKo: string; shortName: string; color: string }
>;
type DoneMatch = {
  id: number;
  date: Date;
  gameweek: number | null;
  homeClubId: number;
  awayClubId: number;
  homeScore: number | null;
  awayScore: number | null;
};

function DoneTable({
  matches,
  clubs,
  votes,
  modelPick,
  bt,
}: {
  matches: DoneMatch[];
  clubs: ClubMap;
  votes: { matchId: number; pick: Pick }[];
  modelPick: (id: number) => Pick | null;
  bt: ReturnType<typeof backtest>;
}) {
  return (
    <>
      <h2 className="m-0 text-[18px] font-bold">
        끝난 경기 점검{" "}
        <span className="text-[13px] font-normal text-ink-muted">
          · 터치라인·팬이 각각 맞혔나
        </span>
      </h2>
      <div
        className="overflow-x-auto"
        role="region"
        aria-label="끝난 경기 점검표 (가로로 스크롤)"
        tabIndex={0}
      >
        <table className="data-table w-full border-collapse text-[15px]">
          <thead>
            <tr>
              <th scope="col">경기</th>
              <th scope="col">결과</th>
              <th scope="col">터치라인</th>
              <th scope="col">팬 다수</th>
              <th scope="col" className="!text-right">
                이유
              </th>
            </tr>
          </thead>
          <tbody>
            {matches.map((m) => {
              const home = clubs.get(m.homeClubId);
              const away = clubs.get(m.awayClubId);
              const res = resultOf(m);
              if (!home || !away || !res) return null;
              const mp = modelPick(m.id);
              const maj = majorityPick(
                countVotes(votes.filter((v) => v.matchId === m.id)),
              );
              const cell = (p: Pick | null) =>
                p === null ? (
                  <span className="text-ink-muted">—</span>
                ) : (
                  <Pill kind={p === res ? "hit" : "miss"}>
                    {p === res ? "적중" : "빗나감"} · {outcomeLabel(p)}
                  </Pill>
                );
              return (
                <tr key={m.id}>
                  <td className="font-bold">
                    {home.nameKo}{" "}
                    <span className="font-num">
                      {m.homeScore}–{m.awayScore}
                    </span>{" "}
                    {away.nameKo}
                  </td>
                  <td>{outcomeLabel(res)}</td>
                  <td>{cell(mp)}</td>
                  <td>{cell(maj)}</td>
                  <td className="!text-right">
                    <Link href={`/predictions/${m.id}`} className="text-accent">
                      점검 →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {bt.hitRate !== null ? (
        <p className="m-0 text-[14px] leading-relaxed">
          <b>터치라인 모델은 얼마나 맞았나</b> — 올 시즌 끝난 {bt.games}경기를
          &quot;그 경기 직전까지의 기록&quot;만으로 다시 예측하면 방향이 맞은
          비율은 <b className="font-num">{Math.round(bt.hitRate * 100)}%</b>
          입니다. 매번 &quot;홈 승&quot;으로 찍으면{" "}
          <span className="font-num">
            {Math.round((bt.baselineHomeRate ?? 0) * 100)}%
          </span>
          , 무작정 찍으면 약 33%입니다.
        </p>
      ) : null}
    </>
  );
}

function MyRecord({
  viewer,
  myVotes,
  matches,
  clubs,
  modelPick,
}: {
  viewer: boolean;
  myVotes: { matchId: number; pick: Pick }[];
  matches: DoneMatch[];
  clubs: ClubMap;
  modelPick: (id: number) => Pick | null;
}) {
  if (!viewer)
    return (
      <p className="m-0">
        <NoData className="font-bold">
          로그인하면 내가 고른 경기와 적중 여부를 볼 수 있습니다.
        </NoData>
      </p>
    );
  const byId = new Map(matches.map((m) => [m.id, m]));
  const rows = myVotes
    .map((v) => ({ v, m: byId.get(v.matchId) }))
    .filter((r): r is { v: { matchId: number; pick: Pick }; m: DoneMatch } =>
      Boolean(r.m),
    )
    .sort((a, b) => b.m.date.getTime() - a.m.date.getTime());
  return (
    <>
      <h2 className="m-0 text-[18px] font-bold">
        내가 고른 경기{" "}
        <span className="text-[13px] font-normal text-ink-muted">
          · 끝난 경기만
        </span>
      </h2>
      {rows.length === 0 ? (
        <p className="m-0">
          <NoData className="font-bold">
            아직 끝난 경기에 투표한 기록이 없습니다.
          </NoData>
        </p>
      ) : (
        <ul className="m-0 grid list-none gap-1 p-0">
          {rows.map(({ v, m }) => {
            const home = clubs.get(m.homeClubId);
            const away = clubs.get(m.awayClubId);
            const res = resultOf(m);
            if (!home || !away || !res) return null;
            const mp = modelPick(m.id);
            return (
              <li key={m.id}>
                <Link
                  href={`/predictions/${m.id}`}
                  className="grid min-h-11 grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[10px] bg-tile2 px-3 py-2 text-ink no-underline hover:bg-surface-hover"
                >
                  <Pill kind={v.pick === res ? "hit" : "miss"}>
                    {v.pick === res ? "적중" : "빗나감"}
                  </Pill>
                  <span className="min-w-0 truncate font-bold">
                    {home.nameKo}{" "}
                    <span className="font-num">
                      {m.homeScore}–{m.awayScore}
                    </span>{" "}
                    {away.nameKo}
                  </span>
                  <span className="text-right text-[13px] text-ink-muted">
                    내 선택 {outcomeLabel(v.pick)}
                    {mp ? ` · 터치라인 ${outcomeLabel(mp)}` : ""}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export default function PredictionsPage(props: PageProps<"/predictions">) {
  return (
    <div className="board">
      <Suspense
        fallback={
          <div className="card col-span-12 text-ink-muted">
            승부예측을 불러오는 중…
          </div>
        }
      >
        <Body searchParams={props.searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <SignupNudge next="/predictions" />
      </Suspense>
    </div>
  );
}
