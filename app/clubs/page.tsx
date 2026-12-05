// 구단 목록 (/clubs): 빅6 구단 카드 6장, 순위 순 (club-page.md 8절).
import type { Metadata } from "next";
import { getLeagueClubData, listBig6Managers } from "@/lib/db/queries/clubs";
import { buildClubCards } from "@/lib/view-models/club";
import { ClubCardGrid } from "@/components/club/ClubCard";

export const metadata: Metadata = {
  title: "구단",
  description: "프리미어리그 빅6(아스널·첼시·리버풀·맨체스터 시티·맨체스터 유나이티드·토트넘 홋스퍼) 구단별 선수단, 순위, 구단 지표.",
};

export default async function ClubsPage() {
  const [league, managers] = await Promise.all([getLeagueClubData(), listBig6Managers()]);
  const cards = buildClubCards(league, managers);
  return (
    <>
      <div className="card">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">구단</h1>
        <p className="mt-1 text-[15px] text-ink-muted">프리미어리그 빅6부터 깊게 다룹니다. 다른 구단은 순서대로 넓힐 예정입니다.</p>
      </div>
      <ClubCardGrid clubs={cards} />
      <p className="m-0 px-2 pt-1 text-[13px] text-ink-muted">
        순위는 FPL 경기 결과로 Touchline이 계산했습니다(공식 순위와 다를 수 있음). 감독은 위키데이터 기준입니다. 다른 프리미어리그 구단은 아직 다루지 않습니다.
      </p>
    </>
  );
}
