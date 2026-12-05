// 선수 비교 (Phase 2 에서는 틀만). 비교 지표는 analysis 의 백분위·레이더가 연결되면 채운다.
import type { Metadata } from "next";
import Link from "next/link";
import { PendingNote, SectionCard } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "선수 비교" };

export default function ComparePage() {
  return (
    <>
      <div>
        <h1 className="text-[32px] font-black">선수 비교</h1>
        <p className="mt-1 text-[15px] text-ink-muted">같은 포지션 선수 두 명을 같은 기준(최소 출전시간, 90분당 환산)으로 나란히 봅니다.</p>
      </div>
      <SectionCard title="비교 화면 준비 중">
        <PendingNote>백분위·방사형 그래프 분석이 연결되면 두 선수를 골라 비교할 수 있습니다.</PendingNote>
        <p className="m-0 text-[14px]">
          지금은 <Link href="/players" className="text-accent underline underline-offset-2">선수 목록</Link>에서 각 선수의 상세 페이지를 볼 수 있습니다.
        </p>
      </SectionCard>
    </>
  );
}
