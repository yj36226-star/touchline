// 홈 "이번 주 주목할 선수". 시드 선수 전원의 분석 요약(캐시)에서 고른다.
// 선정 기준을 화면에 적고, 문장은 분석 모듈의 해석(근거 포함)만 쓴다.
import { listPlayerAnalysisRows } from "@/lib/db/queries/analysis";
import { FEATURED_CRITERIA, pickFeatured } from "@/lib/view-models/rankings";
import { InsightText } from "@/components/ui/Evidence";
import { NoData } from "@/components/ui/primitives";
import { PlayerCard } from "@/components/player/PlayerCard";

export async function FeaturedPlayers() {
  const rows = await listPlayerAnalysisRows();
  const featured = pickFeatured(rows, 4);
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[13px] text-ink-muted">선정 기준: {FEATURED_CRITERIA}</p>
      {featured.length === 0 ? (
        <p className="m-0">
          <NoData>최근 5경기 기록이 시즌 평균보다 뚜렷이 좋아진 선수가 없습니다.</NoData>
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {featured.map((r) => (
            <li key={r.player.slug} className="flex flex-col gap-2">
              <PlayerCard player={r.player} />
              <InsightText insight={r.form.insight} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

