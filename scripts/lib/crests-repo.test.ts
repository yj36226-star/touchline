// 저장소에 커밋된 엠블럼 기록(content/crests/crests.json)과 이미지(public/crests/)가 서로 맞는지 (네트워크 없음).
// - 표시(enabled) 구단: 파일이 있고 SHA-256 이 기록과 같고, 형식·SVG 안전 검사 통과
// - 내린 구단: 파일이 남아 있으면 실패 (삭제 요청 대응이 끝까지 됐는지)
// - 기록에 없는 파일이 public/crests/ 에 있으면 실패 (출처 없는 이미지 금지)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readCrestsFile, crestBytesProblem, sha256 } from "./crests";

const ROOT = path.resolve(__dirname, "../..");
const DIR = path.join(ROOT, "public/crests");

describe("저장소 엠블럼 기록 ↔ 파일", async () => {
  const manifest = await readCrestsFile(path.join(ROOT, "content"));
  const files = (() => {
    try {
      return readdirSync(DIR).filter((f) => !f.startsWith("."));
    } catch {
      return [] as string[];
    }
  })();

  it("기록이 스키마를 통과하고 구단이 겹치지 않는다", () => {
    expect(new Set(manifest.entries.map((e) => e.clubQid)).size).toBe(manifest.entries.length);
  });

  it.each(manifest.entries.filter((e) => e.enabled).map((e) => [e.shortName, e] as const))("%s: 파일·해시·형식·안전 검사", (_s, e) => {
    const bytes = new Uint8Array(readFileSync(path.join(ROOT, "public", e.file!)));
    expect(sha256(bytes)).toBe(e.sha256);
    expect(crestBytesProblem(bytes, e.file!.endsWith(".svg") ? "svg" : "png")).toBeNull();
  });

  it("내린 구단의 파일이 남아 있지 않다", () => {
    const down = manifest.entries.filter((e) => !e.enabled).map((e) => e.shortName);
    expect(files.filter((f) => down.includes(f.slice(0, 3)))).toEqual([]);
  });

  it("기록에 없는 이미지 파일이 없다", () => {
    const known = new Set(manifest.entries.filter((e) => e.enabled).map((e) => e.file!.replace("/crests/", "")));
    expect(files.filter((f) => !known.has(f))).toEqual([]);
  });
});
