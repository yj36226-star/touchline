// 선수 상세 3~9번 섹션 (CLAUDE.md 8장). 모두 화면 모양(PlayerDetailView 조각)만 받는다.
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
import { CareerTimelineChart } from "@/components/charts/CareerTimelineChart";
import { RadarChart } from "@/components/charts/RadarChart";
import { EvidenceDetails, InsightText } from "@/components/ui/Evidence";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { Badge, ExternalLink, NoData, PendingNote, SampleBadge, SectionCard } from "@/components/ui/primitives";

// ── 3. 핵심 지표 카드 4개 ─────────────────────────────────────

export function KeyMetricCard({ metric, sample }: { metric: KeyMetricView; sample: SampleView }) {
  const p = metric.percentile;
  return (
    <article className="card flex flex-1 basis-[220px] flex-col gap-2.5" aria-labelledby={`metric-${metric.key}`}>
      <h3 id={`metric-${metric.key}`} className="m-0 flex items-center gap-2 text-[13px] font-bold text-ink-muted">
        {metric.termKey ? <TermTooltip termKey={metric.termKey}>{metric.label}</TermTooltip> : metric.label}
        {sample.insufficient ? <SampleBadge title={sample.thresholdLabel} /> : null}
      </h3>
      <p className="m-0 font-num text-[34px] font-bold leading-none">{metric.valueText ?? <NoData className="text-[20px]" />}</p>
      {metric.detail ? <p className="m-0 text-[13px] text-ink-muted">{metric.detail}</p> : null}
      {p.status === "ready" ? (
        <div className="flex flex-col gap-1">
          <div
            className="h-1.5 overflow-hidden rounded-[3px] bg-[#E8EBE4]"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(p.data.percentile)}
            aria-label={`${metric.label} 백분위`}
          >
            <div className="h-full bg-accent" style={{ width: `${Math.max(2, Math.min(100, p.data.percentile))}%` }} />
          </div>
          <p className="m-0 text-[12px] text-ink-muted">
            {p.data.label} <span className="block">{p.data.cohort}</span>
          </p>
        </div>
      ) : (
        <p className="m-0 text-[12px] text-ink-muted">
          <TermTooltip termKey="percentile">백분위</TermTooltip>: {p.status === "empty" ? "정보 없음" : "분석 준비 중"}
        </p>
      )}
      {metric.insight.status === "ready" ? (
        <InsightText insight={metric.insight.data} />
      ) : (
        <p className="m-0 text-[13px] text-ink-muted">해석: {metric.insight.status === "empty" ? "정보 없음" : "분석 준비 중"}</p>
      )}
    </article>
  );
}

export function KeyMetricsSection({ metrics, sample }: { metrics: KeyMetricView[]; sample: SampleView }) {
  return (
    <section aria-labelledby="metrics-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 id="metrics-title" className="text-[22px] font-black">
          핵심 지표
        </h2>
        <p className="m-0 flex items-center gap-2 text-[13px] text-ink-muted">
          {sample.season ? `${sample.season} 시즌 리그 기록` : "시즌 기록 정보 없음"}
          {sample.insufficient ? <SampleBadge title={sample.thresholdLabel} /> : null}
        </p>
      </div>
      <div className="flex flex-wrap gap-4">
        {metrics.map((m) => (
          <KeyMetricCard key={m.key} metric={m} sample={sample} />
        ))}
      </div>
    </section>
  );
}

// ── 4. 커리어 타임라인 ───────────────────────────────────────

export function CareerSection({ career, playerName }: { career: CareerView; playerName: string }) {
  const line = career.valueLine.status === "ready" ? career.valueLine.data : null;
  const years = career.events.map((e) => Math.floor(e.year));
  const label =
    career.events.length > 0
      ? `${playerName} 커리어 타임라인: ${Math.min(...years)}년부터 ${Math.max(...years)}년까지 사건 ${career.events.length}개${line ? ", 추정가치 변화 선 포함" : ""}. 아래 목록에 같은 번호로 설명`
      : `${playerName} 커리어 타임라인`;
  return (
    <SectionCard
      id="career"
      title="커리어 타임라인"
      aside={
        <span className="flex flex-wrap gap-x-3">
          {line ? <span className="font-bold text-accent">━ 추정가치(€M, 추정치)</span> : null}
          <span className="font-bold text-warn">● 입단·이적</span>
          <span className="font-bold text-warn">○ 임대</span>
        </span>
      }
    >
      {career.events.length === 0 ? (
        <p className="m-0">
          <NoData>소속 이력 정보 없음</NoData>
        </p>
      ) : (
        <>
          <div className="-mx-1 overflow-x-auto px-1" role="region" aria-label="커리어 타임라인 차트 (좁은 화면에서는 가로로 스크롤)" tabIndex={0}>
            <div className="min-w-[560px]">
              <CareerTimelineChart events={career.events} valueLine={line} untilYear={career.untilYear} label={label} />
            </div>
          </div>
          {career.valueLine.status !== "ready" ? <PendingNote>추정가치 그래프는 분석 모듈이 연결되면 표시됩니다.</PendingNote> : null}
          <ol className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 p-0">
            {career.events.map((e, i) => (
              <li key={`${e.dateText}-${e.title}`} className="text-[14px] leading-relaxed">
                <b className="text-warn">
                  {i + 1} · {e.dateText}
                </b>
                <br />
                {e.title}
                {e.detail ? <span className="text-ink-muted"> ({e.detail})</span> : null}
                {e.source ? (
                  <>
                    {" "}
                    · <ExternalLink href={e.source.url}>출처</ExternalLink>
                  </>
                ) : null}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="m-0 text-[12px] text-ink-muted">
        {career.sourceNote} · 데뷔·부상·감독 교체 사건은 데이터가 준비되면 추가됩니다.
      </p>
    </SectionCard>
  );
}

// ── 5. 포지션 맞춤 레이더 ────────────────────────────────────

function InsightLine({ label, items }: { label: string; items: Insight[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {items.map((it) => (
        <InsightText key={it.text} insight={it} label={label} />
      ))}
    </div>
  );
}

export function RadarSection({ radar, positionLabel, compareHref }: { radar: Analysis<RadarView>; positionLabel: string; compareHref: string }) {
  if (radar.status !== "ready") {
    return (
      <SectionCard id="radar" title={`${positionLabel} 맞춤 지표`} className="flex-[3_1_460px]">
        {radar.status === "empty" ? <NoData /> : <PendingNote>같은 포지션 비교군 대비 레이더 차트가 이 자리에 표시됩니다.</PendingNote>}
      </SectionCard>
    );
  }
  const r = radar.data;
  return (
    <SectionCard
      id="radar"
      title={r.title}
      className="flex-[3_1_460px]"
      aside={
        <span className="flex flex-wrap gap-x-3">
          <span className="font-bold text-accent">■ {r.playerLabel}</span>
          <span className="font-bold text-warn">┅ {r.cohortLabel}</span>
        </span>
      }
    >
      <div className="flex flex-wrap items-start gap-6">
        <RadarChart axes={r.axes} playerLabel={r.playerLabel} cohortLabel={r.cohortLabel} title={r.title} />
        <div className="flex flex-1 basis-[200px] flex-col gap-3">
          <InsightLine label="강점" items={r.strengths} />
          <InsightLine label="약점" items={r.weaknesses} />
          <Link href={compareHref} className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
            성장곡선 비교 보기 →
          </Link>
        </div>
      </div>
    </SectionCard>
  );
}

// ── 6. 스카우팅 리포트 ───────────────────────────────────────

export function ScoutingSection({ scouting }: { scouting: Analysis<ScoutingReportView> }) {
  if (scouting.status !== "ready") {
    return (
      <SectionCard id="scouting" title="스카우팅 리포트">
        {scouting.status === "empty" ? <NoData /> : <PendingNote>강점 3개·약점 2개·총평이 각각의 근거 수치와 함께 표시됩니다.</PendingNote>}
      </SectionCard>
    );
  }
  const s = scouting.data;
  const allEvidence = [...s.strengths, ...s.weaknesses, s.overall].flatMap((i) => i.evidence);
  return (
    <SectionCard id="scouting" title="스카우팅 리포트" aside="모든 판단은 아래 근거 수치에서 나왔습니다">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-[15px] font-bold text-up">강점</h3>
          <ol className="m-0 flex list-decimal flex-col gap-3 pl-5">
            {s.strengths.map((it) => (
              <li key={it.text}>
                <InsightText insight={it} />
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-[15px] font-bold text-warn">약점</h3>
          <ol className="m-0 flex list-decimal flex-col gap-3 pl-5">
            {s.weaknesses.map((it) => (
              <li key={it.text}>
                <InsightText insight={it} />
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="rounded-[10px] bg-[#F0F4FE] p-4">
        <h3 className="m-0 mb-1 text-[15px] font-bold">총평</h3>
        <p className="m-0 text-[15px] leading-relaxed">{s.overall.text}</p>
      </div>
      <EvidenceDetails items={allEvidence} summary="이 판단의 근거" />
    </SectionCard>
  );
}

// ── 7. 가성비 지표 ───────────────────────────────────────────

export function ValueMetricsSection({ metrics }: { metrics: Analysis<ValueMetricsView> }) {
  if (metrics.status !== "ready") {
    return (
      <SectionCard id="value-metrics" title="가성비 지표" className="flex-[2_1_320px]">
        {metrics.status === "empty" ? <NoData /> : <PendingNote>€1M당 공격포인트, 이적료 대비 추정가치가 표시됩니다.</PendingNote>}
      </SectionCard>
    );
  }
  const m = metrics.data;
  return (
    <SectionCard id="value-metrics" title="가성비 지표" className="flex-[2_1_320px]">
      <div className="flex flex-col gap-1">
        <p className="m-0 text-[13px] font-bold text-ink-muted">€1M당 공격포인트</p>
        {m.pointsPerMillion ? (
          <>
            <p className="m-0">
              <span className="font-num text-[30px] font-bold">{m.pointsPerMillion.valueText}</span>{" "}
              {m.pointsPerMillion.context ? <span className="text-[13px] text-ink-muted">{m.pointsPerMillion.context}</span> : null}
            </p>
            <EvidenceDetails items={m.pointsPerMillion.evidence} />
          </>
        ) : (
          <NoData />
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className="m-0 flex items-center gap-1.5 text-[13px] font-bold text-ink-muted">
          이적료 대비 추정가치 <span className="rounded bg-[#EEF0EA] px-1.5 py-0.5 text-[11px]">추정치</span>
        </p>
        {m.estimateVsFee ? (
          <>
            <p className="m-0">
              <span className="font-num text-[30px] font-bold">{m.estimateVsFee.valueText}</span>{" "}
              {m.estimateVsFee.context ? <span className="text-[13px] text-ink-muted">{m.estimateVsFee.context}</span> : null}
            </p>
            <EvidenceDetails items={m.estimateVsFee.evidence} />
          </>
        ) : (
          <NoData />
        )}
      </div>
      {m.verdict ? (
        <div className="rounded-[10px] bg-[#F0F4FE] p-3.5">
          <InsightText insight={m.verdict} label="판정" />
        </div>
      ) : null}
    </SectionCard>
  );
}

// ── 8. 이슈·논란 아카이브 ────────────────────────────────────

export function IssueItem({ issue, playerLink }: { issue: IssueView; playerLink?: React.ReactNode }) {
  return (
    <article className="flex flex-wrap items-baseline gap-x-4 gap-y-2 border-t border-[#ECEEE8] py-4">
      <Badge tone={issue.status === "ongoing" ? "warn" : "up"}>{issue.statusLabel}</Badge>
      <span className="font-num text-[13px] text-ink-muted">{issue.dateText}</span>
      {playerLink}
      <div className="m-0 flex-1 basis-[300px] text-[15px] leading-relaxed">
        <h3 className="m-0 inline text-[15px] font-bold">{issue.title}</h3> — {issue.summary}
        {issue.outcome ? <span className="block text-[14px] text-ink-muted">결과: {issue.outcome}</span> : null}
      </div>
      <ExternalLink href={issue.source.url} className="text-[13px]">
        출처: {issue.source.name}
      </ExternalLink>
    </article>
  );
}

export function IssuesSection({ issues }: { issues: IssueView[] }) {
  return (
    <SectionCard id="issues" title="이슈 · 논란 아카이브" aside="공식 발표·확인된 사실만 · 원문 출처 링크 포함">
      {issues.length === 0 ? (
        <p className="m-0 text-[15px]">
          <NoData>등록된 이슈 없음</NoData>
        </p>
      ) : (
        <div>
          {issues.map((i) => (
            <IssueItem key={`${i.dateText}-${i.title}`} issue={i} />
          ))}
        </div>
      )}
    </SectionCard>
  );
}

// ── 9. 최근 5경기 ────────────────────────────────────────────

function resultClass(kind: RecentMatchView["resultKind"]) {
  if (kind === "W") return "text-up font-bold";
  if (kind === "L") return "text-warn font-bold";
  return "";
}

export function RecentMatchesSection({ matches }: { matches: RecentMatchView[] }) {
  return (
    <SectionCard id="recent" title="최근 5경기 기록" aside="FPL 공개 데이터 · 경기 종료 후 갱신">
      {matches.length === 0 ? (
        <p className="m-0">
          <NoData>경기 기록 정보 없음</NoData>
        </p>
      ) : (
        <div className="overflow-x-auto" role="region" aria-label="최근 5경기 기록 표 (가로로 스크롤)" tabIndex={0}>
          <table className="data-table w-full border-collapse">
            <caption className="sr-only">최근 5경기 기록</caption>
            <thead>
              <tr>
                <th scope="col">날짜</th>
                <th scope="col">상대</th>
                <th scope="col">결과</th>
                <th scope="col">출전</th>
                <th scope="col">골</th>
                <th scope="col">도움</th>
                <th scope="col">슈팅</th>
                <th scope="col">
                  <TermTooltip termKey="xg">xG</TermTooltip>
                </th>
                <th scope="col">한 줄 코멘트</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={`${m.dateText}-${m.opponent}`}>
                  <td className="font-num">{m.dateText}</td>
                  <td>
                    {m.opponent}
                    {m.venueLabel ? <span className="ml-1 text-[12px] text-ink-muted">({m.venueLabel})</span> : null}
                  </td>
                  <td className={resultClass(m.resultKind)}>{m.resultText ?? "—"}</td>
                  <td className="font-num">{m.minutes > 0 ? `${m.minutes}′` : "미출전"}</td>
                  <td className="font-num">{m.goals}</td>
                  <td className="font-num">{m.assists}</td>
                  <td className="font-num">{m.shots ?? <NoData>-</NoData>}</td>
                  <td className="font-num">{m.xgText ?? "-"}</td>
                  <td className="text-ink-muted">
                    {m.comment.status === "ready" ? m.comment.data.text : m.comment.status === "empty" ? "정보 없음" : "분석 준비 중"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

/** 테스트에서 섹션 전체를 한 번에 그려 보기 위한 묶음 (페이지와 같은 순서) */
export function PlayerSections({ view, compareHref }: { view: PlayerDetailView; compareHref: string }) {
  const name = view.profile.nameKo ?? view.profile.nameEn;
  return (
    <>
      <KeyMetricsSection metrics={view.keyMetrics} sample={view.sample} />
      <CareerSection career={view.career} playerName={name} />
      <div className="flex flex-wrap gap-6">
        <RadarSection radar={view.radar} positionLabel={view.profile.positionLabel} compareHref={compareHref} />
        <ValueMetricsSection metrics={view.valueMetrics} />
      </div>
      <ScoutingSection scouting={view.scouting} />
      <IssuesSection issues={view.issues} />
      <RecentMatchesSection matches={view.recentMatches} />
    </>
  );
}
