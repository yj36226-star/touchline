// 운영자 "데이터 갱신" 칸: 출처별 마지막 호출·실패 기록 + API-Football 하루 예산 7일.
// 대시보드(/admin)와 데이터 갱신 탭(/admin/data)이 같이 쓴다.
import type { getAdminDashboard } from "@/lib/community/dashboard";
import { formatShortDateTime } from "@/components/community/format";
import { SOURCE_LABELS } from "@/components/admin/labels";

type Dashboard = Extract<
  Awaited<ReturnType<typeof getAdminDashboard>>,
  { ok: true }
>["data"];

export function DataPanels({
  d,
}: {
  d: Pick<Dashboard, "dataUpdates" | "apiBudget">;
}) {
  const maxDay = Math.max(
    d.apiBudget.limit,
    ...d.apiBudget.days.map((x) => x.count),
  );
  const todayKey = d.apiBudget.days[d.apiBudget.days.length - 1]?.day;
  return (
    <>
      <section
        className="card col-span-12 board:col-span-8"
        id="data"
        aria-labelledby="ad-d"
      >
        <h2 id="ad-d" className="m-0 mb-3 text-[16px] font-bold">
          데이터 갱신 상태{" "}
          <span className="text-[13px] font-normal text-ink-muted">
            한국 시간 · 출처별 마지막 호출(캐시 제외)
          </span>
        </h2>
        {d.dataUpdates.length ? (
          <div className="overflow-x-auto">
            <table className="cm-table min-w-[560px]">
              <thead>
                <tr>
                  <th scope="col">출처</th>
                  <th scope="col">마지막 호출</th>
                  <th scope="col">결과</th>
                  <th scope="col" className="r">
                    24시간 실패
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.dataUpdates.map((s) => (
                  <tr key={s.source}>
                    <td>
                      <b>{SOURCE_LABELS[s.source]?.name ?? s.source}</b>
                      <br />
                      <small className="text-ink-muted">
                        {SOURCE_LABELS[s.source]?.cycle ?? ""}
                      </small>
                    </td>
                    <td className="num">{formatShortDateTime(s.lastCallAt)}</td>
                    <td>
                      {s.ok ? (
                        <span className="cm-st ok">성공</span>
                      ) : (
                        <span className="cm-st bad">
                          실패 ·{" "}
                          {s.lastStatus === 0 ? "네트워크" : s.lastStatus}
                        </span>
                      )}
                    </td>
                    <td className="r">{s.failures24h}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="cm-note">호출 기록이 없습니다.</p>
        )}
        {d.dataUpdates.some((s) => s.lastFailure) ? (
          <details className="mt-3">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-[14px] font-bold">
              실패 기록 보기
            </summary>
            <pre className="cm-log">
              {d.dataUpdates
                .filter((s) => s.lastFailure)
                .map(
                  (s) =>
                    `${formatShortDateTime(s.lastFailure!.at)}  ${s.source}  ${s.lastFailure!.endpoint}  상태 ${s.lastFailure!.status}`,
                )
                .join("\n")}
            </pre>
          </details>
        ) : null}
        <p className="m-0 mt-3 text-[13px] text-ink-muted">
          &quot;지금 다시 실행&quot;은 배포 구조(GitHub Actions 수동 실행 등)를
          정한 뒤 붙입니다. 지금은 터미널에서 npm run update:daily 등으로
          실행합니다.
        </p>
      </section>

      <section
        className="card col-span-12 board:col-span-4"
        aria-labelledby="ad-b"
      >
        <h2 id="ad-b" className="m-0 mb-2 text-[16px] font-bold">
          API-Football 하루 예산{" "}
          <span className="text-[13px] font-normal text-ink-muted">
            {d.apiBudget.limit}회, {d.apiBudget.stopAt}회에서 멈춤
          </span>
        </h2>
        <p className="num m-0 text-[40px] font-bold">
          {d.apiBudget.days[d.apiBudget.days.length - 1]?.count ?? 0}
          <small className="text-[18px] text-ink-muted">
            {" "}
            / {d.apiBudget.limit}
          </small>
        </p>
        <div
          className="relative mt-4 mb-2 grid h-[150px] grid-cols-7 gap-1.5"
          role="img"
          aria-label={`최근 7일 API-Football 호출 수: ${d.apiBudget.days.map((x) => `${x.day.slice(5)} ${x.count}회`).join(", ")}`}
        >
          <i
            aria-hidden="true"
            className="absolute right-0 left-0 h-0.5 bg-warn"
            style={{ bottom: `${32 + (d.apiBudget.stopAt / maxDay) * 110}px` }}
          />
          {d.apiBudget.days.map((x) => (
            <div
              key={x.day}
              className="flex flex-col items-center justify-end gap-0.5"
            >
              <b className="num text-[12px]">{x.count}</b>
              <span
                className={`block w-full ${x.count >= d.apiBudget.stopAt ? "bg-warn" : x.day === todayKey ? "bg-accent" : "bg-bar-muted"}`}
                style={{ height: `${Math.max(1, (x.count / maxDay) * 110)}px` }}
              />
              <small className="num text-[11px] leading-4 text-ink-muted">
                {x.day === todayKey ? "오늘" : x.day.slice(5).replace("-", ".")}
              </small>
            </div>
          ))}
        </div>
        <p className="m-0 text-[13px] text-ink-muted">
          주황 선 = {d.apiBudget.stopAt}회 멈춤 기준. 날짜는 예산과 같은 UTC
          기준.
        </p>
      </section>
    </>
  );
}
