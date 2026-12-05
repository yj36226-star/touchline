import { describe, expect, it } from "vitest";
import { matchPlayer, nameScore, normalizeName, type FplIdentity } from "./matching";
import type { ReepPerson } from "./reep";
import type { WikidataCandidate } from "./wikidata";

const base: FplIdentity = {
  fplId: 362,
  fplCode: 606702,
  firstName: "Jeremy",
  secondName: "Jacquet",
  webName: "Jacquet",
  birthDate: "2005-07-13",
  clubQid: "Q1130849",
};
const reep = (over: Partial<ReepPerson> = {}): ReepPerson => ({
  reepId: "r",
  wikidataQid: "Q99",
  name: "X",
  dateOfBirth: "2005-07-13",
  optaNumeric: 606702,
  apiFootballId: 7,
  ...over,
});
const cand = (over: Partial<WikidataCandidate>): WikidataCandidate => ({
  qid: "Q1",
  labelEn: "Someone",
  birthDate: "2005-07-13",
  clubQids: [],
  ...over,
});

describe("이름 정규화", () => {
  it("발음 기호·특수 문자", () => {
    expect(normalizeName("Martin Ødegaard")).toBe("martin odegaard");
    expect(normalizeName("Jérémy Jacquet")).toBe("jeremy jacquet");
    expect(normalizeName("Gabriel dos Santos Magalhães")).toBe("gabriel dos santos magalhaes");
    expect(normalizeName("Mac Allister-Jr.")).toBe("mac allister jr");
  });
  it("이름 점수", () => {
    expect(nameScore(base, "Jérémy Jacquet")).toBe(1);
    expect(nameScore(base, "Hikaru Umakoshi")).toBe(0);
    expect(nameScore(base, null)).toBe(0);
  });
});

describe("matchPlayer", () => {
  it("1순위: reep 의 FPL code 연결", () => {
    expect(matchPlayer(base, [reep()], [])).toEqual({ status: "matched", qid: "Q99", method: "reep-opta", apiFootballId: 7 });
  });

  it("reep 연결이라도 생년월일이 다르면 거부", () => {
    expect(matchPlayer(base, [reep({ dateOfBirth: "2000-01-01" })], []).status).toBe("unmatched");
  });

  it("reep 에 QID 가 여러 개면 모호", () => {
    expect(matchPlayer(base, [reep(), reep({ wikidataQid: "Q100" })], []).status).toBe("ambiguous");
  });

  it("2순위: 생년월일 + 이름 + 구단", () => {
    const r = matchPlayer(base, undefined, [
      cand({ qid: "Q124283398", labelEn: "Jérémy Jacquet", clubQids: ["Q1130849"] }),
      cand({ qid: "Q2", labelEn: "Hikaru Umakoshi" }),
    ]);
    expect(r).toMatchObject({ status: "matched", qid: "Q124283398", method: "wikidata-dob-name-club" });
  });

  it("구단 이력이 없으면 이름 완전 일치일 때만 (비고 남김)", () => {
    const r = matchPlayer(base, undefined, [cand({ qid: "Q5", labelEn: "Jeremy Jacquet" })]);
    expect(r).toMatchObject({ status: "matched", qid: "Q5" });
    expect(r.status === "matched" && r.note).toBeTruthy();
  });

  it("부분 일치 + 구단 미확인은 보류", () => {
    expect(matchPlayer(base, undefined, [cand({ labelEn: "Jeremy Someone" })]).status).toBe("unmatched");
  });

  it("같은 조건 후보가 둘이면 모호", () => {
    const r = matchPlayer(base, undefined, [
      cand({ qid: "Q5", labelEn: "Jeremy Jacquet", clubQids: ["Q1130849"] }),
      cand({ qid: "Q6", labelEn: "Jérémy Jacquet", clubQids: ["Q1130849"] }),
    ]);
    expect(r.status).toBe("ambiguous");
  });

  it("생년월일이 없으면 대체 매칭을 하지 않는다", () => {
    expect(matchPlayer({ ...base, birthDate: null }, undefined, [cand({ labelEn: "Jeremy Jacquet" })]).status).toBe("unmatched");
  });

  it("생년월일이 다른 후보는 무시", () => {
    expect(matchPlayer(base, undefined, [cand({ labelEn: "Jeremy Jacquet", birthDate: "2005-07-14" })]).status).toBe("unmatched");
  });
});
