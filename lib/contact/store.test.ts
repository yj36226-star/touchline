import { describe, expect, it } from "vitest";
import { clientIpFrom, hashIp } from "./store";

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });

describe("IP 해시", () => {
  it("원문 IP 가 남지 않는 64자 해시, 같은 열쇠면 같은 값", () => {
    const a = hashIp("203.0.113.7", "salt-1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("203");
    expect(hashIp("203.0.113.7", "salt-1")).toBe(a);
    expect(hashIp("203.0.113.7", "salt-2")).not.toBe(a);
    expect(hashIp("203.0.113.8", "salt-1")).not.toBe(a);
  });
  it("열쇠를 안 주면 환경 변수 또는 실행 중 무작위 열쇠 (값은 일정)", () => {
    expect(hashIp("1.1.1.1")).toBe(hashIp("1.1.1.1"));
  });
});

describe("clientIpFrom", () => {
  it("x-real-ip 우선, 없으면 x-forwarded-for 첫 값, 없으면 unknown", () => {
    expect(clientIpFrom(h({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }))).toBe("1.2.3.4");
    expect(clientIpFrom(h({ "x-forwarded-for": " 5.6.7.8 , 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIpFrom(h({}))).toBe("unknown");
  });
  it("지나치게 긴 값은 잘라 쓴다", () => {
    expect(clientIpFrom(h({ "x-real-ip": "x".repeat(500) }))).toHaveLength(64);
  });
});
