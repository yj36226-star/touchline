// 테스트용 HTTP 설정: 가짜 fetch + 임시 캐시 폴더 + 메모리 로거. 대기 시간 없음.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defaultHttpConfig, type CallLogger, type HttpClientConfig } from "../http";

export type FakeReply = { status?: number; body?: unknown; headers?: Record<string, string> } | Error | "hang";

export function fakeHttp(replies: FakeReply[] | ((url: string, init?: RequestInit) => FakeReply)) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const logs: Parameters<CallLogger["log"]>[0][] = [];
  let now = Date.UTC(2026, 11, 5, 12, 0, 0);
  const queue = Array.isArray(replies) ? [...replies] : null;
  const cfg: HttpClientConfig = defaultHttpConfig({
    cacheDir: mkdtempSync(path.join(tmpdir(), "pl-http-")),
    userAgent: "PlayerLens-test/0",
    logger: { log: (e) => void logs.push(e) },
    backoffMs: () => 0,
    sleep: async () => {},
    now: () => now,
    fetch: async (url, init) => {
      calls.push({ url, init });
      const r = queue ? queue.shift() : (replies as (u: string, i?: RequestInit) => FakeReply)(url, init);
      if (!r) throw new Error(`예상하지 못한 호출: ${url}`);
      if (r instanceof Error) throw r;
      if (r === "hang") {
        return new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
      }
      const status = r.status ?? 200;
      // 204·304 는 본문을 가질 수 없다 (Response 생성자가 거부)
      const body =
        status === 204 || status === 304
          ? null
          : r.body instanceof Uint8Array
            ? (r.body as Uint8Array<ArrayBuffer>)
            : typeof r.body === "string"
              ? r.body
              : JSON.stringify(r.body ?? {});
      return new Response(body, { status, headers: r.headers });
    },
  });
  return {
    cfg,
    calls,
    logs,
    advance(ms: number) {
      now += ms;
    },
  };
}
