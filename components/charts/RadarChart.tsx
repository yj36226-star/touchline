// 포지션 맞춤 레이더: 선수(채움) vs 비교군 평균(점선). 값은 0~100 백분위.
// 값이 없는 축(비교 불가)은 점을 중심(0)에 두고, 표에는 "비교 불가"로 적는다.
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

const pts = (axes: RadarAxisView[], pick: (a: RadarAxisView) => number | null) =>
  axes.map((a, i) => radarPoint(i, axes.length, pick(a) ?? 0).map((v) => v.toFixed(1)).join(",")).join(" ");

const pctText = (p: number | null) => (p === null ? "비교 불가" : `${Math.round(p)}`);

export function RadarChart({
  axes,
  playerLabel,
  cohortLabel,
  title,
  ariaLabel,
}: {
  axes: RadarAxisView[];
  playerLabel: string;
  cohortLabel: string;
  title: string;
  ariaLabel?: string;
}) {
  if (axes.length < 3) return null;
  const n = axes.length;
  const summary = axes.map((a) => `${a.label} ${pctText(a.player)}`).join(", ");
  const hasCohort = axes.some((a) => a.cohort !== null);
  return (
    <figure className="m-0 flex flex-col gap-2">
      <svg viewBox="-85 -10 410 260" className="mx-auto h-auto w-full max-w-[440px]" role="img" aria-label={ariaLabel ?? `${title}: ${playerLabel} 백분위 — ${summary}. 비교: ${cohortLabel}`}>
        <g fill="none" stroke="var(--color-line)" aria-hidden="true">
          {[100, 66, 33].map((lv) => (
            <polygon key={lv} points={pts(axes, () => lv)} />
          ))}
          {axes.map((a, i) => {
            const [x, y] = radarPoint(i, n, 100);
            return <line key={a.key} x1={CX} y1={CY} x2={x} y2={y} />;
          })}
        </g>
        {hasCohort ? <polygon points={pts(axes, (a) => a.cohort)} fill="none" stroke="var(--color-ink-muted)" strokeWidth="2" strokeDasharray="5 4" /> : null}
        <polygon points={pts(axes, (a) => a.player)} fill="var(--color-accent)" fillOpacity="0.22" stroke="var(--color-accent)" strokeWidth="3" />
        <g fontSize="13" fontWeight="700" fill="var(--color-ink)" aria-hidden="true">
          {axes.map((a, i) => {
            const [x, y] = radarPoint(i, n, 118);
            const anchor = Math.abs(x - CX) < 4 ? "middle" : x > CX ? "start" : "end";
            return (
              <text key={a.key} x={x} y={y + 4} textAnchor={anchor}>
                {a.label}
                {a.player !== null ? (
                  <tspan fill="var(--color-accent)" fontFamily="var(--font-num)">
                    {" "}
                    {Math.round(a.player)}
                  </tspan>
                ) : null}
              </text>
            );
          })}
        </g>
      </svg>
      {/* 표는 width:1px 이 먹지 않아 sr-only 를 감싸는 div 에 준다 (모바일 가로 넘침 방지) */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">지표</th>
              <th scope="col">{playerLabel} 백분위 (90분당 값)</th>
              <th scope="col">{cohortLabel} 백분위 (90분당 값)</th>
            </tr>
          </thead>
          <tbody>
            {axes.map((a) => (
              <tr key={a.key}>
                <th scope="row">{a.label}</th>
                <td>
                  {pctText(a.player)}
                  {a.playerDisplay ? ` (${a.playerDisplay})` : ""}
                </td>
                <td>
                  {pctText(a.cohort)}
                  {a.cohortDisplay ? ` (${a.cohortDisplay})` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
