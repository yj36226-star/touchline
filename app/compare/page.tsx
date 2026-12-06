// 선수 비교 (/compare?a=slug&b=slug). 같은 포지션 선수 두 명을 같은 기준(최소 출전시간, 90분당 환산)으로 나란히 본다.
// 데이터는 lib/db/queries(읽기 전용) + lib/analysis(백분위·방사형) 결과만 쓴다. 변환은 lib/view-models/compare.ts.
// 선수 고르기는 JS 없이도 되는 GET 폼(next/form). 주소(?a=&b=)가 곧 상태라 공유·뒤로 가기가 된다.
import type { Metadata } from "next";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { listPlayers } from "@/lib/db/queries/players";
import { getLeagueData } from "@/lib/db/queries/analysis";
import {
  buildComparePage,
  compareHref,
  readSlug,
  type CompareMetricRow,
  type CompareNoticeView,
  type ComparePickerView,
  type CompareEmptyView,
  type CompareReadyView,
  type CompareSideView,
  type CompareSlot,
} from "@/lib/view-models/compare";
import { COMPARE_COLORS } from "@/components/charts/CompareRadarChart";
import { TermTooltip } from "@/components/ui/TermTooltip";
import {
  ClubChip,
  NoData,
  SampleBadge,
  SectionCard,
} from "@/components/ui/primitives";
import { PlayerSearchSelect } from "@/components/compare/PlayerSearchSelect";
import { CopyLinkButton } from "@/components/compare/CopyLinkButton";
import {
  RecentCompares,
  RememberCompare,
} from "@/components/compare/RecentCompares";

export const metadata: Metadata = {
  title: "선수비교",
  description:
    "같은 포지션 선수 두 명을 같은 기준(최소 출전시간, 90분당 환산)으로 나란히 비교합니다. 지표별 수치·백분위와 겹친 방사형 그래프.",
};

// ── 선수 고르기 ──────────────────────────────────────────────

function Picker({ picker }: { picker: ComparePickerView }) {
  const canSwap = picker.a && picker.b;
  return (
    <SectionCard id="pick" title="선수 고르기">
      <Form action="/compare" className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <PlayerSearchSelect
            key={`a-${picker.a ?? ""}`}
            id="compare-a"
            name="a"
            label="첫 번째 선수"
            mark={<SlotMark slot="a" />}
            groups={picker.aGroups}
            value={picker.a}
          />
          <PlayerSearchSelect
            key={`b-${picker.a ?? ""}-${picker.b ?? ""}`}
            id="compare-b"
            name="b"
            label="두 번째 선수"
            mark={<SlotMark slot="b" />}
            groups={picker.bGroups}
            value={picker.b}
            note={picker.bFilterNote}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center rounded-[10px] bg-accent px-5 text-[15px] font-bold text-on-accent hover:bg-accent-hover"
          >
            비교하기
          </button>
          {canSwap ? (
            <Link
              href={compareHref(picker.b, picker.a)}
              className="inline-flex min-h-11 items-center text-[14px] font-bold text-accent hover:underline"
            >
              두 선수 자리 바꾸기
            </Link>
          ) : null}
          <span className="text-[13px] text-ink-muted">
            이름 일부만 쳐도 됩니다. 고르면 바로 비교합니다.
          </span>
        </div>
      </Form>
      <RecentCompares current={{ a: picker.a, b: picker.b }} />
    </SectionCard>
  );
}

// ── 공통 조각 ────────────────────────────────────────────────

/** 선수 A·B 표시: 색 + 모양(원/네모)으로 구분 (방사형 그래프와 같음) */
function SlotMark({ slot }: { slot: CompareSlot }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2.5 w-2.5 shrink-0 ${slot === "a" ? "rounded-full" : ""}`}
      style={{ background: COMPARE_COLORS[slot] }}
    />
  );
}

function Avatar({ side }: { side: CompareSideView }) {
  return side.photoUrl ? (
    <Image
      src={side.photoUrl}
      alt=""
      width={48}
      height={56}
      unoptimized
      className="h-14 w-12 shrink-0 rounded-md bg-track object-cover object-[50%_15%]"
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex h-14 w-12 shrink-0 items-center justify-center rounded-md bg-track font-num font-bold text-avatar-ink"
    >
      {side.initials}
    </span>
  );
}

function SideCard({ side }: { side: CompareSideView }) {
  return (
    <article
      aria-label={`${side.slot === "a" ? "첫 번째" : "두 번째"} 선수 ${side.name}`}
      className="card flex min-w-0 flex-1 basis-[260px] flex-col gap-2 !p-4"
      style={{ borderTop: `4px solid ${COMPARE_COLORS[side.slot]}` }}
    >
      <div className="flex items-center gap-3">
        <Avatar side={side} />
        <div className="flex min-w-0 flex-col">
          <Link
            href={`/players/${side.slug}`}
            className="inline-flex min-h-11 items-center gap-2 text-[18px] font-bold text-ink hover:text-accent hover:underline"
          >
            <SlotMark slot={side.slot} />
            <span className="truncate">{side.name}</span>
          </Link>
          <span className="truncate text-[13px] text-ink-muted">
            {side.nameEn !== side.name ? `${side.nameEn} · ` : ""}
            {side.positionLabel}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
        {side.club ? (
          <ClubChip club={side.club} size="sm" />
        ) : (
          <NoData>소속 정보 없음</NoData>
        )}
        <span className="font-num">{side.minutesText}</span>
        {side.lowSample ? <SampleBadge title={side.sampleNote} /> : null}
      </div>
      <p className="m-0 text-[12px] text-ink-muted">{side.sampleNote}</p>
    </article>
  );
}

// ── 결과: 안내 ───────────────────────────────────────────────

function Notice({ view }: { view: CompareNoticeView }) {
  return (
    <section
      aria-labelledby="compare-notice-title"
      className="card flex flex-col gap-4"
      role="status"
    >
      <h2 id="compare-notice-title" className="text-[16px] font-bold">
        {view.title}
      </h2>
      <p className="m-0 max-w-[720px] text-[15px] leading-relaxed">
        {view.message}
      </p>
      {view.chosen.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          {view.chosen.map((s) => (
            <SideCard key={s.slot} side={s} />
          ))}
        </div>
      ) : null}
      {view.suggestions.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="m-0 text-[15px] font-bold">
            같은 포지션 선수와 비교하기 (이번 시즌 출전시간 많은 순)
          </h3>
          <ul className="m-0 flex list-none flex-wrap gap-x-4 p-0">
            {view.suggestions.map((s) => (
              <li key={s.href}>
                <Link
                  href={s.href}
                  className="inline-flex min-h-11 items-center font-bold text-accent hover:underline"
                >
                  {s.label} →
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

// ── 결과: 비교 ───────────────────────────────────────────────

/** 지표 하나의 한쪽 칸: 값 + 우세 표시 + 백분위 막대. left 면 막대가 가운데(오른쪽)를 향해 자란다 */
function MetricSide({
  row,
  slot,
  side,
  left,
}: {
  row: CompareMetricRow;
  slot: CompareSlot;
  side: CompareSideView;
  left: boolean;
}) {
  const c = row[slot];
  const better = row.better === slot;
  const pct = c.percentile;
  return (
    <div
      className={`flex min-w-0 flex-col gap-1 ${left ? "items-end text-right" : ""}`}
    >
      <span className="flex flex-wrap items-baseline gap-x-2">
        {left && better ? (
          <span className="text-[12px] font-bold text-up-ink">▲ 우세</span>
        ) : null}
        <span className="font-num text-[24px] leading-none font-bold">
          {c.valueText === "정보 없음" ? (
            <NoData className="text-[15px]" />
          ) : (
            c.valueText
          )}
        </span>
        {!left && better ? (
          <span className="text-[12px] font-bold text-up-ink">▲ 우세</span>
        ) : null}
      </span>
      {pct !== null ? (
        <div
          className={`h-2 w-full overflow-hidden rounded-[4px] bg-track ${left ? "flex justify-end" : ""}`}
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pct)}
          aria-label={`${side.name} ${row.label} 백분위`}
        >
          <div
            className="h-full"
            style={{
              width: `${Math.max(2, Math.min(100, pct))}%`,
              background: COMPARE_COLORS[slot],
            }}
          />
        </div>
      ) : null}
      <span className="text-[12px] text-ink-muted">{c.percentileText}</span>
    </div>
  );
}

/** 한 줄 비교 문장: 지표 이름(label)을 우세한 쪽 기준으로 모은다 */
function summarizeMetrics(
  rows: CompareMetricRow[],
  aName: string,
  bName: string,
): string {
  const labels = (slot: CompareSlot) =>
    rows.filter((r) => r.better === slot).map((r) => r.label);
  const list = (xs: string[]) => xs.slice(0, 3).join("·");
  const la = labels("a");
  const lb = labels("b");
  if (la.length && lb.length)
    return `${aName}는 ${list(la)}에서, ${bName}는 ${list(lb)}에서 앞섭니다.`;
  if (la.length)
    return `${aName}가 ${list(la)} 등에서 앞서고, 나머지는 비슷합니다.`;
  if (lb.length)
    return `${bName}가 ${list(lb)} 등에서 앞서고, 나머지는 비슷합니다.`;
  return "두 선수는 비교한 지표에서 뚜렷한 차이가 없습니다.";
}

function MetricsSection({ view }: { view: CompareReadyView }) {
  return (
    <SectionCard
      id="metrics"
      title="지표별 비교"
      aside={`${view.positionLabel} 지표 ${view.metrics.length}개 · 90분당 · 막대는 같은 포지션 안 백분위`}
    >
      <p className="m-0 text-[clamp(18px,2vw,22px)] leading-snug font-bold">
        {summarizeMetrics(view.metrics, view.a.name, view.b.name)}
      </p>
      <div
        aria-hidden="true"
        className="grid grid-cols-[1fr_minmax(96px,170px)_1fr] items-center gap-3 text-[13px] font-bold"
      >
        <span
          className="inline-flex items-center justify-end gap-1.5"
          style={{ color: COMPARE_COLORS.a }}
        >
          <SlotMark slot="a" /> {view.a.name}
        </span>
        <span />
        <span
          className="inline-flex items-center gap-1.5"
          style={{ color: COMPARE_COLORS.b }}
        >
          <SlotMark slot="b" /> {view.b.name}
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {view.metrics.map((row) => (
          <li
            key={row.key}
            className="grid grid-cols-[1fr_minmax(96px,170px)_1fr] items-center gap-3 border-t border-line-soft py-3 first:border-t-0"
          >
            <MetricSide row={row} slot="a" side={view.a} left />
            <div className="text-center">
              <h3 className="m-0 text-[15px] font-bold">
                <TermTooltip termKey={row.termKey}>{row.label}</TermTooltip>
              </h3>
              <span className="text-[12px] text-ink-muted">
                {row.directionText}
                {row.better === "same" || row.better === null
                  ? ` · ${row.betterText}`
                  : ""}
              </span>
              {row.better === "a" || row.better === "b" ? (
                <span className="sr-only">{row.betterText}</span>
              ) : null}
            </div>
            <MetricSide row={row} slot="b" side={view.b} left={false} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <CopyLinkButton />
        <Link
          href={`/players/${view.a.slug}`}
          className="inline-flex min-h-11 items-center rounded-[10px] bg-tile2 px-4 text-[15px] text-ink no-underline hover:bg-surface-hover"
        >
          {view.a.name} 상세 →
        </Link>
        <Link
          href={`/players/${view.b.slug}`}
          className="inline-flex min-h-11 items-center rounded-[10px] bg-tile2 px-4 text-[15px] text-ink no-underline hover:bg-surface-hover"
        >
          {view.b.name} 상세 →
        </Link>
      </div>
    </SectionCard>
  );
}

function MoreCompares({ view }: { view: CompareReadyView }) {
  if (view.moreCompares.length === 0) return null;
  return (
    <SectionCard id="more" title="이어서 비교해 보기">
      <ul className="m-0 flex list-none flex-col p-0">
        {view.moreCompares.map((m) => (
          <li
            key={m.href}
            className="border-t border-line-soft first:border-t-0"
          >
            <Link
              href={m.href}
              className="inline-flex min-h-11 items-center font-bold text-accent no-underline hover:underline"
            >
              {view.a.name} vs {m.label} →
            </Link>
          </li>
        ))}
      </ul>
      <p className="m-0 text-[13px] text-ink-muted">
        같은 포지션에서 이번 시즌 출전시간이 많은 선수 순입니다.
      </p>
    </SectionCard>
  );
}

function Ready({ view }: { view: CompareReadyView }) {
  return (
    <>
      <section aria-label="비교하는 두 선수" className="flex flex-wrap gap-2">
        <RememberCompare
          a={view.a.slug}
          b={view.b.slug}
          aName={view.a.name}
          bName={view.b.name}
        />
        <SideCard side={view.a} />
        <SideCard side={view.b} />
      </section>
      {view.caution ? (
        <p
          className="m-0 rounded-[10px] bg-warn-soft px-3.5 py-3 text-[14px] text-warn-ink"
          role="note"
        >
          <b>표본 주의</b> · {view.caution}
        </p>
      ) : null}
      <MetricsSection view={view} />
      <MoreCompares view={view} />
      <SectionCard id="basis" title="비교 기준">
        <ul className="m-0 flex flex-col gap-1 pl-5 text-[14px]">
          {view.basis.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <p className="m-0 text-[13px] text-ink-muted">
          용어 풀이는{" "}
          <Link
            href="/glossary"
            className="text-accent underline underline-offset-2"
          >
            지표사전
          </Link>
          에 있습니다.
        </p>
      </SectionCard>
    </>
  );
}

function Empty({ view }: { view: CompareEmptyView }) {
  return (
    <section
      aria-labelledby="compare-empty-title"
      className="card flex flex-col gap-3"
    >
      <h2 id="compare-empty-title" className="text-[16px] font-bold">
        두 선수를 골라 주세요
      </h2>
      <p className="m-0 text-[15px] leading-relaxed">
        같은 포지션 선수끼리 지표별 수치와 백분위를 좌우로 나란히 비교합니다. 첫
        번째 선수를 고르면 두 번째 목록에는 같은 포지션 선수만 나옵니다.
      </p>
      {view.examples.length > 0 ? (
        <>
          <h3 className="m-0 text-[15px] font-bold">
            처음 오셨나요? 이런 비교부터
          </h3>
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 min-[760px]:grid-cols-3">
            {view.examples.map((e) => (
              <li key={e.href}>
                <Link
                  href={e.href}
                  className="grid min-h-[88px] content-center gap-1 rounded-xl bg-tile2 p-3.5 text-ink no-underline hover:bg-surface-hover"
                >
                  <span className="text-[13px] text-ink-muted">{e.note}</span>
                  <b>{e.label}</b>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

// ── 페이지 ───────────────────────────────────────────────────

async function CompareContent({
  searchParams,
}: {
  searchParams: PageProps<"/compare">["searchParams"];
}) {
  const sp = await searchParams;
  const [players, league] = await Promise.all([listPlayers(), getLeagueData()]);
  const view = buildComparePage({
    players,
    league,
    a: readSlug(sp.a),
    b: readSlug(sp.b),
  });
  const r = view.result;
  return (
    <>
      <Picker picker={view.picker} />
      {r.kind === "ready" ? (
        <Ready view={r} />
      ) : r.kind === "notice" ? (
        <Notice view={r} />
      ) : (
        <Empty view={r} />
      )}
    </>
  );
}

export default function ComparePage(props: PageProps<"/compare">) {
  return (
    <>
      <div className="card">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">선수비교</h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          같은 포지션 선수 두 명을 같은 기준(최소 출전시간, 90분당 환산)으로
          나란히 봅니다.
        </p>
      </div>
      <Suspense
        fallback={<p className="text-ink-muted">비교 화면을 불러오는 중…</p>}
      >
        <CompareContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
