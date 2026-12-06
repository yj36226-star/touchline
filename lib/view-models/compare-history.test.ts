import { describe, expect, it } from "vitest";
import {
  MAX_RECENT_COMPARES,
  MAX_RECENT_PLAYERS,
  parseRecentCompares,
  parseRecentPlayers,
  pushRecentCompare,
  pushRecentPlayer,
} from "@/components/compare/compareHistory";

describe("선수 비교 기록", () => {
  it("최근 선수: 맨 앞에 넣고 중복 제거, 최대 개수", () => {
    let list: string[] = [];
    for (let i = 0; i < MAX_RECENT_PLAYERS + 3; i++)
      list = pushRecentPlayer(list, `p${i}`);
    expect(list).toHaveLength(MAX_RECENT_PLAYERS);
    expect(pushRecentPlayer(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });
  it("최근 비교: 순서만 바뀐 같은 두 선수는 하나로", () => {
    const x = { a: "a", b: "b", aName: "A", bName: "B", at: 1 };
    const y = { a: "b", b: "a", aName: "B", bName: "A", at: 2 };
    expect(pushRecentCompare([x], y)).toEqual([y]);
    let list: (typeof x)[] = [];
    for (let i = 0; i < MAX_RECENT_COMPARES + 2; i++)
      list = pushRecentCompare(list, { ...x, a: `a${i}`, at: i });
    expect(list).toHaveLength(MAX_RECENT_COMPARES);
  });
  it("깨진 저장값은 빈 목록", () => {
    expect(parseRecentPlayers("{")).toEqual([]);
    expect(parseRecentPlayers(JSON.stringify([1, "a"]))).toEqual(["a"]);
    expect(parseRecentCompares(JSON.stringify([{ a: 1 }]))).toEqual([]);
    expect(parseRecentCompares(null)).toEqual([]);
  });
});
