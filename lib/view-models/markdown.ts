// 작은 마크다운 해석기 (docs/valuation.md 공개용). 순수 함수.
// HTML 문자열을 만들지 않고 블록·인라인 토큰만 돌려준다. 화면은 React 로 글자만 그리므로
// 문서 안에 HTML 이 있어도 태그가 아니라 글자로 보인다 (HTML 주입 차단).
// 지원: 제목(#~####), 문단, 표, 목록(- · 1.), 인용(>), 코드 블록(```), 구분선, 인라인 **굵게**·`코드`·[링크](주소).

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: Inline[]; id: string }
  | { type: "paragraph"; text: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "table"; header: Inline[][]; rows: Inline[][][] }
  | { type: "quote"; paragraphs: Inline[][] }
  | { type: "code"; text: string }
  | { type: "hr" };

/** 링크는 http(s) 절대 주소와 사이트 안 경로(/…, #…)만 허용. 나머지(javascript: 등)는 글자로 둔다 */
export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^https?:\/\/[^\s]+$/i.test(h)) return h;
  if (/^\/(?!\/)[^\s]*$/.test(h) || /^#[^\s]*$/.test(h)) return h;
  return null;
}

const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of src.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ type: "text", text: src.slice(last, idx) });
    const tok = m[0];
    if (tok.startsWith("**")) out.push({ type: "strong", text: tok.slice(2, -2) });
    else if (tok.startsWith("`")) out.push({ type: "code", text: tok.slice(1, -1) });
    else {
      const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok);
      const href = lm ? safeHref(lm[2]) : null;
      out.push(lm && href ? { type: "link", text: lm[1], href } : { type: "text", text: tok });
    }
    last = idx + tok.length;
  }
  if (last < src.length) out.push({ type: "text", text: src.slice(last) });
  return out;
}

export function inlineText(inl: Inline[]): string {
  return inl.map((i) => i.text).join("");
}

/** 제목 앵커: 글자·숫자·하이픈만 (한글 허용) */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

const isTableSep = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const ids = new Map<string, number>();

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i += 1;
      continue;
    }
    if (line.startsWith("```")) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i += 1; // 닫는 ```
      blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const text = h[2].trim();
      const base = headingId(text) || "section";
      const n = ids.get(base) ?? 0;
      ids.set(base, n + 1);
      blocks.push({ type: "heading", level: h[1].length as 1 | 2 | 3 | 4, text: parseInline(text), id: n ? `${base}-${n}` : base });
      i += 1;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }
    if (line.trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const header = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(splitRow(lines[i++]).map(parseInline));
      blocks.push({ type: "table", header, rows });
      continue;
    }
    if (line.startsWith(">")) {
      const paras: Inline[][] = [];
      let buf: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        const t = lines[i].replace(/^>\s?/, "");
        if (t.trim() === "") {
          if (buf.length) paras.push(parseInline(buf.join(" ")));
          buf = [];
        } else buf.push(t.trim());
        i += 1;
      }
      if (buf.length) paras.push(parseInline(buf.join(" ")));
      blocks.push({ type: "quote", paragraphs: paras });
      continue;
    }
    const li = /^\s*(-|\*|\d+\.)\s+(.*)$/.exec(line);
    if (li) {
      const ordered = /\d+\./.test(li[1]);
      const items: Inline[][] = [];
      while (i < lines.length) {
        const m = /^\s*(-|\*|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (!m || /\d+\./.test(m[1]) !== ordered) break;
        let text = m[2];
        i += 1;
        // 들여쓴 이어지는 줄
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*(-|\*|\d+\.)\s+/.test(lines[i])) text += ` ${lines[i++].trim()}`;
        items.push(parseInline(text));
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }
    // 문단: 첫 줄은 무조건 먹는다 (표 구분선 없는 "|…" 줄 등에서 멈추지 않게)
    const buf: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !lines[i].startsWith("```") &&
      !lines[i].startsWith(">") &&
      !lines[i].trim().startsWith("|") &&
      !/^\s*(-|\*|\d+\.)\s+/.test(lines[i])
    ) {
      buf.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: "paragraph", text: parseInline(buf.join(" ")) });
  }
  return blocks;
}
