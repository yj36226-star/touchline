// 홈 무대(히어로) — 2026-12-07 사용자 승인 시안 docs/design/variants/broadcast/index.html.
// 왼쪽: 제호(h1 "Touchline")·약속 한 줄·검색·바로 가기. 오른쪽: "이번 주 주목할 선수" 1위 사진과 최근 5경기 증가폭.
// 증가폭 숫자는 분석 모듈이 비교한 (최근 5경기 − 시즌) / 시즌 그대로이고, 선정 기준은 아래 "이번 주 주목할 선수" 카드에 적혀 있다.
import Image from "next/image";
import Link from "next/link";
import { PlayerSearchForm } from "@/components/layout/PlayerSearchForm";
import { listPlayerAnalysisRows } from "@/lib/db/queries/analysis";
import { pickFeatured, type FormRowView, type PlayerAnalysisRow } from "@/lib/view-models/rankings";

const DOORS = [
  { href: "/players", n: "1", label: "선수 한 명 깊게 보기" },
  { href: "/compare", n: "2", label: "두 선수 비교하기" },
  { href: "/predictions", n: "3", label: "이번 주 경기 승부예측" },
];

type Top = PlayerAnalysisRow & { form: FormRowView };

function StageView({ top }: { top: Top | null }) {
  const pair = top?.form.pair ?? null;
  const pct = pair && pair.season > 0 ? Math.round(((pair.recent - pair.season) / pair.season) * 100) : null;
  const name = top ? (top.player.nameKo ?? top.player.nameEn) : null;
  return (
    <section aria-labelledby="home-title" className="stage col-span-12 min-h-[320px]">
      <span className="stage-tag">프리미어리그 선수 분석</span>
      <h1
        id="home-title"
        className="font-display m-0 mt-2.5 mb-3 w-fit text-[clamp(52px,8vw,112px)] leading-[0.9] tracking-[0.03em] uppercase"
      >
        Touchline
      </h1>
      <p className="m-0 mb-5 max-w-[30ch] text-[clamp(18px,2.1vw,24px)] leading-relaxed">
        프리미어리그 선수를 <b className="text-coral-ink">숫자와 근거</b>로 읽는 곳. 추정치는 추정치라고 밝힙니다.
      </p>
      <div className="max-w-[560px]">
        <PlayerSearchForm variant="hero" />
      </div>
      <ul aria-label="바로 가기" className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0">
        {DOORS.map((d) => (
          <li key={d.href}>
            <Link
              href={d.href}
              className="inline-flex min-h-11 items-center gap-1.5 bg-card px-4 text-[15px] font-bold text-ink no-underline hover:bg-tile2"
            >
              <b className="font-num text-accent">{d.n}</b>
              {d.label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-4 text-[13px] text-ink-muted">FPL 공개 데이터 기준 · 배팅 광고 없음 · 실시간 중계 없음, 경기 후 분석</p>
      {top && name ? (
        <>
          {top.player.photoUrl ? (
            <Image
              src={top.player.photoUrl}
              alt=""
              width={500}
              height={650}
              unoptimized
              className="stage-photo"
            />
          ) : null}
          {pct !== null && pair ? (
            <Link
              href={`/players/${top.player.slug}`}
              className="absolute right-[34%] bottom-6 z-[3] hidden flex-col items-end text-ink no-underline min-[900px]:flex"
              aria-label={`이번 주 주목 1위 ${name}: 최근 5경기 ${pair.label} 시즌 평균보다 ${pct}% 높음`}
            >
              <span className="font-display text-[clamp(44px,6vw,92px)] leading-none">+{pct}%</span>
              <span className="mt-1 bg-bg px-2 py-0.5 text-[13px] font-bold">
                {name} · 이번 주 주목 1위 →
              </span>
            </Link>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export function HomeStageFallback() {
  return <StageView top={null} />;
}

export async function HomeStage() {
  const rows = await listPlayerAnalysisRows();
  const top = pickFeatured(rows, 1)[0] ?? null;
  return <StageView top={top} />;
}
