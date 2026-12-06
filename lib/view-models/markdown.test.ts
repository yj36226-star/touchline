import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Markdown → primitives 가 엠블럼 내린 목록 조회(서버 전용 모듈)를 import 한다. 여기서는 쓰지 않으므로 비워 둔다.
vi.mock("@/lib/db/queries/clubs", () => ({ listTakenDownCrestShortNames: async () => [] }));

import { Markdown } from "@/components/ui/Markdown";
import { parseInline, parseMarkdown, safeHref } from "./markdown";

describe("parseMarkdown", () => {
  it("제목·문단·표·목록·인용·코드를 블록으로 나눈다", () => {
    const blocks = parseMarkdown(
      ["# 제목", "", "> 인용 **굵게**", "", "## 1. 입력", "", "| a | b |", "|---|---|", "| 1 | `x` |", "", "- 하나", "- 둘", "", "1. 첫째", "", "```", "a = b", "```", "", "문단 한 줄", "이어지는 줄"].join("\n"),
    );
    expect(blocks.map((b) => b.type)).toEqual(["heading", "quote", "heading", "table", "list", "list", "code", "paragraph"]);
    const table = blocks[3];
    if (table.type === "table") {
      expect(table.header.length).toBe(2);
      expect(table.rows[0][1]).toEqual([{ type: "code", text: "x" }]);
    }
    const p = blocks[7];
    if (p.type === "paragraph") expect(p.text).toEqual([{ type: "text", text: "문단 한 줄 이어지는 줄" }]);
  });

  it("구분선 없는 '|' 줄에서 멈추지 않는다", () => {
    expect(parseMarkdown("| 표 아님\n다음 줄").map((b) => b.type)).toEqual(["paragraph"]);
  });

  it("안전한 링크만 링크로 만든다", () => {
    expect(safeHref("https://example.org/a")).toBe("https://example.org/a");
    expect(safeHref("/value")).toBe("/value");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(parseInline("[x](javascript:alert(1))")[0].type).toBe("text");
  });

  it("문서 안의 HTML 은 태그가 아니라 글자로 그린다", () => {
    const out = renderToStaticMarkup(createElement(Markdown, { blocks: parseMarkdown('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">') }));
    expect(out).not.toContain("<script>");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
  });
});
