// 데이터 출처·라이선스 전체 표기 (CLAUDE.md 8장 10번). 모든 페이지 꼬리에는 이 페이지 링크만 둔다 (2026-12-05 사용자 요청).
import type { Metadata } from "next";
import { SourcesList } from "@/components/layout/SourcesList";

export const metadata: Metadata = { title: "데이터 출처" };

export default function SourcesPage() {
  return (
    <>
      <div className="card">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">
          데이터 출처·라이선스
        </h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          Touchline 화면의 기록·사진·엠블럼·환율이 어디서 왔는지 모두 적습니다.
        </p>
      </div>
      <section className="card text-[14px] leading-relaxed text-ink-muted">
        <SourcesList />
        <p className="m-0 mt-4">
          Touchline은 배팅 광고를 싣지 않습니다. 실시간 중계는 하지 않으며 경기 후
          분석에 집중합니다.
        </p>
      </section>
    </>
  );
}
