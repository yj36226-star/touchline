// 커리어 흐름: 소속 구단별 가로 막대 (시안 B 간트 차트).
// 줄마다 구단 이름(왼쪽) + 기간 막대(오른쪽). 완전 소속은 회색, 임대는 주황, 현재 소속은 파랑.
// 목록(<ol>)으로 그려 스크린리더가 줄마다 "구단 · 기간"을 읽는다 (막대 자체는 장식).
import type { CareerBarView } from "@/lib/view-models/player";

export function careerSpan(bars: CareerBarView[], untilYear: number | null): { min: number; max: number } {
  const starts = bars.map((b) => b.start);
  const ends = bars.map((b) => b.end ?? untilYear ?? b.start);
  const min = Math.floor(Math.min(...starts));
  const max = Math.max(min + 1, Math.ceil(Math.max(...ends, ...(untilYear !== null ? [untilYear] : [])) + 0.001));
  return { min, max };
}

function ticks(min: number, max: number): number[] {
  const span = max - min;
  // 눈금은 많아야 6개 (모바일 390px 에서 연도 글자가 겹치지 않게)
  const step = Math.max(1, Math.ceil(span / 5));
  const out: number[] = [];
  for (let y = min; y <= max; y += step) out.push(y);
  return out;
}

const KIND_LABEL = { permanent: "소속", loan: "임대" } as const;

export function CareerBarsChart({ bars, untilYear }: { bars: CareerBarView[]; untilYear: number | null }) {
  if (bars.length === 0) return null;
  const { min, max } = careerSpan(bars, untilYear);
  const pct = (y: number) => ((Math.min(Math.max(y, min), max) - min) / (max - min)) * 100;
  const ts = ticks(min, max);
  return (
    <div className="grid grid-cols-[minmax(96px,32%)_1fr] gap-x-3 sm:grid-cols-[132px_1fr]">
      <ol className="col-span-2 m-0 grid list-none grid-cols-subgrid p-0">
        {bars.map((b, i) => {
          const end = b.end ?? untilYear ?? b.start + 0.25;
          const left = pct(b.start);
          const width = Math.max(0.8, pct(end) - left);
          const current = b.end === null;
          const color = current ? "bg-accent" : b.kind === "loan" ? "bg-warn" : "bg-bar-muted";
          return (
            <li key={`${b.club}-${b.start}-${i}`} className="col-span-2 grid min-h-9 grid-cols-subgrid items-center">
              <span className="py-1 text-right text-[13px] leading-tight text-ink-muted">
                {b.club}
                {b.kind === "loan" ? " 임대" : ""}
                <span className="sr-only">
                  {" "}
                  · {KIND_LABEL[b.kind]} {b.periodText}
                </span>
              </span>
              <span aria-hidden="true" className="relative block h-6">
                {ts.map((t) => (
                  <span key={t} className="absolute top-[-6px] bottom-[-6px] w-px bg-line" style={{ left: `${pct(t)}%` }} />
                ))}
                <span title={`${b.club} · ${b.periodText}`} className={`absolute top-0 h-6 rounded-[3px] ${color}`} style={{ left: `${left}%`, width: `${width}%` }} />
              </span>
            </li>
          );
        })}
      </ol>
      <span aria-hidden="true" />
      <span aria-hidden="true" className="relative mt-1 block h-5 font-num text-[12px] text-ink-muted">
        {ts.map((t, i) => (
          <span
            key={t}
            className="absolute top-0"
            style={{ left: `${pct(t)}%`, transform: i === 0 ? "none" : i === ts.length - 1 && pct(t) > 96 ? "translateX(-100%)" : "translateX(-50%)" }}
          >
            {t}
          </span>
        ))}
      </span>
    </div>
  );
}
