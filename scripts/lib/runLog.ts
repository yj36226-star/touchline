// 실행 로그: 콘솔에 출력하고, 끝나면 logs/<이름>-<시각>.json 으로 남긴다 (실패·누락 추적용).
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export type Level = "info" | "warn" | "error";
export interface LogEntry {
  at: string;
  level: Level;
  step: string;
  message: string;
  detail?: unknown;
}

export function createRunLog(name: string) {
  const entries: LogEntry[] = [];
  const startedAt = new Date();
  const counters: Record<string, number> = {};

  function add(level: Level, step: string, message: string, detail?: unknown) {
    entries.push({ at: new Date().toISOString(), level, step, message, detail });
    const line = `[${step}] ${message}`;
    if (level === "error") console.error(`✖ ${line}`);
    else if (level === "warn") console.warn(`⚠ ${line}`);
    else console.log(`· ${line}`);
  }

  return {
    info: (step: string, message: string, detail?: unknown) => add("info", step, message, detail),
    warn: (step: string, message: string, detail?: unknown) => add("warn", step, message, detail),
    error: (step: string, message: string, detail?: unknown) => add("error", step, message, detail),
    count(key: string, n = 1) {
      counters[key] = (counters[key] ?? 0) + n;
    },
    counters,
    entries,
    async save(summary: Record<string, unknown> = {}): Promise<string> {
      const dir = path.resolve(process.cwd(), "logs");
      await mkdir(dir, { recursive: true });
      const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
      const file = path.join(dir, `${name}-${stamp}.json`);
      const warnings = entries.filter((e) => e.level !== "info");
      await writeFile(
        file,
        JSON.stringify(
          { name, startedAt, finishedAt: new Date(), summary, counters, warnings: warnings.length, entries },
          null,
          2,
        ),
      );
      return file;
    },
  };
}
export type RunLog = ReturnType<typeof createRunLog>;
