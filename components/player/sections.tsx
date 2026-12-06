// 선수 상세 3~9번 섹션 (CLAUDE.md 8장) — 시안 B 원장형 타일. 모두 화면 모양(PlayerDetailView 조각)만 받는다.
// 타일 배치(12칸 보드에서 몇 칸을 차지하는지)는 PlayerSections / PlayerBoard 가 정한다.
import Link from "next/link";
import type { Insight } from "@/lib/view-models/common";
import type {
  CareerView,
  IssueView,
  KeyMetricView,
  PlayerDetailView,
  RadarView,
  RecentMatchView,
  SampleView,
  ScoutingReportView,
  ValueMetricsView,
} from "@/lib/view-models/player";
import type { Analysis } from "@/lib/view-models/common";
import {
  FX_NOTE,
  STRENGTH_MIN_PERCENTILE,
  VALUE_METRIC_LABEL,
  WEAKNESS_MAX_PERCENTILE,
} from "@/lib/analysis/config";
import { CareerBarsChart } from "@/components/charts/CareerBarsChart";
import { CareerTimelineChart } from "@/components/charts/CareerTimelineChart";
import { EvidenceDetails, InsightText } from "@/components/ui/Evidence";
import { TermTooltip } from "@/components/ui/TermTooltip";
import {
  AnalysisStatus,
  Badge,
  DraftBadge,
  EstimateBadge,
  ExternalLink,
  NoData,
  PendingNote,
  SampleBadge,
  SectionCard,
} from "@/components/ui/primitives";

/** 백분위 → 글자색 (강점 기준 이상 초록, 약점 기준 이하 주황). 기준은 분석 설정과 같은 값 */
function percentileTone(p: number): "up" | "warn" | null {
  if (p >= STRENGTH_MIN_PERCENTILE) return "up";
  if (p <= WEAKNESS_MAX_PERCENTILE) return "warn";
  return null;
}

// ── 3. 핵심 지표 타일 4개 ─────────────────────────────────────

export function KeyMetricCard({
  metric,
  sample,
}: {
  metric: KeyMetricView;
  sample: SampleView;
}) {
  const p = metric.percentile;
  const tone = p.status === "ready" ? percentileTone(p.data.percentile) : null;
  return (
    <article
      className="card flex flex-col"
      aria-labelledby={`metric-${metric.key}`}
    >
      <h3
        id={`metric-${metric.key}`}
        className="m-0 flex flex-wrap items-center gap-2 text-[15px] font-bold"
      >
        {metric.termKey ? (
          <TermTooltip termKey={metric.termKey}>{metric.label}</TermTooltip>
        ) : (
          metric.label
        )}
        {sample.insufficient ? (
          <SampleBadge title={sample.thresholdLabel} />
        ) : null}
      </h3>
      <p className="m-0 mt-2 mb-3 font-num text-[clamp(44px,4.4vw,64px)] leading-none font-bold tracking-[-0.03em]">
        {metric.valueText ?? (
          <NoData className="text-[20px] font-bold tracking-normal">
            정보 없음
          </NoData>
        )}
      </p>
      {p.status === "ready" ? (
        <>
          <div
            className="relative mb-2.5 h-2 rounded-[2px] bg-track"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(p.data.percentile)}
            aria-label={`${metric.label} 백분위`}
          >
            <div
              className={`absolute inset-y-0 left-0 rounded-[2px] ${tone === "warn" ? "bg-warn" : "bg-accent"}`}
              style={{
                width: `${Math.max(2, Math.min(100, p.data.percentile))}%`,
              }}
            />
          </div>
          <p
            className={`m-0 text-[15px] font-bold ${tone === "up" ? "text-up" : tone === "warn" ? "text-warn" : ""}`}
          >
            {p.data.label}
            {metric.detail ? (
              <small className="ml-1 text-[13px] font-normal text-ink-muted">
                · {metric.detail}
              </small>
            ) : null}
          </p>
        </>
      ) : (
        <p className="m-0 text-[13px] text-ink-muted">
          <TermTooltip termKey="percentile">백분위</TermTooltip>:{" "}
          <AnalysisStatus value={p} />
        </p>
      )}
      <div className="mt-2">
        {metric.insight.status === "ready" ? (
          <InsightText insight={metric.insight.data} />
        ) : (
          <p className="m-0 text-[13px] text-ink-muted">
            해석: <AnalysisStatus value={metric.insight} />
          </p>
        )}
      </div>
    </article>
  );
}

/** 지표 타일 4개 묶음. 제목은 화면에 따로 띄우지 않고(시안 B) 스크린리더용으로만 둔다 */
export function KeyMetricsSection({
  metrics,
  sample,
  className = "",
}: {
  metrics: KeyMetricView[];
  sample: SampleView;
  className?: string;
}) {
  const head = sample.season
    ? `${sample.season} 시즌 리그 기록${sample.minutes !== null ? ` · 출전 ${sample.minutes.toLocaleString("ko-KR")}분` : ""} · 90분당 환산`
    : "시즌 기록 정보 없음";
  return (
    <section
      aria-labelledby="metrics-title"
      className={`grid grid-cols-1 gap-2 md:grid-cols-2 board:grid-cols-4 ${className}`}
    >
      <h2 id="metrics-title" className="sr-only">
        핵심 지표 ({head}
        {sample.poolText ? ` · 백분위 비교군: ${sample.poolText}` : ""})
      </h2>
      {metrics.map((m) => (
        <KeyMetricCard key={m.key} metric={m} sample={sample} />
      ))}
    </section>
  );
}

// ── 4. 커리어 흐름 ───────────────────────────────────────

export function CareerSection({
  career,
  playerName,
  className = "",
}: {
  career: CareerView;
  playerName: string;
  className?: string;
}) {
  const line =
    career.valueLine.status === "ready" ? career.valueLine.data : null;
  // 소속 기간은 막대가 보여 주므로, 목록에는 출처가 붙는 이적 사건만 둔다
  const transfers = career.events.filter((e) => e.kind === "transfer");
  return (
    <SectionCard
      id="career"
      title="커리어 흐름"
      className={className}
      aside={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>소속 이력: 위키데이터 (오류 가능)</span>
          <span className="inline-flex items-center gap-1">
            <i
              aria-hidden="true"
              className="inline-block h-2 w-3.5 rounded-[1px] bg-bar-muted"
            />
            소속
          </span>
          <span className="inline-flex items-center gap-1">
            <i
              aria-hidden="true"
              className="inline-block h-2 w-3.5 rounded-[1px] bg-warn"
            />
            임대
          </span>
          <span className="inline-flex items-center gap-1">
            <i
              aria-hidden="true"
              className="inline-block h-2 w-3.5 rounded-[1px] bg-accent"
            />
            현재
          </span>
        </span>
      }
    >
      {career.bars.length === 0 && career.events.length === 0 ? (
        <p className="m-0">
          <NoData className="font-bold">소속 이력 정보 없음</NoData>
        </p>
      ) : (
        <>
          {career.bars.length > 0 ? (
            <div role="group" aria-label={`${playerName} 소속 구단별 기간`}>
              <CareerBarsChart
                bars={career.bars}
                untilYear={career.untilYear}
              />
            </div>
          ) : null}
          {line ? (
            <div
              className="-mx-1 overflow-x-auto px-1"
              role="region"
              aria-label="추정가치 변화 차트 (좁은 화면에서는 가로로 스크롤)"
              tabIndex={0}
            >
              <p className="m-0 mb-1 flex items-center gap-1.5 text-[13px] text-ink-muted">
                <span className="font-bold text-accent">━</span> 추정가치(억 원){" "}
                <EstimateBadge /> · {FX_NOTE}
              </p>
              <div className="min-w-[560px]">
                <CareerTimelineChart
                  events={career.events}
                  valueLine={line}
                  untilYear={career.untilYear}
                  label={`${playerName} 추정가치 변화 선과 사건 ${career.events.length}개. 아래 목록에 설명`}
                />
              </div>
            </div>
          ) : null}
          {transfers.length > 0 ? (
            <ol className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3 p-0">
              {transfers.map((e) => (
                <li
                  key={`${e.dateText}-${e.title}`}
                  className="text-[14px] leading-relaxed"
                >
                  <b className="font-num text-warn">{e.dateText}</b> {e.title}
                  {e.detail ? (
                    <span className="text-ink-muted"> ({e.detail})</span>
                  ) : null}
                  {e.source ? (
                    <>
                      {" "}
                      · <ExternalLink href={e.source.url}>출처</ExternalLink>
                    </>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}
      <p className="m-0 text-[13px] text-ink-muted">
        {career.valueLine.status === "empty" && career.valueLine.reason
          ? `추정가치 선: ${career.valueLine.reason} · `
          : ""}
        {career.valueLine.status === "pending"
          ? "추정가치 그래프는 분석 모듈이 연결되면 표시됩니다. · "
          : ""}
        {career.sourceNote} · 데뷔·부상·감독 교체 사건은 데이터가 준비되면
        추가됩니다.
      </p>
    </SectionCard>
  );
}

// ── 5. 포지션 맞춤 지표 (2026-12-07: 방사형 그래프 → 백분위 막대) ────────────────────────────────────

export function RadarSection({
  radar,
  positionLabel,
  compareHref,
  className = "",
}: {
  radar: Analysis<RadarView>;
  positionLabel: string;
  compareHref: string;
  className?: string;
}) {
  if (radar.status !== "ready") {
    return (
      <SectionCard
        id="radar"
        title={`${positionLabel} 맞춤 지표`}
        className={className}
      >
        {radar.status === "empty" ? (
          <p className="m-0">
            <NoData className="font-bold">{radar.reason ?? "정보 없음"}</NoData>
          </p>
        ) : (
          <PendingNote>
            같은 포지션 비교군 대비 방사형 그래프가 이 자리에 표시됩니다.
          </PendingNote>
        )}
      </SectionCard>
    );
  }
  const r = radar.data;
  return (
    <SectionCard
      id="radar"
      title={r.title}
      className={className}
      aside={<>백분위 0~100 · {r.cohortLabel}</>}
    >
      <ul
        className="m-0 flex list-none flex-col p-0"
        aria-label={r.ariaLabel ?? r.title}
      >
        {r.axes.map((ax) => {
          const v = ax.player;
          const low = v !== null && ax.cohort !== null && v < ax.cohort;
          return (
            <li
              key={ax.key}
              className="grid min-h-11 grid-cols-[88px_1fr_36px] items-center gap-2.5 text-[15px]"
            >
              <span>{ax.label}</span>
              {v === null ? (
                <span className="text-[13px] text-ink-muted">비교 불가</span>
              ) : (
                <span
                  className="relative block h-2.5 overflow-hidden rounded-[5px] bg-tile2"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(v)}
                  aria-label={`${ax.label} 백분위${ax.playerDisplay ? ` (${ax.playerDisplay})` : ""}`}
                >
                  <span
                    className={`absolute inset-y-0 left-0 rounded-[5px] ${low ? "bg-warn" : "bg-accent"}`}
                    style={{ width: `${Math.max(2, Math.min(100, v))}%` }}
                  />
                  {ax.cohort !== null ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-[-2px] w-0.5 bg-ink-muted"
                      style={{ left: `${Math.min(100, ax.cohort)}%` }}
                    />
                  ) : null}
                </span>
              )}
              <b className="text-right font-num">
                {v === null ? "—" : Math.round(v)}
              </b>
            </li>
          );
        })}
      </ul>
      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block h-1 w-3.5 bg-accent" />
          {r.playerLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i
            aria-hidden="true"
            className="inline-block h-3 w-0.5 bg-ink-muted"
          />
          비교군 평균 (평균보다 낮은 칸은 주황)
        </span>
        <span>
          축 값은 같은 포지션 안의{" "}
          <TermTooltip termKey="percentile">백분위</TermTooltip>
        </span>
      </p>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
        <dt className="font-bold text-up">강점</dt>
        <dd className="m-0">
          {r.strengthLabels.length > 0 ? (
            r.strengthLabels.join(", ")
          ) : (
            <NoData>뚜렷한 강점 없음</NoData>
          )}
        </dd>
        <dt className="font-bold text-warn">약점</dt>
        <dd className="m-0">
          {r.weaknessLabels.length > 0 ? (
            r.weaknessLabels.join(", ")
          ) : (
            <NoData>뚜렷한 약점 없음</NoData>
          )}
        </dd>
      </dl>
      <InsightText insight={r.summary} label="요약" />
      <Link
        href={compareHref}
        className="inline-flex min-h-11 w-fit items-center text-[14px] font-bold text-accent hover:underline"
      >
        같은 포지션 선수와 비교하기 →
      </Link>
    </SectionCard>
  );
}

// ── 6. 스카우팅 리포트 ───────────────────────────────────────

function ReportList({
  title,
  tone,
  items,
  emptyText,
}: {
  title: string;
  tone: "up" | "warn";
  items: Insight[];
  emptyText: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3
        className={`m-0 text-[14px] font-bold ${tone === "up" ? "text-up" : "text-warn"}`}
      >
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="m-0 text-[14px]">
          <NoData>{emptyText}</NoData>
        </p>
      ) : (
        <ol className="m-0 flex list-decimal flex-col gap-1 pl-5">
          {items.map((it) => (
            <li key={it.text}>
              <InsightText insight={it} showEvidence={false} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function ScoutingSection({
  scouting,
  sample,
  className = "",
}: {
  scouting: Analysis<ScoutingReportView>;
  sample?: SampleView;
  className?: string;
}) {
  if (scouting.status !== "ready") {
    return (
      <SectionCard id="scouting" title="선수 평가" className={className}>
        {scouting.status === "empty" ? (
          <p className="m-0">
            <NoData className="font-bold">
              {scouting.reason ?? "정보 없음"}
            </NoData>
          </p>
        ) : (
          <PendingNote>
            강점 3개·약점 2개·총평이 각각의 근거 수치와 함께 표시됩니다.
          </PendingNote>
        )}
      </SectionCard>
    );
  }
  const s = scouting.data;
  const allEvidence = [...s.strengths, ...s.weaknesses, s.overall].flatMap(
    (i) => i.evidence,
  );
  return (
    <SectionCard
      id="scouting"
      title="선수 평가"
      className={className}
      aside={
        <span className="flex flex-wrap items-center gap-2">
          모든 판단은 근거 수치에서 나옴
          {sample?.insufficient ? (
            <SampleBadge title={sample.thresholdLabel} />
          ) : null}
        </span>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <ReportList
          title="강점"
          tone="up"
          items={s.strengths}
          emptyText="기준을 넘는 강점 없음"
        />
        <ReportList
          title="약점"
          tone="warn"
          items={s.weaknesses}
          emptyText="기준을 넘는 약점 없음"
        />
      </div>
      <div className="rounded-[10px] bg-tile2 px-[18px] py-4">
        <h3 className="m-0 mb-1 text-[14px] font-bold text-ink-muted">총평</h3>
        <div className="text-[16px] font-medium">
          <InsightText insight={s.overall} showEvidence={false} />
        </div>
      </div>
      {s.notes.length > 0 ? (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[13px] text-ink-muted">
          {s.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      <EvidenceDetails
        items={allEvidence}
        summary="이 판단의 근거"
        notes={s.basis}
      />
    </SectionCard>
  );
}

// ── 7. 가성비 지표 ───────────────────────────────────────────

export function ValueMetricsSection({
  metrics,
  draft = true,
  className = "",
}: {
  metrics: Analysis<ValueMetricsView>;
  draft?: boolean;
  className?: string;
}) {
  if (metrics.status !== "ready") {
    return (
      <SectionCard id="value-metrics" title="가성비 지표" className={className}>
        {metrics.status === "empty" ? (
          <p className="m-0">
            <NoData className="font-bold">
              {metrics.reason ?? "정보 없음"}
            </NoData>
          </p>
        ) : (
          <PendingNote>
            {VALUE_METRIC_LABEL}, 이적료 대비 추정가치가 표시됩니다.
          </PendingNote>
        )}
      </SectionCard>
    );
  }
  const m = metrics.data;
  const reason = m.reasons[0];
  return (
    <SectionCard id="value-metrics" title="가성비 지표" className={className}>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-[14px] font-bold text-ink-muted hover:text-accent [&::-webkit-details-marker]:hidden">
          <span>
            {m.pointsPer10BillionKrw || m.estimateVsFee
              ? "이적료 대비 값 보기"
              : "계산할 수 없는 이유 보기"}
          </span>
          <span aria-hidden="true" className="font-num group-open:hidden">
            ↓
          </span>
          <span
            aria-hidden="true"
            className="hidden font-num group-open:inline"
          >
            ↑
          </span>
        </summary>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-[14px] text-ink-muted">
                {VALUE_METRIC_LABEL}
              </span>
              {m.pointsPer10BillionKrw ? (
                <span className="font-num text-[24px] font-bold">
                  {m.pointsPer10BillionKrw.valueText}
                </span>
              ) : (
                <NoData className="font-bold">정보 없음</NoData>
              )}
            </div>
            {m.pointsPer10BillionKrw ? (
              <>
                {m.pointsPer10BillionKrw.context ? (
                  <p className="m-0 text-[13px] text-ink-muted">
                    {m.pointsPer10BillionKrw.context}
                  </p>
                ) : null}
                <EvidenceDetails items={m.pointsPer10BillionKrw.evidence} />
              </>
            ) : null}
          </div>
          <div className="flex flex-col pt-3 shadow-[inset_0_1px_0_var(--color-tile2)]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="flex flex-wrap items-center gap-1.5 text-[14px] text-ink-muted">
                이적료 대비{" "}
                <TermTooltip termKey="estimated-value">추정가치</TermTooltip>{" "}
                <EstimateBadge />
                {draft ? <DraftBadge /> : null}
              </span>
              {m.estimateVsFee ? (
                <span className="font-num text-[24px] font-bold">
                  {m.estimateVsFee.valueText}
                </span>
              ) : (
                <NoData className="font-bold">정보 없음</NoData>
              )}
            </div>
            {m.estimateVsFee ? (
              <>
                {m.estimateVsFee.context ? (
                  <p className="m-0 text-[13px] text-ink-muted">
                    {m.estimateVsFee.context}
                  </p>
                ) : null}
                <EvidenceDetails items={m.estimateVsFee.evidence} />
              </>
            ) : null}
          </div>
          {reason && (!m.pointsPer10BillionKrw || !m.estimateVsFee) ? (
            <p className="m-0 text-[13px] text-ink-muted">{reason}</p>
          ) : null}
          {m.verdict ? (
            <div className="rounded-[10px] bg-tile2 p-3.5">
              <InsightText insight={m.verdict} label="판정" />
            </div>
          ) : null}
        </div>
      </details>
    </SectionCard>
  );
}

// ── 8. 이슈·논란 모음 ────────────────────────────────────

export function IssueItem({
  issue,
  playerLink,
  stale = false,
}: {
  issue: IssueView;
  playerLink?: React.ReactNode;
  stale?: boolean;
}) {
  return (
    <article className="flex flex-wrap items-baseline gap-x-4 gap-y-2 py-4 shadow-[inset_0_1px_0_var(--color-line)] first:pt-0 first:shadow-none">
      {stale ? (
        <Badge tone="neutral">확인 필요</Badge>
      ) : (
        <Badge tone={issue.status === "ongoing" ? "warn" : "up"}>
          {issue.statusLabel}
        </Badge>
      )}
      <span className="font-num text-[13px] text-ink-muted">
        {issue.dateText}
      </span>
      {playerLink}
      <div className="m-0 flex-1 basis-[300px] text-[15px] leading-relaxed">
        <h3 className="m-0 inline text-[15px] font-bold">{issue.title}</h3> —{" "}
        {issue.summary}
        {issue.outcome ? (
          <span className="block text-[14px] text-ink-muted">
            결과: {issue.outcome}
          </span>
        ) : null}
      </div>
      <ExternalLink
        href={issue.source.url}
        className="inline-flex min-h-11 items-center text-[13px]"
      >
        출처: {issue.source.name}
      </ExternalLink>
    </article>
  );
}

export function IssuesSection({
  issues,
  className = "",
}: {
  issues: IssueView[];
  className?: string;
}) {
  return (
    <SectionCard id="issues" title="이슈 · 논란 모음" className={className}>
      {issues.length === 0 ? (
        <p className="m-0 text-[15px]">
          <NoData className="font-bold">등록된 이슈 없음</NoData>
        </p>
      ) : (
        <div>
          {issues.map((i) => (
            <IssueItem key={`${i.dateText}-${i.title}`} issue={i} />
          ))}
        </div>
      )}
      <p className="m-0 text-[13px] text-ink-muted">
        공식 발표·확인된 사실만, 원문 출처 링크와 함께 싣습니다.
      </p>
    </SectionCard>
  );
}

// ── 9. 최근 5경기 ────────────────────────────────────────────

function resultClass(kind: RecentMatchView["resultKind"]) {
  if (kind === "W") return "text-up font-bold";
  if (kind === "L") return "text-warn font-bold";
  return "";
}

/** 경기 xG 막대 폭(px). 1.0 xG = 64px, 장식이라 글자 값을 함께 쓴다 */
function xgBarWidth(xgText: string | null): number {
  const v = xgText === null ? 0 : Number.parseFloat(xgText);
  return Number.isFinite(v) && v > 0
    ? Math.max(3, Math.min(96, Math.round(v * 64)))
    : 0;
}

export function RecentMatchesSection({
  matches,
  recentForm,
  className = "",
}: {
  matches: RecentMatchView[];
  recentForm?: Analysis<Insight>;
  className?: string;
}) {
  return (
    <SectionCard
      id="recent"
      title="최근 5경기 기록"
      aside="FPL 공개 데이터 · 경기 종료 후 갱신"
      className={className}
    >
      {recentForm?.status === "ready" ? (
        <InsightText
          insight={recentForm.data}
          label="최근 경기력과 시즌 비교"
        />
      ) : null}
      {matches.length === 0 ? (
        <p className="m-0">
          <NoData className="font-bold">경기 기록 정보 없음</NoData>
        </p>
      ) : (
        <div
          className="overflow-x-auto"
          role="region"
          aria-label="최근 5경기 기록 표 (가로로 스크롤)"
          tabIndex={0}
        >
          <table className="data-table w-full min-w-[680px] border-collapse">
            <caption className="sr-only">최근 5경기 기록</caption>
            <thead>
              <tr>
                <th scope="col">날짜</th>
                <th scope="col">상대</th>
                <th scope="col">결과</th>
                <th scope="col" className="!text-right">
                  출전
                </th>
                <th scope="col" className="!text-right">
                  골
                </th>
                <th scope="col" className="!text-right">
                  도움
                </th>
                <th scope="col">
                  <TermTooltip termKey="xg">xG</TermTooltip>
                </th>
                <th scope="col">한 줄 평</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => {
                const w = xgBarWidth(m.xgText);
                return (
                  <tr key={`${m.dateText}-${m.opponent}`}>
                    <td className="font-num">{m.dateText}</td>
                    <td>
                      {m.opponent}
                      {m.venueLabel ? (
                        <small className="ml-1 text-[13px] text-ink-muted">
                          {m.venueLabel}
                        </small>
                      ) : null}
                    </td>
                    <td className={resultClass(m.resultKind)}>
                      {m.resultText ?? "—"}
                    </td>
                    <td className="!text-right font-num">
                      {m.minutes > 0 ? `${m.minutes}′` : "미출전"}
                    </td>
                    <td
                      className={`!text-right font-num ${m.goals > 0 ? "font-bold text-up" : ""}`}
                    >
                      {m.goals}
                    </td>
                    <td
                      className={`!text-right font-num ${m.assists > 0 ? "font-bold text-up" : ""}`}
                    >
                      {m.assists}
                    </td>
                    <td className="font-num">
                      {w > 0 ? (
                        <span
                          aria-hidden="true"
                          className="mr-2 inline-block h-2 rounded-[1px] bg-accent align-middle"
                          style={{ width: w }}
                        />
                      ) : null}
                      {m.xgText ?? "-"}
                    </td>
                    <td className="!whitespace-normal text-ink-strong">
                      {m.comment.status === "ready" ? (
                        m.comment.data.text
                      ) : (
                        <AnalysisStatus value={m.comment} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

/**
 * 첫 줄(프로필·가치·시즌) 아래 타일들. 12칸 보드 안 배치 (시안 B):
 * 지표 4개(3칸씩) → 레이더 5 + 선수 평가 7 → 커리어 8 + 가성비·이슈 4 → 최근 5경기 12
 */
export function PlayerSections({
  view,
  compareHref,
  sideTop,
}: {
  view: PlayerDetailView;
  compareHref: string;
  /** 오른쪽 칸 맨 위(다음 경기·승부예측 연결 등, 서버에서 데이터를 읽는 조각) */
  sideTop?: React.ReactNode;
}) {
  const name = view.profile.nameKo ?? view.profile.nameEn;
  const noValueMetrics = view.valueMetrics.status !== "ready";
  const noIssues = view.issues.length === 0;
  return (
    <>
      <KeyMetricsSection
        metrics={view.keyMetrics}
        sample={view.sample}
        className="col-span-12"
      />
      <RadarSection
        radar={view.radar}
        positionLabel={view.profile.positionLabel}
        compareHref={compareHref}
        className="col-span-12 board:col-span-5"
      />
      <ScoutingSection
        scouting={view.scouting}
        sample={view.sample}
        className="col-span-12 board:col-span-7"
      />
      <RecentMatchesSection
        matches={view.recentMatches}
        recentForm={view.recentForm}
        className="col-span-12"
      />
      <CareerSection
        career={view.career}
        playerName={name}
        className="col-span-12 board:col-span-8"
      />
      <div className="col-span-12 flex flex-col gap-2 board:col-span-4">
        {sideTop}
        {noValueMetrics ? null : (
          <ValueMetricsSection
            metrics={view.valueMetrics}
            draft={view.value.estimateDraft}
          />
        )}
        {noIssues ? null : (
          <IssuesSection issues={view.issues} className="flex-1" />
        )}
        {noValueMetrics || noIssues ? (
          <section
            id={noIssues ? "issues" : "value-metrics"}
            aria-label="아직 없는 정보"
            className="card flex flex-col gap-2"
          >
            <h2 className="m-0 text-[16px] font-bold">아직 없는 정보</h2>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[14px] text-ink-muted">
              {noValueMetrics ? (
                <li>
                  가성비 지표 · 이적료 대비 추정가치: 이적료 출처가 확인되면
                  나타납니다
                </li>
              ) : null}
              {noIssues ? (
                <li>
                  이슈 · 논란 모음: 등록된 이슈 없음 (공식 발표·확인된 사실만
                  싣습니다)
                </li>
              ) : null}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
