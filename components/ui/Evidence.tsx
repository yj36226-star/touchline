// "근거 보기" 펼침 UI. <details> 를 써서 JS 없이 키보드·스크린리더로 동작한다.
import type { Confidence, EvidenceItem, Insight } from "@/lib/view-models/common";

const CONFIDENCE_LABEL: Record<Confidence, string> = { high: "확신도 높음", medium: "확신도 보통", low: "확신도 낮음" };

/** 같은 근거(지표·값·설명이 모두 같음)는 한 번만 보여 준다. 여러 해석이 출전시간 같은 근거를 공유하기 때문 */
export function dedupeEvidence(items: EvidenceItem[]): EvidenceItem[] {
  const seen = new Set<string>();
  return items.filter((e) => {
    const k = `${e.metric}|${e.label}|${e.value}|${e.context ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 비교 기준 조각 하나를 꼬리표 색으로: 상위 N% 는 초록, 하위 N% 는 주황, 나머지는 회색 */
function chipTone(part: string): string {
  if (/^상위\s/.test(part)) return "bg-up-soft text-up";
  if (/^하위\s/.test(part)) return "bg-warn-soft text-warn-ink";
  return "bg-[#F1F2EE] text-ink-muted";
}

/**
 * 근거 목록: 항목마다 작은 카드 — 위 지표 이름, 가운데 큰 값, 아래 비교 기준 꼬리표.
 * (이전 2열 표는 좁은 화면에서 오른쪽 칸이 한 글자씩 끊겨 읽기 어려웠다. 2026-12-05 사용자 요청)
 */
export function EvidenceList({ items }: { items: EvidenceItem[] }) {
  const list = dedupeEvidence(items);
  if (list.length === 0) return <p className="text-sm text-ink-muted">연결된 근거 수치가 없습니다.</p>;
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2 p-0">
      {list.map((e, i) => {
        const parts = (e.context ?? "")
          .split(" · ")
          .map((x) => x.trim())
          .filter(Boolean);
        return (
          <li key={`${e.metric}-${e.label}-${i}`} className="flex flex-col gap-1.5 rounded-[10px] bg-[#F7F8F5] px-3.5 py-3">
            <span className="text-[13px] text-ink-muted">{e.label}</span>
            <span className="font-num text-[22px] font-bold leading-none text-ink">{e.value}</span>
            {parts.length > 0 ? (
              <span className="flex flex-wrap gap-1">
                {parts.map((part, j) => (
                  <span key={`${part}-${j}`} className={`max-w-full break-keep rounded-full px-2 py-0.5 text-[12px] font-medium ${chipTone(part)}`}>
                    {part}
                  </span>
                ))}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function EvidenceDetails({ items, summary = "근거 보기", notes = [] }: { items: EvidenceItem[]; summary?: string; notes?: string[] }) {
  return (
    <details className="group rounded-[10px] border border-line px-3 text-sm open:pb-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-bold text-accent [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
          ▸
        </span>
        {summary}
      </summary>
      {notes.length > 0 ? (
        <ul className="m-0 mb-3 flex list-disc flex-col gap-1 pl-5 text-sm text-ink-muted">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      <EvidenceList items={items} />
    </details>
  );
}

/** 해석 문장 + 확신도 + 근거 펼치기 */
export function InsightText({ insight, label }: { insight: Insight; label?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-[15px] leading-relaxed">
        {label ? <b className="mr-1">{label}</b> : null}
        {insight.text}
        <span className="ml-2 align-middle text-[12px] text-ink-muted">
          ({CONFIDENCE_LABEL[insight.confidence]}
          {insight.lowSample ? " · 표본 부족" : ""})
        </span>
      </p>
      <EvidenceDetails items={insight.evidence} />
    </div>
  );
}
