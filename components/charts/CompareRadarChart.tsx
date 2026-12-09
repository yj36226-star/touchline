// 선수 비교용 겹친 방사형 그래프: 선수 A(파랑 채움·원 점) vs 선수 B(주황 점선·네모 점). 값은 같은 포지션 백분위 0~100.
// 색만으로 구분하지 않게 선 모양(실선/점선)과 점 모양(원/네모)을 다르게 한다.
// 값이 없는 축은 중심(0)에 두고 점을 찍지 않는다. 같은 값을 표(sr-only)로도 제공한다.
import type { CompareRadarAxis } from "@/lib/view-models/compare";
import { radarPoint } from "./RadarChart";

const CX = 120;
const CY = 120;

const pts = (axes: CompareRadarAxis[], pick: (a: CompareRadarAxis) => number | null) =>
  axes.map((a, i) => radarPoint(i, axes.length, pick(a) ?? 0).map((v) => v.toFixed(1)).join(",")).join(" ");

const pctText = (p: number | null) => (p === null ? "비교 불가" : `${Math.round(p)}`);

export const COMPARE_COLORS = { a: "var(--color-accent)", b: "#FB923C" } as const;

export function CompareRadarChart({
  axes,
  aLabel,
  bLabel,
  ariaLabel,
}: {
  axes: CompareRadarAxis[];
  aLabel: string;
  bLabel: string;
  ariaLabel: string;
}) {
  if (axes.length < 3) return null;
  const n = axes.length;
  return (
    <figure className="m-0 flex w-full flex-col items-center gap-2">
      <svg viewBox="-50 -10 340 260" className="h-auto w-full max-w-[420px]" role="img" aria-label={ariaLabel}>
        <g fill="none" stroke="var(--color-line)" aria-hidden="true">
          {[100, 66, 33].map((lv) => (
            <polygon key={lv} points={pts(axes, () => lv)} />
          ))}
          {axes.map((a, i) => {
            const [x, y] = radarPoint(i, n, 100);
            return <line key={a.key} x1={CX} y1={CY} x2={x} y2={y} />;
          })}
        </g>
        <polygon points={pts(axes, (a) => a.a)} fill={COMPARE_COLORS.a} fillOpacity="0.16" stroke={COMPARE_COLORS.a} strokeWidth="2.5" />
        <polygon points={pts(axes, (a) => a.b)} fill={COMPARE_COLORS.b} fillOpacity="0.08" stroke={COMPARE_COLORS.b} strokeWidth="2.5" strokeDasharray="6 4" />
        <g aria-hidden="true">
          {axes.map((a, i) => {
            if (a.a === null) return null;
            const [x, y] = radarPoint(i, n, a.a);
            return <circle key={`a-${a.key}`} cx={x} cy={y} r="3.5" fill={COMPARE_COLORS.a} />;
          })}
          {axes.map((a, i) => {
            if (a.b === null) return null;
            const [x, y] = radarPoint(i, n, a.b);
            return <rect key={`b-${a.key}`} x={x - 3.5} y={y - 3.5} width="7" height="7" fill={COMPARE_COLORS.b} />;
          })}
        </g>
        <g fontSize="12" fontWeight="700" fill="var(--color-ink)" aria-hidden="true">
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
      <div className="sr-only">
        <table>
          <caption>두 선수 같은 포지션 백분위 비교</caption>
          <thead>
            <tr>
              <th scope="col">지표</th>
              <th scope="col">{aLabel} 백분위 (90분당 값)</th>
              <th scope="col">{bLabel} 백분위 (90분당 값)</th>
            </tr>
          </thead>
          <tbody>
            {axes.map((a) => (
              <tr key={a.key}>
                <th scope="row">{a.label}</th>
                <td>
                  {pctText(a.a)} ({a.aDisplay})
                </td>
                <td>
                  {pctText(a.b)} ({a.bDisplay})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
