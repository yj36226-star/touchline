// 회원이 쓴 글을 화면에 안전하게 그리기 위한 조각 나누기 (Phase 9). 순수 함수: 클라이언트에서도 쓴다.
// 본문은 HTML 로 그리지 않는다(dangerouslySetInnerHTML 금지). 이 조각들을 React 텍스트와 <a> 로만 그린다.

export type TextSegment =
  | { type: "text"; text: string }
  | { type: "link"; href: string; text: string }
  | { type: "break" };

/** 회원 글 속 링크에 붙이는 rel (검색 점수 안 넘김·새 창이 원래 창을 못 건드리게) */
export const LINK_REL = "nofollow ugc noopener noreferrer";

const URL_RE = /https?:\/\/[^\s<>"'`]+/gi;
/** 주소 끝에 붙은 문장 부호는 주소에서 뺀다 (예: "…/news)." ) */
const TRAILING = /[.,!?;:)\]}'"…。、]+$/;

function safeHref(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null; // user:pass@host 꼴은 속이는 주소로 본다
    return u.href;
  } catch {
    return null;
  }
}

function lineSegments(line: string): TextSegment[] {
  const out: TextSegment[] = [];
  let last = 0;
  for (const m of line.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    let raw = m[0];
    const trail = raw.match(TRAILING)?.[0] ?? "";
    if (trail) raw = raw.slice(0, raw.length - trail.length);
    const href = safeHref(raw);
    if (!href) continue;
    if (start > last) out.push({ type: "text", text: line.slice(last, start) });
    out.push({ type: "link", href, text: raw });
    last = start + raw.length;
  }
  if (last < line.length) out.push({ type: "text", text: line.slice(last) });
  return out;
}

/** 글 → 글자·링크·줄바꿈 조각. http(s) 주소만 링크가 되고 나머지(javascript: 등)는 글자 그대로 */
export function toTextSegments(text: string): TextSegment[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: TextSegment[] = [];
  lines.forEach((line, i) => {
    if (i > 0) out.push({ type: "break" });
    out.push(...lineSegments(line));
  });
  return out;
}

/** 운영자 화면용 메일 가리기: you@example.com → y•••@example.com */
export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at <= 0) return "•••";
  return `${Array.from(email)[0]}•••${email.slice(at)}`;
}
