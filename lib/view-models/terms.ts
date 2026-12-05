// 용어 툴팁용 짧은 풀이. content/glossary/terms.json(analysis 담당)을 빌드 때 읽어 slug → 풀이로 찾는다.
// 파일이 스키마에 맞지 않으면 빈 목록 → 툴팁은 TERM_NAMES 의 한국어 이름표만 보여 준다.
import terms from "@/content/glossary/terms.json";
import { glossaryFileSchema } from "@/lib/analysis/glossary";

export interface TermTip {
  /** 한국어 용어 (예: "기대득점") */
  term: string;
  /** 툴팁 한 줄 풀이 */
  short: string;
}

const parsed = glossaryFileSchema.safeParse(terms);
const TIPS = new Map<string, TermTip>(
  parsed.success ? parsed.data.terms.map((t) => [t.slug, { term: t.term, short: t.short }]) : [],
);

export function termTip(slug: string): TermTip | null {
  return TIPS.get(slug) ?? null;
}
