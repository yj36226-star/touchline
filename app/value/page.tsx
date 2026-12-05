// 가성비 순위: 100억 원당 공격포인트 순위 + 순위에서 빠진 선수와 이유 + 선수별 추정가치(추정치·시안).
// 값은 lib/analysis 결과(시드 선수 전원 분석 요약, 캐시)만 쓴다. 기준은 화면에 그대로 적는다.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FX_NOTE, VALUE_METRIC_LABEL } from "@/lib/analysis/config";
import { listPlayerAnalysisRows } from "@/lib/db/queries/analysis";
import { ESTIMATE_METHOD_URL } from "@/lib/view-models/build-analysis";
import { VALUE_RANK_CRITERIA, estimateRows, excludedFromValueRank, rankValue } from "@/lib/view-models/rankings";
import { ValueRankTable } from "@/components/value/ValueRankTable";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { ClubChip, DraftBadge, EstimateBadge, NoData, SampleBadge, SectionCard } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "가성비 순위" };

async function ValueRanking() {
  const rows = await listPlayerAnalysisRows();
  const ranked = rankValue(rows);
  const excluded = excludedFromValueRank(rows);
  const estimates = estimateRows(rows);
  const draft = rows.some((r) => r.estimate.isDraft);

  return (
    <>
      <SectionCard id="ranking" title={`${VALUE_METRIC_LABEL} 순위`} aside={`${ranked.length}명`}>
        <p className="m-0 text-[14px] text-ink-muted">기준: {VALUE_RANK_CRITERIA}</p>
        {ranked.length === 0 ? (
          <p className="m-0 text-[15px]">
            <NoData>순위를 낼 수 있는 선수가 아직 없습니다. 이적료는 구단 공식 발표 등 출처를 확인해 한 명씩 등록합니다.</NoData>
          </p>
        ) : (
          <ValueRankTable rows={ranked} caption={`${VALUE_METRIC_LABEL} 순위`} />
        )}
        {excluded.length > 0 ? (
          <details className="group rounded-[10px] border border-line px-3 text-sm open:pb-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-bold text-accent [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
                ▸
              </span>
              순위에서 빠진 선수 {excluded.length}명과 이유
            </summary>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {excluded.map(({ row, reason }) => (
                <li key={row.player.slug}>
                  <Link href={`/players/${row.player.slug}`} className="font-bold text-accent underline underline-offset-2">
                    {row.player.nameKo ?? row.player.nameEn}
                  </Link>{" "}
                  <span className="text-ink-muted">— {reason}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </SectionCard>

      <SectionCard
        id="estimates"
        title="선수별 추정가치"
        aside={
          <span className="flex flex-wrap items-center gap-1.5">
            <EstimateBadge />
            {draft ? <DraftBadge /> : null}
            <Link href={ESTIMATE_METHOD_URL} className="inline-flex min-h-11 items-center text-accent underline underline-offset-2">
              계산 방법
            </Link>
          </span>
        }
      >
        <p className="m-0 text-[14px] text-ink-muted">
          실제 이적료나 시장 시세가 아니라, 공개한 공식에 이번 시즌 공개 기록을 넣어 계산한 <b className="text-ink">범위</b>입니다.
          {draft ? " 공식이 승인되기 전이라 '시안'입니다." : ""} 순위처럼 읽히지 않도록 구단 → 이름 순으로 정렬했고, 정보가 빠질수록 범위를 넓힙니다. 금액은 원 ({FX_NOTE}).
        </p>
        <div className="overflow-x-auto" role="region" aria-label="선수별 추정가치 표 (가로로 스크롤)" tabIndex={0}>
          <table className="data-table w-full border-collapse">
            <caption className="sr-only">선수별 추정가치 (추정치{draft ? ", 시안" : ""})</caption>
            <thead>
              <tr>
                <th scope="col">선수</th>
                <th scope="col">포지션</th>
                <th scope="col">
                  <TermTooltip termKey="estimated-value">추정가치</TermTooltip> 범위
                </th>
                <th scope="col">빠진 입력 · 비고</th>
              </tr>
            </thead>
            <tbody>
              {estimates.map((r) => (
                <tr key={r.player.slug}>
                  <td>
                    <Link href={`/players/${r.player.slug}`} className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
                      {r.player.nameKo ?? r.player.nameEn}
                    </Link>
                    {r.player.club ? (
                      <span className="block">
                        <ClubChip club={r.player.club} size="sm" />
                      </span>
                    ) : null}
                  </td>
                  <td>{r.player.positionLabel}</td>
                  <td>
                    {r.estimate.rangeText ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-num font-bold">{r.estimate.rangeText}</span>
                        <EstimateBadge />
                        {r.estimate.isDraft ? <DraftBadge /> : null}
                      </span>
                    ) : (
                      <span className="text-ink-muted">정보 없음</span>
                    )}
                  </td>
                  <td className="text-[13px] text-ink-muted">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {r.lowSample && r.analyzed ? <SampleBadge /> : null}
                      {r.estimate.reason ?? (r.estimate.missingInputs.length > 0 ? r.estimate.missingInputs.join(", ") : "—")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}

export default function ValueRankingPage() {
  return (
    <>
      <div>
        <h1 className="text-[32px] font-black">가성비 순위</h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          이적료 대비 성과를 봅니다. {VALUE_METRIC_LABEL}, 이적료 대비{" "}
          <TermTooltip termKey="estimated-value">추정가치</TermTooltip>(추정치)를 근거와 함께 보여줍니다.
        </p>
      </div>
      <Suspense fallback={<p className="m-0 text-ink-muted">순위를 불러오는 중…</p>}>
        <ValueRanking />
      </Suspense>
    </>
  );
}
