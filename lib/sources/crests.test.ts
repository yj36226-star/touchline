// 구단 엠블럼 (Phase 4d): 주소·형식 판별·SVG 안전 검사·모양·커먼즈/위키데이터 파싱·바이너리 받기. 실제 API 를 부르지 않는다.
import { describe, expect, it } from "vitest";
import { fakeHttp } from "./__fixtures__/fakeHttp";
import { fixture } from "./__fixtures__/load";
import { parseCrestInfo } from "./commons";
import { crestOrder, isCrestShape, plBadgeUrl, sniffImageType, svgSafetyProblem } from "./crests";
import { fetchBinary, HttpError } from "./http";
import { buildClubLogoQuery, parseClubLogos } from "./wikidata";

const enc = (s: string) => new TextEncoder().encode(s);
const SAFE_SVG = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 12">
<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="10" height="12"/><use xlink:href="#g"/>
<image href="data:image/png;base64,iVBORw0KGgo="/></svg>`;

describe("프리미어리그 배지 주소", () => {
  it("FPL teams code 로 고정 주소를 만든다", () => {
    expect(plBadgeUrl(3, "svg")).toBe("https://resources.premierleague.com/premierleague/badges/t3.svg");
    expect(plBadgeUrl(14, "png")).toBe("https://resources.premierleague.com/premierleague/badges/100/t14.png");
  });
  it("잘못된 code 는 거부", () => {
    expect(() => plBadgeUrl(0, "svg")).toThrow();
    expect(() => plBadgeUrl(1.5, "svg")).toThrow();
  });
});

describe("형식 판별 (내용 기준)", () => {
  it("PNG 서명", () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("png");
  });
  it("XML 선언·주석·DOCTYPE 뒤의 svg", () => {
    expect(sniffImageType(enc(SAFE_SVG))).toBe("svg");
    expect(sniffImageType(enc("﻿<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBe("svg");
  });
  it("HTML 페이지·빈 내용은 이미지가 아님", () => {
    expect(sniffImageType(enc("<!DOCTYPE html><html><body>x</body></html>"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("SVG 안전 검사", () => {
  it("문서 안 참조(#id)·이미지 data URI 는 통과", () => {
    expect(svgSafetyProblem(SAFE_SVG)).toBeNull();
  });
  it.each([
    ["<svg><script>alert(1)</script></svg>", "script"],
    ["<svg><SCRIPT/></svg>", "script"],
    ['<svg onload="alert(1)"></svg>', "이벤트"],
    ["<svg><foreignObject><div/></foreignObject></svg>", "foreignObject"],
    ['<svg><a href="javascript:alert(1)"/></svg>', "javascript"],
    ['<svg><use xlink:href="https://evil.example/x.svg#a"/></svg>', "외부 href"],
    ['<svg><image href="data:text/html;base64,AAAA"/></svg>', "외부 href"],
    ['<svg><rect style="fill:url(https://evil.example/a)"/></svg>', "url()"],
    ["<svg><style>@import 'x.css';</style></svg>", "@import"],
    ['<!DOCTYPE svg [<!ENTITY x "y">]><svg/>', "ENTITY"],
    ["<svg><iframe/></svg>", "외부 문서"],
  ])("%s → 거부", (svg, why) => {
    expect(svgSafetyProblem(svg)).toContain(why);
  });
});

describe("엠블럼 모양", () => {
  it("정사각·세로형은 엠블럼", () => {
    expect(isCrestShape(100, 100)).toBe(true);
    expect(isCrestShape(1695, 2043)).toBe(true);
  });
  it("가로로 긴 글자 로고(리버풀 520×199)는 아님", () => {
    expect(isCrestShape(520, 199)).toBe(false);
    expect(isCrestShape(0, 10)).toBe(false);
  });
  it("정렬: 빅6 먼저, 나머지 약칭 순", () => {
    expect(["TOT", "MUN", "AVL", "ARS", "BOU", "MCI", "LIV", "CHE"].sort(crestOrder)).toEqual(["ARS", "CHE", "LIV", "MCI", "MUN", "TOT", "AVL", "BOU"]);
  });
});

describe("위키데이터 P154 (픽스처)", () => {
  it("질의는 폐기 순위를 빼고 QID 를 검증한다", () => {
    expect(buildClubLogoQuery(["Q9617"])).toContain("DeprecatedRank");
    expect(() => buildClubLogoQuery(["Q1 } DROP"])).toThrow();
  });
  it("파일명 디코딩, 선호 순위 우선, 파일 주소가 아니면 버림", () => {
    const m = parseClubLogos(fixture("wikidata-club-logos.json"));
    expect(m.get("Q1130849")).toBe("Logo Liverpool FC (2024).png");
    expect(m.get("Q9617")).toBe("Test crest.svg");
    expect(m.has("Q9616")).toBe(false);
  });
});

describe("커먼즈 엠블럼 정보 (픽스처)", () => {
  const files = ["Logo Liverpool FC (2024).png", "Test_crest.svg", "Nc crest.png", "Gif crest.gif", "Missing crest.svg"];
  const r = parseCrestInfo(fixture("commons-crestinfo.json"), files);

  it("퍼블릭 도메인 로고: 원본 주소(utm 제거)·크기·sha1·상표 제한 기록, 저작자는 있으면", () => {
    const liv = r.get(files[0])!;
    expect("crest" in liv).toBe(true);
    if ("crest" in liv) {
      expect(liv.crest.license).toBe("Public domain");
      expect(liv.crest.originalUrl).toBe("https://upload.wikimedia.org/wikipedia/commons/3/30/Logo_Liverpool_FC_%282024%29.png");
      expect([liv.crest.width, liv.crest.height]).toEqual([520, 199]);
      expect(liv.crest.restrictions).toBe("trademarked");
      expect(liv.crest.author).toBe("Liverpool FC");
    }
  });
  it("저작자가 없어도 통과(엠블럼), 이름 정규화, sha1 소문자", () => {
    const t = r.get(files[1])!;
    expect("crest" in t && t.crest.author === null && t.crest.sha1 === "abcdef0123456789abcdef0123456789abcdef01").toBe(true);
    expect("crest" in t && t.crest.restrictions).toBe("trademarked");
  });
  it("NC 라이선스·GIF·없는 파일은 거부", () => {
    expect(r.get(files[2])).toEqual({ rejected: "license", detail: "CC BY-NC 4.0" });
    expect(r.get(files[3])).toEqual({ rejected: "format", detail: "image/gif" });
    expect(r.get(files[4])).toEqual({ rejected: "missing" });
  });
});

describe("fetchBinary: 조건부 요청·재시도·크기 제한", () => {
  it("etag·Last-Modified 를 보내고 304 면 내용 없이 돌려준다", async () => {
    const h = fakeHttp([{ status: 304, body: "", headers: { etag: '"a"' } }]);
    const r = await fetchBinary(h.cfg, "premierleague", "https://x.test/t3.svg", { etag: '"a"', lastModified: "Mon, 01 Jul 2024 13:29:00 GMT" });
    expect(r.status).toBe(304);
    expect(r.bytes).toBeNull();
    const headers = h.calls[0].init?.headers as Record<string, string>;
    expect(headers["If-None-Match"]).toBe('"a"');
    expect(headers["If-Modified-Since"]).toBe("Mon, 01 Jul 2024 13:29:00 GMT");
    expect(headers["User-Agent"]).toBe("Touchline-test/0");
    expect(h.logs).toEqual([{ source: "premierleague", endpoint: "x.test/t3.svg", status: 304, cached: false }]);
  });
  it("503 이면 재시도 후 200 내용·etag", async () => {
    const h = fakeHttp([{ status: 503 }, { status: 200, body: "<svg/>", headers: { etag: '"b"', "last-modified": "x" } }]);
    const r = await fetchBinary(h.cfg, "premierleague", "https://x.test/t3.svg");
    expect(r.status).toBe(200);
    expect(new TextDecoder().decode(r.bytes!)).toBe("<svg/>");
    expect(r.etag).toBe('"b"');
    expect(h.calls).toHaveLength(2);
  });
  it("404 는 재시도하지 않고 HttpError, 너무 큰 파일도 거부", async () => {
    const h = fakeHttp([{ status: 404 }]);
    await expect(fetchBinary(h.cfg, "premierleague", "https://x.test/a")).rejects.toBeInstanceOf(HttpError);
    expect(h.calls).toHaveLength(1);
    const big = fakeHttp([{ status: 200, body: "x".repeat(2000) }]);
    await expect(fetchBinary(big.cfg, "premierleague", "https://x.test/a", { maxBytes: 1000 })).rejects.toThrow("너무 큼");
  });
  it("시간 초과는 재시도 후 실패", async () => {
    const h = fakeHttp(["hang", "hang"]);
    await expect(fetchBinary(h.cfg, "premierleague", "https://x.test/a", { timeoutMs: 5, retries: 1 })).rejects.toThrow("시간 초과");
    expect(h.calls).toHaveLength(2);
  });
});
