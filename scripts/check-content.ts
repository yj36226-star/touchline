// content/ 수동 입력 파일 형식 검사 (DB 불필요). CI 에서 출처 없는 입력을 막는다.
import path from "node:path";
import { contentKinds, NAME_OVERRIDES_FILE, PHOTO_OVERRIDES_FILE, type ContentKind } from "../lib/db/content";
import { readCrestsFile } from "./lib/crests";
import { loadContentFiles, loadNameOverrides } from "./lib/importContent";
import { loadPhotoOverrides } from "./lib/photos";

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
  try {
    const names = await loadNameOverrides(root);
    console.log(`✔ ${NAME_OVERRIDES_FILE} (${names.length}건)`);
  } catch (err) {
    failed = true;
    console.error(`✖ content/${NAME_OVERRIDES_FILE}: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    const photos = await loadPhotoOverrides(root);
    console.log(`✔ content/${PHOTO_OVERRIDES_FILE} (${photos.length}건)`);
  } catch (err) {
    failed = true;
    console.error(`✖ content/${PHOTO_OVERRIDES_FILE}: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    const crests = await readCrestsFile(root);
    const on = crests.entries.filter((e) => e.enabled).length;
    console.log(`✔ content/crests/crests.json (표시 ${on}건, 내림 ${crests.entries.length - on}건)`);
  } catch (err) {
    failed = true;
    console.error(`✖ content/crests/crests.json: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (failed) process.exit(1);
}

main();
