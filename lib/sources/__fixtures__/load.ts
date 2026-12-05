// 테스트 픽스처 로더. 실제 API 를 부르지 않는다 (CLAUDE.md 12장).
import { readFileSync } from "node:fs";
import path from "node:path";

export const FIXTURE_DIR = path.resolve(__dirname);

export function fixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(path.join(FIXTURE_DIR, name), "utf8")) as T;
}

export function fixturePath(name: string): string {
  return path.join(FIXTURE_DIR, name);
}
