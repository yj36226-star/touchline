// 구단 엠블럼 수집·적용 흐름 (Phase 4d). 가짜 HTTP·가짜 DB·임시 폴더만 쓴다 (실제 API 호출 없음).
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CrestsFile } from "../../lib/db/content";
import type { CommonsCrestInfo, CrestInfoResult } from "../../lib/sources/commons";
import { fakeHttp, type FakeReply } from "../../lib/sources/__fixtures__/fakeHttp";
import {
  applyCrests,
  crestClubsFrom,
  readCrestsFile,
  syncCrests,
  takedownCrest,
  todayKst,
  writeCrestsFile,
  type CrestClub,
  type CrestDb,
  type CrestDeps,
} from "./crests";

const ARS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 12"><rect width="10" height="12"/></svg>`;
const LIV_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 12"><circle r="5"/></svg>`;
const EVIL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>`;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");

const clubs: CrestClub[] = [
  { shortName: "LIV", clubQid: "Q1130849", fplCode: 14 },
  { shortName: "ARS", clubQid: "Q9617", fplCode: 3 },
  { shortName: "TOT", clubQid: "Q18741", fplCode: 6 },
];

function commonsInfo(over: Partial<CommonsCrestInfo>): CommonsCrestInfo {
  return {
    fileName: "x",
    originalUrl: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.svg",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Test.svg",
    license: "Public domain",
    licenseUrl: null,
    author: null,
    sha1: sha1(ARS_SVG),
    mime: "image/svg+xml",
    width: 100,
    height: 120,
    restrictions: "trademarked",
    ...over,
  };
}

function setup(replies: (url: string, init?: RequestInit) => FakeReply, opts: { logos?: Map<string, string>; infos?: Map<string, CrestInfoResult> } = {}) {
  const h = fakeHttp(replies);
  const publicDir = mkdtempSync(path.join(tmpdir(), "pl-crests-"));
  const warns: string[] = [];
  const wikidataCalls: string[][] = [];
  const deps: CrestDeps = {
    http: h.cfg,
    publicDir,
    today: "2026-12-05",
    log: { info: () => {}, warn: (_s, m) => void warns.push(m) },
    wikidata: {
      clubLogos: async (qids: string[]) => {
        wikidataCalls.push(qids);
        return opts.logos ?? new Map();
      },
    },
    commons: { crestInfo: async () => opts.infos ?? new Map() },
  };
  return { h, deps, publicDir, warns, wikidataCalls };
}

const LOGOS = new Map([
  ["Q1130849", "Logo Liverpool FC (2024).png"],
  ["Q9617", "Test.svg"],
]);
const INFOS = new Map<string, CrestInfoResult>([
  ["Logo Liverpool FC (2024).png", { crest: commonsInfo({ mime: "image/png", width: 520, height: 199 }) }],
  ["Test.svg", { crest: commonsInfo({}) }],
]);

/** 프리미어리그 서버 흉내: LIV 는 안전한 SVG, TOT 는 위험한 SVG(→ PNG), etag 가 같으면 304 */
function plServer(url: string, init?: RequestInit): FakeReply {
  const inm = (init?.headers as Record<string, string>)["If-None-Match"];
  if (url.endsWith("/badges/t14.svg")) return inm === '"liv1"' ? { status: 304 } : { body: LIV_SVG, headers: { etag: '"liv1"', "last-modified": "Mon, 01 Jul 2024 13:29:00 GMT" } };
  if (url.endsWith("/badges/t6.svg")) return { body: EVIL_SVG, headers: { etag: '"tot-svg"' } };
  if (url.endsWith("/badges/100/t6.png")) return inm === '"tot1"' ? { status: 304 } : { body: PNG, headers: { etag: '"tot1"' } };
  if (url === "https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.svg") return { body: ARS_SVG };
  throw new Error(`예상하지 못한 호출: ${url}`);
}

describe("syncCrests: 출처 우선순위와 저장", () => {
  it("커먼즈(허용 라이선스·엠블럼 모양) → 아니면 프리미어리그 SVG → SVG 가 위험하면 PNG", async () => {
    const { deps, publicDir, h } = setup(plServer, { logos: LOGOS, infos: INFOS });
    const r = await syncCrests(deps, clubs, { entries: [] });

    expect(r.results.map((x) => [x.shortName, x.status, x.source])).toEqual([
      ["ARS", "downloaded", "commons"],
      ["LIV", "downloaded", "premierleague"],
      ["TOT", "downloaded", "premierleague"],
    ]);
    expect(r.results[1].notes[0]).toContain("가로로 긴 글자 로고 520×199");
    expect(r.results[2].notes.join()).toContain("SVG 안전 검사 실패");

    const ars = r.manifest.entries.find((e) => e.shortName === "ARS")!;
    expect(ars).toMatchObject({ file: "/crests/ARS.svg", license: "Public domain", upstreamVersion: `sha1:${sha1(ARS_SVG)}`, restrictions: "trademarked" });
    expect(readFileSync(path.join(publicDir, "crests/ARS.svg"), "utf8")).toBe(ARS_SVG);
    const tot = r.manifest.entries.find((e) => e.shortName === "TOT")!;
    expect(tot).toMatchObject({ file: "/crests/TOT.png", imageUrl: "https://resources.premierleague.com/premierleague/badges/100/t6.png", license: null, upstreamVersion: 'etag:"tot1"' });
    expect(existsSync(path.join(publicDir, "crests/TOT.svg"))).toBe(false); // 위험한 SVG 는 저장하지 않음
    // 모든 요청에 User-Agent
    expect(h.calls.every((c) => (c.init?.headers as Record<string, string>)["User-Agent"] === "PlayerLens-test/0")).toBe(true);
  });

  it("두 번째 실행: 커먼즈 sha1 같음·프리미어리그 304 → 다시 받지 않고 확인일만 갱신", async () => {
    const first = setup(plServer, { logos: LOGOS, infos: INFOS });
    const r1 = await syncCrests(first.deps, clubs, { entries: [] });
    const calls1 = first.h.calls.length;
    const r2 = await syncCrests({ ...first.deps, today: "2026-12-12" }, clubs, r1.manifest);
    expect(r2.results.map((x) => x.status)).toEqual(["unchanged", "unchanged", "unchanged"]);
    const newCalls = first.h.calls.slice(calls1);
    expect(newCalls.map((c) => c.url)).not.toContain("https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.svg"); // 커먼즈는 sha1 비교로 끝
    expect(newCalls.filter((c) => (c.init?.headers as Record<string, string>)["If-None-Match"]).length).toBe(2);
    const liv = r2.manifest.entries.find((e) => e.shortName === "LIV")!;
    expect(liv.checkedAt).toBe("2026-12-12");
    expect(liv.fetchedAt).toBe("2026-12-05");
  });

  it("파일이 지워졌으면 조건부 요청 없이 다시 받는다", async () => {
    const s = setup(plServer);
    const r1 = await syncCrests(s.deps, [clubs[0]], { entries: [] });
    const { rmSync } = await import("node:fs");
    rmSync(path.join(s.publicDir, "crests/LIV.svg"));
    const r2 = await syncCrests(s.deps, [clubs[0]], r1.manifest);
    expect(r2.results[0].status).toBe("downloaded");
    expect(existsSync(path.join(s.publicDir, "crests/LIV.svg"))).toBe(true);
  });

  it("내린 구단(enabled: false)은 조회·다운로드하지 않는다", async () => {
    const s = setup(plServer);
    const r1 = await syncCrests(s.deps, [clubs[0]], { entries: [] });
    const down = takedownCrest(r1.manifest, "LIV", "구단 삭제 요청", "2026-12-06");
    const before = s.h.calls.length;
    const r2 = await syncCrests(s.deps, [clubs[0]], down);
    expect(r2.results[0]).toMatchObject({ status: "disabled", notes: ["내림: 구단 삭제 요청"] });
    expect(s.h.calls.length).toBe(before);
    expect(s.wikidataCalls.at(-1)).toEqual([]);
    expect(r2.manifest.entries[0]).toMatchObject({ enabled: false, file: null, takedown: { date: "2026-12-06", reason: "구단 삭제 요청" } });
  });

  it("받기에 실패하면 기존 기록·파일을 그대로 둔다", async () => {
    const ok = setup(plServer);
    const r1 = await syncCrests(ok.deps, [clubs[0]], { entries: [] });
    const failing = { ...ok.deps, http: fakeHttp(() => ({ status: 404 })).cfg };
    const r2 = await syncCrests(failing, [clubs[0]], r1.manifest);
    expect(r2.results[0].status).toBe("failed");
    expect(r2.results[0].notes.join()).toContain("HTTP 404");
    expect(r2.manifest.entries[0]).toEqual(r1.manifest.entries[0]);
    expect(existsSync(path.join(ok.publicDir, "crests/LIV.svg"))).toBe(true);
  });

  it("커먼즈 파일 내용의 sha1 이 다르면 커먼즈를 버리고 프리미어리그로", async () => {
    const infos = new Map<string, CrestInfoResult>([["Test.svg", { crest: commonsInfo({ sha1: "0".repeat(40) }) }]]);
    const s = setup((u, i) => (u.endsWith("/badges/t3.svg") ? { body: ARS_SVG, headers: { etag: '"a"' } } : plServer(u, i)), { logos: LOGOS, infos });
    const r = await syncCrests(s.deps, [clubs[1]], { entries: [] });
    expect(r.results[0]).toMatchObject({ status: "downloaded", source: "premierleague" });
    expect(r.results[0].notes.join()).toContain("SHA-1");
  });

  it("dryRun(CI): 바뀜만 알리고 파일·기록을 쓰지 않는다", async () => {
    const s = setup(plServer);
    const r = await syncCrests(s.deps, [clubs[0]], { entries: [] }, { dryRun: true });
    expect(r.results[0].status).toBe("changed-dry-run");
    expect(r.manifest.entries).toEqual([]);
    expect(existsSync(path.join(s.publicDir, "crests/LIV.svg"))).toBe(false);
    expect(s.warns.join()).toContain("npm run crests:sync");
  });

  it("위키데이터가 실패해도 프리미어리그 배지로 계속", async () => {
    const s = setup(plServer);
    s.deps.wikidata = { clubLogos: async () => { throw new Error("HTTP 429"); } };
    const r = await syncCrests(s.deps, [clubs[0]], { entries: [] });
    expect(r.results[0]).toMatchObject({ status: "downloaded", source: "premierleague" });
    expect(s.warns.join()).toContain("429");
  });
});

function fakeDb(rows: { id: number; wikidataQid: string }[]) {
  const crests = new Map<number, Record<string, unknown>>();
  const db: CrestDb = {
    club: { findMany: async () => rows },
    clubCrest: {
      upsert: async ({ where, create }) => void crests.set(where.clubId, create),
      deleteMany: async ({ where }) => {
        let count = 0;
        for (const id of [...crests.keys()]) if (!where.clubId.notIn.includes(id)) count += Number(crests.delete(id));
        return { count };
      },
    },
  };
  return { db, crests };
}

describe("applyCrests: 기록 → DB·파일 (네트워크 없음)", () => {
  it("표시: 파일 해시가 맞는 구단만 DB 행, 내린 구단은 파일·DB 행 삭제", async () => {
    const s = setup(plServer, { logos: LOGOS, infos: INFOS });
    const r = await syncCrests(s.deps, clubs, { entries: [] });
    const { db, crests } = fakeDb([
      { id: 1, wikidataQid: "Q9617" },
      { id: 14, wikidataQid: "Q1130849" },
      { id: 19, wikidataQid: "Q18741" },
    ]);
    const log = { info: () => {}, warn: () => {} };
    expect(await applyCrests(db, r.manifest, s.publicDir, log)).toEqual({ shown: ["ARS", "LIV", "TOT"], hidden: [] });
    expect(crests.get(1)).toMatchObject({ imagePath: "/crests/ARS.svg", source: "commons", license: "Public domain" });
    expect(crests.get(14)).toMatchObject({ imagePath: "/crests/LIV.svg", source: "premierleague", license: null });
    expect((crests.get(14)!.checkedAt as Date).toISOString()).toBe("2026-12-05T00:00:00.000Z");

    // 한 구단 내리기: 플래그 하나 → 파일과 DB 행이 사라진다
    const down = takedownCrest(r.manifest, "LIV", "삭제 요청", "2026-12-06");
    expect(await applyCrests(db, down, s.publicDir, log)).toEqual({ shown: ["ARS", "TOT"], hidden: ["LIV"] });
    expect(crests.has(14)).toBe(false);
    expect(existsSync(path.join(s.publicDir, "crests/LIV.svg"))).toBe(false);
  });

  it("파일이 기록과 다르면(손으로 바꿈) 표시하지 않는다", async () => {
    const s = setup(plServer);
    const r = await syncCrests(s.deps, [clubs[0]], { entries: [] });
    writeFileSync(path.join(s.publicDir, "crests/LIV.svg"), "<svg/>");
    const { db, crests } = fakeDb([{ id: 14, wikidataQid: "Q1130849" }]);
    const warns: string[] = [];
    const out = await applyCrests(db, r.manifest, s.publicDir, { info: () => {}, warn: (_s, m) => void warns.push(m) });
    expect(out.hidden).toEqual(["LIV"]);
    expect(crests.size).toBe(0);
    expect(warns[0]).toContain("기록과 다름");
  });
});

describe("기록 파일 읽기·쓰기", () => {
  it("없으면 빈 기록, 쓰면 빅4 먼저 정렬·검증", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "pl-content-"));
    expect(await readCrestsFile(root)).toEqual({ entries: [] });
    const s = setup(plServer, { logos: LOGOS, infos: INFOS });
    const r = await syncCrests(s.deps, [...clubs].reverse(), { entries: [] });
    await writeCrestsFile(root, { entries: [...r.manifest.entries].reverse() });
    const back = await readCrestsFile(root);
    expect(back.entries.map((e) => e.shortName)).toEqual(["ARS", "LIV", "TOT"]);
  });

  it("출처 없는 기록·잘못된 경로는 스키마가 막는다", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "pl-content-"));
    mkdirSync(path.join(root, "crests"));
    const bad: CrestsFile = {
      entries: [
        {
          shortName: "ARS",
          clubQid: "Q9617",
          enabled: true,
          file: "/crests/../x.svg",
          source: "commons",
          sourceName: "x",
          imageUrl: "not-a-url",
          sourcePageUrl: null,
          license: null,
          licenseUrl: null,
          author: null,
          restrictions: null,
          upstreamVersion: null,
          lastModified: null,
          sha256: null,
          checkedAt: "2026-12-05",
          fetchedAt: null,
        },
      ],
    };
    writeFileSync(path.join(root, "crests/crests.json"), JSON.stringify(bad));
    await expect(readCrestsFile(root)).rejects.toThrow();
  });

  it("takedown: 없는 구단은 오류", () => {
    expect(() => takedownCrest({ entries: [] }, "ARS", "x", "2026-12-05")).toThrow("기록에 없는 구단");
  });
});

describe("대상 구단·날짜", () => {
  it("DB 구단 + bootstrap code. QID·code 없으면 제외하고 경고", () => {
    const warns: string[] = [];
    const out = crestClubsFrom(
      [
        { shortName: "ARS", fplTeamId: 1, wikidataQid: "Q9617" },
        { shortName: "XXX", fplTeamId: 2, wikidataQid: null },
        { shortName: "YYY", fplTeamId: 99, wikidataQid: "Q1" },
        { shortName: "OLD", fplTeamId: null, wikidataQid: "Q2" },
      ],
      [
        { id: 1, code: 3, short_name: "ARS" },
        { id: 2, code: 7, short_name: "XXX" },
      ],
      { info: () => {}, warn: (_s, m) => void warns.push(m) },
    );
    expect(out).toEqual([{ shortName: "ARS", clubQid: "Q9617", fplCode: 3 }]);
    expect(warns).toHaveLength(2);
  });
  it("확인일은 한국 날짜", () => {
    expect(todayKst(new Date("2026-12-05T16:00:00Z"))).toBe("2026-12-06");
    expect(todayKst(new Date("2026-12-05T14:59:00Z"))).toBe("2026-12-05");
  });
});
