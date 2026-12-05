// 추정가치 공식 문서(docs/valuation.md, analysis 담당) 읽기. /value/method 에서 공개한다.
// 읽기만 하고, 해석은 lib/view-models/markdown.ts (HTML 을 만들지 않는 블록 해석기).
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { parseMarkdown, type Block } from "@/lib/view-models/markdown";

const DOC_PATH = path.join(process.cwd(), "docs", "valuation.md");

export async function getValuationDoc(): Promise<Block[] | null> {
  "use cache";
  cacheLife("days");
  cacheTag("valuation-doc");
  try {
    return parseMarkdown(await readFile(DOC_PATH, "utf8"));
  } catch {
    return null; // 문서가 없으면 화면은 "정보 없음"
  }
}
