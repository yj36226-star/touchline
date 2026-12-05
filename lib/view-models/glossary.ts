// 지표 사전 화면 모양 + content/glossary 파일 해석 (순수 함수).
// 내용은 analysis 에이전트가 content/glossary/ 에 쓴다.
//   0) JSON: { terms: [...] } — analysis 확정 형식 (lib/analysis/glossary.ts 스키마, content/glossary/terms.json)
//   1) JSON: 항목 하나 { key, term, ... } 또는 { entries: [ ... ] } (이전 임시 형식)
//   2) Markdown: 파일 이름 = key, 첫 "# " 줄 = 용어, 나머지 = 본문(문단 단위, HTML 은 렌더링하지 않음)
import { z } from "zod";
import { glossaryFileSchema } from "@/lib/analysis/glossary";

export interface GlossaryEntryView {
  /** URL 앵커 (예: "xg" → /glossary#xg) */
  key: string;
  term: string;
  /** 한국어 풀이 (예: "기대득점") */
  termKo?: string;
  /** 한두 문장 요약 (툴팁에도 쓴다) */
  short?: string;
  /** 본문 문단 */
  paragraphs: string[];
  /** 영어 원어·약어 (예: "xG (expected goals)") */
  termEn?: string;
  /** 읽는 법·예시 */
  example?: string;
  /** false 면 "현재 데이터 미제공" */
  available?: boolean;
  /** 수치 출처 설명 */
  source?: string;
  /** 관련 용어 앵커 */
  related?: string[];
}

const keySchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const jsonEntrySchema = z.object({
  key: keySchema.optional(),
  slug: keySchema.optional(),
  id: keySchema.optional(),
  term: z.string().min(1),
  termKo: z.string().optional(),
  short: z.string().optional(),
  summary: z.string().optional(),
  body: z.union([z.string(), z.array(z.string())]).optional(),
});

const jsonFileSchema = z.union([z.object({ entries: z.array(jsonEntrySchema) }).passthrough(), jsonEntrySchema.passthrough()]);

function toParagraphs(body: string | string[] | undefined): string[] {
  if (!body) return [];
  const text = Array.isArray(body) ? body.join("\n\n") : body;
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

export function parseGlossaryJson(fileName: string, raw: string): GlossaryEntryView[] {
  const json: unknown = JSON.parse(raw);
  const analysisFile = glossaryFileSchema.safeParse(json);
  if (analysisFile.success) {
    return analysisFile.data.terms.map((t) => ({
      key: t.slug,
      term: t.term,
      termEn: t.termEn ?? undefined,
      short: t.short,
      paragraphs: t.body,
      example: t.example ?? undefined,
      available: t.available,
      source: t.source ?? undefined,
      related: t.related,
    }));
  }
  const parsed = jsonFileSchema.safeParse(json);
  if (!parsed.success) return [];
  const list = "entries" in parsed.data ? (parsed.data.entries as z.infer<typeof jsonEntrySchema>[]) : [parsed.data as z.infer<typeof jsonEntrySchema>];
  const fallbackKey = fileName.replace(/\.json$/, "").toLowerCase();
  return list.map((e, i) => ({
    key: e.key ?? e.slug ?? e.id ?? (list.length === 1 ? fallbackKey : `${fallbackKey}-${i + 1}`),
    term: e.term,
    termKo: e.termKo,
    short: e.short ?? e.summary,
    paragraphs: toParagraphs(e.body),
  }));
}

export function parseGlossaryMarkdown(fileName: string, raw: string): GlossaryEntryView | null {
  // 앞머리(frontmatter)는 건너뛴다.
  const text = raw.replace(/^---\n[\s\S]*?\n---\n/, "");
  const lines = text.split("\n");
  const titleIdx = lines.findIndex((l) => /^#\s+/.test(l));
  if (titleIdx === -1) return null;
  const term = lines[titleIdx].replace(/^#\s+/, "").trim();
  const paragraphs = toParagraphs(
    lines
      .slice(titleIdx + 1)
      // 소제목 기호는 떼고 문단으로만 보여준다 (마크다운을 HTML 로 렌더링하지 않는다)
      .map((l) => l.replace(/^#{1,6}\s+/, ""))
      .join("\n"),
  );
  return {
    key: fileName.replace(/\.md$/, "").toLowerCase(),
    term,
    short: paragraphs[0],
    paragraphs,
  };
}
