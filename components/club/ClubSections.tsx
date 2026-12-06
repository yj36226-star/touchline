// 구단 페이지 본문 섹션 (club-page.md 3-2 ~ 3-7절). 서버 컴포넌트.
// 해석 문장 없이 사실 숫자·순위·기준만 보여 준다 (사용자 결정 Q4). 출전 가능 상태(부상 등)는 표시하지 않는다 (Q3).
import Image from "next/image";
import Link from "next/link";
import type { FormResult } from "@/lib/league/standings";
import type {
  ClubMatchView,
  ClubPageView,
  KeyPlayerView,
  MetricTileView,
  SquadGroupView,
  SquadRowView,
  StandingRowView,
} from "@/lib/view-models/club";
import { RESULT_LABEL } from "@/lib/view-models/club";
import { NAVER_EPL_SCHEDULE_URL } from "@/lib/view-models/links";
import { TermTooltip } from "@/components/ui/TermTooltip";
import {
  Badge,
  ClubChip,
  ClubMark,
  ExternalLink,
  NoData,
  SampleBadge,
  SectionCard,
} from "@/components/ui/primitives";

function Thumb({
  url,
  initials,
  w,
  h,
}: {
  url: string | null;
  initials: string;
  w: number;
  h: number;
}) {
  const cls = "shrink-0 rounded-md bg-track object-cover object-top";
  return url ? (
    <Image
      src={url}
      alt=""
      width={w}
      height={h}
      unoptimized
      className={`${cls} object-[50%_15%]`}
      style={{ width: w, height: h }}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center font-num text-[12px] font-bold text-avatar-ink ${cls}`}
      style={{ width: w, height: h }}
    >
      {initials}
    </span>
  );
}

// ── 한눈에 (2026-12-07 구단 시안): 사실 숫자만 한 줄로, 해석 문장 없음 ──

export function ClubGlance({ view }: { view: ClubPageView }) {
  const pick = (key: string) => view.metrics.find((m) => m.key === key);
  const items = [
    pick("goals-per-game"),
    pick("conceded-per-game"),
    pick("clean-sheets"),
  ].filter((m): m is MetricTileView => !!m);
  if (view.preseason || items.length === 0) return null;
  return (
    <section
      aria-label="한눈에 보기"
      className="card flex flex-wrap items-center gap-x-8 gap-y-3"
    >
      {view.form.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-bold text-ink-muted">
            최근 {view.form.length}경기
          </span>
          <span
            role="img"
            aria-label={
              view.form.map((f) => RESULT_LABEL[f]).join(" ") +
              " (최근 경기부터)"
            }
            className="flex gap-1.5"
          >
            {view.form.map((f, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`flex h-8 w-8 items-center justify-center rounded-md text-[14px] font-bold ${FORM_TONE[f]}`}
              >
                {RESULT_LABEL[f]}
              </span>
            ))}
          </span>
        </div>
      ) : null}
      {items.map((m) => (
        <div key={m.key} className="flex flex-col gap-0.5">
          <span className="text-[13px] font-bold text-ink-muted">
            {m.label}
          </span>
          <span className="font-num text-[22px] leading-tight font-bold">
            {m.valueText}
          </span>
          {m.rankText ? (
            <span className="text-[12px] text-ink-muted">
              {m.rankText.split(" · ")[0]}
            </span>
          ) : null}
        </div>
      ))}
    </section>
  );
}

// ── 주요 선수 ──────────────────────────────────────────────

function KeyPlayerCard({ k }: { k: KeyPlayerView }) {
  return (
    <div className="flex h-full flex-col gap-2 rounded-[10px] border border-line p-3">
      <p className="m-0 text-[13px] font-bold text-ink-muted">
        {k.termKey ? (
          <TermTooltip termKey={k.termKey}>{k.label}</TermTooltip>
        ) : (
          k.label
        )}
      </p>
      <Link
        href={`/players/${k.slug}`}
        className="group flex min-h-11 items-center gap-3 text-ink no-underline"
      >
        <Thumb url={k.photoUrl} initials={k.initials} w={48} h={56} />
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] font-bold underline decoration-1 underline-offset-2 group-hover:text-accent group-hover:decoration-2">
            {k.name}
          </span>
          <span className="text-[12px] text-ink-muted">{k.positionLabel}</span>
        </span>
      </Link>
      <p className="m-0 font-num text-[18px] font-bold leading-snug">
        {k.valueText}
      </p>
    </div>
  );
}

export function KeyPlayersSection({ view }: { view: ClubPageView }) {
  return (
    <SectionCard
      id="key-players"
      title="구단 내 주요 선수"
      aside="이번 시즌 FPL 기록 기준"
    >
      {view.keyPlayers.length === 0 ? (
        <p className="m-0">
          <NoData>아직 이번 시즌 출전 기록이 없습니다.</NoData>
        </p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 min-[400px]:grid-cols-2 lg:grid-cols-4">
          {view.keyPlayers.map((k) => (
            <li key={k.label}>
              <KeyPlayerCard k={k} />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

// ── 선수단 ────────────────────────────────────────────────

const stickyCell =
  "sticky left-0 z-[1] bg-card shadow-[1px_0_0_var(--color-line)]";

function SquadRow({
  r,
  gk,
  minMinutes,
}: {
  r: SquadRowView;
  gk: boolean;
  minMinutes: number;
}) {
  return (
    <tr>
      <th scope="row" className={`${stickyCell} !text-left`}>
        <span className="flex items-center gap-2">
          <Thumb url={r.photoUrl} initials={r.initials} w={32} h={38} />
          <span className="flex flex-col">
            <span className="flex items-center gap-1.5">
              <Link
                href={`/players/${r.slug}`}
                className="inline-flex min-h-11 items-center font-bold text-ink underline decoration-1 underline-offset-2 hover:text-accent"
              >
                {r.name}
              </Link>
              {r.midSeasonArrival ? (
                <span title="이번 시즌 다른 구단에서도 뛰어 시즌 합계에 이전 구단 기록이 포함됨">
                  <Badge className="!px-1.5 !py-0.5 !text-[11px]">이적생</Badge>
                </span>
              ) : null}
            </span>
            {r.positionDetail ? (
              <span className="text-[12px] font-normal text-ink-muted">
                {r.positionDetail}
              </span>
            ) : null}
          </span>
        </span>
      </th>
      <td className="text-right font-num">
        {r.age ?? (
          <span title="정보 없음">
            –<span className="sr-only">정보 없음</span>
          </span>
        )}
      </td>
      <td>{r.nationality ?? <NoData>–</NoData>}</td>
      <td className="text-right font-num">
        {r.minutesText}
        <span
          aria-hidden="true"
          className="mt-1 block h-1 w-full min-w-12 rounded bg-track"
        >
          <span
            className="block h-full rounded bg-accent"
            style={{
              width: `${Math.max(2, Math.round(r.minutesShare * 100))}%`,
            }}
          />
        </span>
      </td>
      <td className="text-right font-num">{r.starts}</td>
      {gk ? (
        <>
          <td className="text-right font-num">{r.saves}</td>
          <td className="text-right font-num">{r.cleanSheets}</td>
          <td className="text-right font-num">{r.goalsConceded}</td>
        </>
      ) : (
        <>
          <td className="text-right font-num">
            {r.goals} · {r.assists}
          </td>
          <td className="text-right font-num">
            {r.xgText} · {r.xaText}
          </td>
        </>
      )}
      <td>
        {r.lowSample ? (
          <SampleBadge
            title={`이번 시즌 ${minMinutes.toLocaleString("ko-KR")}분 미만 출전`}
          />
        ) : null}
      </td>
    </tr>
  );
}

function SquadTable({
  g,
  rows,
  clubName,
  minMinutes,
}: {
  g: SquadGroupView;
  rows: SquadRowView[];
  clubName: string;
  minMinutes: number;
}) {
  const gk = g.position === "GK";
  return (
    <div
      role="region"
      aria-label={`${clubName} ${g.label} 표, 좁은 화면에서 가로 스크롤`}
      tabIndex={0}
      className="overflow-x-auto"
    >
      <table className="data-table w-full">
        <caption className="sr-only">
          {clubName} {g.label} {rows.length}명, 출전시간 순
        </caption>
        <thead>
          <tr>
            <th scope="col" className={`${stickyCell} !text-left`}>
              선수
            </th>
            <th scope="col" className="text-right">
              나이
            </th>
            <th scope="col">국적</th>
            <th scope="col" className="text-right">
              출전
            </th>
            <th scope="col" className="text-right">
              선발
            </th>
            {gk ? (
              <>
                <th scope="col" className="text-right">
                  선방
                </th>
                <th scope="col" className="text-right">
                  <TermTooltip termKey="clean-sheet">무실점 경기</TermTooltip>
                </th>
                <th scope="col" className="text-right">
                  실점
                </th>
              </>
            ) : (
              <>
                <th scope="col" className="text-right">
                  골 · 도움
                </th>
                <th scope="col" className="text-right">
                  <TermTooltip termKey="xg">xG</TermTooltip> ·{" "}
                  <TermTooltip termKey="xa">xA</TermTooltip>
                </th>
              </>
            )}
            <th scope="col">상태</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <SquadRow key={r.slug} r={r} gk={gk} minMinutes={minMinutes} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SquadGroup({
  g,
  clubName,
  minMinutes,
}: {
  g: SquadGroupView;
  clubName: string;
  minMinutes: number;
}) {
  const main = g.rows.filter((r) => !r.lowSample);
  const few = g.rows.filter((r) => r.lowSample);
  const total = g.rows.length + g.unused.length;
  const headingId = `squad-${g.position.toLowerCase()}`;
  return (
    <div className="flex flex-col gap-2">
      <h3 id={headingId} className="text-[18px] font-bold">
        {g.label} {total}명
      </h3>
      {total === 0 ? (
        <p className="m-0">
          <NoData>이 포지션 선수 정보 없음</NoData>
        </p>
      ) : null}
      {main.length > 0 ? (
        <SquadTable
          g={g}
          rows={main}
          clubName={clubName}
          minMinutes={minMinutes}
        />
      ) : null}
      {few.length > 0 ? (
        <details className="rounded-[10px] border border-line-soft px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold">
            출전 적은 선수 {few.length}명 (표본 부족) 펼치기
          </summary>
          <div className="pb-3">
            <SquadTable
              g={g}
              rows={few}
              clubName={clubName}
              minMinutes={minMinutes}
            />
          </div>
        </details>
      ) : null}
      {g.unused.length > 0 ? (
        <details className="rounded-[10px] border border-line-soft px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold">
            이번 시즌 미출전 {g.unused.length}명
          </summary>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 pb-3 text-[14px]">
            {g.unused.map((u) => (
              <li key={u.slug} className="flex flex-wrap items-center gap-x-2">
                <Link
                  href={`/players/${u.slug}`}
                  className="inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-2"
                >
                  {u.name}
                </Link>
                <span className="text-ink-muted">
                  {[
                    u.positionDetail,
                    u.age !== null ? `${u.age}세` : "나이 정보 없음",
                    u.nationality ?? "국적 정보 없음",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

export function SquadSection({ view }: { view: ClubPageView }) {
  const { squad } = view;
  return (
    <SectionCard
      id="squad"
      title={`선수단 ${squad.total}명`}
      aside={`출전시간 순 · 표본 기준 ${squad.minMinutes.toLocaleString("ko-KR")}분`}
    >
      {squad.total === 0 ? (
        <p className="m-0">
          <NoData>선수단 정보를 준비하고 있습니다.</NoData>
        </p>
      ) : (
        squad.groups.map((g) => (
          <SquadGroup
            key={g.position}
            g={g}
            clubName={view.nameKo}
            minMinutes={squad.minMinutes}
          />
        ))
      )}
    </SectionCard>
  );
}

// ── 시즌 성적 ─────────────────────────────────────────────

const FORM_TONE: Record<FormResult, string> = {
  W: "bg-up-soft text-up-ink",
  D: "bg-surface-muted text-ink",
  L: "bg-warn-soft text-warn-ink",
};

function StandingsTable({
  rows,
  caption,
  gaps,
}: {
  rows: (
    { kind: "row"; row: StandingRowView } | { kind: "gap"; key: string }
  )[];
  caption: string;
  gaps?: boolean;
}) {
  return (
    <div
      role="region"
      aria-label={`${caption}, 좁은 화면에서 가로 스크롤`}
      tabIndex={0}
      className="overflow-x-auto"
    >
      <table className="data-table w-full">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="text-right">
              순위
            </th>
            <th scope="col" className={`${stickyCell} !text-left`}>
              구단
            </th>
            <th scope="col" className="text-right">
              경기
            </th>
            <th scope="col" className="text-right">
              승
            </th>
            <th scope="col" className="text-right">
              무
            </th>
            <th scope="col" className="text-right">
              패
            </th>
            <th scope="col" className="text-right">
              득실
            </th>
            <th scope="col" className="text-right">
              승점
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) =>
            item.kind === "gap" ? (
              gaps ? (
                <tr key={item.key} aria-hidden="true">
                  <td colSpan={8} className="!py-1 text-center text-ink-muted">
                    ⋯
                  </td>
                </tr>
              ) : null
            ) : (
              <tr
                key={item.row.club.shortName}
                aria-current={item.row.current ? "true" : undefined}
                className={item.row.current ? "bg-highlight font-bold" : ""}
              >
                <td className="text-right font-num">{item.row.rank}</td>
                <th
                  scope="row"
                  className={`!text-left ${item.row.current ? "sticky left-0 z-[1] bg-highlight shadow-[1px_0_0_var(--color-line)]" : stickyCell}`}
                >
                  {item.row.current ? (
                    <span className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold">
                      <ClubMark club={item.row.club} size={20} />
                      {item.row.club.nameKo}
                    </span>
                  ) : (
                    <ClubChip club={item.row.club} />
                  )}
                </th>
                <td className="text-right font-num">{item.row.played}</td>
                <td className="text-right font-num">{item.row.won}</td>
                <td className="text-right font-num">{item.row.drawn}</td>
                <td className="text-right font-num">{item.row.lost}</td>
                <td className="text-right font-num">{item.row.goalDiffText}</td>
                <td className="text-right font-num">{item.row.points}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function MatchRowCells({ m }: { m: ClubMatchView }) {
  return (
    <>
      <td className="font-num">{m.dateText}</td>
      <td className="text-right font-num">{m.gameweek ?? "–"}</td>
      <td>{m.venueLabel}</td>
      <th scope="row" className="!text-left">
        <ClubChip club={m.opponent} size="sm" markSize={20} />
      </th>
    </>
  );
}

/** 1~5위와 이 구단 행만, 건너뛴 구간은 ⋯ 로 표시 */
function topAndMine(full: StandingRowView[]) {
  const out: (
    { kind: "row"; row: StandingRowView } | { kind: "gap"; key: string }
  )[] = [];
  let last = 0;
  for (const row of full) {
    if (row.rank > 5 && !row.current) continue;
    if (last && row.rank > last + 1)
      out.push({ kind: "gap", key: `gap-${row.rank}` });
    out.push({ kind: "row", row });
    last = row.rank;
  }
  return out;
}

export function SeasonSection({ view }: { view: ClubPageView }) {
  const s = view.standings;
  return (
    <section
      id="season"
      aria-labelledby="season-title"
      className="flex flex-col gap-2"
    >
      <h2 id="season-title" className="sr-only">
        이번 시즌 성적
      </h2>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
        <div className="card flex min-w-0 flex-col gap-3 lg:col-span-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[16px] font-bold">순위</h3>
            <p className="m-0 text-[13px] text-ink-muted">
              {s ? s.gameweekText : "우리 계산"}
            </p>
          </div>
          {s ? (
            <>
              {/* 사용자 결정(2026-12-05): 1위부터 끝까지 전체 순위를 한 번에, 이 구단 행만 연하게 색칠 */}
              <StandingsTable
                rows={topAndMine(s.full)}
                gaps
                caption={`프리미어리그 순위 상위 5팀과 ${view.nameKo} (우리 계산)`}
              />
              <Link
                href="/standings"
                className="inline-flex min-h-11 w-fit items-center text-[14px] font-bold text-accent hover:underline"
              >
                전체 순위 20팀 보기 →
              </Link>
              <p className="m-0 text-[12px] text-ink-muted">
                FPL 경기 결과로 계산한 순위입니다. 공식 순위와 다를 수 있습니다.
              </p>
            </>
          ) : (
            <p className="m-0 text-ink-muted">
              순위 계산 준비 중 · 아직 치른 경기가 없습니다.
            </p>
          )}
        </div>

        <div className="card flex min-w-0 flex-col gap-3 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[16px] font-bold">최근 경기</h3>
            <p className="m-0 text-[13px] text-ink-muted">점수: 우리–상대</p>
          </div>
          {view.recent.length === 0 ? (
            <p className="m-0">
              <NoData>아직 치른 경기가 없습니다</NoData>
            </p>
          ) : (
            <>
              <ol
                aria-label={`최근 ${view.form.length}경기: ${view.form.map((f) => RESULT_LABEL[f]).join(" ")} (최근 경기부터)`}
                className="m-0 flex list-none gap-1.5 p-0"
              >
                {view.form.map((f, i) => (
                  <li
                    key={i}
                    aria-hidden="true"
                    className={`flex h-8 w-8 items-center justify-center rounded-md text-[14px] font-bold ${FORM_TONE[f]}`}
                  >
                    {RESULT_LABEL[f]}
                  </li>
                ))}
              </ol>
              <div
                role="region"
                aria-label="최근 경기 표, 좁은 화면에서 가로 스크롤"
                tabIndex={0}
                className="overflow-x-auto"
              >
                <table className="data-table w-full">
                  <caption className="sr-only">
                    {view.nameKo} 최근 {view.recent.length}경기 (최근 경기부터)
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">날짜</th>
                      <th scope="col" className="text-right">
                        라운드
                      </th>
                      <th scope="col">홈·원정</th>
                      <th scope="col" className="!text-left">
                        상대
                      </th>
                      <th scope="col">결과</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.recent.map((m) => (
                      <tr key={m.key}>
                        <MatchRowCells m={m} />
                        <td className="font-num font-bold">{m.resultText}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {view.next ? (
            <div className="flex flex-col gap-1 border-t border-line-soft pt-3 text-[14px]">
              <p className="m-0 text-[13px] font-bold text-ink-muted">
                다음 경기
              </p>
              <p className="m-0 flex flex-wrap items-center gap-x-2">
                <span className="font-num">
                  {view.next.dateText} {view.next.timeText} (한국 시간)
                </span>
                <span>· {view.next.venueLabel} ·</span>
                <ClubChip club={view.next.opponent} size="sm" markSize={20} />
              </p>
              <Link
                href={`/predictions/${view.next.key}`}
                className="inline-flex min-h-11 w-fit items-center font-bold text-accent hover:underline"
              >
                이 경기 승부예측 →
              </Link>
              <ExternalLink
                href={NAVER_EPL_SCHEDULE_URL}
                className="inline-flex min-h-11 items-center text-[14px]"
              >
                중계·실시간 점수는 네이버 스포츠
              </ExternalLink>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

// ── 구단 지표 ─────────────────────────────────────────────

function MetricTile({ t }: { t: MetricTileView }) {
  return (
    <div className="flex flex-col gap-1 rounded-[10px] border border-line p-4">
      <p className="m-0 flex flex-wrap items-center gap-1.5 text-[13px] font-bold text-ink-muted">
        {t.termKey ? (
          <TermTooltip termKey={t.termKey}>{t.label}</TermTooltip>
        ) : (
          t.label
        )}
        {t.caution ? (
          <span title={t.caution}>
            <Badge className="!px-1.5 !py-0.5 !text-[11px]">참고</Badge>
          </span>
        ) : null}
      </p>
      <p className="m-0 font-num text-[26px] font-bold leading-tight">
        {t.valueText}
      </p>
      {t.rankText ? (
        <p className="m-0 text-[12px] text-ink-muted">{t.rankText}</p>
      ) : null}
      {t.note ? (
        <p className="m-0 text-[12px] text-ink-muted">{t.note}</p>
      ) : null}
      {t.caution ? (
        <p className="m-0 text-[12px] text-ink-muted">참고: {t.caution}</p>
      ) : null}
    </div>
  );
}

export function ClubMetricsSection({ view }: { view: ClubPageView }) {
  return (
    <SectionCard
      id="club-metrics"
      title="구단 지표"
      aside="리그 20개 구단 중 순위 함께 표기"
    >
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 min-[400px]:grid-cols-2 lg:grid-cols-4">
        {view.metrics.slice(0, 4).map((t) => (
          <li key={t.key}>
            <MetricTile t={t} />
          </li>
        ))}
      </ul>
      {view.metrics.length > 4 ? (
        <details className="rounded-[10px] border border-line-soft px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold">
            지표 {view.metrics.length - 4}개 더 보기
          </summary>
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 pb-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
            {view.metrics.slice(4).map((t) => (
              <li key={t.key}>
                <MetricTile t={t} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </SectionCard>
  );
}

// ── 이슈 ──────────────────────────────────────────────────

export function ClubIssuesSection({ view }: { view: ClubPageView }) {
  return (
    <SectionCard
      id="issues"
      title="소속 선수 이슈"
      aside={
        <Link
          href="/issues"
          className="inline-flex min-h-11 items-center text-accent hover:underline"
        >
          이슈 모음 전체 보기 →
        </Link>
      }
    >
      {view.issues.length === 0 ? (
        <p className="m-0 text-ink-muted">
          등록된 이슈가 없습니다. 이슈는 구단·리그 공식 발표나 확인된 사실만
          출처와 함께 싣습니다.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {view.issues.slice(0, 3).map(renderClubIssue)}
        </ul>
      )}
      {view.issues.length > 3 ? (
        <details className="rounded-[10px] border border-line-soft px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold">
            이슈 {view.issues.length - 3}건 더 보기
          </summary>
          <ul className="m-0 flex list-none flex-col gap-3 p-0 pb-3">
            {view.issues.slice(3).map(renderClubIssue)}
          </ul>
        </details>
      ) : null}
    </SectionCard>
  );
}

function renderClubIssue(i: ClubPageView["issues"][number]) {
  return (
    <li
      key={`${i.dateText}-${i.title}`}
      className="flex flex-col gap-1 border-t border-line-soft pt-3 first:border-t-0 first:pt-0"
    >
      <p className="m-0 flex flex-wrap items-center gap-2 text-[14px]">
        <Badge tone={i.status === "ongoing" ? "warn" : "up"}>
          {i.statusLabel}
        </Badge>
        <span className="font-num text-ink-muted">{i.dateText}</span>
        <b>{i.title}</b>
        <span className="text-ink-muted">—</span>
        <Link
          href={`/players/${i.player.slug}`}
          className="inline-flex min-h-11 items-center text-accent underline underline-offset-2"
        >
          {i.player.name}
        </Link>
      </p>
      <p className="m-0 text-[14px]">{i.summary}</p>
      <ExternalLink
        href={i.source.url}
        className="inline-flex min-h-11 w-fit items-center text-[13px]"
      >
        출처: {i.source.name}
      </ExternalLink>
    </li>
  );
}

export function ClubBasis({ view }: { view: ClubPageView }) {
  return (
    <section aria-labelledby="club-basis-title" className="px-1">
      <h2 id="club-basis-title" className="text-[14px] font-bold text-ink">
        기준·출처
      </h2>
      <ul className="m-0 mt-1 flex list-disc flex-col gap-0.5 pl-5 text-[13px] text-ink-muted">
        {view.basis.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
    </section>
  );
}
