// 선수 ID 매칭 (CLAUDE.md 4장, 13-1 6번).
// 1순위: FPL code = reep key_opta_numeric → 위키데이터 QID (생년월일이 서로 다르면 거부)
// 2순위: 위키데이터에서 같은 생년월일의 축구 선수 후보 → 이름 유사도 + 소속 구단(P54)으로 하나만 남을 때 채택
// 어느 쪽도 확신할 수 없으면 매칭하지 않고 docs/unmatched.md 에 남긴다 (틀린 연결보다 빈칸이 낫다).
import type { ReepPerson } from "./reep";
import type { WikidataCandidate } from "./wikidata";

const SPECIAL: Record<string, string> = { ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ł: "l", ı: "i", þ: "th", ð: "d" };

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[øæœßđłıþð]/g, (c) => SPECIAL[c] ?? c)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): string[] {
  return normalizeName(s)
    .split(" ")
    .filter((t) => t.length > 1);
}

/** 후보 이름의 토큰이 FPL 이름(성·이름·표시명)에 얼마나 들어 있는지 (0~1). */
export function nameScore(fpl: { firstName: string; secondName: string; webName: string }, candidate: string | null): number {
  if (!candidate) return 0;
  const cand = tokens(candidate);
  if (cand.length === 0) return 0;
  const pool = new Set([...tokens(fpl.firstName), ...tokens(fpl.secondName), ...tokens(fpl.webName)]);
  const hit = cand.filter((t) => pool.has(t)).length;
  return hit / cand.length;
}

export interface FplIdentity {
  fplId: number;
  fplCode: number;
  firstName: string;
  secondName: string;
  webName: string;
  birthDate: string | null; // YYYY-MM-DD
  clubQid: string | null;
}

export type MatchResult =
  | { status: "matched"; qid: string; method: "reep-opta" | "wikidata-dob-name-club"; apiFootballId: number | null; note?: string }
  | { status: "unmatched" | "ambiguous"; reason: string; candidates?: string[] };

const NAME_THRESHOLD = 0.5;

export function matchPlayer(fpl: FplIdentity, reep: ReepPerson[] | undefined, wikidataCandidates: WikidataCandidate[]): MatchResult {
  // 1순위: reep
  const withQid = (reep ?? []).filter((p) => p.wikidataQid);
  const qids = [...new Set(withQid.map((p) => p.wikidataQid!))];
  if (qids.length === 1) {
    const person = withQid[0];
    if (fpl.birthDate && person.dateOfBirth && fpl.birthDate !== person.dateOfBirth) {
      return {
        status: "unmatched",
        reason: `reep 연결은 있으나 생년월일 불일치 (FPL ${fpl.birthDate} / reep ${person.dateOfBirth})`,
        candidates: qids,
      };
    }
    const afIds = [...new Set(withQid.map((p) => p.apiFootballId).filter((x): x is number => x !== null))];
    return { status: "matched", qid: qids[0], method: "reep-opta", apiFootballId: afIds.length === 1 ? afIds[0] : null };
  }
  if (qids.length > 1) {
    return { status: "ambiguous", reason: "reep 에서 같은 FPL code 에 위키데이터 QID 가 여러 개", candidates: qids };
  }

  // 2순위: 위키데이터 생년월일 + 이름 + 구단
  if (!fpl.birthDate) return { status: "unmatched", reason: "reep 연결 없음, FPL 생년월일 없음" };
  const sameDob = wikidataCandidates.filter((c) => c.birthDate === fpl.birthDate);
  const scored = sameDob
    .map((c) => ({ c, name: nameScore(fpl, c.labelEn), club: fpl.clubQid ? c.clubQids.includes(fpl.clubQid) : false }))
    .filter((x) => x.name >= NAME_THRESHOLD);
  const strong = scored.filter((x) => x.club);
  const pick = strong.length > 0 ? strong : scored.filter((x) => x.name === 1);
  if (pick.length === 1) {
    return {
      status: "matched",
      qid: pick[0].c.qid,
      method: "wikidata-dob-name-club",
      apiFootballId: null,
      note: pick[0].club ? undefined : "구단 이력 미확인 (이름 완전 일치 + 생년월일)",
    };
  }
  if (pick.length > 1 || scored.length > 1) {
    return {
      status: "ambiguous",
      reason: "같은 생년월일·비슷한 이름의 후보가 여러 명",
      candidates: (pick.length > 1 ? pick : scored).map((x) => x.c.qid),
    };
  }
  if (scored.length === 1) {
    return {
      status: "unmatched",
      reason: "같은 생년월일·이름 부분 일치 후보 1명, 구단 이력 미확인이라 보류",
      candidates: [scored[0].c.qid],
    };
  }
  return {
    status: "unmatched",
    reason: sameDob.length ? `같은 생년월일 후보 ${sameDob.length}명 중 이름이 맞는 선수 없음` : "reep 연결 없음, 같은 생년월일 후보 없음",
  };
}
