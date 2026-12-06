// 구단 페이지 (/clubs/[slug]). 명세: docs/design/club-page.md.
// 데이터는 lib/db/queries(읽기 전용)와 lib/view-models 변환만 쓴다. 외부 API 를 직접 부르지 않는다.
// 빅6만 빌드 때 정적으로 만든다. 그 밖의 주소는 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getClubPageRecord } from "@/lib/db/queries/clubs";
import { BIG6_CLUBS, big6BySlug } from "@/lib/view-models/club-slugs";
import { buildClubPage } from "@/lib/view-models/club";
import { ClubHeader, ClubJumpNav } from "@/components/club/ClubHeader";
import {
  ClubBasis,
  ClubGlance,
  ClubIssuesSection,
  ClubMetricsSection,
  KeyPlayersSection,
  SeasonSection,
  SquadSection,
} from "@/components/club/ClubSections";

export function generateStaticParams() {
  return BIG6_CLUBS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/clubs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const rec = big6BySlug(slug) ? await getClubPageRecord(slug) : null;
  if (!rec) return { title: "구단을 찾을 수 없음" };
  return {
    title: `${rec.club.nameKo} 선수단·시즌 성적`,
    description: `${rec.club.nameKo}의 선수단 전원 출전 기록, 구단 내 주요 선수, 순위(자체 계산), 최근 경기, 구단 지표. 수치마다 출처와 기준을 함께 보여줍니다.`,
  };
}

async function ClubDetail({
  params,
}: {
  params: PageProps<"/clubs/[slug]">["params"];
}) {
  const { slug } = await params;
  const rec = big6BySlug(slug) ? await getClubPageRecord(slug) : null;
  if (!rec) notFound();
  const view = buildClubPage(rec);
  return (
    <>
      <ClubHeader view={view} />
      <ClubGlance view={view} />
      <ClubJumpNav squadCount={view.squad.total} />
      <KeyPlayersSection view={view} />
      <SeasonSection view={view} />
      <SquadSection view={view} />
      <ClubMetricsSection view={view} />
      <ClubIssuesSection view={view} />
      <ClubBasis view={view} />
    </>
  );
}

export default function ClubPage(props: PageProps<"/clubs/[slug]">) {
  return (
    <Suspense
      fallback={<p className="text-ink-muted">구단 정보를 불러오는 중…</p>}
    >
      <ClubDetail params={props.params} />
    </Suspense>
  );
}
