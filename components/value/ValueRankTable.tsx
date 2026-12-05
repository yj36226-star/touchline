// 가성비 순위 표 (홈 TOP 10 · /value 공용). 순위 기준은 표 위에 그대로 적는다.
// 이적료 대비 추정가치는 추정치라 "추정치"(+ 승인 전 "시안") 배지와 함께만 보여 준다 (CLAUDE.md 3장).
import Link from "next/link";
import { VALUE_METRIC_LABEL } from "@/lib/analysis/config";
import type { PlayerAnalysisRow } from "@/lib/view-models/rankings";
import { EvidenceDetails } from "@/components/ui/Evidence";
import { ClubChip, DraftBadge, EstimateBadge, ExternalLink } from "@/components/ui/primitives";

export function ValueRankTable({ rows, caption, compact = false }: { rows: (PlayerAnalysisRow & { rank: number })[]; caption: string; compact?: boolean }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label={`${caption} (가로로 스크롤)`} tabIndex={0}>
      <table className="data-table w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">순위</th>
            <th scope="col">선수</th>
            <th scope="col">{VALUE_METRIC_LABEL}</th>
            <th scope="col">공격포인트</th>
            <th scope="col">최근 이적료</th>
            {compact ? null : (
              <th scope="col">
                이적료 대비 추정가치 <EstimateBadge />
              </th>
            )}
            {compact ? null : <th scope="col">근거</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.player.slug}>
              <td className="font-num font-bold">{r.rank}</td>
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
              <td className="font-num text-[18px] font-bold">{r.value.pointsPer10BillionKrwText}</td>
              <td className="font-num">{r.value.attackingPoints}</td>
              <td>
                {r.value.fee ? (
                  <>
                    <span className="font-num">{r.value.fee.text}</span>
                    <span className="block text-[12px] text-ink-muted">
                      {r.value.fee.dateText} · {r.value.fee.fxNote} · <ExternalLink href={r.value.fee.source.url}>출처: {r.value.fee.source.name}</ExternalLink>
                    </span>
                  </>
                ) : (
                  <span className="text-ink-muted">정보 없음</span>
                )}
              </td>
              {compact ? null : (
                <td>
                  {r.value.feeVsEstimateText ? (
                    <span className="flex flex-wrap items-center gap-1">
                      {r.value.feeVsEstimateText} <EstimateBadge />
                      {r.estimate.isDraft ? <DraftBadge /> : null}
                    </span>
                  ) : (
                    <span className="text-ink-muted">정보 없음</span>
                  )}
                </td>
              )}
              {compact ? null : <td className="min-w-[220px]">{r.value.insight ? <EvidenceDetails items={r.value.insight.evidence} /> : null}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
