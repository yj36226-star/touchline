import { describe, expect, it } from "vitest";
import { ValuationType, IssueStatus } from "./generated/enums";

// Phase 0 스모크: 스키마의 핵심 enum 이 7장 정의와 맞는지 확인한다.
describe("DB 스키마 enum", () => {
  it("Valuation 유형은 press 와 estimate 두 가지다", () => {
    expect(Object.values(ValuationType).sort()).toEqual(["estimate", "press"]);
  });

  it("Issue 상태는 ongoing 과 closed 두 가지다", () => {
    expect(Object.values(IssueStatus).sort()).toEqual(["closed", "ongoing"]);
  });
});
