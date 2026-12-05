import { describe, expect, it } from "vitest";
import { AUDIT_ACTIONS } from "@/lib/community/config";
import { REPORT_REASONS } from "@/lib/community/labels";
import { AUDIT_ACTION_LABELS, BOARD_NAME, TARGET_NAME } from "./labels";

describe("운영자 화면 문구", () => {
  it("처리 기록의 모든 동작에 우리말 이름이 있다 (영어 코드가 화면에 나오지 않게)", () => {
    for (const a of AUDIT_ACTIONS) expect(AUDIT_ACTION_LABELS[a], a).toMatch(/[가-힣]/);
  });
  it("대상·게시판 이름이 모두 있다", () => {
    expect(Object.keys(TARGET_NAME).sort()).toEqual(["comment", "post", "rating"]);
    expect(Object.keys(BOARD_NAME).sort()).toEqual(["board", "note", "rating"]);
  });
  it("신고 사유는 6가지 (서버 목록 그대로 씀)", () => {
    expect(REPORT_REASONS.map((r) => r.value)).toEqual(["rumor", "abuse", "privacy", "spam", "personal_info", "other"]);
  });
});
