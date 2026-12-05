import { describe, expect, it } from "vitest";
import { fixture } from "./__fixtures__/load";
import { fakeHttp } from "./__fixtures__/fakeHttp";
import { cleanUrl, createCommonsClient, fileTitle, htmlToText, normalizeLicense, parseImageInfo } from "./commons";

describe("라이선스 필터: CC0 · CC BY · CC BY-SA 만", () => {
  it.each([
    ["CC0", "CC0 1.0"],
    ["CC0 1.0", "CC0 1.0"],
    ["CC BY 2.0", "CC BY 2.0"],
    ["CC BY-SA 4.0", "CC BY-SA 4.0"],
    ["CC BY-SA 3.0 at", "CC BY-SA 3.0 AT"],
    ["Public domain", "Public domain"],
    ["PD", "Public domain"],
    ["Public Domain Mark 1.0", "Public domain"],
  ])("%s → 허용", (raw, norm) => {
    expect(normalizeLicense(raw)).toBe(norm);
  });

  it.each(["CC BY-NC 2.0", "CC BY-ND 4.0", "CC BY-NC-SA 3.0", "GFDL", "Fair use", "", undefined])(
    "%s → 거부",
    (raw) => {
      expect(normalizeLicense(raw as string | undefined)).toBeNull();
    },
  );
});

describe("imageinfo 파싱 (픽스처)", () => {
  const files = ["20160604 AUT NED 8876 (cropped).jpg", "Cole Palmer 2025 FIFA Club World Cup Final.jpg", "Nonexistent zzz.jpg"];
  const r = parseImageInfo(fixture("commons-imageinfo.json"), files);

  it("허용 라이선스는 촬영자·원본 링크와 함께 통과", () => {
    const ok = r.get(files[0]);
    expect(ok && "photo" in ok).toBe(true);
    if (ok && "photo" in ok) {
      expect(ok.photo.author).toBe("Ailura");
      expect(ok.photo.license).toBe("CC BY-SA 3.0 AT");
      expect(ok.photo.sourcePageUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(ok.photo.imageUrl).not.toContain("utm_");
    }
  });

  it("퍼블릭 도메인 표기는 허용 (2026-12-05 사용자 결정), 출처 기관을 촬영자로 표기", () => {
    const pd = r.get(files[1]);
    expect(pd && "photo" in pd && pd.photo.license).toBe("Public domain");
    expect(pd && "photo" in pd && pd.photo.author.length).toBeGreaterThan(0);
  });

  it("없는 파일은 missing", () => {
    expect(r.get(files[2])).toEqual({ rejected: "missing" });
  });
});

describe("보조 함수", () => {
  it("HTML → 평문", () => {
    expect(htmlToText('<a href="//x">Ailura</a> &amp; <span>Bob&#39;s</span>')).toBe("Ailura & Bob's");
  });
  it("utm 제거", () => {
    expect(cleanUrl("https://upload.wikimedia.org/a.jpg?utm_source=x&utm_campaign=y")).toBe("https://upload.wikimedia.org/a.jpg");
  });
  it("파일 제목 정규화", () => {
    expect(fileTitle("cole_Palmer x.jpg")).toBe("File:Cole Palmer x.jpg");
  });
  it("클라이언트는 50개씩 나눠 묻고 캐시한다", async () => {
    const h = fakeHttp(() => ({ body: fixture("commons-imageinfo.json") }));
    const c = createCommonsClient(h.cfg);
    const names = Array.from({ length: 51 }, (_, i) => `f${i}.jpg`);
    await c.imageInfo(names);
    await c.imageInfo(names);
    expect(h.calls).toHaveLength(2);
  });
});
