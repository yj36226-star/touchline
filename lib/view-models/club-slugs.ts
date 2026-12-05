// 구단 페이지 주소 (빅4만, docs/design/club-page.md 1-1절).
// Club 테이블에 slug 칼럼이 없어 여기서 정한다. 구단은 위키데이터 QID 로 찾고(DB id 는 환경마다 다르다),
// 화면의 구단 칩은 약칭으로 링크 여부를 정한다(빅4 약칭은 Club 테이블에서 하나씩뿐).

export interface Big4Club {
  slug: string;
  shortName: string;
  wikidataQid: string;
  /** 머리말 영어 이름 (FPL 의 "Man Utd" 같은 줄임 대신) */
  nameEnFull: string;
}

export const BIG4_CLUBS: readonly Big4Club[] = [
  { slug: "arsenal", shortName: "ARS", wikidataQid: "Q9617", nameEnFull: "Arsenal" },
  { slug: "chelsea", shortName: "CHE", wikidataQid: "Q9616", nameEnFull: "Chelsea" },
  { slug: "liverpool", shortName: "LIV", wikidataQid: "Q1130849", nameEnFull: "Liverpool" },
  { slug: "manchester-united", shortName: "MUN", wikidataQid: "Q18656", nameEnFull: "Manchester United" },
];

export function big4BySlug(slug: string): Big4Club | null {
  return BIG4_CLUBS.find((c) => c.slug === slug) ?? null;
}

/** 구단 약칭 → 구단 페이지 주소. 빅4가 아니면 null (링크 없이 글자만) */
export function clubHref(shortName: string | null | undefined): string | null {
  const c = BIG4_CLUBS.find((x) => x.shortName === shortName);
  return c ? `/clubs/${c.slug}` : null;
}
