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
  type CompareReadyView,
  type CompareSideView,
  type CompareSlot,
} from "@/lib/view-models/compare";
import {
  COMPARE_COLORS,
  CompareRadarChart,
} from "@/components/charts/CompareRadarChart";
import { TermTooltip } from "@/components/ui/TermTooltip";
import {
  ClubChip,
  NoData,
  SampleBadge,
  SectionCard,
} from "@/components/ui/primitives";
import { PlayerSearchSelect } from "@/components/compare/PlayerSearchSelect";
import {
  RecentCompares,
  RememberCompare,
} from "@/components/compare/RecentCompares";

export const metadata: Metadata = {
  title: "선수 비교",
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

function PercentileBar({
  value,
  slot,
  label,
}: {
  value: number;
  slot: CompareSlot;
  label: string;
}) {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-[3px] bg-track"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      aria-label={label}
    >
      <div
        className="h-full"
        style={{
          width: `${Math.max(2, Math.min(100, value))}%`,
          background: COMPARE_COLORS[slot],
        }}
      />
    </div>
  );
}

function MetricCell({
  row,
  slot,
  side,
}: {
  row: CompareMetricRow;
  slot: CompareSlot;
  side: CompareSideView;
}) {
  const c = row[slot];
  const better = row.better === slot;
  return (
    <div
      className={`flex min-w-0 flex-col gap-1 rounded-[10px] p-2.5 ${better ? "bg-up-soft" : "bg-surface-muted/50"}`}
    >
      <span className="flex items-center gap-1.5 truncate text-[12px] font-bold text-ink-muted">
        <SlotMark slot={slot} />
        <span className="truncate">{side.name}</span>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-num text-[24px] font-bold leading-none">
          {c.valueText === "정보 없음" ? (
            <NoData className="text-[15px]" />
          ) : (
            c.valueText
          )}
        </span>
        {better ? (
          <span className="text-[12px] font-bold text-up-ink">▲ 우세</span>
        ) : null}
      </span>
      {c.percentile !== null ? (
        <PercentileBar
          value={c.percentile}
          slot={slot}
          label={`${side.name} ${row.label} 백분위`}
        />
      ) : null}
      <span className="text-[12px] text-ink-muted">{c.percentileText}</span>
    </div>
  );
}

function MetricsSection({ view }: { view: CompareReadyView }) {
  return (
    <SectionCard
      id="metrics"
      title="지표별 비교"
      aside={`${view.positionLabel} 지표 ${view.metrics.length}개 · 90분당`}
    >
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {view.metrics.map((row) => (
          <li
            key={row.key}
            className="flex flex-col gap-2 border-b border-line-soft pb-4 last:border-b-0 last:pb-0"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <h3 className="m-0 text-[15px] font-bold">
                <TermTooltip termKey={row.termKey}>{row.label}</TermTooltip>
              </h3>
              <span className="text-[12px] text-ink-muted">
                {row.directionText}
                {row.better === "same" || row.better === null
                  ? ` · ${row.betterText}`
                  : ""}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <MetricCell row={row} slot="a" side={view.a} />
              <MetricCell row={row} slot="b" side={view.b} />
            </div>
            {row.better === "a" || row.better === "b" ? (
              <span className="sr-only">{row.betterText}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function RadarSection({ view }: { view: CompareReadyView }) {
  return (
    <SectionCard
      id="radar"
      title={`${view.positionLabel} 맞춤 방사형 그래프`}
      aside={
        <span className="flex flex-wrap gap-x-3">
          <span
            className="inline-flex items-center gap-1.5 font-bold"
            style={{ color: COMPARE_COLORS.a }}
          >
            <SlotMark slot="a" /> {view.a.name} (실선)
          </span>
          <span
            className="inline-flex items-center gap-1.5 font-bold"
            style={{ color: COMPARE_COLORS.b }}
          >
            <SlotMark slot="b" /> {view.b.name} (점선)
          </span>
        </span>
      }
    >
      <p className="m-0 text-[13px] text-ink-muted">
        축 값은 같은 포지션 안의{" "}
        <TermTooltip termKey="percentile">백분위</TermTooltip>(0~100). 바깥으로
        갈수록 좋습니다(실점은 적을수록 바깥). 비교할 수 없는 축은 가운데에
        둡니다.
      </p>
      {view.radar ? (
        <CompareRadarChart
          axes={view.radar.axes}
          aLabel={view.a.name}
          bLabel={view.b.name}
          ariaLabel={view.radar.ariaLabel}
        />
      ) : (
        <p className="m-0">
          <NoData>
            두 선수 모두 백분위를 계산할 수 없어 그래프를 그리지 않았습니다.
          </NoData>
        </p>
      )}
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
      <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
        <div className="flex lg:w-[420px] lg:shrink-0 [&>*]:flex-1">
          <RadarSection view={view} />
        </div>
        <div className="min-w-0 flex-1">
          <MetricsSection view={view} />
        </div>
      </div>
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
            지표 사전
          </Link>
          에 있습니다.
        </p>
      </SectionCard>
    </>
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
        <section
          aria-labelledby="compare-empty-title"
          className="card flex flex-col gap-2"
        >
          <h2 id="compare-empty-title" className="text-[16px] font-bold">
            두 선수를 골라 주세요
          </h2>
          <p className="m-0 text-[15px] leading-relaxed">
            같은 포지션 선수끼리 지표별 수치와 백분위, 겹친 방사형 그래프로
            비교합니다. 첫 번째 선수를 고르면 두 번째 목록에는 같은 포지션
            선수만 나옵니다.
          </p>
        </section>
      )}
    </>
  );
}

export default function ComparePage(props: PageProps<"/compare">) {
  return (
    <>
      <div className="card">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">선수 비교</h1>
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
