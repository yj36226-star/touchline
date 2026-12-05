// content/ 수동 입력 파일 형식 검사 (DB 불필요). CI 에서 출처 없는 입력을 막는다.
import path from "node:path";
import { contentKinds, type ContentKind } from "../lib/db/content";
import { loadContentFiles } from "./lib/importContent";

async function main() {
  const root = path.resolve(process.cwd(), "content");
  let failed = false;
  for (const kind of Object.keys(contentKinds) as ContentKind[]) {
    try {
      const files = await loadContentFiles(root, kind);
      for (const f of files) console.log(`✔ ${f.file} (${f.entries.length}건${f.example ? ", EXAMPLE" : ""})`);
    } catch (err) {
      failed = true;
      console.error(`✖ content/${kind}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failed) process.exit(1);
}

main();
