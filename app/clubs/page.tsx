// 구단 목록 (/clubs): 빅4 구단 카드 4장, 순위 순 (club-page.md 8절).
import type { Metadata } from "next";
import { getLeagueClubData, listBig4Managers } from "@/lib/db/queries/clubs";
import { buildClubCards } from "@/lib/view-models/club";
import { ClubCardGrid } from "@/components/club/ClubCard";

export const metadata: Metadata = {
  title: "구단",
  description: "프리미어리그 빅4(아스널·첼시·리버풀·맨체스터 유나이티드) 구단별 스쿼드, 순위, 구단 지표.",
};

export default async function ClubsPage() {
  const [league, managers] = await Promise.all([getLeagueClubData(), listBig4Managers()]);
  const cards = buildClubCards(league, managers);
  return (
    <>
      <div>
        <h1 className="text-[32px] font-black">구단</h1>
        <p className="mt-1 text-[15px] text-ink-muted">프리미어리그 빅4부터 깊게 다룹니다. 다른 구단은 순서대로 넓힐 예정입니다.</p>
      </div>
      <ClubCardGrid clubs={cards} />
      <p className="m-0 text-[13px] text-ink-muted">
        순위는 FPL 경기 결과로 플레이어 렌즈가 계산했습니다(공식 순위와 다를 수 있음). 감독은 위키데이터 기준입니다. 다른 프리미어리그 구단은 아직 다루지 않습니다.
      </p>
    </>
  );
}
