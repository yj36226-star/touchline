// 가성비 랭킹 (Phase 2 에서는 틀만). 값은 analysis 의 valueMetrics 결과로 채운다.
import type { Metadata } from "next";
import { PendingNote, SectionCard } from "@/components/ui/primitives";
import { TermTooltip } from "@/components/ui/TermTooltip";

export const metadata: Metadata = { title: "가성비 랭킹" };

export default function ValueRankingPage() {
  return (
    <>
      <div>
        <h1 className="text-[32px] font-black">가성비 랭킹</h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          이적료 대비 성과를 봅니다. €1M당 공격포인트, 이적료 대비{" "}
          <TermTooltip termKey="estimated-value">추정가치</TermTooltip>(추정치)를 근거와 함께 보여줍니다.
        </p>
      </div>
      <SectionCard title="랭킹">
        <PendingNote>가성비 지표 계산이 연결되면 순위가 표시됩니다. 이적료 출처가 확인된 선수만 순위에 들어갑니다.</PendingNote>
      </SectionCard>
    </>
  );
}
