// 이슈 모음 보기 모델. 가상 이슈(실제 사실 아님)로 거르기·정렬·빈 상태를 확인한다.
import { describe, expect, it } from "vitest";
import {
  buildIssuesPage,
  issuesHref,
  parseIssueFilter,
  type IssueRecordWithPlayer,
} from "./issues";

const ARS = {
  id: 1,
  nameKo: "아스널",
  nameEn: "Arsenal",
  shortName: "ARS",
  color: "#EF0107",
};
const TOT = {
  id: 19,
  nameKo: "토트넘 홋스퍼",
  nameEn: "Spurs",
  shortName: "TOT",
  color: "#132257",
};

function issue(
  slug: string,
  date: string,
  status: "ongoing" | "closed",
  club: typeof ARS | null,
): IssueRecordWithPlayer {
  return {
    date: new Date(`${date}T00:00:00Z`),
    title: `가상 이슈 ${slug} ${date}`,
    summary: "가상 요약",
    status,
    outcome: null,
    sourceUrl: "https://example.com/fake",
    sourceName: "가상 출처",
    player: {
      slug,
      nameKo: `가상 선수 ${slug}`,
      nameEn: slug,
      currentClub: club,
    },
  };
}

const RECORDS = [
  issue("a", "2099-01-10", "ongoing", ARS),
  issue("b", "2099-03-01", "closed", ARS),
  issue("c", "2099-02-01", "closed", TOT),
  issue("d", "2099-04-01", "ongoing", null),
];

describe("이슈 거르기 주소", () => {
  it("모르는 값은 무시", () => {
    expect(
      parseIssueFilter({ club: "nope", status: "rumor", sort: "x" }),
    ).toEqual({ club: null, status: null, sort: "new", page: 1 });
    expect(
      parseIssueFilter({
        club: "tottenham-hotspur",
        status: "closed",
        sort: "old",
      }),
    ).toEqual({ club: "tottenham-hotspur", status: "closed", sort: "old", page: 1 });
  });
  it("기본값은 주소에서 뺀다", () => {
    expect(issuesHref({ club: null, status: null, sort: "new" })).toBe(
      "/issues",
    );
    expect(
      issuesHref({ club: "arsenal", status: "ongoing", sort: "old" }),
    ).toBe("/issues?club=arsenal&status=ongoing&sort=old");
  });
});

describe("buildIssuesPage", () => {
  it("전체: 최신순, 상태 배지 라벨·선수 링크·구단 칩", () => {
    const v = buildIssuesPage(RECORDS, {
      club: null,
      status: null,
      sort: "new",
    });
    expect(v.items.map((i) => i.player.slug)).toEqual(["d", "b", "c", "a"]);
    expect(v.items[1].issue).toMatchObject({
      statusLabel: "종결",
      dateText: "2099.03.01",
      source: { url: "https://example.com/fake" },
    });
    expect(v.items[1].player.club?.href).toBe("/clubs/arsenal");
    expect(v.items[0].player.club).toBeNull();
    expect(v.filtered).toBe(false);
    expect(v.clubOptions).toHaveLength(7);
  });

  it("오래된 순", () => {
    const v = buildIssuesPage(RECORDS, {
      club: null,
      status: null,
      sort: "old",
    });
    expect(v.items.map((i) => i.player.slug)).toEqual(["a", "c", "b", "d"]);
  });

  it("구단 + 상태 거르기, 선택지별 건수", () => {
    const v = buildIssuesPage(RECORDS, {
      club: "arsenal",
      status: "ongoing",
      sort: "new",
    });
    expect(v.items.map((i) => i.player.slug)).toEqual(["a"]);
    expect(v.summaryText).toBe("아스널 · 진행 중 · 1건 · 최신순");
    expect(v.clubOptions.find((o) => o.label === "전체 구단")?.count).toBe(2);
    expect(v.statusOptions.find((o) => o.label === "종결")?.count).toBe(1);
    expect(v.clubOptions.find((o) => o.current)?.label).toBe("아스널");
    expect(v.resetHref).toBe("/issues");
  });

  it("조건에 맞는 이슈 0건, 전체 0건", () => {
    expect(
      buildIssuesPage(RECORDS, { club: "chelsea", status: null, sort: "new" })
        .items,
    ).toEqual([]);
    const empty = buildIssuesPage([], {
      club: null,
      status: null,
      sort: "new",
    });
    expect(empty.total).toBe(0);
    expect(empty.summaryText).toBe("0건 · 최신순");
  });
});

describe("오래된 진행 중 이슈", () => {
  it("90일 넘게 소식 없는 진행 중만 stale, 종결은 아무리 오래돼도 아님", () => {
    const now = new Date("2099-06-01T00:00:00Z");
    const v = buildIssuesPage(RECORDS, parseIssueFilter({}), now);
    const by = Object.fromEntries(v.items.map((i) => [i.player.slug, i.stale]));
    // a: 2099-01-10 진행 중(141일) → stale, d: 2099-04-01 진행 중(61일) → 아님, b·c 종결 → 아님
    expect(by).toEqual({ a: true, b: false, c: false, d: false });
  });
});

describe("이슈 쪽 나누기 (10개씩)", () => {
  const many = Array.from({ length: 23 }, (_, i) =>
    issue(`p${i}`, `2099-01-${String(i + 1).padStart(2, "0")}`, "closed", ARS),
  );
  it("10개씩 자르고 쪽 링크·이전/다음을 만든다", () => {
    const v1 = buildIssuesPage(many, parseIssueFilter({}));
    expect(v1.items).toHaveLength(10);
    expect(v1.pagination.totalPages).toBe(3);
    expect(v1.pagination.prevHref).toBeNull();
    expect(v1.pagination.nextHref).toBe("/issues?page=2");
    expect(v1.summaryText).toContain("23건");
    const v3 = buildIssuesPage(many, parseIssueFilter({ page: "3" }));
    expect(v3.items).toHaveLength(3);
    expect(v3.pagination.nextHref).toBeNull();
    expect(v3.pagination.pages.find((p) => p.current)?.n).toBe(3);
  });
  it("범위를 넘는 쪽·이상한 값은 끝 쪽·1쪽으로", () => {
    expect(
      buildIssuesPage(many, parseIssueFilter({ page: "99" })).pagination.page,
    ).toBe(3);
    expect(parseIssueFilter({ page: "abc" }).page).toBe(1);
    expect(parseIssueFilter({ page: "0" }).page).toBe(1);
  });
  it("거르기·정렬을 바꾸는 링크는 1쪽으로 돌아간다", () => {
    const v = buildIssuesPage(many, parseIssueFilter({ page: "2" }));
    expect(v.sortOptions.every((o) => !o.href.includes("page="))).toBe(true);
    expect(v.statusOptions.every((o) => !o.href.includes("page="))).toBe(true);
  });
});
