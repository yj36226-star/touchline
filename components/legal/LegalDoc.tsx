// 이용약관·개인정보처리방침 공통 틀 (원장형). 아직 초안이라 맨 위에 "초안" 배지를 늘 단다.
// 운영자가 정해야 하는 값은 <Fill> 로 눈에 띄게 남긴다. 실명·개인 메일은 절대 넣지 않는다.
import Link from "next/link";
import type { ReactNode } from "react";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** 운영자가 채워야 하는 자리. 주황 점선 상자로 드러낸다 */
export function Fill({ children }: { children: ReactNode }) {
  return (
    <span className="mx-0.5 inline rounded-[3px] border border-dashed border-warn px-1 py-px text-warn-ink">
      [{children}]
    </span>
  );
}

export function DraftNotice() {
  return (
    <p
      role="note"
      className="m-0 inline-flex w-fit items-center gap-2 rounded-[3px] bg-warn-soft px-2 py-1.5 text-[13px] font-bold leading-none text-warn-ink"
    >
      <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-warn" />
      초안 — 공개 전 운영자 확인 필요
    </p>
  );
}

export function LegalDoc({
  title,
  lead,
  sections,
  other,
}: {
  title: string;
  lead: ReactNode;
  sections: LegalSection[];
  other: { href: string; label: string };
}) {
  return (
    <>
      <div className="card flex flex-col gap-3">
        <DraftNotice />
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">{title}</h1>
        <p className="m-0 max-w-[72ch] text-[15px] leading-relaxed text-ink-muted">{lead}</p>
        <p className="m-0 text-[13px] text-ink-muted">
          시행일 <Fill>공개일 — 운영자 확인 필요</Fill>
        </p>
      </div>
      <div className="grid gap-2 lg:grid-cols-[240px_1fr]">
        <nav aria-label="차례" className="card self-start lg:sticky lg:top-2">
          <h2 className="m-0 mb-1 text-[12px] font-bold tracking-[0.08em] text-ink-muted">차례</h2>
          <ol className="m-0 flex list-none flex-col p-0 text-[14px]">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="inline-flex min-h-11 items-center gap-2 text-ink no-underline hover:text-accent hover:underline">
                  <span className="font-num text-ink-muted">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="flex min-w-0 flex-col gap-2">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="card scroll-mt-2">
              <h2 id={`${s.id}-h`} className="m-0 mb-3 flex items-baseline gap-3 text-[18px] font-bold">
                <span className="font-num text-[14px] text-accent">{String(i + 1).padStart(2, "0")}</span>
                {s.title}
              </h2>
              <div className="flex max-w-[72ch] flex-col gap-3 text-[15px] leading-relaxed text-ink">{s.body}</div>
            </section>
          ))}
          <p className="card m-0 text-[14px] text-ink-muted">
            함께 보기:{" "}
            <Link href={other.href} className="text-accent underline underline-offset-2">
              {other.label}
            </Link>
            {" · "}
            <Link href="/contact" className="text-accent underline underline-offset-2">
              문의 양식
            </Link>
          </p>
        </article>
      </div>
    </>
  );
}

/** 점 목록 (원장형: 가는 선 머리표) */
export function Items({ items }: { items: ReactNode[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2">
          <span aria-hidden="true" className="mt-[0.8em] h-px w-3 shrink-0 bg-ink-muted" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** 항목 표: 좁은 화면에서는 가로 스크롤 */
export function LegalTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="border-b border-line px-2 py-2 text-[12px] font-bold text-ink-muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="align-top">
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="border-b border-line px-2 py-2 font-bold">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="border-b border-line px-2 py-2">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
