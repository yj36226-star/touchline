// 포지션 맞춤 레이더: 선수(채움) vs 비교군 평균(점선). 값은 0~100 백분위.
// 스크린리더용으로 같은 값을 표(sr-only)로도 제공한다.
import type { RadarAxisView } from "@/lib/view-models/player";

const CX = 120;
const CY = 120;
const R = 90;

export function radarPoint(i: number, n: number, value: number): [number, number] {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const r = (Math.max(0, Math.min(100, value)) / 100) * R;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

const pts = (axes: RadarAxisView[], pick: (a: RadarAxisView) => number) =>
  axes.map((a, i) => radarPoint(i, axes.length, pick(a)).map((v) => v.toFixed(1)).join(",")).join(" ");

export function RadarChart({
  axes,
  playerLabel,
  cohortLabel,
  title,
}: {
  axes: RadarAxisView[];
  playerLabel: string;
  cohortLabel: string;
  title: string;
}) {
  if (axes.length < 3) return null;
  const n = axes.length;
  const summary = axes.map((a) => `${a.label} ${Math.round(a.player)}`).join(", ");
  return (
    <figure className="m-0 flex flex-1 basis-[280px] flex-col gap-2">
      <svg viewBox="-50 -10 340 260" className="h-auto w-full max-w-[380px]" role="img" aria-label={`${title}: ${playerLabel} 백분위 — ${summary}. 비교: ${cohortLabel}`}>
        <g fill="none" stroke="#E2E5DE" aria-hidden="true">
          {[100, 66, 33].map((lv) => (
            <polygon key={lv} points={pts(axes, () => lv)} />
          ))}
          {axes.map((a, i) => {
            const [x, y] = radarPoint(i, n, 100);
            return <line key={a.key} x1={CX} y1={CY} x2={x} y2={y} />;
          })}
        </g>
        <polygon points={pts(axes, (a) => a.cohort)} fill="none" stroke="#C2410C" strokeWidth="2" strokeDasharray="5 4" />
        <polygon points={pts(axes, (a) => a.player)} fill="#1D4ED8" fillOpacity="0.18" stroke="#1D4ED8" strokeWidth="2.5" />
        <g fontSize="12" fontWeight="700" fill="#2A3444" aria-hidden="true">
          {axes.map((a, i) => {
            const [x, y] = radarPoint(i, n, 118);
            const anchor = Math.abs(x - CX) < 4 ? "middle" : x > CX ? "start" : "end";
            return (
              <text key={a.key} x={x} y={y + 4} textAnchor={anchor}>
                {a.label}
              </text>
            );
          })}
        </g>
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">지표</th>
            <th scope="col">{playerLabel} 백분위</th>
            <th scope="col">{cohortLabel}</th>
          </tr>
        </thead>
        <tbody>
          {axes.map((a) => (
            <tr key={a.key}>
              <th scope="row">{a.label}</th>
              <td>{Math.round(a.player)}</td>
              <td>{Math.round(a.cohort)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
