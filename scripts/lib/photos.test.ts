import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { photoOverridesFileSchema } from "../../lib/db/content";
import type { CandidateFile } from "../../lib/sources/commons";
import type { PickContext } from "../../lib/sources/photoPick";
import { decidePlayerPhoto, loadPhotoOverrides, summarizeImprove, type ImproveResult } from "./photos";

const ctx: PickContext = {
  playerName: "Test Player",
  ownCategory: "Test Player",
  categoryFromWikidata: true,
  currentClubAliases: ["Arsenal"],
  formerClubAliases: [],
  joinedAt: new Date(Date.UTC(2020, 0, 1)),
  today: new Date(Date.UTC(2026, 11, 5)),
};

function file(over: Partial<CandidateFile> & { fileName: string }): CandidateFile {
  return {
    width: 1200,
    height: 1600,
    mime: "image/jpeg",
    rawLicense: "CC BY 4.0",
    license: "CC BY 4.0",
    licenseUrl: null,
    author: "A",
    imageUrl: "https://upload.wikimedia.org/x.jpg",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:X.jpg",
    dateTaken: null,
    categories: [],
    description: "",
    hasMeta: true,
    ...over,
  };
}

describe("사진 직접 고정 파일 (content/photos/overrides.json)", () => {
  it("빈 목록·정상 항목은 통과", () => {
    expect(photoOverridesFileSchema.parse({ entries: [] }).entries).toEqual([]);
    expect(
      photoOverridesFileSchema.parse({
        entries: [{ playerSlug: "bukayo-saka", file: "File:Saka (cropped).jpg", reason: "아스널 유니폼 정면", decidedAt: "2026-12-05" }],
      }).entries,
    ).toHaveLength(1);
  });

  it.each([
    [{ entries: [{ playerSlug: "Bad Slug", file: "a.jpg", reason: "x" }] }],
    [{ entries: [{ playerSlug: "a", file: "a.svg", reason: "x" }] }],
    [{ entries: [{ playerSlug: "a", file: "a.jpg", reason: "" }] }],
    [{ entries: [{ playerSlug: "a", file: "a|b.jpg", reason: "x" }] }],
    [{ entries: [{ playerSlug: "a", file: "a.jpg", reason: "x", extra: 1 }] }],
    [{ entries: [{ playerSlug: "a", file: "a.jpg", reason: "x" }, { playerSlug: "a", file: "b.jpg", reason: "y" }] }],
  ])("잘못된 입력은 거부: %j", (input) => {
    expect(photoOverridesFileSchema.safeParse(input).success).toBe(false);
  });

  it("저장소의 실제 파일이 형식에 맞는다", async () => {
    await expect(loadPhotoOverrides(path.resolve(__dirname, "../../content"))).resolves.toBeInstanceOf(Array);
  });

  it("파일이 없으면 빈 목록, 형식이 틀리면 에러", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "photos-ov-"));
    await expect(loadPhotoOverrides(root)).resolves.toEqual([]);
    mkdirSync(path.join(root, "photos"));
    writeFileSync(path.join(root, "photos/overrides.json"), JSON.stringify({ entries: [{ playerSlug: "a" }] }));
    await expect(loadPhotoOverrides(root)).rejects.toThrow();
  });
});

describe("선수 사진 결정", () => {
  const p18 = file({ fileName: "Old national.jpg", categories: ["2022 FIFA World Cup"] });
  const override = { playerSlug: "test-player", file: "Chosen.jpg", reason: "사용자가 고름" };

  it("고정 파일이 허용 라이선스면 그대로 쓴다", () => {
    const d = decidePlayerPhoto({ baseline: p18, candidates: [p18], ctx, override, overrideFile: file({ fileName: "Chosen.jpg" }) });
    expect(d.source).toBe("override");
    expect(d.result.chosen?.file.fileName).toBe("Chosen.jpg");
    expect(d.overrideProblem).toBeNull();
  });

  it("고정 파일 라이선스가 허용되지 않으면 무시하고 자동 고르기", () => {
    const d = decidePlayerPhoto({
      baseline: p18,
      candidates: [p18],
      ctx,
      override,
      overrideFile: file({ fileName: "Chosen.jpg", license: null, rawLicense: "CC BY-NC 4.0" }),
    });
    expect(d.source).toBe("auto");
    expect(d.overrideProblem).toMatch(/라이선스/);
    expect(d.result.chosen?.file.fileName).toBe("Old national.jpg");
  });

  it("고정 파일이 커먼즈에 없으면 자동 고르기", () => {
    const d = decidePlayerPhoto({ baseline: p18, candidates: [p18], ctx, override, overrideFile: null });
    expect(d.source).toBe("auto");
    expect(d.overrideProblem).toMatch(/파일 없음/);
  });
});

describe("요약", () => {
  it("바뀐 수와 현재 소속팀 사진 수를 센다", () => {
    const base: ImproveResult = {
      slug: "a",
      before: "x.jpg",
      after: "x.jpg",
      kind: "keep",
      source: "auto",
      why: "",
      baselineClub: false,
      afterClub: false,
      candidates: 3,
      category: "A",
    };
    const s = summarizeImprove([
      base,
      { ...base, slug: "b", after: "y.jpg", kind: "switch", afterClub: true },
      { ...base, slug: "c", before: null, after: "z.jpg", kind: "new", baselineClub: false, afterClub: true },
    ]);
    expect(s).toMatchObject({ players: 3, changed: 2, switched: 1, filled: 1, kept: 1, clubPhotoBefore: 0, clubPhotoAfter: 2 });
  });
});
