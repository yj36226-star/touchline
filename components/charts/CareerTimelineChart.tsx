// 커리어 타임라인 차트: 추정가치 선(있을 때) + 사건 마커(번호).
// SVG 직접 그리기 (CLAUDE.md 5장). 차트 아래 사건 목록(<ol>)이 같은 번호로 텍스트 대안이 된다.
// 추정가치 선이 없으면(분석 연결 전) 마커만 있는 낮은 띠로 그린다.
import type { CareerEventView, ValuePointView } from "@/lib/view-models/player";

const W = 820;
const PAD_L = 40;
const PAD_R = 24;
const MARKER_R = 10;

export interface TimelineGeometry {
  minYear: number;
  maxYear: number;
  x: (year: number) => number;
}

export function timelineGeometry(events: CareerEventView[], line: ValuePointView[] | null, untilYear: number | null = null): TimelineGeometry {
  const years = [...events.map((e) => e.year), ...(line ?? []).map((p) => p.year), ...(untilYear !== null ? [untilYear] : [])];
  const minYear = Math.floor(Math.min(...years));
  // 마지막 시점이 있는 해의 다음 해 초까지 (예: 2026.9 → 2027)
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

/** 가까운 마커가 겹치지 않게 층을 나눈다 (같은 층에서 지름보다 가까우면 위로) */
export function stackLevels(xs: number[], minGap = MARKER_R * 2 + 2): number[] {
  const lastXAtLevel: number[] = [];
  return xs.map((x) => {
    let level = 0;
    while (lastXAtLevel[level] !== undefined && x - lastXAtLevel[level] < minGap) level += 1;
    lastXAtLevel[level] = x;
    return level;
  });
}

export function CareerTimelineChart({
  events,
  valueLine,
  untilYear = null,
  label,
}: {
  events: CareerEventView[];
  valueLine: ValuePointView[] | null;
  untilYear?: number | null;
  label: string;
}) {
  if (events.length === 0 && (!valueLine || valueLine.length === 0)) return null;
  const hasLine = !!valueLine && valueLine.length > 1;
  const g = timelineGeometry(events, valueLine, untilYear);

  const xs = events.map((e) => g.x(e.year));
  const levels = stackLevels(xs);
  const maxLevel = Math.max(0, ...levels);

  // 높이: 선이 있으면 220, 없으면 마커 층 수만큼만
  const TOP = 22;
  const BASE = hasLine ? 190 : 34 + maxLevel * 24;
  const H = BASE + 30;

  const maxV = hasLine ? Math.max(...valueLine!.map((p) => p.valueEok)) : 0;
  const yOf = (v: number) => BASE - (maxV > 0 ? (v / maxV) * (BASE - TOP) : 0);
  const pts = hasLine ? [...valueLine!].sort((a, b) => a.year - b.year) : [];
  const interp = (year: number): number => {
    if (!hasLine) return BASE - 18;
    if (year <= pts[0].year) return yOf(pts[0].valueEok);
    for (let i = 1; i < pts.length; i++) {
      if (year <= pts[i].year) {
        const t = (year - pts[i - 1].year) / (pts[i].year - pts[i - 1].year);
        return yOf(pts[i - 1].valueEok + t * (pts[i].valueEok - pts[i - 1].valueEok));
      }
    }
    return yOf(pts[pts.length - 1].valueEok);
  };

  const markers = events.map((e, i) => ({ n: i + 1, cx: xs[i], cy: interp(e.year) - levels[i] * 24, kind: e.kind }));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      <g stroke="var(--color-line)" strokeWidth="1">
        <line x1={PAD_L} y1={BASE} x2={W - PAD_R} y2={BASE} />
        {hasLine ? [0.5, 1].map((f) => <line key={f} x1={PAD_L} y1={BASE - f * (BASE - TOP)} x2={W - PAD_R} y2={BASE - f * (BASE - TOP)} />) : null}
      </g>
      {untilYear !== null ? (
        <g aria-hidden="true">
          <line x1={g.x(untilYear)} y1={BASE - 6} x2={g.x(untilYear)} y2={BASE + 6} stroke="var(--color-ink-muted)" strokeWidth="2" />
        </g>
      ) : null}
      <g fontSize="13" fill="var(--color-ink-muted)" fontFamily="var(--font-num)" aria-hidden="true">
        {yearTicks(g.minYear, g.maxYear).map((y) => (
          <text key={y} x={g.x(y)} y={BASE + 22} textAnchor="middle">
            {y}
          </text>
        ))}
        {hasLine
          ? [0, 0.5, 1].map((f) => (
              <text key={f} x={0} y={BASE - f * (BASE - TOP) + 4}>
                {Math.round(maxV * f).toLocaleString("ko-KR")}
              </text>
            ))
          : null}
      </g>
      {hasLine ? (
        <polyline points={pts.map((p) => `${g.x(p.year)},${yOf(p.valueEok)}`).join(" ")} fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinejoin="round" />
      ) : null}
      <g aria-hidden="true">
        {markers.map((m) => (
          <g key={m.n}>
            <circle cx={m.cx} cy={m.cy} r={MARKER_R} fill={m.kind === "loan" ? "var(--color-card)" : "#FB923C"} stroke="#FB923C" strokeWidth="2" />
            <text x={m.cx} y={m.cy + 4} textAnchor="middle" fontSize="12" fontWeight="700" fontFamily="var(--font-num)" fill={m.kind === "loan" ? "#FB923C" : "var(--color-bg)"}>
              {m.n}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
