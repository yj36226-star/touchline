"use client";
// 구단 지표 / 소속 선수 이슈를 한 칸에서 탭으로 번갈아 본다 (2026-12-07 구단 시안).
// 모든 칸을 서버에서 그려 두고 고른 것만 보여 준다 (JS 가 없으면 전부 보임).
import { useState, type ReactNode } from "react";

export function DetailTabs({
  tabs,
}: {
  tabs: { id: string; label: string; content: ReactNode }[];
}) {
  const [cur, setCur] = useState(tabs[0]?.id ?? "");
  return (
    <section
      id="club-more"
      aria-label="구단 지표와 소속 선수 이슈"
      className="card flex flex-col gap-3"
    >
      <div
        role="tablist"
        aria-label="구단 지표·이슈"
        className="flex flex-wrap gap-2"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={cur === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setCur(t.id)}
            className={`inline-flex min-h-11 -skew-x-[14deg] items-center border px-5 text-[14px] font-bold ${cur === t.id ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink hover:border-accent"}`}
          >
            <span className="inline-flex items-center skew-x-[14deg]">
              {t.label}
            </span>
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`panel-${t.id}`}
          aria-labelledby={`tab-${t.id}`}
          hidden={cur !== t.id}
          className="flex flex-col gap-3"
        >
          {t.content}
        </div>
      ))}
    </section>
  );
}
