// 지표 사전 콘텐츠 스키마 (content/glossary/terms.json). 페이지(/app/glossary)는 frontend 가 만든다.
// 툴팁(short)과 사전 본문(body)을 한 파일에서 관리하고, 분석 지표(metrics.ts)의 glossarySlug 와 연결한다.
import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug 형식 (소문자·숫자·하이픈)");

export const glossaryTermSchema = z
  .object({
    slug,
    /** 한국어 용어 */
    term: z.string().trim().min(1),
    /** 영어 원어·약어 (없으면 null) */
    termEn: z.string().trim().min(1).nullable(),
    /** 툴팁용 한 줄 풀이 (처음 등장하는 약어 옆) */
    short: z.string().trim().min(1).max(80),
    /** 사전 본문: 쉬운 한국어 문단 배열 */
    body: z.array(z.string().trim().min(1)).min(1),
    /** 읽는 법·예시 (선택) */
    example: z.string().trim().min(1).nullable(),
    /** 플레이어 렌즈에서 이 수치를 지금 보여 주는가. false 면 "현재 데이터 미제공" 표시 */
    available: z.boolean(),
    /** 수치 출처 설명 (예: "FPL 공개 데이터") */
    source: z.string().trim().min(1).nullable(),
    related: z.array(slug),
  })
  .strict();

export const glossaryFileSchema = z
  .object({
    note: z.string().optional(),
    terms: z.array(glossaryTermSchema).min(1),
  })
  .strict()
  .superRefine((file, ctx) => {
    const slugs = new Set<string>();
    file.terms.forEach((t, i) => {
      if (slugs.has(t.slug)) ctx.addIssue({ code: "custom", message: `slug 중복: ${t.slug}`, path: ["terms", i, "slug"] });
      slugs.add(t.slug);
    });
    file.terms.forEach((t, i) =>
      t.related.forEach((r, j) => {
        if (!slugs.has(r))
          ctx.addIssue({ code: "custom", message: `없는 용어를 가리킴: ${r}`, path: ["terms", i, "related", j] });
      }),
    );
  });

export type GlossaryTerm = z.infer<typeof glossaryTermSchema>;
export type GlossaryFile = z.infer<typeof glossaryFileSchema>;

/** JSON 을 검증해 용어 목록을 돌려준다. 실패하면 zod 오류를 던진다 */
export function parseGlossary(json: unknown): GlossaryTerm[] {
  return glossaryFileSchema.parse(json).terms;
}
