"use client";
// 선수단 표 (2026-12-07 구단 시안): 기본은 출전시간 상위 10명, 포지션 탭으로 거르고, 출전이 적은 선수는 접어 둔다.
// 서버에서 만든 SquadGroupView 를 그대로 받아 그린다 (계산은 lib/view-models/club.ts).
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { SquadGroupView, SquadRowView } from "@/lib/view-models/club";

type Row = SquadRowView & { posLabel: string };
const TOP = 10;

function Thumb({ r }: { r: Row }) {
  const cls = "h-[38px] w-8 shrink-0 rounded-md bg-track object-cover";
  return r.photoUrl ? (
    <Image
      src={r.photoUrl}
      alt=""
      width={32}
      height={38}
      unoptimized
      className={`${cls} object-[50%_15%]`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center font-num text-[12px] font-bold text-avatar-ink ${cls}`}
    >
      {r.initials}
    </span>
  );
}

export function SquadTabs({
  groups,
  clubName,
  minMinutes,
}: {
  groups: SquadGroupView[];
  clubName: string;
  minMinutes: number;
}) {
  const [tab, setTab] = useState<string>("ALL");
  const tabs = [
    { key: "ALL", label: "전체" },
    ...groups.map((g) => ({ key: g.position as string, label: g.label })),
  ];
  const all: Row[] = groups
    .flatMap((g) => g.rows.map((r) => ({ ...r, posLabel: g.label })))
    .sort((a, b) => b.minutes - a.minutes);
  const unusedAll = groups.flatMap((g) => g.unused);
  const isAll = tab === "ALL";
  const group = groups.find((g) => g.position === tab);
  const pool: Row[] = isAll
    ? all
    : (group?.rows ?? []).map((r) => ({ ...r, posLabel: group!.label }));
  const unused = isAll ? unusedAll : (group?.unused ?? []);
  const enough = pool.filter((r) => !r.lowSample);
  const shown = isAll ? enough.slice(0, TOP) : enough;
  const shownSlugs = new Set(shown.map((r) => r.slug));
  const rest = pool.filter((r) => !shownSlugs.has(r.slug));
  const gk = tab === "GK";

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="포지션" className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const count =
            t.key === "ALL"
              ? Math.min(TOP, all.filter((r) => !r.lowSample).length)
              : (groups.find((g) => g.position === t.key)?.rows.length ?? 0);
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.key)}
              className={`inline-flex min-h-11 -skew-x-[14deg] items-center border px-5 text-[14px] font-bold ${on ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink hover:border-accent"}`}
            >
              <span className="inline-flex items-center skew-x-[14deg]">
                {t.label}
                <span className="ml-1.5 font-num text-[12px] opacity-80">
                  {t.key === "ALL" ? count : count}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {shown.length === 0 ? (
        <p className="m-0 text-ink-muted">
          이 조건에 맞는 선수가 없습니다 (표본 기준{" "}
          {minMinutes.toLocaleString("ko-KR")}분 이상).
        </p>
      ) : (
        <div
          role="region"
          aria-label={`${clubName} 선수단 표, 좁은 화면에서 가로 스크롤`}
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="data-table w-full">
            <caption className="sr-only">
              {clubName} 선수단 {shown.length}명, 출전시간 순
            </caption>
            <thead>
              <tr>
                <th scope="col" className="!text-left">
                  선수
                </th>
                <th scope="col" className="text-right">
                  출전(분)
                </th>
                {gk ? (
                  <>
                    <th scope="col" className="text-right">
                      선방
                    </th>
                    <th scope="col" className="text-right">
                      무실점
                    </th>
                    <th scope="col" className="text-right">
                      실점
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" className="text-right">
                      골 · 도움
                    </th>
                    <th scope="col" className="text-right">
                      xG · xA
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.slug}>
                  <th scope="row" className="!text-left">
                    <span className="flex items-center gap-2">
                      <Thumb r={r} />
                      <span className="flex flex-col">
                        <Link
                          href={`/players/${r.slug}`}
                          className="inline-flex min-h-11 items-center font-bold text-ink underline decoration-1 underline-offset-2 hover:text-accent"
                        >
                          {r.name}
                        </Link>
                        <span className="text-[12px] font-normal text-ink-muted">
                          {r.positionDetail ?? r.posLabel}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td className="text-right font-num">
                    {r.minutesText}
                    <span
                      aria-hidden="true"
                      className="mt-1 block h-1 w-full min-w-16 rounded bg-track"
                    >
                      <span
                        className="block h-full rounded bg-accent"
                        style={{
                          width: `${Math.max(2, Math.round(r.minutesShare * 100))}%`,
                        }}
                      />
                    </span>
                  </td>
                  {gk ? (
                    <>
                      <td className="text-right font-num">{r.saves}</td>
                      <td className="text-right font-num">{r.cleanSheets}</td>
                      <td className="text-right font-num">{r.goalsConceded}</td>
                    </>
                  ) : (
                    <>
                      <td className="text-right font-num">
                        {r.goals} · {r.assists}
                      </td>
                      <td className="text-right font-num text-ink-muted">
                        {r.xgText} · {r.xaText}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rest.length + unused.length > 0 ? (
        <details className="rounded-[10px] border border-line-soft px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold">
            나머지 {rest.length + unused.length}명 보기 (출전{" "}
            {minMinutes.toLocaleString("ko-KR")}분 미만이라 비교하지 않음)
          </summary>
          <ul className="m-0 flex list-none flex-wrap gap-x-4 p-0 pb-3 text-[14px]">
            {rest.map((r) => (
              <li key={r.slug}>
                <Link
                  href={`/players/${r.slug}`}
                  className="inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-2"
                >
                  {r.name}
                </Link>{" "}
                <span className="text-ink-muted">{r.minutesText}</span>
              </li>
            ))}
            {unused.map((u) => (
              <li key={u.slug}>
                <Link
                  href={`/players/${u.slug}`}
                  className="inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-2"
                >
                  {u.name}
                </Link>{" "}
                <span className="text-ink-muted">미출전</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <p className="m-0 text-[13px] text-ink-muted">
        선수 이름을 누르면 근거 카드가 있는 선수 페이지로 갑니다.
      </p>
    </div>
  );
}
