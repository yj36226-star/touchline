// 범위 확대(빅4 1군 전원 ~110명) 대비: 출전 0분·몇 분뿐인 백업 선수 경계값.
// 원칙: 근거 없는 평가 문장을 만들지 않는다 (CLAUDE.md 9장).
//  - 평가 기준(ratingMinMinutes) 미만: 백분위·강점·약점·평가 문장 없음, 보류 사유만
//  - 평가 기준 ~ 표본 기준 미만: 완화된 문장 + 확신도 low + "표본" 언급
import { describe, expect, it } from "vitest";
import { CTX, matches, pool, statLine } from "./__fixtures__/factories";
import { minMinutesForPool, ratingMinMinutes } from "./config";
import { analyzePlayer, type PlayerAnalysis } from "./index";
import type { Insight, Position } from "./types";

const POSITIONS: Position[] = ["GK", "DEF", "MID", "FWD"];
const RATING_MIN = ratingMinMinutes(CTX.gameweeksPlayed); // 205
const SAMPLE_MIN = minMinutesForPool(CTX.gameweeksPlayed); // 410

/** 평가성 표현 (보류 구간 문장에 나오면 안 된다) */
const JUDGMENT = /상위|하위|최상위|강점|약점|평균보다|평균과 비슷|평균권|결정력이|마무리가 좋/;

function allInsights(a: PlayerAnalysis): Insight[] {
  return [
    a.insights.headline,
    ...a.insights.keyMetrics.map((k) => k.insight),
    ...a.insights.extra,
    a.radar.summary,
    a.report.summary,
    ...a.report.strengths.map((s) => s.insight),
    ...a.report.weaknesses.map((s) => s.insight),
    a.form.insight,
    ...a.recentMatches.map((r) => r.comment),
    a.value.insight,
  ];
}

/** 백업 선수: 출전 minutes 를 한 경기에 몰아서 뛴 경우 (90분당 수치가 가장 크게 튀는 모양) */
function backup(position: Position, minutes: number, o: { goals?: number; xg?: number; saves?: number } = {}) {
  const league = pool(position, 20);
  const player = statLine({
    fplId: 1,
    position,
    minutes,
    starts: 0,
    goals: o.goals ?? 0,
    xg: o.xg ?? 0,
    xgi: o.xg ?? 0,
    saves: o.saves ?? 0,
    goalsConceded: minutes > 0 ? 1 : 0,
  });
  const ms = matches(5, (i) =>
    i === 4 && minutes > 0
      ? { minutes, starts: 0, goals: o.goals ?? 0, xg: o.xg ?? 0, saves: o.saves ?? 0 }
      : { minutes: 0, starts: 0, goalsConceded: null, cleanSheet: null },
  );
  return analyzePlayer({ player, league, ctx: CTX, matches: ms, birthDate: "2005-03-01" });
}

describe("기준값", () => {
  it("13라운드: 평가 기준 205분, 표본 기준 410분", () => {
    expect(RATING_MIN).toBe(205);
    expect(SAMPLE_MIN).toBe(410);
  });
});

describe.each(POSITIONS)("%s 백업 선수", (position) => {
  describe.each([0, 1, 12, 90, RATING_MIN - 1])("출전 %i분 (평가 보류)", (minutes) => {
    const a = backup(position, minutes, { goals: minutes > 0 ? 1 : 0, xg: minutes > 0 ? 0.6 : 0, saves: minutes > 0 ? 3 : 0 });

    it("백분위를 내지 않고 평가 보류 표시", () => {
      expect(a.percentiles.ratingWithheld).toBe(true);
      expect(a.percentiles.metrics.every((m) => m.percentile === null)).toBe(true);
      expect(a.radar.axes.every((x) => x.playerPercentile === null)).toBe(true);
    });

    it("한 줄 요약·카드·방사형 그래프·리포트에 평가 문장이 없다", () => {
      expect(a.insights.headline.id).toBe(minutes === 0 ? "headline.no-minutes" : "headline.withheld");
      for (const k of a.insights.keyMetrics) expect(k.insight.id).toMatch(/\.withheld$/);
      expect(a.insights.extra).toEqual([]);
      expect(a.radar.summary.id).toBe("radar.withheld");
      expect(a.report.strengths).toEqual([]);
      expect(a.report.weaknesses).toEqual([]);
      expect(a.report.summary.id).toBe("summary.withheld");
      const texts = [
        a.insights.headline,
        ...a.insights.keyMetrics.map((k) => k.insight),
        a.radar.summary,
        a.report.summary,
      ].map((i) => i.text);
      for (const t of texts) expect(t).not.toMatch(JUDGMENT);
      expect(a.report.notes.join(" ")).not.toContain("표본 부족: 출전이 쌓이면");
    });

    it("보류 사유는 출전시간 근거와 함께, 확신도 low", () => {
      for (const i of [a.insights.headline, a.radar.summary, a.report.summary]) {
        expect(i.confidence).toBe("low");
        expect(i.tone).toBe("neutral");
        expect(i.evidence.find((e) => e.key === "minutes")?.value).toBe(minutes);
        expect(i.text).toMatch(minutes === 0 ? /출전 기록이 없어/ : /평가 기준\(205분\)/);
      }
    });

    it("추정가치: 지난 시즌 기록 없이는 추정하지 않는다", () => {
      expect(a.valuation.available).toBe(false);
      expect(a.valuation.label).toBe("추정치");
    });
  });

  describe.each([RATING_MIN, 300, SAMPLE_MIN - 1])("출전 %i분 (표본 부족)", (minutes) => {
    const a = backup(position, minutes, { goals: 1, xg: 0.6, saves: 3 });

    it("백분위는 내되 모든 해석은 완화·확신도 low", () => {
      expect(a.percentiles.ratingWithheld).toBe(false);
      expect(a.percentiles.sample.lowSample).toBe(true);
      expect(a.insights.headline.id).toBe("headline.low-sample");
      for (const k of a.insights.keyMetrics) {
        if (k.metric.percentile === null) continue;
        expect(k.insight.confidence).toBe("low");
        expect(k.insight.text).toContain("표본이 적어");
      }
      expect(a.report.summary.text).toContain("표본이 적어");
      expect(a.report.summary.confidence).toBe("low");
      for (const s of [...a.report.strengths, ...a.report.weaknesses]) expect(s.insight.confidence).toBe("low");
    });

    it("추정가치는 범위를 최대 폭까지 넓힌다 (지난 시즌 없음)", () => {
      if (a.valuation.available) expect(a.valuation.spread).toBeGreaterThanOrEqual(0.45);
    });
  });

  it.each([0, 12, RATING_MIN, SAMPLE_MIN])("출전 %i분: 모든 문장에 근거가 있고 깨진 숫자가 없다", (minutes) => {
    const a = backup(position, minutes, { goals: minutes > 0 ? 1 : 0, xg: minutes > 0 ? 0.6 : 0 });
    for (const i of allInsights(a)) {
      expect(i.text.length).toBeGreaterThan(0);
      expect(i.evidence.length).toBeGreaterThan(0);
      const blob = [i.text, ...i.evidence.map((e) => `${e.display} ${e.context ?? ""}`)].join(" ");
      expect(blob).not.toMatch(/NaN|undefined|Infinity|null/);
    }
    if (a.valuation.available) {
      for (const f of a.valuation.factors) expect(f.display).not.toMatch(/NaN|undefined|Infinity/);
      expect(a.valuation.display).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});

describe("0분 선수 경기 기록", () => {
  const a = backup("MID", 0);
  it("최근 경기력은 출전 기록 없음, 경기별 한 줄 평는 '출전하지 않았다' 뿐", () => {
    expect(a.form.insight.id).toBe("form.no-matches");
    expect(a.recentMatches.every((r) => r.comment.text === "출전하지 않았다.")).toBe(true);
  });
  it("가성비 지표는 계산하지 않는다", () => {
    expect(a.value.pointsPerMillion).toBeNull();
  });
});

describe("12분 1골 공격수 (90분당 7.5골)", () => {
  const a = backup("FWD", 12, { goals: 1, xg: 0.4 });
  it("값은 보여 주되 '상위 1%' 같은 백분위·강점 판정을 하지 않는다", () => {
    const goals = a.percentiles.metrics.find((m) => m.key === "goals_p90")!;
    expect(goals.value).toBeCloseTo(7.5);
    expect(goals.percentile).toBeNull();
    expect(a.report.strengths).toEqual([]);
    for (const i of allInsights(a)) expect(i.text).not.toMatch(/상위|강점/);
  });
});

describe("평가 보류 + 지난 시즌 주전", () => {
  it("추정가치는 지난 시즌만으로 내고, 평가 문장은 여전히 보류", () => {
    const league = pool("DEF", 20);
    const player = statLine({ fplId: 1, position: "DEF", minutes: 60 });
    const a = analyzePlayer({
      player,
      league,
      ctx: CTX,
      matches: [],
      birthDate: "2001-05-05",
      pastSeasons: [
        {
          season: "2025/26",
          minutes: 2700,
          starts: 30,
          goals: 2,
          assists: 2,
          xg: 3,
          xa: 2,
          xgi: 5,
          yellowCards: 3,
          redCards: 0,
          cleanSheets: 10,
          goalsConceded: 30,
          saves: 0,
          tackles: 60,
          recoveries: 150,
          clearancesBlocksInterceptions: 120,
          defensiveContribution: 180,
        },
      ],
    });
    expect(a.insights.headline.id).toBe("headline.withheld");
    expect(a.valuation.available).toBe(true);
    if (a.valuation.available) {
      expect(a.valuation.blend.pastWeight).toBe(1);
      expect(a.valuation.evidence.some((e) => e.key === "past_minutes" && e.value === 2700)).toBe(true);
    }
  });
});
