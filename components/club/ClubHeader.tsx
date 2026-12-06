// 구단 머리말 + 섹션 바로가기 띠 (club-page.md 3-1절).
// 구단 한 줄 요약(해석 문장)은 넣지 않는다 (사용자 결정 Q4). 사실 숫자와 기준만.
import type { ReactNode } from "react";
import type { ClubPageView } from "@/lib/view-models/club";
import { ClubMark, ExternalLink, NoData } from "@/components/ui/primitives";
import { crestPath } from "@/lib/view-models/crests";
import { listTakenDownCrestShortNames } from "@/lib/db/queries/clubs";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-[13px] font-bold text-ink-muted">{label}</dt>
      <dd className="m-0 text-[15px]">{children}</dd>
    </>
  );
}

function SummaryNumber({
  label,
  value,
  title,
  small = false,
}: {
  label: string;
  value: string;
  title?: string;
  small?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5" title={title}>
      <dt className="text-[13px] font-bold text-ink-muted">{label}</dt>
      <dd
        className={`m-0 whitespace-nowrap font-num font-bold leading-tight ${small ? "text-[22px] sm:text-[24px]" : "text-[28px] sm:text-[32px]"}`}
      >
        {value}
      </dd>
    </div>
  );
}

export async function ClubHeader({ view }: { view: ClubPageView }) {
  const { info, summary } = view;
  const m = info.manager;
  const hasCrest =
    crestPath(view.shortName, await listTakenDownCrestShortNames()) !== null;
  return (
    <section
      aria-labelledby="club-title"
      id="club"
      className="card overflow-hidden !p-0"
    >
      <div
        aria-hidden="true"
        className="h-1.5 w-full"
        style={{ background: view.color }}
      />
      <div className="flex flex-col gap-6 p-[18px] sm:p-8 md:flex-row md:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <p className="m-0 flex items-center gap-2 text-[13px] text-ink-muted">
            {hasCrest ? null : (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 rounded-[3px] border border-white/25"
                style={{ background: view.color }}
              />
            )}
            <span className="font-num font-bold text-ink">
              {view.shortName}
            </span>
            <span>· {view.seasonLabel}</span>
          </p>
          <div className="flex items-center gap-3 sm:gap-4">
            {hasCrest ? (
              <>
                <span className="sm:hidden">
                  <ClubMark club={view} size={48} />
                </span>
                <span className="hidden sm:inline-flex">
                  <ClubMark club={view} size={64} />
                </span>
              </>
            ) : null}
            <div className="min-w-0">
              <h1
                id="club-title"
                className="text-[32px] font-bold leading-tight tracking-[-0.03em] sm:text-[44px]"
              >
                {view.nameKo}
              </h1>
              <p className="mt-1 text-[15px] text-ink-muted">{view.nameEn}</p>
            </div>
          </div>
          <dl className="m-0 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1.5">
            <Fact label="경기장">{info.stadium ?? <NoData />}</Fact>
            <Fact label="창단">{info.founded ?? <NoData />}</Fact>
            <Fact label="감독">
              {m ? (
                <>
                  {m.name}
                  {m.sinceText ? (
                    <span className="text-ink-muted"> ({m.sinceText})</span>
                  ) : null}
                  <span className="block text-[12px] text-ink-muted">
                    {m.basis === "official" && m.source ? (
                      <ExternalLink href={m.source.url}>
                        출처: {m.source.name}
                      </ExternalLink>
                    ) : (
                      <>
                        위키데이터 현재 감독
                        {m.checkedText ? ` · ${m.checkedText} 확인` : ""}
                        {m.source ? (
                          <>
                            {" · "}
                            <ExternalLink href={m.source.url}>
                              항목 보기
                            </ExternalLink>
                          </>
                        ) : null}
                      </>
                    )}
                  </span>
                </>
              ) : (
                <NoData />
              )}
            </Fact>
          </dl>
          {info.wikidataUrl ? (
            <p className="m-0 text-[12px] text-ink-muted">
              <ExternalLink href={info.wikidataUrl}>
                출처: 위키데이터
              </ExternalLink>{" "}
              (커뮤니티 편집 자료, 늦거나 틀릴 수 있음)
            </p>
          ) : null}
        </div>

        <div className="flex flex-col justify-center gap-3 border-t border-tile2 pt-5 md:w-[300px] md:shrink-0 md:border-l md:border-t-0 md:pl-8 md:pt-0 lg:w-[320px]">
          <h2 className="sr-only">시즌 요약</h2>
          <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4">
            <SummaryNumber
              label="순위"
              value={summary.rankText ?? "–"}
              title="FPL 경기 결과로 Touchline이 계산한 순위. 공식 순위표와 동점 처리 방식이 다를 수 있음"
            />
            <SummaryNumber label="승점" value={summary.pointsText} />
            <SummaryNumber label="전적" value={summary.recordText} small />
            <SummaryNumber label="득실차" value={summary.goalDiffText} />
          </dl>
          <p className="m-0 text-[12px] text-ink-muted">
            {summary.basisText}
            {summary.rankText
              ? " · 순위는 우리 계산 · 공식 순위와 다를 수 있음"
              : ""}
          </p>
        </div>
      </div>
    </section>
  );
}

export function ClubJumpNav({ squadCount }: { squadCount: number }) {
  const items = [
    { href: "#key-players", label: "주요 선수" },
    { href: "#season", label: "시즌 성적" },
    { href: "#squad", label: `선수단 ${squadCount}` },
    { href: "#club-metrics", label: "구단 지표" },
    { href: "#issues", label: "이슈" },
  ];
  return (
    <nav
      aria-label="구단 페이지 바로가기"
      className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0"
    >
      <ul className="m-0 flex w-max list-none gap-2 p-0 pr-2">
        {items.map((i) => (
          <li key={i.href}>
            <a
              href={i.href}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line bg-card px-4 text-[14px] font-bold text-ink no-underline hover:border-accent hover:text-accent"
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
