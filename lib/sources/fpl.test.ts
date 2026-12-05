import { describe, expect, it } from "vitest";
import { fixture } from "./__fixtures__/load";
import { fakeHttp } from "./__fixtures__/fakeHttp";
import {
  bootstrapSchema,
  createFplClient,
  currentGameweek,
  elementSummarySchema,
  eventLiveSchema,
  fplFixtureSchema,
  positionFromElementType,
  seasonFromBootstrap,
} from "./fpl";

describe("FPL 응답 파싱 (픽스처)", () => {
  const boot = bootstrapSchema.parse(fixture("fpl-bootstrap.json"));

  it("bootstrap-static: 선수·구단·라운드", () => {
    expect(boot.teams.map((t) => t.short_name).sort()).toEqual(["ARS", "CHE", "LIV", "MCI", "MUN", "TOT"]);
    const raya = boot.elements.find((e) => e.web_name === "Raya")!;
    expect(raya.code).toBe(154561);
    expect(raya.birth_date).toBe("1995-09-15");
    expect(typeof raya.expected_goals).toBe("number");
  });

  it("xG 문자열을 숫자로 바꾼다", () => {
    const s = elementSummarySchema.parse(fixture("fpl-element-summary.json"));
    expect(s.history[0].expected_goals).toBeTypeOf("number");
    expect(s.history[0].fixture).toBe(1);
  });

  it("fixtures: 끝난 경기와 안 끝난 경기", () => {
    const list = (fixture<unknown[]>("fpl-fixtures.json")).map((f) => fplFixtureSchema.parse(f));
    expect(list[0].finished).toBe(true);
    expect(list[1].finished).toBe(false);
  });

  it("event live", () => {
    const live = eventLiveSchema.parse(fixture("fpl-event-live.json"));
    expect(live.elements.length).toBe(2);
    expect(live.elements[0].explain[0].fixture).toBeTypeOf("number");
  });

  it("시즌 이름과 현재 라운드", () => {
    expect(seasonFromBootstrap(boot)).toBe("2026/27");
    expect(seasonFromBootstrap({ events: [{ id: 1, deadline_time: "2027-01-10T00:00:00Z", finished: false, is_current: false }] })).toBe(
      "2026/27",
    );
    expect(currentGameweek({ events: [] })).toBeNull();
  });

  it("포지션 매핑", () => {
    expect([1, 2, 3, 4].map(positionFromElementType)).toEqual(["GK", "DEF", "MID", "FWD"]);
    expect(() => positionFromElementType(5)).toThrow();
  });
});

describe("FPL 클라이언트", () => {
  it("bootstrap 은 캐시가 유효하면 재호출하지 않는다", async () => {
    const h = fakeHttp([{ body: fixture("fpl-bootstrap.json") }]);
    const fpl = createFplClient(h.cfg);
    await fpl.bootstrap();
    const again = await fpl.bootstrap();
    expect(again.cached).toBe(true);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].url).toBe("https://fantasy.premierleague.com/api/bootstrap-static/");
  });

  it("형식이 바뀐 응답은 거부한다", async () => {
    const h = fakeHttp([{ body: { elements: "nope" } }]);
    await expect(createFplClient(h.cfg).bootstrap()).rejects.toThrow();
  });
});

describe("FPL 호출 간격 (QA 5번)", () => {
  it("실제 호출 사이에는 최소 간격만큼 기다리고, 캐시 적중은 기다리지 않는다", async () => {
    const h = fakeHttp(() => ({ body: fixture("fpl-element-summary.json") }));
    const waits: number[] = [];
    h.cfg.sleep = async (ms) => {
      waits.push(ms);
      h.advance(ms);
    };
    const fpl = createFplClient(h.cfg, 1500);
    await fpl.elementSummary(1);
    await fpl.elementSummary(2);
    h.advance(400);
    await fpl.elementSummary(3);
    await fpl.elementSummary(1); // 캐시 적중
    expect(h.calls).toHaveLength(3);
    expect(waits).toEqual([1500, 1100]);
  });
});
