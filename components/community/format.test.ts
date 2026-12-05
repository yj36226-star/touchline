import { describe, expect, it } from "vitest";
import { safeNextPath, authorName, formatDateTime, initialOf, percentileText, pickParam, positiveInt, relativeTime, remainingText } from "./format";

describe("게시판 표시 함수", () => {
  const now = new Date("2026-12-05T03:00:00Z"); // KST 12:00

  it("한국 시간으로 날짜·시각을 쓴다", () => {
    expect(formatDateTime(new Date("2026-12-05T00:12:00Z"))).toBe("2026.12.05 09:12");
    expect(formatDateTime(new Date("2026-12-04T15:30:00Z"))).toBe("2026.12.05 00:30");
  });

  it("상대 시간: 방금·분·시간·일, 7일 넘으면 날짜", () => {
    expect(relativeTime(new Date(now.getTime() - 20_000), now)).toBe("방금 전");
    expect(relativeTime(new Date(now.getTime() - 12 * 60_000), now)).toBe("12분 전");
    expect(relativeTime(new Date(now.getTime() - 3 * 3600_000), now)).toBe("3시간 전");
    expect(relativeTime(new Date(now.getTime() - 2 * 86400_000), now)).toBe("2일 전");
    expect(relativeTime(new Date("2026-11-20T03:00:00Z"), now)).toBe("2026.11.20");
  });

  it("남은 시간", () => {
    expect(remainingText(new Date(now.getTime() + 61 * 3600_000 + 5 * 60_000), now)).toBe("61시간 남음");
    expect(remainingText(new Date(now.getTime() + 40 * 60_000), now)).toBe("40분 남음");
    expect(remainingText(new Date(now.getTime() - 1), now)).toBe("마감");
  });

  it("백분위 문장: 50 이상 상위, 미만 하위, 없으면 null", () => {
    expect(percentileText(95)).toBe("상위 5%");
    expect(percentileText(4)).toBe("하위 4%");
    expect(percentileText(100)).toBe("상위 1%");
    expect(percentileText(0)).toBe("하위 1%");
    expect(percentileText(null)).toBeNull();
  });

  it("글쓴이·아바타", () => {
    expect(authorName({ nickname: "북런던" })).toBe("북런던");
    expect(authorName({ admin: true })).toBe("운영자");
    expect(authorName({ withdrawn: true })).toBe("탈퇴 회원");
    expect(initialOf("bob")).toBe("B");
    expect(initialOf("")).toBe("?");
  });

  it("주소 쿼리: 양의 정수와 허용 목록만", () => {
    expect(positiveInt("12")).toBe(12);
    expect(positiveInt("0")).toBeNull();
    expect(positiveInt("1e3")).toBeNull();
    expect(positiveInt(["7", "8"])).toBe(7);
    expect(positiveInt(undefined)).toBeNull();
    expect(pickParam("likes", ["latest", "likes"] as const, "latest")).toBe("likes");
    expect(pickParam("<script>", ["latest", "likes"] as const, "latest")).toBe("latest");
  });

  it("돌아갈 주소는 사이트 안 경로만", () => {
    expect(safeNextPath("/board/posts/3")).toBe("/board/posts/3");
    expect(safeNextPath("https://evil.example")).toBe("/board");
    expect(safeNextPath("//evil.example")).toBe("/board");
    expect(safeNextPath("/\\evil.example")).toBe("/board");
    expect(safeNextPath("/admin")).toBe("/board");
    expect(safeNextPath(null)).toBe("/board");
  });
});
