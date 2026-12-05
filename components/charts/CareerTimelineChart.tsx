// 커리어 타임라인 차트: 추정가치 선(있을 때) + 사건 마커(번호).
// SVG 직접 그리기 (CLAUDE.md 5장). 차트 아래 사건 목록(<ol>)이 같은 번호로 텍스트 대안이 된다.
import type { CareerEventView, ValuePointView } from "@/lib/view-models/player";

const W = 820;
const H = 220;
const PAD_L = 40;
const PAD_R = 20;
const TOP = 22;
const BASE = 190;

export interface TimelineGeometry {
  minYear: number;
  maxYear: number;
  x: (year: number) => number;
}

export function timelineGeometry(events: CareerEventView[], line: ValuePointView[] | null): TimelineGeometry {
  const years = [...events.map((e) => e.year), ...(line ?? []).map((p) => p.year)];
  const minYear = Math.floor(Math.min(...years));
  // 마지막 사건이 있는 해의 다음 해 초까지 (예: 2026.5 → 2027)
  const maxYear = Math.max(minYear + 1, Math.ceil(Math.max(...years) + 0.001));
  const x = (year: number) => PAD_L + ((year - minYear) / (maxYear - minYear)) * (W - PAD_L - PAD_R);
  return { minYear, maxYear, x };
}

function yearTicks(minYear: number, maxYear: number): number[] {
  const span = maxYear - minYear;
  const step = span > 12 ? 2 : 1;
  const ticks: number[] = [];
  for (let y = minYear; y <= maxYear; y += step) ticks.push(y);
  return ticks;
}

export function CareerTimelineChart({
  events,
  valueLine,
  label,
}: {
  events: CareerEventView[];
  valueLine: ValuePointView[] | null;
  label: string;
}) {
  if (events.length === 0 && (!valueLine || valueLine.length === 0)) return null;
  const g = timelineGeometry(events, valueLine);
  const maxV = valueLine && valueLine.length > 0 ? Math.max(...valueLine.map((p) => p.valueM)) : 0;
  const yOf = (v: number) => BASE - (maxV > 0 ? (v / maxV) * (BASE - TOP) : 0);
  const interp = (year: number): number => {
    if (!valueLine || valueLine.length === 0) return BASE - 30;
    const pts = [...valueLine].sort((a, b) => a.year - b.year);
    if (year <= pts[0].year) return yOf(pts[0].valueM);
    for (let i = 1; i < pts.length; i++) {
      if (year <= pts[i].year) {
        const t = (year - pts[i - 1].year) / (pts[i].year - pts[i - 1].year);
        return yOf(pts[i - 1].valueM + t * (pts[i].valueM - pts[i - 1].valueM));
      }
    }
    return yOf(pts[pts.length - 1].valueM);
  };

  // 같은 해에 사건이 몰리면 겹치지 않게 위로 쌓는다.
  const stacked = new Map<number, number>();
  const markers = events.map((e, i) => {
    const cx = g.x(e.year);
    const bucket = Math.round(cx / 18);
    const level = stacked.get(bucket) ?? 0;
    stacked.set(bucket, level + 1);
    return { n: i + 1, cx, cy: interp(e.year) - level * 22, kind: e.kind };
  });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      <g stroke="#ECEEE8" strokeWidth="1">
        <line x1={PAD_L} y1={BASE} x2={W - PAD_R} y2={BASE} />
        {maxV > 0 ? [0.33, 0.66, 1].map((f) => <line key={f} x1={PAD_L} y1={BASE - f * (BASE - TOP)} x2={W - PAD_R} y2={BASE - f * (BASE - TOP)} />) : null}
      </g>
      <g fontSize="11" fill="#4A5565" fontFamily="var(--font-num)" aria-hidden="true">
        {yearTicks(g.minYear, g.maxYear).map((y) => (
          <text key={y} x={g.x(y)} y={212} textAnchor="middle">
            {y}
          </text>
        ))}
        {maxV > 0
          ? [0, 0.5, 1].map((f) => (
              <text key={f} x={0} y={BASE - f * (BASE - TOP) + 4}>
                {Math.round(maxV * f)}
              </text>
            ))
          : null}
      </g>
      {valueLine && valueLine.length > 1 ? (
        <polyline
          points={[...valueLine]
            .sort((a, b) => a.year - b.year)
            .map((p) => `${g.x(p.year)},${yOf(p.valueM)}`)
            .join(" ")}
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : null}
      <g aria-hidden="true">
        {markers.map((m) => (
          <g key={m.n}>
            <circle cx={m.cx} cy={m.cy} r="9" fill={m.kind === "loan" ? "#FFFFFF" : "#C2410C"} stroke="#C2410C" strokeWidth="2" />
            <text
              x={m.cx}
              y={m.cy + 4}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fontFamily="var(--font-num)"
              fill={m.kind === "loan" ? "#C2410C" : "#FFFFFF"}
            >
              {m.n}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
