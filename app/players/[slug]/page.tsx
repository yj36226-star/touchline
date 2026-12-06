// 선수 상세 페이지 (CLAUDE.md 8장, 핵심 페이지).
// 데이터는 lib/db/queries(읽기 전용)와 lib/view-models 변환만 쓴다. 외부 API 를 직접 부르지 않는다.
// 분석은 lib/analysis 순수 함수에 선수 기록 + 리그 비교군(캐시에서 한 번 읽은 것)을 넣어 계산한다.
// 시드된 선수는 빌드 때 정적으로 만들고, 갱신은 cacheTag("players") 로 한다.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPlayerDetailRecord, listPlayerSlugs } from "@/lib/db/queries/players";
import { getLeagueData } from "@/lib/db/queries/analysis";
import { analyzeRecord } from "@/lib/view-models/build-analysis";
import { buildPlayerDetail } from "@/lib/view-models/build-player";
import { PlayerPhoto, ProfileInfo, SeasonPanel, ValuePanel } from "@/components/player/ProfileHeader";
import { PlayerSections } from "@/components/player/sections";
import { NextMatchCard } from "@/components/player/NextMatchCard";
import { FanTalk, FanTalkFallback } from "@/components/community/FanTalk";

export async function generateStaticParams() {
  const slugs = await listPlayerSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/players/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const rec = await getPlayerDetailRecord(slug);
  if (!rec) return { title: "선수를 찾을 수 없음" };
  const name = rec.player.nameKo ?? rec.player.nameEn;
  const club = rec.player.currentClub?.nameKo;
  return {
    title: `${name} 선수 분석`,
    description: `${name}${club ? ` (${club})` : ""}의 같은 포지션 백분위, 선수 평가, 추정가치(추정치), 커리어 흐름, 최근 5경기. 수치마다 출처와 근거를 함께 보여줍니다.`,
  };
}

async function PlayerDetail({ params }: { params: PageProps<"/players/[slug]">["params"] }) {
  const { slug } = await params;
  const [rec, league] = await Promise.all([getPlayerDetailRecord(slug), getLeagueData()]);
  if (!rec) notFound();
  const view = buildPlayerDetail(rec, analyzeRecord(rec, league));
  const compareHref = `/compare?a=${encodeURIComponent(slug)}`;

  return (
    <div className="board">
      {/* 첫 화면 (시안 B): 프로필 5칸 · 추정가치 4칸 · 시즌 기록 3칸 → 핵심 지표 4개 */}
      <section aria-label="선수 기본 정보" className="card col-span-12 flex gap-4 sm:gap-6 board:col-span-5">
        <PlayerPhoto profile={view.profile} />
        <ProfileInfo profile={view.profile} sample={view.sample} compareHref={compareHref} />
      </section>
      <div className="card col-span-12 md:col-span-6 board:col-span-4">
        <ValuePanel value={view.value} />
      </div>
      <div className="card col-span-12 md:col-span-6 board:col-span-3">
        <SeasonPanel stats={view.seasonStats} extraInsights={view.extraInsights} />
      </div>
      <PlayerSections
        view={view}
        compareHref={compareHref}
        sideTop={
          <Suspense fallback={null}>
            <NextMatchCard clubId={rec.player.currentClubId ?? null} />
          </Suspense>
        }
      />
      {view.dataAsOfText ? <p className="col-span-12 m-0 px-2 pt-1 text-[13px] text-ink-muted">{view.dataAsOfText}</p> : null}
      {/* Phase 9: 분석 영역 아래, 줄로 나눈 팬 토론 칸 (회원 글은 분석이 아님) */}
      <Suspense fallback={<FanTalkFallback />}>
        <FanTalk playerId={rec.player.id} playerName={rec.player.nameKo ?? rec.player.nameEn} />
      </Suspense>
    </div>
  );
}

function PlayerDetailSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <div className="card h-[320px] animate-pulse" />
      <p className="text-ink-muted">선수 정보를 불러오는 중…</p>
    </div>
  );
}

export default function PlayerPage(props: PageProps<"/players/[slug]">) {
  return (
    <Suspense fallback={<PlayerDetailSkeleton />}>
      <PlayerDetail params={props.params} />
    </Suspense>
  );
}
