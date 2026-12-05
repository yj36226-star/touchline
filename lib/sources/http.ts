// 외부 API 공통 HTTP 계층: 파일 캐시, 타임아웃, 재시도, User-Agent, 호출 기록.
// CLAUDE.md 12장: 외부 API 호출 코드는 반드시 캐싱하고 재시도·타임아웃을 넣는다.
// 이 모듈은 scripts/ (서버·CI) 에서만 쓴다. 브라우저 번들에 들어가면 바로 에러를 낸다.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

if (typeof window !== "undefined") {
  throw new Error("lib/sources 는 서버 전용입니다. 클라이언트 코드에서 import 하지 마세요.");
}

export type SourceName = "fpl" | "wikidata" | "commons" | "api-football" | "reep" | "premierleague";

/** SourceLog 기록용 콜백. scripts 에서는 DB 에, 테스트에서는 메모리에 남긴다. */
export interface CallLogger {
  log(entry: { source: SourceName; endpoint: string; status: number; cached: boolean }): Promise<void> | void;
}

export const noopLogger: CallLogger = { log: () => {} };

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export interface HttpOptions {
  /** 캐시 유효 시간(ms). 0 이면 캐시를 쓰지 않는다. */
  ttlMs: number;
  /** true 면 캐시가 유효해도 새로 받는다 (경기 후 확정 갱신 등). */
  force?: boolean;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  method?: "GET" | "POST";
  body?: string;
  /** 캐시 키를 URL 대신 직접 지정할 때 (POST 본문이 다른 경우 등). */
  cacheKey?: string;
  /** 네트워크 호출 직전마다(재시도 포함) 불린다. 예산 초과면 여기서 throw 해 호출을 막는다. */
  beforeNetwork?: () => Promise<void>;
}

export interface HttpClientConfig {
  cacheDir: string;
  fetch: FetchLike;
  logger: CallLogger;
  userAgent: string;
  /** 재시도 대기(ms) 계산. 테스트에서 0 으로 바꾼다. */
  backoffMs: (attempt: number) => number;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

const DEFAULT_UA = "PlayerLens/0.1 (contact: SET_ME)";
let uaWarned = false;

/** HTTP_USER_AGENT 를 읽는다. 연락처가 SET_ME 면 경고만 남기고 계속한다 (메인 지시 D). */
export function resolveUserAgent(env: Record<string, string | undefined> = process.env, warn: (m: string) => void = console.warn): string {
  const ua = env.HTTP_USER_AGENT?.trim() || DEFAULT_UA;
  if (ua.includes("SET_ME") && !uaWarned) {
    uaWarned = true;
    warn(
      "[경고] HTTP_USER_AGENT 의 연락처가 아직 SET_ME 입니다. 위키데이터·커먼즈 User-Agent 정책상 실제 연락처(공개 가능한 값)로 바꿔야 합니다. .env.local 을 확인하세요.",
    );
  }
  return ua;
}

export function defaultHttpConfig(overrides: Partial<HttpClientConfig> = {}): HttpClientConfig {
  return {
    cacheDir: path.resolve(process.cwd(), ".cache/http"),
    fetch: (input, init) => fetch(input, init),
    logger: noopLogger,
    userAgent: overrides.userAgent ?? resolveUserAgent(),
    backoffMs: (attempt) => Math.min(30_000, 1_000 * 2 ** attempt),
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    ...overrides,
  };
}

interface CacheEntry {
  url: string;
  fetchedAt: number;
  status: number;
  body: string;
}

function cachePath(cfg: HttpClientConfig, source: SourceName, key: string): string {
  const hash = createHash("sha1").update(key).digest("hex");
  return path.join(cfg.cacheDir, source, `${hash}.json`);
}

async function readCache(file: string): Promise<CacheEntry | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as CacheEntry;
  } catch {
    return null;
  }
}

async function writeAtomic(file: string, data: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}

function isRetryable(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

function retryAfterMs(res: Response): number | null {
  const h = res.headers.get("retry-after");
  if (!h) return null;
  const sec = Number(h);
  if (Number.isFinite(sec)) return Math.min(60_000, sec * 1000);
  return null;
}

/** 캐시 → 네트워크 순으로 텍스트를 받는다. 실패 시 HttpError. */
export async function fetchText(
  cfg: HttpClientConfig,
  source: SourceName,
  url: string,
  opts: HttpOptions,
): Promise<{ body: string; cached: boolean; fetchedAt: number }> {
  const endpoint = endpointLabel(url);
  const file = cachePath(cfg, source, opts.cacheKey ?? url);

  if (opts.ttlMs > 0 && !opts.force) {
    const hit = await readCache(file);
    if (hit && cfg.now() - hit.fetchedAt < opts.ttlMs) {
      await cfg.logger.log({ source, endpoint, status: hit.status, cached: true });
      return { body: hit.body, cached: true, fetchedAt: hit.fetchedAt };
    }
  }

  const retries = opts.retries ?? 3;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    await opts.beforeNetwork?.();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status = 0;
    try {
      const res = await cfg.fetch(url, {
        method: opts.method ?? "GET",
        body: opts.body,
        headers: { "User-Agent": cfg.userAgent, Accept: "application/json", ...opts.headers },
        signal: controller.signal,
      });
      status = res.status;
      // 실제 네트워크 호출은 성공·실패 모두 기록한다 (API 예산 추적).
      await cfg.logger.log({ source, endpoint, status, cached: false });
      if (res.ok) {
        const body = await res.text();
        const fetchedAt = cfg.now();
        if (opts.ttlMs > 0) {
          await writeAtomic(file, JSON.stringify({ url: redactUrl(url), fetchedAt, status, body } satisfies CacheEntry));
        }
        return { body, cached: false, fetchedAt };
      }
      lastError = new HttpError(`${source} ${endpoint} → HTTP ${status}`, status, url);
      if (!isRetryable(status) || attempt === retries) break;
      await cfg.sleep(retryAfterMs(res) ?? cfg.backoffMs(attempt));
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (status === 0) await cfg.logger.log({ source, endpoint, status: 0, cached: false });
      const reason = controller.signal.aborted ? `시간 초과(${timeoutMs}ms)` : String(err);
      lastError = new HttpError(`${source} ${endpoint} → ${reason}`, 0, url);
      if (attempt === retries) break;
      await cfg.sleep(cfg.backoffMs(attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

export async function fetchJson<T = unknown>(
  cfg: HttpClientConfig,
  source: SourceName,
  url: string,
  opts: HttpOptions,
): Promise<{ data: T; cached: boolean; fetchedAt: number }> {
  const { body, cached, fetchedAt } = await fetchText(cfg, source, url, opts);
  try {
    return { data: JSON.parse(body) as T, cached, fetchedAt };
  } catch {
    throw new HttpError(`${source} ${endpointLabel(url)} → JSON 파싱 실패`, 200, url);
  }
}

export interface BinaryResult {
  /** 200 = 새 내용, 304 = 바뀌지 않음(조건부 요청) */
  status: 200 | 304;
  bytes: Uint8Array | null;
  contentType: string | null;
  etag: string | null;
  lastModified: string | null;
}

/**
 * 이미지 같은 바이너리를 받는다 (구단 엠블럼). 캐시 파일을 쓰지 않는다: 호출하는 쪽이 저장 위치와
 * 바뀜 판단(etag·Last-Modified 조건부 요청, 해시 비교)을 맡는다. 타임아웃·재시도·User-Agent·호출 기록은 fetchText 와 같다.
 */
export async function fetchBinary(
  cfg: HttpClientConfig,
  source: SourceName,
  url: string,
  opts: Pick<HttpOptions, "timeoutMs" | "retries" | "beforeNetwork"> & {
    etag?: string | null;
    lastModified?: string | null;
    maxBytes?: number;
  } = {},
): Promise<BinaryResult> {
  const endpoint = endpointLabel(url);
  const retries = opts.retries ?? 3;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const maxBytes = opts.maxBytes ?? 2 * 1024 * 1024;
  const headers: Record<string, string> = { "User-Agent": cfg.userAgent, Accept: "image/svg+xml,image/png,image/*;q=0.8" };
  if (opts.etag) headers["If-None-Match"] = opts.etag;
  if (opts.lastModified) headers["If-Modified-Since"] = opts.lastModified;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    await opts.beforeNetwork?.();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status = 0;
    try {
      const res = await cfg.fetch(url, { method: "GET", headers, signal: controller.signal });
      status = res.status;
      await cfg.logger.log({ source, endpoint, status, cached: false });
      const meta = {
        contentType: res.headers.get("content-type"),
        etag: res.headers.get("etag"),
        lastModified: res.headers.get("last-modified"),
      };
      if (status === 304) return { status: 304, bytes: null, ...meta };
      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength === 0) throw new HttpError(`${source} ${endpoint} → 빈 응답`, status, url);
        if (bytes.byteLength > maxBytes) throw new HttpError(`${source} ${endpoint} → 파일이 너무 큼(${bytes.byteLength}B)`, status, url);
        return { status: 200, bytes, ...meta };
      }
      lastError = new HttpError(`${source} ${endpoint} → HTTP ${status}`, status, url);
      if (!isRetryable(status) || attempt === retries) break;
      await cfg.sleep(retryAfterMs(res) ?? cfg.backoffMs(attempt));
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (status === 0) await cfg.logger.log({ source, endpoint, status: 0, cached: false });
      const reason = controller.signal.aborted ? `시간 초과(${timeoutMs}ms)` : String(err);
      lastError = new HttpError(`${source} ${endpoint} → ${reason}`, 0, url);
      if (attempt === retries) break;
      await cfg.sleep(cfg.backoffMs(attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

/**
 * 큰 공개 데이터 파일(reep CSV 등)을 캐시 파일로 내려받는다. 캐시가 유효하면 받지 않는다.
 * 반환값은 로컬 파일 경로.
 */
export async function fetchToFile(
  cfg: HttpClientConfig,
  source: SourceName,
  url: string,
  fileName: string,
  opts: Pick<HttpOptions, "ttlMs" | "force" | "timeoutMs" | "retries">,
): Promise<{ file: string; cached: boolean }> {
  const file = path.join(cfg.cacheDir, source, fileName);
  if (!opts.force) {
    try {
      const s = await stat(file);
      if (cfg.now() - s.mtimeMs < opts.ttlMs) {
        await cfg.logger.log({ source, endpoint: endpointLabel(url), status: 200, cached: true });
        return { file, cached: true };
      }
    } catch {
      // 캐시 없음
    }
  }
  const { body } = await fetchText(cfg, source, url, { ...opts, ttlMs: 0, headers: { Accept: "*/*" } });
  await writeAtomic(file, body);
  return { file, cached: false };
}

/** 로그·캐시에 남길 엔드포인트 이름. 쿼리스트링의 키 값은 지운다. */
export function endpointLabel(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url.slice(0, 200);
  }
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) {
      if (/key|token|secret/i.test(k)) u.searchParams.set(k, "REDACTED");
    }
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * 같은 소스로 가는 실제 네트워크 호출 사이에 최소 간격을 둔다 (캐시 적중은 기다리지 않음).
 * HttpOptions.beforeNetwork 에 넘겨 쓴다. 공식 개방 API 가 아닌 FPL·요청 제한이 있는 위키데이터용.
 */
export function createThrottle(cfg: Pick<HttpClientConfig, "now" | "sleep">, minIntervalMs: number) {
  let last = Number.NEGATIVE_INFINITY;
  return async () => {
    const wait = last + minIntervalMs - cfg.now();
    if (wait > 0) await cfg.sleep(wait);
    last = cfg.now();
  };
}
