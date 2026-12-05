// "근거 보기" 펼침 UI. <details> 를 써서 JS 없이 키보드·스크린리더로 동작한다.
import type { Confidence, EvidenceItem, Insight } from "@/lib/view-models/common";

const CONFIDENCE_LABEL: Record<Confidence, string> = { high: "확신도 높음", medium: "확신도 보통", low: "확신도 낮음" };

export function EvidenceList({ items }: { items: EvidenceItem[] }) {
  if (items.length === 0) return <p className="text-sm text-ink-muted">연결된 근거 수치가 없습니다.</p>;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {items.map((e) => (
        <div key={`${e.metric}-${e.label}`} className="contents">
          <dt className="text-ink-muted">{e.label}</dt>
          <dd className="m-0">
            <span className="font-num font-bold">{e.value}</span>
            {e.context ? <span className="text-ink-muted"> · {e.context}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function EvidenceDetails({ items, summary = "근거 보기" }: { items: EvidenceItem[]; summary?: string }) {
  return (
    <details className="group rounded-[10px] border border-line px-3 text-sm open:pb-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-bold text-accent [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
          ▸
        </span>
        {summary}
      </summary>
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
        <span className="ml-2 align-middle text-[12px] text-ink-muted">({CONFIDENCE_LABEL[insight.confidence]})</span>
      </p>
      <EvidenceDetails items={insight.evidence} />
    </div>
  );
}
