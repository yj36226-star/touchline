// 이슈 아카이브: 구단·리그 공식 발표와 확인된 사실만, 원문 출처 링크 포함 (CLAUDE.md 2장).
import type { Metadata } from "next";
import Link from "next/link";
import { listAllIssues } from "@/lib/db/queries/players";
import { formatDate } from "@/lib/view-models/format";
import { IssueItem } from "@/components/player/sections";
import { NoData, SectionCard } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "이슈 아카이브" };

export default async function IssuesPage() {
  const issues = await listAllIssues();
  return (
    <>
      <div>
        <h1 className="text-[32px] font-black">이슈 아카이브</h1>
        <p className="mt-1 text-[15px] text-ink-muted">루머는 다루지 않습니다. 공식 발표와 확인된 사실만 요약하고 원문 링크를 붙입니다.</p>
      </div>
      <SectionCard title="전체 이슈" aside={`${issues.length}건`}>
        {issues.length === 0 ? (
          <p className="m-0 text-[15px]">
            <NoData>등록된 이슈 없음</NoData>
          </p>
        ) : (
          <div>
            {issues.map((i) => (
              <IssueItem
                key={`${i.player.slug}-${i.date.toISOString()}-${i.title}`}
                issue={{
                  dateText: formatDate(i.date),
                  title: i.title,
                  summary: i.summary,
                  status: i.status,
                  statusLabel: i.status === "ongoing" ? "진행 중" : "종결",
                  outcome: i.outcome,
                  source: { url: i.sourceUrl, name: i.sourceName },
                }}
                playerLink={
                  <Link href={`/players/${i.player.slug}`} className="text-[14px] font-bold text-accent hover:underline">
                    {i.player.nameKo ?? i.player.nameEn}
                  </Link>
                }
              />
            ))}
          </div>
        )}
      </SectionCard>
    </>
  );
}
