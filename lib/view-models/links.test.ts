import { describe, expect, it } from "vitest";
import { kstDayRange } from "./links";

describe("kstDayRange", () => {
  it("UTC 16시(= KST 다음 날 01시)는 KST 다음 날 하루", () => {
    const r = kstDayRange(new Date("2026-12-05T16:00:00Z"));
    expect(r.label).toBe("2026.12.06");
    expect(r.fromIso).toBe("2026-12-05T15:00:00.000Z");
    expect(r.toIso).toBe("2026-12-06T15:00:00.000Z");
  });
});
