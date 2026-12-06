"use client";
// 최근 비교한 두 선수 바로 가기 + 지금 비교를 기록에 남기기 (이 브라우저에만 저장).
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import {
  clearHistory,
  comparesSnapshot,
  parseRecentCompares,
  rememberCompare,
  serverSnapshot,
  subscribe,
} from "./compareHistory";

/** 비교 화면이 열리면 기록에 남긴다 (화면에는 아무것도 그리지 않음) */
export function RememberCompare({
  a,
  b,
  aName,
  bName,
}: {
  a: string;
  b: string;
  aName: string;
  bName: string;
}) {
  useEffect(() => {
    rememberCompare({ a, b, aName, bName, at: Date.now() });
  }, [a, b, aName, bName]);
  return null;
}

export function RecentCompares({
  current,
}: {
  current: { a: string | null; b: string | null };
}) {
  const raw = useSyncExternalStore(subscribe, comparesSnapshot, serverSnapshot);
  const list = parseRecentCompares(raw);
  if (!list.length) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[14px] font-bold">최근 비교</h3>
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex min-h-11 items-center px-2 text-[13px] text-ink-muted underline underline-offset-2 hover:text-ink"
        >
          기록 지우기
        </button>
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {list.map((c) => {
          const here = c.a === current.a && c.b === current.b;
          return (
            <li key={`${c.a}-${c.b}`}>
              <Link
                href={`/compare?${new URLSearchParams({ a: c.a, b: c.b }).toString()}`}
                aria-current={here ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-full bg-tile2 px-4 text-[14px] text-ink no-underline hover:bg-surface-hover aria-[current=page]:font-bold aria-[current=page]:shadow-[inset_0_0_0_1px_var(--color-accent)]"
              >
                {c.aName} <span className="px-1.5 text-ink-muted">vs</span>{" "}
                {c.bName}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-[12px] text-ink-muted">
        기록은 이 브라우저에만 저장되고 터치라인 서버로 보내지 않습니다.
      </p>
    </div>
  );
}
