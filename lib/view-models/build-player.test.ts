import { describe, expect, it } from "vitest";
import { KEY_METRICS } from "@/lib/analysis";
import { NO_ANALYSIS_REASON, analyzeRecord } from "./build-analysis";
import { buildCareerBars, buildCareerEvents, buildPlayerDetail, buildRecentMatch, buildSeasonStats } from "./build-player";
import { FAKE_CLUB, fakeLeague, fakeMatchStat, fakeRecord, fakeSeason } from "./__fixtures__/player";

const season = fakeSeason();
const league = fakeLeague();

describe("buildPlayerDetail", () => {
  it("이번 시즌 기록이 없으면 분석 자리를 '정보 없음'(이유 포함)으로 채우고 숫자를 만들지 않는다", () => {
    const rec = fakeRecord({ player: { ...fakeRecord().player, birthDate: null, foot: null, currentClub: null, currentClubId: null } });
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    expect(v.profile.age).toBeNull();
    expect(v.profile.footLabel).toBeNull();
    expect(v.profile.club).toBeNull();
    expect(v.profile.photo).toBeNull();
    expect(v.profile.summary).toEqual({ status: "empty", reason: NO_ANALYSIS_REASON });
    expect(v.value.latestTransfer).toBeNull();
    expect(v.value.press).toBeNull();
    expect(v.value.estimate.status).toBe("empty");
    expect(v.value.estimateDraft).toBe(true);
    expect(v.keyMetrics).toHaveLength(4);
    expect(v.keyMetrics.every((m) => m.valueText === null)).toBe(true);
    expect(v.keyMetrics.every((m) => m.percentile.status === "empty" && m.insight.status === "empty")).toBe(true);
    expect(v.radar.status).toBe("empty");
    expect(v.scouting.status).toBe("empty");
    expect(v.valueMetrics.status).toBe("empty");
    expect(v.recentForm.status).toBe("empty");
    expect(v.sample.insufficient).toBeNull();
    expect(v.issues).toEqual([]);
    expect(v.recentMatches).toEqual([]);
    expect(v.dataAsOfText).toBeNull();
  });

  it("나이는 현재 시각이 아니라 데이터 스냅숏 기준일로 계산한다", () => {
    const v = buildPlayerDetail(fakeRecord({ season }));
    // 2000-06-15 생 → 2026-12-05 기준 26세
    expect(v.profile.age).toBe(26);
  });

  it("국적은 대표팀 기준을 먼저 쓰고, 없으면 시민권", () => {
    const withTeam = fakeRecord();
    withTeam.player.nationalTeam = "가상 대표팀";
    expect(buildPlayerDetail(withTeam).profile).toMatchObject({ nationality: "가상 대표팀", nationalityBasis: "national-team" });
    expect(buildPlayerDetail(fakeRecord()).profile).toMatchObject({ nationality: "가상국", nationalityBasis: "citizenship" });
  });

  it("분석 결과로 핵심 지표 4개(포지션별)·백분위·해석·한 줄 요약을 채운다", () => {
    const rec = fakeRecord({ season, appearances: 12 });
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    expect(v.keyMetrics.map((m) => m.key)).toEqual(KEY_METRICS.MID);
    for (const m of v.keyMetrics) {
      expect(m.valueText).not.toBeNull();
      expect(m.percentile.status).toBe("ready");
      expect(m.insight.status).toBe("ready");
      if (m.insight.status === "ready") expect(m.insight.data.evidence.length).toBeGreaterThan(0);
      if (m.percentile.status === "ready") expect(m.percentile.data.label).toMatch(/^같은 포지션 (상위|하위) \d+%$/);
    }
    expect(v.profile.summary.status).toBe("ready");
    expect(v.sample.insufficient).toBe(false);
    expect(v.sample.poolText).toContain("미드필더");
    expect(v.radar.status).toBe("ready");
    expect(v.scouting.status).toBe("ready");
    if (v.scouting.status === "ready") expect(v.scouting.data.basis.some((b) => b.startsWith("비교군:"))).toBe(true);
  });

  it("골키퍼는 골키퍼 핵심 지표를 쓴다", () => {
    const rec = fakeRecord({ season: fakeSeason({ position: "GK", saves: 30 }) });
    rec.player.position = "GK";
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    expect(v.keyMetrics.map((m) => m.key)).toEqual(KEY_METRICS.GK);
  });

  it("추정가치는 범위 + '시안' + 계산 방법 페이지 링크", () => {
    const rec = fakeRecord({ season });
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    expect(v.value.estimate.status).toBe("ready");
    if (v.value.estimate.status === "ready") {
      expect(v.value.estimate.data.rangeText).toMatch(/^[\d,]+억~[\d,]+억 원$/);
      expect(v.value.estimate.data.isDraft).toBe(true);
      expect(v.value.estimate.data.methodUrl).toBe("/value/method");
      expect(v.value.estimate.data.factors.length).toBeGreaterThan(0);
    }
    expect(v.value.estimateDraft).toBe(true);
  });

  it("추정가치 근거: 지난 시즌 기록을 넘기면 비중으로 섞고, 비중은 곱하는 계수가 아니라고 적는다", () => {
    const past = {
      season: "2098/99",
      minutes: 2500,
      starts: 28,
      goals: 8,
      assists: 6,
      xg: 7.1,
      xa: 5.2,
      xgi: 12.3,
      yellowCards: 3,
      redCards: 0,
      cleanSheets: 8,
      goalsConceded: 30,
      saves: 0,
      tackles: null,
      recoveries: null,
      clearancesBlocksInterceptions: null,
      defensiveContribution: null,
    };
    const without = buildPlayerDetail(fakeRecord({ season }), analyzeRecord(fakeRecord({ season }), league));
    const rec = fakeRecord({ season, pastSeasons: [past] });
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    if (v.value.estimate.status !== "ready" || without.value.estimate.status !== "ready") throw new Error("추정가치 없음");
    const pastFactor = v.value.estimate.data.factors.find((f) => f.metric === "past_season");
    expect(pastFactor?.value).not.toBe("0%");
    expect(pastFactor?.context).toContain("곱하는 계수가 아니라");
    expect(v.value.estimate.data.inputsSummary).toContain("지난 시즌");
    const noPast = without.value.estimate.data.factors.find((f) => f.metric === "past_season");
    expect(noPast?.context).toContain("비중 0%");
  });

  it("출전이 평가 기준 미만이면 백분위 자리에 '출전 부족 (평가 기준 N분)'", () => {
    const rec = fakeRecord({ season: fakeSeason({ minutes: 12, starts: 0, goals: 1, assists: 0, xg: 0.4, xa: 0, xgi: 0.4 }) });
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    for (const m of v.keyMetrics) {
      expect(m.percentile.status).toBe("empty");
      if (m.percentile.status === "empty") expect(m.percentile.reason).toMatch(/^출전 부족 \(평가 기준 [\d,]+분\)$/);
    }
  });

  it("출전 0분 선수도 오류 없이 '정보 없음·표본 부족'", () => {
    const zero = fakeSeason({ minutes: 0, starts: 0, goals: 0, assists: 0, xg: 0, xa: 0, xgi: 0, cleanSheets: 0, goalsConceded: 0, tackles: 0, recoveries: 0, clearancesBlocksInterceptions: 0, defensiveContribution: 0 });
    const rec = fakeRecord({
      season: zero,
      matchStats: [fakeMatchStat({ date: "2026-11-29T15:00:00Z", home: true, ours: 1, theirs: 0, minutes: 0, xg: 0, xa: 0 })],
    });
    const v = buildPlayerDetail(rec, analyzeRecord(rec, league));
    expect(v.sample.insufficient).toBe(true);
    expect(v.keyMetrics.every((m) => m.valueText === null && m.percentile.status === "empty")).toBe(true);
    expect(v.value.estimate.status).toBe("empty");
    expect(v.radar.status).toBe("empty");
    expect(v.recentMatches).toHaveLength(1);
    expect(v.recentMatches[0].comment.status).toBe("ready");
  });

  it("언론 보도는 출처와 함께 최신 값, 추정가치 선은 저장된 추정치가 2개 이상일 때만", () => {
    const est = (asOf: string, amount: number) => ({ type: "estimate" as const, amount, amountLow: amount * 0.8, amountHigh: amount * 1.2, currency: "EUR", asOf: new Date(asOf), sourceUrl: null, sourceName: null, calcVersion: "v0-draft" });
    const press = (asOf: string, amount: number, name: string) => ({ type: "press" as const, amount, amountLow: null, amountHigh: null, currency: "EUR", asOf: new Date(asOf), sourceUrl: `https://example.org/${name}`, sourceName: name, calcVersion: null });
    const one = buildPlayerDetail(fakeRecord({ valuations: [press("2026-01-01T00:00:00Z", 10_000_000, "가상 매체 A"), press("2026-06-01T00:00:00Z", 20_000_000, "가상 매체 B"), est("2026-06-01T00:00:00Z", 30_000_000)] }));
    // 2,000만 유로 × 1,425.57 = 285억 → 10억 원 단위
    expect(one.value.press?.amountText).toBe("약 290억 원");
    expect(one.value.press?.originalText).toBe("2,000만 유로");
    expect(one.value.press?.fxNote).toBe("환산 · ECB 기준환율 2026-12-04");
    expect(one.value.press?.source.name).toBe("가상 매체 B");
    expect(one.career.valueLine.status).toBe("empty");
    const two = buildPlayerDetail(fakeRecord({ valuations: [est("2025-06-01T00:00:00Z", 20_000_000), est("2026-06-01T00:00:00Z", 30_000_000)] }));
    expect(two.career.valueLine.status).toBe("ready");
    // 추정가치 선은 억 원 단위 (3,000만 유로 → 약 427.7억)
    if (two.career.valueLine.status === "ready") expect(two.career.valueLine.data[1].valueEok).toBeCloseTo(427.67, 1);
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

  it("경기별 홈 여부·상대(data)가 있으면 현재 소속보다 우선한다 (시즌 중 이적생)", () => {
    const stat = { ...fakeMatchStat({ date: "2026-09-20T15:00:00Z", home: true, ours: 3, theirs: 0 }), wasHome: true, clubId: FAKE_CLUB.id, opponentClub: { id: 902, nameKo: "가상 유나이티드", shortName: "FKU" } };
    // 지금은 다른 구단(12345) 소속이지만 그 경기는 테스트 FC 의 홈 경기였다
    expect(buildRecentMatch(stat, 12345)).toMatchObject({ opponent: "가상 유나이티드", venueLabel: "홈", resultText: "승 3–0", resultKind: "W" });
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

describe("buildSeasonStats (첫 화면 시즌 타일)", () => {
  it("시즌 기록이 없으면 null", () => {
    expect(buildSeasonStats(fakeRecord())).toBeNull();
  });

  it("FPL 누적 기록을 그대로 옮긴다 (필드 선수: 득점·도움·xG·xA)", () => {
    const v = buildSeasonStats(fakeRecord({ season: fakeSeason({ minutes: 1060, starts: 13, goals: 3, assists: 1, xg: 2.56, xa: 3.36, xgi: 5.92 }), appearances: 13 }));
    expect(v?.season).toBe("2099/00");
    expect(v?.appearancesText).toBe("13경기 출전");
    const byLabel = Object.fromEntries(v!.rows.map((r) => [r.label, r.value]));
    expect(byLabel["출전"]).toBe("1,060분");
    expect(byLabel["득점 · 도움"]).toBe("3 · 1");
    expect(byLabel["xG"]).toBe("2.56");
    expect(byLabel["xGI"]).toBe("5.92");
  });

  it("골키퍼는 무실점·선방·실점", () => {
    const base = fakeRecord();
    const rec = fakeRecord({ player: { ...base.player, position: "GK" }, season: fakeSeason({ position: "GK", cleanSheets: 4, saves: 30, goalsConceded: 12 }) });
    const labels = buildSeasonStats(rec)!.rows.map((r) => r.label);
    expect(labels).toEqual(expect.arrayContaining(["무실점", "선방", "실점"]));
    expect(labels).not.toContain("xG");
  });
});

describe("buildCareerBars (구단별 가로 막대)", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  it("이어지는 같은 구단 완전 소속은 한 막대로 합치고, 임대는 따로, 현재 소속은 끝이 null", () => {
    const bars = buildCareerBars([
      { startDate: d("2015-01-01"), startPrecision: 11, endDate: d("2016-07-01"), endPrecision: 11, type: "PERMANENT", club: { nameKo: "가상 A", nameEn: "A" } },
      { startDate: d("2016-07-01"), startPrecision: 11, endDate: d("2021-08-01"), endPrecision: 11, type: "PERMANENT", club: { nameKo: "가상 A", nameEn: "A" } },
      { startDate: d("2018-07-01"), startPrecision: 11, endDate: d("2019-06-30"), endPrecision: 11, type: "LOAN", club: { nameKo: "가상 B", nameEn: "B" } },
      { startDate: d("2021-08-01"), startPrecision: 11, endDate: null, endPrecision: null, type: "PERMANENT", club: { nameKo: "가상 C", nameEn: "C" } },
      { startDate: null, startPrecision: null, endDate: null, endPrecision: null, type: "PERMANENT", club: { nameKo: "날짜 없음", nameEn: "X" } },
    ]);
    expect(bars.map((b) => [b.club, b.kind])).toEqual([
      ["가상 A", "permanent"],
      ["가상 B", "loan"],
      ["가상 C", "permanent"],
    ]);
    expect(bars[0].periodText).toBe("2015.01.01 ~ 2021.08.01");
    expect(bars[2].end).toBeNull();
    expect(bars[2].periodText).toMatch(/~ 현재$/);
  });
});
