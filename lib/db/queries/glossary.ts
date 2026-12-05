// content/glossary/ 읽기 (지표 사전). 내용은 analysis 담당, 이 파일은 읽기만 한다.
import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { parseGlossaryJson, parseGlossaryMarkdown, type GlossaryEntryView } from "@/lib/view-models/glossary";

const GLOSSARY_DIR = path.join(process.cwd(), "content", "glossary");

export async function listGlossaryEntries(): Promise<GlossaryEntryView[]> {
  "use cache";
  cacheLife("days");
  cacheTag("glossary");

  let files: string[];
  try {
    files = await readdir(GLOSSARY_DIR);
  } catch {
    return []; // 폴더가 아직 없음 → "준비 중"
  }

  const entries: GlossaryEntryView[] = [];
  for (const file of files.sort()) {
    if (file.startsWith(".") || /^example/i.test(file)) continue;
    const raw = await readFile(path.join(GLOSSARY_DIR, file), "utf8");
    try {
      if (file.endsWith(".json")) entries.push(...parseGlossaryJson(file, raw));
      else if (file.endsWith(".md")) {
        const e = parseGlossaryMarkdown(file, raw);
        if (e) entries.push(e);
      }
    } catch {
      // 형식이 맞지 않는 파일은 건너뛴다 (analysis 가 고치도록 report 에 적는다)
    }
  }

  const seen = new Set<string>();
  return entries
    .filter((e) => (seen.has(e.key) ? false : (seen.add(e.key), true)))
    .sort((a, b) => a.term.localeCompare(b.term, "ko"));
}
