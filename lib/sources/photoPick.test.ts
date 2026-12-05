import { describe, expect, it } from "vitest";
import { fixture } from "./__fixtures__/load";
import { fakeHttp } from "./__fixtures__/fakeHttp";
import { createPhotoCandidateClient, parseCandidatePages, type CandidateFile } from "./commons";
import {
  clubAliasesFromName,
  evaluateCandidate,
  looksLikePerson,
  mentions,
  parseTakenDate,
  pickPhoto,
  shortlistCandidates,
  chooseSubcategories,
  type PickContext,
} from "./photoPick";

const ctx: PickContext = {
  playerName: "Bukayo Saka",
  ownCategory: "Bukayo Saka",
  categoryFromWikidata: true,
  currentClubAliases: ["Arsenal"],
  formerClubAliases: [],
  joinedAt: new Date(Date.UTC(2018, 6, 1)),
  today: new Date(Date.UTC(2026, 11, 5)),
};

function file(over: Partial<CandidateFile> & { fileName: string }): CandidateFile {
  return {
    width: 1200,
    height: 1600,
    mime: "image/jpeg",
    rawLicense: "CC BY-SA 4.0",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    author: "Someone",
    imageUrl: "https://upload.wikimedia.org/x.jpg",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:X.jpg",
    dateTaken: null,
    categories: [],
    description: "",
    hasMeta: true,
    ...over,
  };
}

const pages = [
  ...parseCandidatePages(fixture("commons-category-page1.json")).files,
  ...parseCandidatePages(fixture("commons-category-page2.json")).files,
];
const byName = (n: string) => pages.find((f) => f.fileName === n)!;

describe("후보 응답 파싱 (픽스처: 실제 커먼즈 응답 일부)", () => {
  it("파일 이름·크기·라이선스·카테고리·촬영일을 읽는다", () => {
    const f = byName("1 bukayo saka arsenal 2025 (cropped).jpg");
    expect(f.width).toBe(2715);
    expect(f.license).toBe("CC BY-SA 4.0");
    expect(f.categories).toContain("Bukayo Saka");
    expect(f.dateTaken).toMatch(/^2025-07-23/);
    expect(f.imageUrl).not.toContain("utm_");
    expect(f.sourcePageUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  });

  it("다음 쪽 정보(continue)를 돌려준다", () => {
    expect(parseCandidatePages(fixture("commons-category-page1.json")).continueParams).toMatchObject({ gcmcontinue: expect.any(String) });
    expect(parseCandidatePages(fixture("commons-category-page2.json")).continueParams).toBeNull();
  });
});

describe("카테고리 파일 조회 (가짜 HTTP)", () => {
  it("continue 를 따라 두 쪽을 받고, 두 번째 요청에 gcmcontinue 를 넘긴다", async () => {
    const h = fakeHttp([{ body: fixture("commons-category-page1.json") }, { body: fixture("commons-category-page2.json") }]);
    const client = createPhotoCandidateClient(h.cfg, 0);
    const files = await client.categoryFiles("Bukayo_Saka");
    expect(files).toHaveLength(8);
    expect(h.calls).toHaveLength(2);
    const u1 = new URL(h.calls[0].url);
    expect(u1.hostname).toBe("commons.wikimedia.org");
    expect(u1.pathname).toBe("/w/api.php");
    expect(u1.searchParams.get("gcmtitle")).toBe("Category:Bukayo Saka");
    expect(u1.searchParams.get("gcmtype")).toBe("file");
    expect(new URL(h.calls[1].url).searchParams.get("gcmcontinue")).toBe("timestamp|20230101000000|123");
    expect((h.calls[0].init?.headers as Record<string, string>)["User-Agent"]).toBe("Touchline-test/0");
  });

  it("두 번째 실행은 캐시를 쓴다 (네트워크 호출 없음)", async () => {
    const h = fakeHttp([{ body: fixture("commons-category-page2.json") }]);
    const client = createPhotoCandidateClient(h.cfg, 0);
    await client.categoryFiles("Bukayo Saka");
    await client.categoryFiles("Bukayo Saka");
    expect(h.calls).toHaveLength(1);
  });

  it("maxFiles 를 넘으면 더 받지 않는다", async () => {
    const h = fakeHttp([{ body: fixture("commons-category-page1.json") }]);
    const files = await createPhotoCandidateClient(h.cfg, 0).categoryFiles("Bukayo Saka", { maxFiles: 3 });
    expect(files).toHaveLength(3);
    expect(h.calls).toHaveLength(1);
  });
});

describe("가벼운 목록 응답 (prop=categories)", () => {
  const listPage = (pages: unknown[], cont?: Record<string, string>) => ({ ...(cont ? { continue: cont } : {}), query: { pages } });
  const img = { url: "https://upload.wikimedia.org/a.jpg", thumburl: "https://upload.wikimedia.org/t.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg", width: 1000, height: 1500, mime: "image/jpeg" };

  it("카테고리가 다음 응답으로 이어지면 합친다", async () => {
    const h = fakeHttp([
      { body: listPage([{ title: "File:A.jpg", imageinfo: [img], categories: [{ title: "Category:Bukayo Saka" }] }], { clcontinue: "1|x", continue: "||" }) },
      { body: listPage([{ title: "File:A.jpg", categories: [{ title: "Category:Mason Mount" }] }]) },
    ]);
    const files = await createPhotoCandidateClient(h.cfg, 0).categoryFiles("Bukayo Saka");
    expect(files).toHaveLength(1);
    expect(files[0].categories).toEqual(["Bukayo Saka", "Mason Mount"]);
    expect(files[0].hasMeta).toBe(false);
    expect(files[0].license).toBeNull();
  });

  it("목록에서 추릴 때는 라이선스를 보지 않고, 여러 명 사진은 뺀다", () => {
    const lite = (fileName: string, categories: string[]) => ({ ...file({ fileName, categories }), license: null, author: null, hasMeta: false });
    const list = [lite("Bukayo Saka Arsenal 2025 (cropped).jpg", ["Bukayo Saka"]), lite("Saka and Mount 2025.jpg", ["Bukayo Saka", "Mason Mount"])];
    expect(shortlistCandidates(list, ctx).map((f) => f.fileName)).toEqual(["Bukayo Saka Arsenal 2025 (cropped).jpg"]);
  });
});

describe("촬영일 읽기", () => {
  it.each([
    [{ dateTaken: "2025-07-23 21:10:56", fileName: "a.jpg", categories: [] }, "2025-07-23", "day"],
    [{ dateTaken: null, fileName: "Bukayo Saka England v Ghana 23 June 2026-057.jpg", categories: [] }, "2026-06-23", "day"],
    [{ dateTaken: null, fileName: "Morgan Rogers England v Panama 27 June 26-144.jpg", categories: [] }, "2026-06-27", "day"],
    [{ dateTaken: "circa 2019", fileName: "a.jpg", categories: [] }, "2019-07-01", "year"],
  ])("%o", (f, iso, precision) => {
    const d = parseTakenDate(f);
    expect(d?.date.toISOString().slice(0, 10)).toBe(iso);
    expect(d?.precision).toBe(precision);
  });

  it("날짜가 없으면 null", () => {
    expect(parseTakenDate({ dateTaken: null, fileName: "Saka.jpg", categories: ["Bukayo Saka"] })).toBeNull();
  });
});

describe("판별 보조", () => {
  it("구단 이름은 단어 경계·악센트 무시로 찾는다", () => {
    expect(mentions("Arsenal v AC Milan, 23 July 2025", ["Arsenal"])).toBe(true);
    expect(mentions("Arsenalfans", ["Arsenal"])).toBe(false);
    expect(mentions("Martin Ødegaard", ["Martin Odegaard"])).toBe(true);
  });

  it("사람 이름 카테고리와 그 밖을 구분한다", () => {
    expect(looksLikePerson("Mason Mount")).toBe(true);
    expect(looksLikePerson("Gabriel Jesus in 2023")).toBe(true);
    expect(looksLikePerson("Nick Pope (association football player)")).toBe(true);
    expect(looksLikePerson("Virgil van Dijk")).toBe(true);
    expect(looksLikePerson("Self-published work")).toBe(false);
    expect(looksLikePerson("Personality rights warning")).toBe(false);
    expect(looksLikePerson("Arsenal v AC Milan, 23 July 2025")).toBe(false);
    expect(looksLikePerson("Arsenal F.C. players")).toBe(false);
    expect(looksLikePerson("England")).toBe(false);
  });

  it("구단 영어 이름에서 F.C. 같은 꼬리를 뗀다", () => {
    expect(clubAliasesFromName("Brighton & Hove Albion F.C.")).toEqual(["Brighton & Hove Albion"]);
    expect(clubAliasesFromName("Real Madrid CF")).toEqual(["Real Madrid"]);
    expect(clubAliasesFromName("S.L. Benfica")).toEqual(["Benfica"]);
    expect(clubAliasesFromName("AC")).toEqual([]);
  });
});

describe("후보 점수", () => {
  it("현재 구단·입단 이후·잘라 낸 세로 사진은 확실한 현재 구단 사진", () => {
    const c = evaluateCandidate(byName("1 bukayo saka arsenal 2025 (cropped).jpg"), ctx);
    expect(c.eligible).toBe(true);
    expect(c.features.currentClubConfirmed).toBe(true);
    expect(c.features.singlePerson).toBe(true);
    expect(c.features.otherPeople).toBe(0);
  });

  it("국가대표 경기 사진은 감점되고 현재 구단 사진이 아니다", () => {
    const c = evaluateCandidate(byName("Bukayo Saka England v Ghana 23 June 2026-057 (cropped).jpg"), ctx);
    expect(c.features.nationalTeam).toBe(true);
    expect(c.features.currentClubConfirmed).toBe(false);
  });

  it("다른 선수가 함께 찍힌 사진은 여러 명으로 본다", () => {
    const c = evaluateCandidate(byName("Jurrien Timber Celebrates.jpg"), ctx);
    expect(c.features.multiplePeople).toBe(true);
    expect(c.features.singlePerson).toBe(false);
  });

  it("너무 작은 사진은 뺀다", () => {
    const c = evaluateCandidate(byName("Bukayo Saka 2022-11-21 1.jpg"), ctx);
    expect(c.eligible).toBe(false);
    expect(c.excludedReason).toMatch(/너무 작음/);
  });

  it("허용되지 않은 라이선스·촬영자 없음·로고는 뺀다", () => {
    expect(evaluateCandidate(file({ fileName: "a.jpg", license: null, rawLicense: "CC BY-NC 2.0" }), ctx).excludedReason).toMatch(/라이선스/);
    expect(evaluateCandidate(file({ fileName: "a.jpg", author: null }), ctx).excludedReason).toMatch(/촬영자/);
    expect(evaluateCandidate(file({ fileName: "Arsenal FC logo.png", mime: "image/png" }), ctx).excludedReason).toMatch(/사람 사진/);
    expect(evaluateCandidate(file({ fileName: "a.svg", mime: "image/svg+xml" }), ctx).excludedReason).toMatch(/형식/);
  });

  it("입단 전에 찍힌 현재 구단 이름 사진(상대 팀으로 뛴 경기)은 인정하지 않고 예전 구단이면 감점", () => {
    const c = evaluateCandidate(
      file({ fileName: "Brighton v Arsenal 2022 (cropped).jpg", dateTaken: "2022-03-01" }),
      { ...ctx, joinedAt: new Date(Date.UTC(2024, 6, 1)), formerClubAliases: ["Brighton & Hove Albion", "Brighton"] },
    );
    expect(c.features.clubMentioned).toBe(true);
    expect(c.features.currentClubConfirmed).toBe(false);
    expect(c.features.formerClub).toBe(true);
  });

  it("유소년 경기는 감점", () => {
    expect(evaluateCandidate(file({ fileName: "Arsenal U21 v Chelsea U21 2019.jpg" }), ctx).features.youth).toBe(true);
  });
});

describe("사진 고르기", () => {
  const p18National = byName("Bukayo Saka England v Ghana 23 June 2026-057 (cropped).jpg");

  it("지금 사진이 국가대표 사진이면 확실한 현재 구단 사진으로 바꾼다", () => {
    const r = pickPhoto(p18National, pages, ctx);
    expect(r.kind).toBe("switch");
    expect(r.chosen?.features.currentClubConfirmed).toBe(true);
    expect(r.chosen?.features.singlePerson).toBe(true);
    expect(r.chosen?.file.fileName).toBe("1 bukayo saka arsenal 2025 (cropped).jpg");
  });

  it("확실한 후보가 없으면 지금 사진을 유지한다", () => {
    const onlyGroup = pages.filter((f) => /Timber|training|Newcastle/.test(f.fileName));
    const r = pickPhoto(p18National, onlyGroup, ctx);
    expect(r.kind).toBe("keep");
    expect(r.chosen?.file.fileName).toBe(p18National.fileName);
  });

  it("지금 사진이 이미 현재 구단 사진이고 차이가 작으면 유지", () => {
    const current = byName("RC Lens - Arsenal FC (03-10-2023) 16 (cropped).jpg");
    const r = pickPhoto(current, pages, ctx);
    // 2025년 사진이 최근 가산으로 높지만 차이가 switchMargin 보다 작으면 유지, 크면 교체: 어느 쪽이든 현재 구단 사진이어야 한다
    expect(r.chosen?.features.currentClubConfirmed).toBe(true);
  });

  it("이름으로 짐작한 카테고리면 현재 구단 근거 없이 채우지 않는다", () => {
    const r = pickPhoto(null, [p18National], { ...ctx, ownCategory: null, categoryFromWikidata: false });
    expect(r.kind).toBe("none");
  });

  it("대표 사진이 없으면 P373 카테고리의 한 사람 사진으로 채운다 (국가대표 제외)", () => {
    const solo = file({ fileName: "Bukayo Saka portrait (cropped).jpg", dateTaken: "2019-01-01" });
    const r = pickPhoto(null, [p18National, solo], ctx);
    expect(r.kind).toBe("new");
    expect(r.chosen?.file.fileName).toBe(solo.fileName);
  });

  it("지금 사진 라이선스가 허용되지 않으면 유지하지 않는다", () => {
    const bad = file({ fileName: "Bad.jpg", license: null, rawLicense: "CC BY-NC 2.0" });
    const r = pickPhoto(bad, [bad], ctx);
    expect(r.kind).toBe("none");
    expect(r.chosen).toBeNull();
  });

  it("결과는 입력 순서와 관계없이 같다", () => {
    const a = pickPhoto(p18National, pages, ctx).chosen?.file.fileName;
    const b = pickPhoto(p18National, [...pages].reverse(), ctx).chosen?.file.fileName;
    expect(a).toBe(b);
  });
});

describe("하위 카테고리", () => {
  it("현재 구단 이름, 그다음 최근 연도 순. 국가대표·예전 구단·오래된 연도는 뺀다", () => {
    const r = chooseSubcategories(
      [
        "Declan Rice by year",
        "Declan Rice in 2019",
        "Declan Rice in 2025",
        "Declan Rice in 2026",
        "Declan Rice with England national football team",
        "Declan Rice with West Ham United F.C.",
        "Declan Rice with Arsenal F.C.",
      ],
      { ...ctx, playerName: "Declan Rice", ownCategory: "Declan Rice", formerClubAliases: ["West Ham United"] },
    );
    expect(r.chosen).toEqual(["Declan Rice with Arsenal F.C.", "Declan Rice in 2026"]);
    expect(r.grouping).toEqual(["Declan Rice by year"]);
  });

  it("하위 카테고리 목록 조회 (가짜 HTTP)", async () => {
    const h = fakeHttp([{ body: { query: { categorymembers: [{ title: "Category:Declan Rice by year" }] } } }]);
    const r = await createPhotoCandidateClient(h.cfg, 0).subcategories("Declan Rice");
    expect(r).toEqual(["Declan Rice by year"]);
    const u = new URL(h.calls[0].url);
    expect(u.searchParams.get("cmtype")).toBe("subcat");
    expect(u.searchParams.get("cmtitle")).toBe("Category:Declan Rice");
  });
});

describe("이름 없는 사진·전시물", () => {
  it("제목에 이름이 없고 잘라 낸 사진도 아니면 바꾸지 않는다", () => {
    const noName = file({ fileName: "Manchester United v Brentford, 28 July 2021 (12).jpg", dateTaken: "2025-07-28" });
    const p18 = file({ fileName: "Bukayo Saka England v Ghana 2026.jpg", categories: ["2026 FIFA World Cup"] });
    const r = pickPhoto(p18, [p18, { ...noName, fileName: "Arsenal v Brentford, 28 July 2025 (12).jpg" }], ctx);
    expect(r.kind).toBe("keep");
  });

  it("박물관 전시물은 사람 사진이 아니다", () => {
    expect(evaluateCandidate(file({ fileName: "National Football Museum displays 2.jpg" }), ctx).eligible).toBe(false);
  });
});
