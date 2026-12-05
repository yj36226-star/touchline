import { describe, expect, it } from "vitest";
import { buildCareerEvents, buildPlayerDetail, buildRecentMatch } from "./build-player";
import { FAKE_CLUB, fakeMatchStat, fakeRecord } from "./__fixtures__/player";

const season = {
  season: "2099/00",
  position: "MID" as const,
  minutes: 1000,
  starts: 11,
  goals: 3,
  assists: 4,
  xg: 2.345,
  xa: 1.5,
  cleanSheets: 2,
  goalsConceded: 10,
  saves: 0,
  snapshotAt: new Date("2026-12-05T05:00:00Z"),
};

describe("buildPlayerDetail", () => {
  it("데이터가 비어 있으면 '정보 없음' 자리(null)와 분석 준비 중(pending)으로 채운다", () => {
    const v = buildPlayerDetail(fakeRecord({ player: { ...fakeRecord().player, birthDate: null, foot: null, currentClub: null, currentClubId: null } }));
    expect(v.profile.age).toBeNull();
    expect(v.profile.footLabel).toBeNull();
    expect(v.profile.club).toBeNull();
    expect(v.profile.photo).toBeNull();
    expect(v.profile.summary.status).toBe("pending");
    expect(v.value.latestTransfer).toBeNull();
    expect(v.value.press).toBeNull();
    expect(v.value.estimate.status).toBe("pending");
    expect(v.keyMetrics).toHaveLength(4);
    expect(v.keyMetrics.every((m) => m.valueText === null)).toBe(true);
    expect(v.keyMetrics.every((m) => m.percentile.status === "pending" && m.insight.status === "pending")).toBe(true);
    expect(v.radar.status).toBe("pending");
    expect(v.scouting.status).toBe("pending");
    expect(v.valueMetrics.status).toBe("pending");
    expect(v.issues).toEqual([]);
    expect(v.recentMatches).toEqual([]);
    expect(v.dataAsOfText).toBeNull();
  });

  it("나이는 현재 시각이 아니라 데이터 스냅숏 기준일로 계산한다", () => {
    const v = buildPlayerDetail(fakeRecord({ season }));
    // 2000-06-15 생 → 2026-12-05 기준 26세
    expect(v.profile.age).toBe(26);
  });

  it("필드 플레이어는 공격포인트·xG·xA·출전시간 실제 기록을 보여준다", () => {
    const v = buildPlayerDetail(fakeRecord({ season, appearances: 12 }));
    expect(v.keyMetrics.map((m) => m.key)).toEqual(["goal_involvements", "xg", "xa", "minutes"]);
    expect(v.keyMetrics[0].valueText).toBe("7");
    expect(v.keyMetrics[1].valueText).toBe("2.35");
    expect(v.keyMetrics[3].valueText).toBe("1,000분");
    expect(v.keyMetrics[3].detail).toContain("12경기");
  });

  it("골키퍼는 선방·클린시트·실점을 보여준다", () => {
    const rec = fakeRecord({ season: { ...season, position: "GK" } });
    rec.player.position = "GK";
    const v = buildPlayerDetail(rec);
    expect(v.keyMetrics.map((m) => m.key)).toEqual(["minutes", "saves", "clean_sheets", "goals_conceded"]);
  });

  it("추정가치는 '시안'으로, 언론 보도는 출처와 함께 최신 값을 쓴다", () => {
    const v = buildPlayerDetail(
      fakeRecord({
        valuations: [
          { type: "press", amount: 10_000_000, amountLow: null, amountHigh: null, currency: "EUR", asOf: new Date("2026-01-01T00:00:00Z"), sourceUrl: "https://example.org/a", sourceName: "가상 매체 A", calcVersion: null },
          { type: "press", amount: 20_000_000, amountLow: null, amountHigh: null, currency: "EUR", asOf: new Date("2026-06-01T00:00:00Z"), sourceUrl: "https://example.org/b", sourceName: "가상 매체 B", calcVersion: null },
          { type: "estimate", amount: 34_000_000, amountLow: 30_000_000, amountHigh: 38_000_000, currency: "EUR", asOf: new Date("2026-06-01T00:00:00Z"), sourceUrl: null, sourceName: null, calcVersion: "v0" },
        ],
      }),
    );
    expect(v.value.press?.amountText).toBe("€20M");
    expect(v.value.press?.source.name).toBe("가상 매체 B");
    expect(v.value.estimate.status).toBe("ready");
    if (v.value.estimate.status === "ready") {
      expect(v.value.estimate.data.rangeText).toBe("€30–38M");
      expect(v.value.estimate.data.isDraft).toBe(true);
    }
  });

  it("이적료가 비공개면 금액 대신 null", () => {
    const v = buildPlayerDetail(
      fakeRecord({
        transfers: [{ date: new Date("2025-07-01T00:00:00Z"), fee: null, currency: null, type: "PERMANENT", sourceUrl: "https://example.org/t", sourceName: "가상 구단 발표", fromClub: { nameKo: "가상 A" }, toClub: { nameKo: "가상 B" } }],
      }),
    );
    expect(v.value.latestTransfer?.feeText).toBeNull();
    expect(v.value.latestTransfer?.source.url).toBe("https://example.org/t");
  });
});

describe("buildCareerEvents", () => {
  const club = (n: string) => ({ nameKo: n, nameEn: n });
  it("바로 이어지는 같은 구단 완전 소속은 하나로 합치고, 임대는 따로 표시한다", () => {
    const ev = buildCareerEvents(
      [
        { startDate: new Date("2016-01-01T00:00:00Z"), startPrecision: 9, endDate: new Date("2017-01-01T00:00:00Z"), endPrecision: 9, type: "PERMANENT", club: club("가상 A") },
        { startDate: new Date("2011-01-01T00:00:00Z"), startPrecision: 9, endDate: new Date("2016-01-01T00:00:00Z"), endPrecision: 9, type: "PERMANENT", club: club("가상 A") },
        { startDate: new Date("2017-07-01T00:00:00Z"), startPrecision: 11, endDate: null, endPrecision: null, type: "LOAN", club: club("가상 B") },
        { startDate: null, startPrecision: null, endDate: null, endPrecision: null, type: "PERMANENT", club: club("날짜 없음") },
      ],
      [],
    );
    expect(ev.map((e) => e.title)).toEqual(["가상 A 입단", "가상 B 임대"]);
    expect(ev[0].dateText).toBe("2011년");
    expect(ev[1].dateText).toBe("2017.07.01");
    expect(ev[1].detail).toBe("현재 소속");
  });
});

describe("buildRecentMatch", () => {
  it("현재 소속 기준으로 상대·홈원정·승패를 정한다", () => {
    const home = buildRecentMatch(fakeMatchStat({ date: "2026-11-29T15:00:00Z", home: true, ours: 2, theirs: 1 }), FAKE_CLUB.id);
    expect(home).toMatchObject({ opponent: "가상 유나이티드", venueLabel: "홈", resultText: "승 2–1", resultKind: "W", dateText: "11.30" });
    const away = buildRecentMatch(fakeMatchStat({ date: "2026-11-22T15:00:00Z", home: false, ours: 0, theirs: 0 }), FAKE_CLUB.id);
    expect(away).toMatchObject({ venueLabel: "원정", resultText: "무 0–0", resultKind: "D" });
  });

  it("소속 구단이 어느 쪽인지 모르면 양 팀 이름과 스코어만 쓴다", () => {
    const r = buildRecentMatch(fakeMatchStat({ date: "2026-11-22T15:00:00Z", home: true, ours: 1, theirs: 3 }), 12345);
    expect(r.opponent).toBe("테스트 FC vs 가상 유나이티드");
    expect(r.resultText).toBe("1–3");
    expect(r.resultKind).toBeNull();
  });

  it("끝나지 않은 경기는 결과 없음", () => {
    const r = buildRecentMatch(fakeMatchStat({ date: "2026-12-30T15:00:00Z", home: true, ours: null, theirs: null }), FAKE_CLUB.id);
    expect(r.resultText).toBeNull();
  });
});
