// 지표 사전: content/glossary/ (analysis 담당) 를 렌더링하는 틀.
// 본문은 문단 텍스트로만 출력한다 (마크다운·HTML 을 그대로 넣지 않아 주입을 막는다).
import type { Metadata } from "next";
import { listGlossaryEntries } from "@/lib/db/queries/glossary";
import { TERM_NAMES } from "@/components/ui/TermTooltip";
import { PendingNote, SectionCard } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "지표 사전" };

export default async function GlossaryPage() {
  const entries = await listGlossaryEntries();
  return (
    <>
      <div className="card">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">지표 사전</h1>
        <p className="mt-1 text-[15px] text-ink-muted">화면에 나오는 지표와 약어를 쉬운 한국어로 풉니다.</p>
      </div>
      {entries.length === 0 ? (
        <SectionCard title="준비 중">
          <PendingNote>지표 설명을 작성하고 있습니다.</PendingNote>
          <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
            {Object.entries(TERM_NAMES).map(([key, t]) => (
              <li key={key} id={key} className="scroll-mt-4 text-[15px]">
                <b>{t.label}</b> <span className="text-ink-muted">— {t.ko}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : (
        <>
          <nav aria-label="지표 목록" className="card">
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {entries.map((e) => (
                <li key={e.key}>
                  <a href={`#${e.key}`} className="inline-flex min-h-11 items-center rounded-full bg-surface-muted px-3 text-[14px] font-bold text-ink hover:bg-accent-soft">
                    {e.term}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {entries.map((e) => (
            <article key={e.key} id={e.key} className="card scroll-mt-4" aria-labelledby={`${e.key}-term`}>
              <h2 id={`${e.key}-term`} className="text-[16px] font-bold">
                {e.term}
                {e.termKo ? <span className="ml-2 text-[16px] font-bold text-ink-muted">{e.termKo}</span> : null}
              </h2>
              <div className="mt-3 flex flex-col gap-3 text-[15px] leading-relaxed">
                {(e.paragraphs.length > 0 ? e.paragraphs : e.short ? [e.short] : []).map((p, i) => (
                  <p key={i} className="m-0">
                    {p}
                  </p>
                ))}
              </div>
            </article>
          ))}
        </>
      )}
    </>
  );
}
