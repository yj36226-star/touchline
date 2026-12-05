import { describe, expect, it, vi } from "vitest";
import { fakeHttp } from "./__fixtures__/fakeHttp";
import { endpointLabel, fetchJson, fetchText, HttpError, resolveUserAgent } from "./http";

const URL_A = "https://fantasy.premierleague.com/api/bootstrap-static/";

describe("fetchText / fetchJson", () => {
  it("캐시가 유효하면 다시 호출하지 않는다", async () => {
    const h = fakeHttp([{ body: { a: 1 } }]);
    const first = await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 60_000 });
    const second = await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 60_000 });
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.data).toEqual({ a: 1 });
    expect(h.calls).toHaveLength(1);
    expect(h.logs.map((l) => l.cached)).toEqual([false, true]);
  });

  it("캐시가 만료되거나 force 면 새로 받는다", async () => {
    const h = fakeHttp([{ body: { v: 1 } }, { body: { v: 2 } }, { body: { v: 3 } }]);
    await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 1000 });
    h.advance(1001);
    expect((await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 1000 })).data).toEqual({ v: 2 });
    expect((await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 1000, force: true })).data).toEqual({ v: 3 });
    expect(h.calls).toHaveLength(3);
  });

  it("User-Agent 헤더를 붙인다", async () => {
    const h = fakeHttp([{ body: {} }]);
    await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 0 });
    expect((h.calls[0].init?.headers as Record<string, string>)["User-Agent"]).toBe("PlayerLens-test/0");
  });

  it("5xx·429·네트워크 오류는 재시도한다", async () => {
    const h = fakeHttp([{ status: 503 }, new Error("ECONNRESET"), { status: 429 }, { body: { ok: true } }]);
    const r = await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 0, retries: 3 });
    expect(r.data).toEqual({ ok: true });
    expect(h.calls).toHaveLength(4);
  });

  it("4xx(429 제외)는 재시도하지 않는다", async () => {
    const h = fakeHttp([{ status: 404 }]);
    await expect(fetchText(h.cfg, "fpl", URL_A, { ttlMs: 0, retries: 3 })).rejects.toMatchObject({ status: 404 });
    expect(h.calls).toHaveLength(1);
  });

  it("재시도 횟수를 넘으면 HttpError", async () => {
    const h = fakeHttp([{ status: 500 }, { status: 500 }]);
    await expect(fetchText(h.cfg, "fpl", URL_A, { ttlMs: 0, retries: 1 })).rejects.toBeInstanceOf(HttpError);
    expect(h.calls).toHaveLength(2);
  });

  it("시간 초과면 중단하고 상태 0 으로 실패한다", async () => {
    const h = fakeHttp(["hang"]);
    await expect(fetchText(h.cfg, "fpl", URL_A, { ttlMs: 0, retries: 0, timeoutMs: 20 })).rejects.toMatchObject({ status: 0 });
    expect(h.logs[0]).toMatchObject({ status: 0, cached: false });
  });

  it("실패 응답은 캐시하지 않는다", async () => {
    const h = fakeHttp([{ status: 404 }, { body: { ok: 1 } }]);
    await expect(fetchText(h.cfg, "fpl", URL_A, { ttlMs: 60_000, retries: 0 })).rejects.toBeInstanceOf(HttpError);
    expect((await fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 60_000 })).cached).toBe(false);
  });

  it("beforeNetwork 가 throw 하면 호출하지 않는다", async () => {
    const h = fakeHttp([{ body: {} }]);
    await expect(
      fetchText(h.cfg, "api-football", URL_A, {
        ttlMs: 0,
        beforeNetwork: async () => {
          throw new Error("예산 없음");
        },
      }),
    ).rejects.toThrow("예산 없음");
    expect(h.calls).toHaveLength(0);
  });

  it("JSON 이 아니면 HttpError", async () => {
    const h = fakeHttp([{ body: "<html>" }]);
    await expect(fetchJson(h.cfg, "fpl", URL_A, { ttlMs: 0 })).rejects.toThrow("JSON 파싱 실패");
  });
});

describe("resolveUserAgent", () => {
  it("연락처가 SET_ME 면 경고한다 (값은 그대로 쓴다)", () => {
    const warn = vi.fn();
    expect(resolveUserAgent({ HTTP_USER_AGENT: "PlayerLens/0.1 (contact: SET_ME)" }, warn)).toContain("SET_ME");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("값이 없으면 기본값(SET_ME)을 쓴다", () => {
    expect(resolveUserAgent({}, () => {})).toContain("PlayerLens");
  });
});

describe("endpointLabel", () => {
  it("쿼리스트링을 로그에 남기지 않는다", () => {
    expect(endpointLabel("https://v3.football.api-sports.io/fixtures?key=secret&team=42")).toBe(
      "v3.football.api-sports.io/fixtures",
    );
  });
});
