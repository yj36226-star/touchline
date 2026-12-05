// lib/view-models/markdown.ts 블록을 React 로 그린다. dangerouslySetInnerHTML 을 쓰지 않아
// 문서 안의 HTML 은 글자로만 보인다. 제목 단계는 shift 만큼 내려 페이지의 h1 아래에 들어가게 한다.
import type { ReactNode } from "react";
import type { Block, Inline } from "@/lib/view-models/markdown";
import { ExternalLink } from "./primitives";

function InlineView({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((it, i) => {
        if (it.type === "strong") return <strong key={i}>{it.text}</strong>;
        if (it.type === "code")
          return (
            <code key={i} className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.9em]">
              {it.text}
            </code>
          );
        if (it.type === "link")
          return it.href.startsWith("http") ? (
            <ExternalLink key={i} href={it.href}>
              {it.text}
            </ExternalLink>
          ) : (
            <a key={i} href={it.href} className="text-accent underline underline-offset-2">
              {it.text}
            </a>
          );
        return <span key={i}>{it.text}</span>;
      })}
    </>
  );
}

const HEADING_CLASS: Record<number, string> = {
  2: "mt-4 text-[24px] font-bold",
  3: "mt-3 text-[19px] font-bold",
  4: "mt-2 text-[16px] font-bold",
  5: "mt-2 text-[15px] font-bold",
};

export function Markdown({ blocks, shift = 1 }: { blocks: Block[]; shift?: number }) {
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
      {blocks.map((b, i): ReactNode => {
        switch (b.type) {
          case "heading": {
            const level = Math.min(6, b.level + shift);
            const Tag = `h${level}` as "h2" | "h3" | "h4" | "h5" | "h6";
            return (
              <Tag key={i} id={b.id} className={`scroll-mt-4 ${HEADING_CLASS[level] ?? "font-bold"}`}>
                <InlineView items={b.text} />
              </Tag>
            );
          }
          case "paragraph":
            return (
              <p key={i} className="m-0">
                <InlineView items={b.text} />
              </p>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={i} className={`m-0 flex flex-col gap-1 pl-6 ${b.ordered ? "list-decimal" : "list-disc"}`}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    <InlineView items={it} />
                  </li>
                ))}
              </Tag>
            );
          }
          case "table":
            return (
              <div key={i} className="overflow-x-auto" role="region" aria-label="표 (가로로 스크롤)" tabIndex={0}>
                <table className="data-table w-full border-collapse">
                  <thead>
                    <tr>
                      {b.header.map((h, j) => (
                        <th key={j} scope="col">
                          <InlineView items={h} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, k) => (
                          <td key={k}>
                            <InlineView items={c} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "quote":
            return (
              <blockquote key={i} className="m-0 flex flex-col gap-2 rounded-[10px] border-l-4 border-warn bg-warn-soft px-4 py-3">
                {b.paragraphs.map((p, j) => (
                  <p key={j} className="m-0">
                    <InlineView items={p} />
                  </p>
                ))}
              </blockquote>
            );
          case "code":
            return (
              <pre key={i} className="m-0 overflow-x-auto rounded-[10px] bg-pending p-4 font-mono text-[13px] leading-relaxed" tabIndex={0}>
                <code>{b.text}</code>
              </pre>
            );
          case "hr":
            return <hr key={i} className="border-line" />;
        }
      })}
    </div>
  );
}
