// 운영자가 DB 에서 "먼저 내린" 엠블럼은 색상 칩으로 바뀌는지 (Phase 9 보충). 그리기 부분(동기)만 확인한다.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/queries/clubs", () => ({ listTakenDownCrestShortNames: async () => [] }));

import { ClubMarkView } from "./primitives";
import { CrestImgView } from "@/components/community/client-parts";

const club = { shortName: "ARS", color: "#EF0107" };

describe("엠블럼 먼저 내리기 → 화면", () => {
  it("내린 목록이 없으면 엠블럼 이미지", () => {
    expect(renderToStaticMarkup(createElement(ClubMarkView, { club, size: 24 }))).toContain('src="/crests/');
  });
  it("내린 구단은 이미지 없이 색상 칩", () => {
    const html = renderToStaticMarkup(createElement(ClubMarkView, { club, size: 24, takenDown: ["ARS"] }));
    expect(html).not.toContain("<img");
    expect(html).toContain("background:#EF0107");
  });
  it("다른 구단을 내려도 이 구단 엠블럼은 그대로", () => {
    expect(renderToStaticMarkup(createElement(ClubMarkView, { club, size: 24, takenDown: ["CHE"] }))).toContain("<img");
  });
  it("게시판 엠블럼(CrestImgView)도 내린 구단은 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(CrestImgView, { shortName: "ARS" }))).toContain("<img");
    expect(renderToStaticMarkup(createElement(CrestImgView, { shortName: "ARS", takenDown: ["ARS"] }))).toBe("");
  });
});
