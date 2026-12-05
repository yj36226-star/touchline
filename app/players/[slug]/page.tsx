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
import { PlayerPhoto, ProfileInfo, ValuePanel } from "@/components/player/ProfileHeader";
import { PlayerSections } from "@/components/player/sections";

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
    title: `${name} 스카우팅 리포트`,
    description: `${name}${club ? ` (${club})` : ""}의 같은 포지션 백분위, 스카우팅 리포트, 추정가치(추정치), 커리어 타임라인, 최근 5경기. 수치마다 출처와 근거를 함께 보여줍니다.`,
  };
}

async function PlayerDetail({ params }: { params: PageProps<"/players/[slug]">["params"] }) {
  const { slug } = await params;
  const [rec, league] = await Promise.all([getPlayerDetailRecord(slug), getLeagueData()]);
  if (!rec) notFound();
  const view = buildPlayerDetail(rec, analyzeRecord(rec, league));
  const compareHref = `/compare?a=${encodeURIComponent(slug)}`;

  return (
    <>
      <section aria-label="선수 프로필" className="card flex flex-wrap items-stretch gap-6 sm:gap-8 sm:p-8">
        <PlayerPhoto profile={view.profile} />
        <ProfileInfo profile={view.profile} />
        <ValuePanel value={view.value} compareHref={compareHref} />
      </section>
      <PlayerSections view={view} compareHref={compareHref} />
      {view.dataAsOfText ? <p className="m-0 px-1 text-[12px] text-ink-muted">{view.dataAsOfText}</p> : null}
    </>
  );
}

function PlayerDetailSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="card h-[320px] animate-pulse bg-[#EEF0EA]" />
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
