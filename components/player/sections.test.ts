// 컴포넌트 렌더링 테스트. 새 의존성 없이 react-dom/server 로 HTML 문자열을 만들어 확인한다.
// 데이터는 모두 가짜 픽스처 (lib/view-models/__fixtures__).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// 엠블럼 "먼저 내린" 목록은 DB(서버 전용)를 읽는 비동기 컴포넌트다. 이 동기 렌더 테스트에서는 내린 것 없는 동기 그리기로 바꿔 끼운다.
vi.mock("@/lib/db/queries/clubs", () => ({ listTakenDownCrestShortNames: async () => [] }));
vi.mock("@/components/ui/primitives", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/components/ui/primitives")>();
  return { ...mod, ClubMark: mod.ClubMarkView };
});

import { buildPlayerDetail } from "@/lib/view-models/build-player";
import { analyzeRecord, NO_ANALYSIS_REASON } from "@/lib/view-models/build-analysis";
import { fakeLeague, fakeMatchStat, fakeRecord, fakeSeason, withFakeAnalysis } from "@/lib/view-models/__fixtures__/player";
import { PlayerSections } from "./sections";
import { PlayerPhoto, ProfileInfo, ValuePanel } from "./ProfileHeader";
import { stackLevels } from "@/components/charts/CareerTimelineChart";

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("데이터가 비어 있는 선수", () => {
  const view = buildPlayerDetail(fakeRecord());
  const page = html(
    createElement("div", null, [
      createElement(PlayerPhoto, { key: 1, profile: view.profile }),
      createElement(ProfileInfo, { key: 2, profile: view.profile }),
      createElement(ValuePanel, { key: 3, value: view.value, compareHref: "/compare" }),
      createElement(PlayerSections, { key: 4, view, compareHref: "/compare" }),
    ]),
  );

  it("깨지지 않고 '정보 없음'(이유 포함)으로 채운다", () => {
    expect(page).toContain("정보 없음");
    expect(page).toContain(NO_ANALYSIS_REASON);
    expect(page).not.toContain("분석 준비 중");
    expect(page).toContain("등록된 이슈 없음");
    expect(page).toContain("경기 기록 정보 없음");
    expect(page).toContain("소속 이력 정보 없음");
  });

  it("사진이 없으면 이니셜 아바타", () => {
    expect(page).toContain("이름 머리글자 그림");
    expect(page).toContain(">TP<");
  });

  it("추정가치 자리에는 항상 '추정치' 라벨", () => {
    expect(page).toContain("추정치");
  });

  it("가상 수치를 지어내지 않는다 (분석 자리에 숫자·백분위 없음)", () => {
    expect(page).not.toContain("상위");
    expect(page).not.toContain("role=\"meter\"");
  });
});

describe("사진·이적·경기 기록이 있는 선수", () => {
  const rec = fakeRecord({
    matchStats: [fakeMatchStat({ date: "2026-11-29T15:00:00Z", home: true, ours: 2, theirs: 1, goals: 1 })],
    transfers: [
      {
        date: new Date("2025-07-01T00:00:00Z"),
        fee: 12_000_000,
        currency: "EUR",
        type: "PERMANENT",
        sourceUrl: "https://example.org/fake-announcement",
        sourceName: "가상 구단 발표",
        fromClub: { nameKo: "가상 A" },
        toClub: { nameKo: "테스트 FC" },
      },
    ],
  });
  rec.player.photo = {
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Fake.jpg",
    author: "가상 촬영자",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Fake.jpg",
  };
  const view = buildPlayerDetail(rec);
  const top = html(
    createElement("div", null, [
      createElement(PlayerPhoto, { key: 1, profile: view.profile }),
      createElement(ValuePanel, { key: 2, value: view.value, compareHref: "/compare" }),
    ]),
  );
  const sections = html(createElement(PlayerSections, { view, compareHref: "/compare" }));

  it("사진 캡션에 촬영자·라이선스·원본 링크", () => {
    expect(top).toContain("가상 촬영자");
    expect(top).toContain("CC BY-SA 4.0");
    expect(top).toContain("https://commons.wikimedia.org/wiki/File:Fake.jpg");
  });

  it("이적료는 날짜와 출처 링크와 함께", () => {
    // 1,200만 유로 → 원 (본문은 원, 발표 금액은 출처 줄에 우리말 단위)
    expect(top).toContain("약 170억 원");
    expect(top).toContain("발표 금액 1,200만 유로");
    expect(top).toContain("환산 · ECB 기준환율 2026-12-04");
    expect(top).not.toMatch(/[€£]/);
    expect(top).toContain("2025.07.01");
    expect(top).toContain("https://example.org/fake-announcement");
    expect(top).toContain('rel="noopener noreferrer"');
  });

  it("최근 경기표는 가로 스크롤 상자 안", () => {
    expect(sections).toContain("overflow-x-auto");
    expect(sections).toContain("승 2–1");
  });
});

describe("분석 결과가 붙으면", () => {
  const view = withFakeAnalysis(buildPlayerDetail(fakeRecord()));
  const out = html(createElement(PlayerSections, { view, compareHref: "/compare" }));

  it("스카우팅 리포트는 카드 아래 '이 판단의 근거' 한 번으로 근거를 모은다", () => {
    expect(out).toContain("가상 강점 1");
    expect(out).toContain("가상 총평");
    expect(out).toContain("이 판단의 근거");
    const scouting = out.slice(out.indexOf('id="scouting"'));
    const card = scouting.slice(0, scouting.indexOf("</section>"));
    expect((card.match(/<details/g) ?? []).length).toBe(1);
  });

  it("포지션 맞춤 지표는 백분위 막대(meter)와 목록 라벨을 갖는다", () => {
    expect(out).toMatch(/<ul[^>]*aria-label="미드필더 맞춤 지표/);
    expect(out).toMatch(/role="meter"[^>]*aria-label="[^"]+ 백분위/);
  });
});

describe("실제 분석 모듈 결과(가상 비교군)를 붙이면", () => {
  const league = fakeLeague();
  const render = (rec: ReturnType<typeof fakeRecord>) => {
    const view = buildPlayerDetail(rec, analyzeRecord(rec, league));
    return html(
      createElement("div", null, [
        createElement(ProfileInfo, { key: 1, profile: view.profile }),
        createElement(ValuePanel, { key: 2, value: view.value, compareHref: "/compare" }),
        createElement(PlayerSections, { key: 3, view, compareHref: "/compare" }),
      ]),
    );
  };

  it("백분위 막대·추정치+시안·계산 방법 링크가 나온다", () => {
    const out = render(fakeRecord({ season: fakeSeason() }));
    expect(out).toContain('role="meter"');
    expect(out).toContain("추정치");
    expect(out).toContain("시안");
    expect(out).toContain('href="/value/method"');
    expect(out).not.toContain("분석 준비 중");
  });

  it("표본이 적으면 '표본 부족' 배지", () => {
    const out = render(fakeRecord({ season: fakeSeason({ minutes: 100 }) }));
    expect(out).toContain("표본 부족");
  });
});

describe("stackLevels", () => {
  it("가까운 마커는 위층으로", () => {
    expect(stackLevels([100, 105, 200, 210, 212])).toEqual([0, 1, 0, 1, 2]);
  });
});
