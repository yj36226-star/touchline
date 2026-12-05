import { describe, expect, it } from "vitest";
import { matchLine, matches } from "./__fixtures__/factories";
import { changeDirection, compareAroundEvent, compareRecentForm, matchComment, recentMatchTable } from "./form";

describe("changeDirection", () => {
  it("시즌 값의 30% 또는 0.15 중 큰 값 이상 차이만 변화로 본다", () => {
    expect(changeDirection(1, 1.29)).toBe("flat");
    expect(changeDirection(1, 1.3)).toBe("up");
    expect(changeDirection(1, 0.7)).toBe("down");
    expect(changeDirection(0, 0.14)).toBe("flat");
    expect(changeDirection(0, 0.15)).toBe("up");
    expect(changeDirection(null, 1)).toBe("unknown");
  });
});

describe("compareRecentForm", () => {
  it("최근 5경기(출전 경기 기준) vs 시즌, 상승 감지", () => {
    // 10경기: 앞 5경기 무득점, 뒤 5경기 매 경기 1골
    const ms = matches(10, (i) => ({ goals: i >= 5 ? 1 : 0, xg: i >= 5 ? 0.8 : 0.1, xa: 0.1 }));
    const f = compareRecentForm(ms, "FWD");
    expect(f.recent.matches).toBe(5);
    expect(f.recent.goals).toBe(5);
    expect(f.season.matches).toBe(10);
    expect(f.insight.id).toBe("form.up");
    expect(f.insight.tone).toBe("positive");
    expect(f.insight.confidence).toBe("medium");
    expect(f.insight.evidence).toHaveLength(2);
  });
  it("결장(0분) 경기는 빼고 최근 출전 5경기를 쓴다", () => {
    const ms = matches(8, (i) => ({ minutes: i % 2 === 0 ? 0 : 90 }));
    const f = compareRecentForm(ms, "MID");
    expect(f.recent.matches).toBe(4);
    expect(f.season.matches).toBe(4);
  });
  it("입력 순서와 무관", () => {
    const ms = matches(10, (i) => ({ goals: i >= 5 ? 1 : 0 }));
    expect(compareRecentForm([...ms].reverse(), "FWD").recent.goals).toBe(5);
  });
  it("변화 없음", () => {
    const f = compareRecentForm(matches(10, () => ({ goals: 0, xg: 0.3, xa: 0.2 })), "FWD");
    expect(f.insight.id).toBe("form.flat");
  });
  it("최근 출전 270분 미만이면 표본 부족 (경계: 269 / 270)", () => {
    const short = compareRecentForm(matches(3, (i) => ({ minutes: i === 0 ? 89 : 90 })), "MID");
    expect(short.insight.id).toBe("form.low-sample");
    expect(short.insight.confidence).toBe("low");
    const enough = compareRecentForm(matches(3), "MID");
    expect(enough.insight.id).not.toBe("form.low-sample");
  });
  it("출전 기록 없음", () => {
    expect(compareRecentForm([], "DEF").insight.id).toBe("form.no-matches");
    expect(compareRecentForm(matches(3, () => ({ minutes: 0 })), "DEF").insight.id).toBe("form.no-matches");
  });
  it("실점은 낮을수록 좋다: 최근 실점 증가는 하락(부정)", () => {
    const ms = matches(10, (i) => ({ goalsConceded: i >= 5 ? 3 : 0, cleanSheet: i < 5, saves: 2 }));
    const f = compareRecentForm(ms, "GK");
    const gc = f.deltas.find((d) => d.key === "goals_conceded_p90")!;
    expect(gc.direction).toBe("up");
    expect(gc.improved).toBe(false);
  });
  it("경기 데이터 누락(xG null)이면 그 지표 변화는 unknown", () => {
    const f = compareRecentForm(matches(10, (i) => ({ xg: i === 9 ? null : 0.2 })), "FWD");
    expect(f.deltas.find((d) => d.key === "xg_p90")!.direction).toBe("unknown");
  });
});

describe("compareAroundEvent", () => {
  const ms = matches(10, (i) => ({ goals: i >= 4 ? 1 : 0, xg: i >= 4 ? 0.7 : 0.1 }));
  const event = { date: "2026-09-05", type: "manager_change" as const, label: "감독 교체" };

  it("사건 당일 경기는 이후에 포함", () => {
    const e = compareAroundEvent(ms, "FWD", event);
    expect(e.before.matches).toBe(4);
    expect(e.after.matches).toBe(6);
    expect(e.insight.id).toBe("event.up");
    expect(e.insight.text).toContain("단정할 수는 없다");
    expect(e.insight.evidence[0].key).toBe("event");
  });
  it("한쪽 구간 표본이 적으면 비교 보류", () => {
    const e = compareAroundEvent(ms, "FWD", { ...event, date: "2026-09-09" });
    expect(e.after.matches).toBe(2);
    expect(e.insight.id).toBe("event.low-sample");
  });
});

describe("matchComment", () => {
  it("결장", () => {
    expect(matchComment(matchLine({ matchId: 1, date: "2026-09-01", minutes: 0 }), "MID").text).toBe("출전하지 않았다.");
  });
  it("골·도움", () => {
    const c = matchComment(matchLine({ matchId: 1, date: "2026-09-01", goals: 1, assists: 2 }), "FWD");
    expect(c.text).toBe("90분 출전, 1골 2도움.");
    expect(c.tone).toBe("positive");
  });
  it("교체 출전 + 큰 기회 무득점", () => {
    const c = matchComment(matchLine({ matchId: 1, date: "2026-09-01", minutes: 25, starts: 0, xg: 0.62 }), "FWD");
    expect(c.text).toBe("교체로 25분 출전, xG 0.62의 기회에도 무득점.");
  });
  it("골키퍼: 무실점(60분 이상)·선방", () => {
    const c = matchComment(
      matchLine({ matchId: 1, date: "2026-09-01", cleanSheet: true, goalsConceded: 0, saves: 5 }),
      "GK",
    );
    expect(c.text).toBe("90분 출전, 무실점, 선방 5회.");
  });
  it("수비수: 59분 무실점은 무실점으로 치지 않는다, 실점 기록", () => {
    const c = matchComment(matchLine({ matchId: 1, date: "2026-09-01", minutes: 59, cleanSheet: true, goalsConceded: 0 }), "DEF");
    expect(c.text).not.toContain("무실점");
    const c2 = matchComment(matchLine({ matchId: 1, date: "2026-09-01", cleanSheet: false, goalsConceded: 2 }), "DEF");
    expect(c2.text).toBe("90분 출전, 출전 중 2실점.");
  });
  it("수비 기여 가산점 기준 (DEF 10, MID 12)", () => {
    expect(matchComment(matchLine({ matchId: 1, date: "2026-09-01", defensiveContribution: 10 }), "DEF").text).toContain(
      "수비 기여 10회",
    );
    expect(matchComment(matchLine({ matchId: 1, date: "2026-09-01", defensiveContribution: 11 }), "MID").text).not.toContain(
      "수비 기여",
    );
  });
  it("퇴장은 부정 톤, 공격포인트 없음은 공격 포지션에만", () => {
    expect(matchComment(matchLine({ matchId: 1, date: "2026-09-01", redCards: 1 }), "MID").tone).toBe("negative");
    expect(matchComment(matchLine({ matchId: 1, date: "2026-09-01" }), "MID").text).toBe("90분 출전, 공격포인트 없음.");
  });
  it("모든 한 줄 평에 근거(출전시간)가 있다", () => {
    expect(matchComment(matchLine({ matchId: 1, date: "2026-09-01" }), "GK").evidence[0].key).toBe("minutes");
  });
});

describe("recentMatchTable", () => {
  it("결장 포함 최근 5경기, 최신순", () => {
    const t = recentMatchTable(matches(8, (i) => ({ minutes: i === 7 ? 0 : 90 })), "MID");
    expect(t).toHaveLength(5);
    expect(t[0].match.matchId).toBe(8);
    expect(t[0].comment.id).toBe("match.dnp");
    expect(t[4].match.matchId).toBe(4);
  });
  it("경기가 5개보다 적으면 있는 만큼", () => {
    expect(recentMatchTable(matches(2), "MID")).toHaveLength(2);
    expect(recentMatchTable([], "MID")).toHaveLength(0);
  });
});
