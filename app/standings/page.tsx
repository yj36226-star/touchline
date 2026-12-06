// 프리미어리그 전체 순위 (홈에서 위 5팀만 보여 주고 20팀 표는 여기로, 2026-12-07 홈 단순화 시안).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeagueTable } from "@/components/home/LeagueTable";
import { SectionCard } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "프리미어리그 순위",
  description: "프리미어리그 20개 구단 순위 (확정 경기 기준, 터치라인 계산)",
};

export default function StandingsPage() {
  return (
    <div className="board">
      <h1 className="sr-only">프리미어리그 순위</h1>
      <SectionCard
        id="browse"
        title="프리미어리그 순위"
        className="col-span-12"
        aside={
          <Link
            href="/predictions"
            className="inline-flex min-h-11 items-center font-bold text-accent hover:underline"
          >
            터치라인 승부예측 →
          </Link>
        }
      >
        <Suspense
          fallback={<p className="m-0 text-ink-muted">순위를 불러오는 중…</p>}
        >
          <LeagueTable />
        </Suspense>
      </SectionCard>
    </div>
  );
}
