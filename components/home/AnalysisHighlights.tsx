// 홈 "이번 주 주목할 선수"와 "출전시간과 표본 기준" 타일 (시안 B 홈).
// 주목할 선수는 시드 선수 전원의 분석 요약(캐시)에서 고른다. 선정 기준을 화면에 적는다.
// 막대 값은 분석 모듈이 비교한 최근 5경기·시즌 90분당 값 그대로다.
import Image from "next/image";
import Link from "next/link";
import { listPlayerAnalysisRows } from "@/lib/db/queries/analysis";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { minMinutesForPool } from "@/lib/analysis/config";
import {
  FEATURED_CRITERIA,
  pickFeatured,
  type PlayerAnalysisRow,
} from "@/lib/view-models/rankings";
import {
  POSITION_LABEL,
  formatDecimal,
  formatInt,
} from "@/lib/view-models/format";
import { NoData, SampleBadge, SectionCard } from "@/components/ui/primitives";

function Thumb({ row }: { row: PlayerAnalysisRow }) {
  const p = row.player;
  if (p.photoUrl) {
    return (
      <Image
        src={p.photoUrl}
        alt=""
        width={64}
        height={80}
        unoptimized
        className="h-20 w-16 shrink-0 rounded-md bg-tile2 object-cover object-[50%_15%]"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-20 w-16 shrink-0 items-center justify-center rounded-md bg-tile2 font-num text-[18px] font-bold text-avatar-ink"
    >
      {p.initials}
    </span>
  );
}

export async function FeaturedPlayers() {
  const rows = await listPlayerAnalysisRows();
  const featured = pickFeatured(rows, 4);
  return (
    <div className="flex flex-col">
      {featured.length === 0 ? (
        <p className="m-0">
          <NoData className="font-bold">
            최근 5경기 기록이 시즌 평균보다 뚜렷이 좋아진 선수가 없습니다.
          </NoData>
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {featured.map((r) => {
            const pair = r.form.pair;
            const max = pair ? Math.max(pair.recent, pair.season, 0.01) : 1;
            const name = r.player.nameKo ?? r.player.nameEn;
            return (
              <li
                key={r.player.slug}
                className="grid grid-cols-[64px_1fr] items-center gap-x-4 gap-y-2 py-3 shadow-[inset_0_1px_0_var(--color-line)] first:pt-0 first:shadow-none sm:grid-cols-[64px_1fr_168px]"
              >
                <Thumb row={r} />
                <div className="min-w-0">
                  <h3 className="m-0 text-[17px] font-bold">
                    <Link
                      href={`/players/${r.player.slug}`}
                      className="inline-flex min-h-11 items-center text-ink no-underline hover:text-accent"
                    >
                      {name}
                    </Link>
                  </h3>
                  <p className="m-0 text-[13px] text-ink-muted">
                    {[
                      r.player.club?.nameKo,
                      r.player.positionLabel,
                      pair?.label,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="m-0 mt-1 text-[14px] leading-snug">
                    <b className="mr-1.5 text-accent">터치라인 추천 이유</b>
                    {r.form.insight.text}
                    {pair && pair.season > 0 ? (
                      <span className="ml-1.5 font-num font-bold text-up">
                        (+
                        {Math.round(
                          ((pair.recent - pair.season) / pair.season) * 100,
                        )}
                        %)
                      </span>
                    ) : null}
                  </p>
                </div>
                {pair ? (
                  <div
                    className="col-span-2 grid gap-1 text-[12px] sm:col-span-1"
                    role="img"
                    aria-label={`${pair.label} 90분당: 최근 5경기 ${formatDecimal(pair.recent, 2)}, 시즌 ${formatDecimal(pair.season, 2)}`}
                  >
                    <div className="grid grid-cols-[1fr_44px] items-center gap-2">
                      <b
                        className="block h-2.5 rounded-[1px] bg-accent"
                        style={{
                          width: `${Math.max(2, (pair.recent / max) * 100)}%`,
                        }}
                      />
                      <span className="text-right font-num text-[13px] font-semibold">
                        {formatDecimal(pair.recent, 2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-[1fr_44px] items-center gap-2">
                      <b
                        className="block h-2.5 rounded-[1px] bg-bar-muted"
                        style={{
                          width: `${Math.max(2, (pair.season / max) * 100)}%`,
                        }}
                      />
                      <span className="text-right font-num text-[13px] font-semibold">
                        {formatDecimal(pair.season, 2)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <p className="m-0 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block h-1 w-3.5 bg-accent" />
          최근 5경기
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i
            aria-hidden="true"
            className="inline-block h-1 w-3.5 bg-bar-muted"
          />
          시즌 평균
        </span>
      </p>
      <p className="m-0 mt-1 text-[13px] text-ink-muted">
        선정 기준: {FEATURED_CRITERIA}
      </p>
    </div>
  );
}

/** 출전시간 막대 + 표본 기준선. 주목할 선수 1위의 구단(없으면 첫 선수 구단) 선수들을 출전시간 순으로 */
export async function SampleMinutes({
  className = "",
}: {
  className?: string;
}) {
  const [rows, league] = await Promise.all([
    listPlayerAnalysisRows(),
    getLeagueClubData(),
  ]);
  // 주목할 선수 1위와 같은 구단·같은 포지션 (없으면 첫 선수 기준)
  const pivot =
    pickFeatured(rows, 1)[0] ?? rows.find((r) => r.player.club) ?? null;
  const clubName = pivot?.player.club?.nameKo ?? null;
  const position = pivot?.position ?? null;
  const squad = rows
    .filter(
      (r) =>
        r.player.club?.nameKo === clubName &&
        r.position === position &&
        r.minutes !== null &&
        r.minutes > 0,
    )
    .sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0))
    .slice(0, 12);
  const threshold = minMinutesForPool(league.gameweeksPlayed);
  const max = Math.max(threshold, ...squad.map((r) => r.minutes ?? 0)) * 1.04;
  const pct = (m: number) => `${(m / max) * 100}%`;
  return (
    <SectionCard
      id="sample"
      title={
        clubName && position
          ? `${clubName} ${POSITION_LABEL[position]} 출전시간`
          : "선수 출전시간"
      }
      className={className}
      aside={
        <>
          주황 선 = 표본 기준 {formatInt(threshold)}분. 그보다 적으면 수치를
          조심해서 읽으세요
        </>
      }
    >
      {squad.length === 0 ? (
        <p className="m-0">
          <NoData className="font-bold">출전 기록 정보 없음</NoData>
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {squad.map((r) => {
            const m = r.minutes ?? 0;
            const name = r.player.nameKo ?? r.player.nameEn;
            return (
              <li
                key={r.player.slug}
                className="grid min-h-10 grid-cols-[1fr_72px_88px] items-center gap-x-4 sm:grid-cols-[180px_1fr_80px_96px]"
              >
                <Link
                  href={`/players/${r.player.slug}`}
                  className="inline-flex min-h-11 items-center truncate font-medium text-ink no-underline hover:text-accent"
                >
                  {name}
                </Link>
                <span
                  aria-hidden="true"
                  className="relative col-span-3 row-start-2 mb-2 block h-3.5 bg-tile2 sm:col-span-1 sm:row-start-auto sm:mb-0"
                >
                  <span
                    className={`absolute inset-y-0 left-0 ${r.lowSample ? "bg-bar-muted" : "bg-accent"}`}
                    style={{ width: pct(m) }}
                  />
                  <i
                    className="absolute -top-2 -bottom-2 w-0.5 bg-warn"
                    style={{ left: pct(threshold) }}
                  />
                </span>
                <span className="text-right font-num font-semibold">
                  {formatInt(m)}분
                </span>
                <span>{r.lowSample ? <SampleBadge /> : null}</span>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
