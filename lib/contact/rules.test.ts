import { describe, expect, it } from "vitest";
import {
  CONTACT_LIMITS,
  checkTiming,
  countLinks,
  decideRate,
  isHoneypotFilled,
  parseContact,
  safeForTerminal,
} from "./rules";

const base = { kind: "error", body: "선수 페이지 숫자가 이상해요." };

describe("parseContact", () => {
  it("종류 + 내용만 있으면 통과, 빈 선택 칸은 없음(undefined)으로", () => {
    const r = parseContact({ ...base, subject: "  ", pageUrl: "", replyEmail: "" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.subject).toBeUndefined();
      expect(r.data.pageUrl).toBeUndefined();
      expect(r.data.replyEmail).toBeUndefined();
      expect(r.data.body).toBe("선수 페이지 숫자가 이상해요.");
    }
  });

  it("내용 누락·공백만이면 내용 칸 오류", () => {
    for (const body of [undefined, "", "   \n "]) {
      const r = parseContact({ kind: "error", body });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.body).toBe("내용을 적어 주세요.");
    }
  });

  it("내용 길이 경계: 2,000자 통과, 2,001자 실패, 4자 실패", () => {
    expect(parseContact({ ...base, body: "가".repeat(CONTACT_LIMITS.bodyMax) }).ok).toBe(true);
    const long = parseContact({ ...base, body: "가".repeat(CONTACT_LIMITS.bodyMax + 1) });
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.errors.body).toContain("2,000자 이하");
    expect(parseContact({ ...base, body: "가나다라" }).ok).toBe(false);
  });

  it("모르는 종류·종류 누락은 종류 칸 오류", () => {
    for (const kind of [undefined, "rumor", "<script>"]) {
      const r = parseContact({ ...base, kind });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.kind).toBe("문의 종류를 골라 주세요.");
    }
  });

  it("제목 100자 경계", () => {
    expect(parseContact({ ...base, subject: "a".repeat(100) }).ok).toBe(true);
    const r = parseContact({ ...base, subject: "a".repeat(101) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.subject).toBeDefined();
  });

  it("메일: 형식이 맞아야 하고, 비워도 된다", () => {
    expect(parseContact({ ...base, replyEmail: "you@example.com" }).ok).toBe(true);
    const r = parseContact({ ...base, replyEmail: "not-mail" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.replyEmail).toContain("형식");
  });

  it("화면 주소: 우리 경로나 http(s) 주소만", () => {
    expect(parseContact({ ...base, pageUrl: "/players/bukayo-saka" }).ok).toBe(true);
    expect(parseContact({ ...base, pageUrl: "https://example.com/players/x" }).ok).toBe(true);
    for (const pageUrl of ["javascript:alert(1)", "//evil.example", "data:text/html,x", "players/x"]) {
      const r = parseContact({ ...base, pageUrl });
      expect(r.ok, pageUrl).toBe(false);
      if (!r.ok) expect(r.errors.pageUrl).toBeDefined();
    }
  });

  it("링크는 제목+내용 합쳐 3개까지", () => {
    const three = "근거 https://a.example https://b.example www.c.example";
    expect(parseContact({ ...base, body: three }).ok).toBe(true);
    const r = parseContact({ ...base, subject: "http://d.example", body: three });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.body).toContain("3개까지");
  });

  it("보이지 않는 제어 문자(터미널 조작 문자)는 거른다, 줄바꿈은 허용", () => {
    expect(parseContact({ ...base, body: "첫 줄\n둘째 줄\r\n\t셋째" }).ok).toBe(true);
    const r = parseContact({ ...base, body: "숫자 \u001b[31m빨강" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.body).toContain("특수 문자");
  });

  it("HTML 은 글자 그대로 저장(검증은 통과) — 화면에 다시 그리지 않으므로", () => {
    const r = parseContact({ ...base, body: "<img src=x onerror=alert(1)> 이상해요" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.body).toContain("<img");
  });
});

describe("checkTiming", () => {
  const now = 1_800_000_000_000;
  it("3초 미만은 너무 빠름, 3초 이상은 통과", () => {
    expect(checkTiming(String(now - 2_999), now)).toBe("too_fast");
    expect(checkTiming(String(now - 3_000), now)).toBe("ok");
  });
  it("미래 시각도 너무 빠름으로 본다", () => {
    expect(checkTiming(String(now + 60_000), now)).toBe("too_fast");
  });
  it("하루 넘으면 오래됨, 값이 없거나 숫자가 아니면 누락", () => {
    expect(checkTiming(String(now - CONTACT_LIMITS.maxFillMs - 1), now)).toBe("stale");
    for (const v of [undefined, "", "abc", "1e9", "-5", 123]) expect(checkTiming(v, now)).toBe("missing");
  });
});

describe("함정 칸·제출 횟수·링크 세기", () => {
  it("함정 칸에 뭐라도 있으면 걸림", () => {
    expect(isHoneypotFilled("http://spam")).toBe(true);
    expect(isHoneypotFilled("")).toBe(false);
    expect(isHoneypotFilled("  ")).toBe(false);
    expect(isHoneypotFilled(null)).toBe(false);
  });
  it("같은 출처 10분 안 3건까지, 하루 전체 200건까지", () => {
    expect(decideRate(2, 0)).toBe("ok");
    expect(decideRate(3, 0)).toBe("source_limit");
    expect(decideRate(0, 199)).toBe("ok");
    expect(decideRate(0, 200)).toBe("global_limit");
  });
  it("링크 세기", () => {
    expect(countLinks("없음")).toBe(0);
    expect(countLinks("HTTPS://A http://b www.c")).toBe(3);
  });
});

describe("safeForTerminal", () => {
  it("제어 문자는 바꾸고 줄바꿈·탭·한글은 그대로", () => {
    expect(safeForTerminal("a\u001b[2Jb\n\t한글")).toBe("a�[2Jb\n\t한글");
  });
});
