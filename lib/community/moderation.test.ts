import { describe, expect, it, vi } from "vitest";
import {
  extractHosts,
  isBettingHost,
  isOfficialUrl,
  maskPersonalInfo,
  moderateText,
  shouldAutoHide,
  similarity,
  similarityKey,
} from "./moderation";
import { maskEmail, toTextSegments } from "./render";

// 이적설 자동 가림은 2026-12-06 사용자 결정으로 꺼져 있다(config RUMOR_HOLD_ENABLED). 기능 자체와
// 이적설로 가린 글을 쓰는 시험은 그대로 두려고, 이 파일에서만 켠다.
vi.mock("./config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./config")>()),
  RUMOR_HOLD_ENABLED: true,
}));

describe("이적설 낱말", () => {
  it("낱말이 있고 공식 링크가 없으면 경고 + 운영자 확인 전 가림", () => {
    const r = moderateText(
      { title: "하베르츠 이야기", body: "이적 임박이라는 얘기도 있던데" },
      "post",
    );
    expect(r.blocked).toBeNull();
    expect(r.hold).toBe("transfer_rumor_unverified");
    expect(r.warnings[0].kind).toBe("transfer_rumor");
    expect(r.warnings[0].words).toContain("임박");
  });
  it("본문이나 링크 칸에 공식 도메인 링크가 있으면 경고만 하고 가리지 않는다", () => {
    const inBody = moderateText(
      { body: "메디컬 끝났다고 발표 https://www.arsenal.com/news/x" },
      "post",
    );
    expect(inBody.hold).toBeNull();
    expect(inBody.warnings.some((w) => w.kind === "transfer_rumor")).toBe(true);
    const inField = moderateText(
      {
        body: "개인 합의 소식",
        officialLinks: ["https://www.premierleague.com/news/1"],
      },
      "post",
    );
    expect(inField.hold).toBeNull();
  });
  it("공식처럼 꾸민 도메인은 공식으로 보지 않는다", () => {
    expect(isOfficialUrl("https://arsenal.com.fake-news.io/a")).toBe(false);
    expect(isOfficialUrl("https://notarsenal.com/a")).toBe(false);
    expect(isOfficialUrl("https://www.arsenal.com/a")).toBe(true);
    expect(isOfficialUrl("javascript:alert(1)//arsenal.com")).toBe(false);
    const r = moderateText(
      { body: "이적 합의 https://arsenal.com.fake-news.io/a" },
      "post",
    );
    expect(r.hold).toBe("transfer_rumor_unverified");
  });
  it("한 줄 평은 공식 링크가 있어도 이적설이면 가림", () => {
    expect(
      moderateText({ body: "here we go https://www.arsenal.com" }, "rating")
        .hold,
    ).toBe("transfer_rumor_unverified");
  });
  it("이적설 낱말이 없으면 경고 없음", () => {
    const r = moderateText(
      { body: "90분당 xA 0.29 로 상위 5% 입니다." },
      "post",
    );
    expect(r.warnings).toEqual([]);
    expect(r.hold).toBeNull();
  });
});

describe("배팅 주소 막기", () => {
  it("배팅 상표·도박 낱말이 든 도메인은 저장 거절", () => {
    expect(
      moderateText({ body: "여기 가 보세요 https://bet365.com/promo" }, "post")
        .blocked?.code,
    ).toBe("BETTING_LINK");
    expect(
      moderateText({ body: "abc-toto.net 강추" }, "comment").blocked?.code,
    ).toBe("BETTING_LINK");
    expect(
      moderateText({ body: "www.best-casino.kr" }, "rating").blocked?.code,
    ).toBe("BETTING_LINK");
  });
  it("도박 낱말과 주소가 함께 있으면 주소가 평범해도 거절", () => {
    expect(
      moderateText({ body: "먹튀 없는 곳 site-abc.com" }, "post").blocked?.code,
    ).toBe("BETTING_LINK");
  });
  it("주소 없이 배팅 이야기만 하는 것은 막지 않는다", () => {
    expect(
      moderateText({ body: "배팅 광고가 없어서 좋네요" }, "post").blocked,
    ).toBeNull();
  });
  it("평범한 주소·수치는 막지 않는다 (alphabet·betis 같은 bet 포함 주소도)", () => {
    expect(isBettingHost("abc.xyz")).toBe(false);
    expect(isBettingHost("alphabet.com")).toBe(false);
    expect(isBettingHost("realbetisbalompie.es")).toBe(false);
    expect(
      moderateText(
        { body: "https://fantasy.premierleague.com 기록 0.29, 1,060분" },
        "post",
      ).blocked,
    ).toBeNull();
  });
  it("주소 찾기: http(s) 와 프로토콜 없는 도메인, 메일 뒤 도메인은 따로 세지 않음", () => {
    expect(
      extractHosts("https://A.com/x 그리고 www.b.kr, 메일 me@c.com, 수치 1.5"),
    ).toEqual(["a.com", "www.b.kr"]);
  });
});

describe("개인정보 가림", () => {
  it("휴대폰·일반 전화·+82·메일 모양을 ●●● 로", () => {
    const cases = [
      "010-1234-5678",
      "01012345678",
      "010 1234 5678",
      "02-123-4567",
      "031.555.1234",
      "+82 10-1234-5678",
      "me.you+x@example.co.kr",
    ];
    for (const c of cases) {
      const r = maskPersonalInfo(`연락 ${c} 주세요`);
      expect(r.masked, c).toBe(true);
      expect(r.text).toBe("연락 ●●● 주세요");
    }
  });
  it("기록 수치·날짜·점수는 가리지 않는다", () => {
    for (const t of [
      "2026.12.05 기준",
      "출전 1,060분",
      "xA 0.29",
      "2 : 1 승리",
      "14라운드 3-1",
      "12345678",
    ]) {
      expect(maskPersonalInfo(t).masked, t).toBe(false);
    }
  });
  it("글 검사 결과에 가린 본문과 경고가 담긴다", () => {
    const r = moderateText(
      { title: "문의 010-1111-2222", body: "메일 a@b.com 으로" },
      "post",
    );
    expect(r.text).toEqual({ title: "문의 ●●●", body: "메일 ●●● 으로" });
    expect(r.maskedPersonalInfo).toBe(true);
    expect(r.warnings.some((w) => w.kind === "personal_info_masked")).toBe(
      true,
    );
  });
});

describe("비슷한 글", () => {
  it("공백·기호·대소문자를 무시하고 같으면 1", () => {
    expect(similarityKey("Hello, 외데가르드!!")).toBe("hello외데가르드");
    expect(
      similarity(
        similarityKey("외데가르드 최고"),
        similarityKey("외데가르드  최고!!"),
      ),
    ).toBe(1);
  });
  it("조금 바꾼 도배 글은 비슷함, 다른 글은 다름", () => {
    const a = similarityKey(
      "지금 바로 들어오세요 최고의 혜택 드립니다 매일 이벤트 진행 중",
    );
    const b = similarityKey(
      "지금 바로 들어오세요 최고의 혜택 드립니다 매일 이벤트 진행중!!",
    );
    const c = similarityKey("외데가르드의 90분당 xA 는 상위 5% 입니다");
    expect(similarity(a, b)).toBeGreaterThanOrEqual(0.8);
    expect(similarity(a, c)).toBeLessThan(0.3);
  });
});

describe("신고 자동 가림 판정", () => {
  it("서로 다른 3명이면 가림, 2명이면 그대로", () => {
    expect(
      shouldAutoHide([
        { reporterId: 1, reason: "rumor" },
        { reporterId: 2, reason: "abuse" },
      ]),
    ).toBeNull();
    expect(
      shouldAutoHide(
        [1, 2, 3].map((reporterId) => ({ reporterId, reason: "spam" })),
      ),
    ).toBe("reports_threshold");
  });
  it("개인정보 노출은 1건이면 즉시", () => {
    expect(shouldAutoHide([{ reporterId: 9, reason: "personal_info" }])).toBe(
      "personal_info_report",
    );
  });
});

describe("본문 안전하게 그리기", () => {
  it("http(s) 주소만 링크, 나머지는 글자 그대로, 줄바꿈 조각", () => {
    const segs = toTextSegments(
      "<b>굵게</b> https://www.arsenal.com/news). javascript:alert(1)\n둘째 줄 data:text/html,<script>",
    );
    expect(segs).toEqual([
      { type: "text", text: "<b>굵게</b> " },
      {
        type: "link",
        href: "https://www.arsenal.com/news",
        text: "https://www.arsenal.com/news",
      },
      { type: "text", text: "). javascript:alert(1)" },
      { type: "break" },
      { type: "text", text: "둘째 줄 data:text/html,<script>" },
    ]);
  });
  it("사용자:비밀번호@ 꼴 속임 주소는 링크로 만들지 않는다", () => {
    expect(
      toTextSegments("https://arsenal.com@evil.io/x").every(
        (s) => s.type !== "link",
      ),
    ).toBe(true);
  });
  it("운영자 화면 메일 가리기", () => {
    expect(maskEmail("you@example.com")).toBe("y•••@example.com");
    expect(maskEmail(null)).toBeNull();
  });
});

describe("이적설 자동 가림 기본값", () => {
  it("사용자 결정(2026-12-06)으로 기본은 꺼져 있다", async () => {
    const real = await vi.importActual<typeof import("./config")>("./config");
    expect(real.RUMOR_HOLD_ENABLED).toBe(false);
  });
});
