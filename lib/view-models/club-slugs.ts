// 구단 페이지 주소 (빅6만, docs/design/club-page.md 1-1절, 2026-12-05 사용자 결정으로 빅4 → 빅6).
// Club 테이블에 slug 칼럼이 없어 여기서 정한다. 구단은 위키데이터 QID 로 찾고(DB id 는 환경마다 다르다),
// 화면의 구단 칩은 약칭으로 링크 여부를 정한다(빅6 약칭은 Club 테이블에서 하나씩뿐).

export interface Big6Club {
  slug: string;
  shortName: string;
  wikidataQid: string;
  /** 머리말 한국어 이름 (DB 에 구단 행이 아직 없을 때도 쓴다) */
  nameKo: string;
  /** 머리말 영어 이름 (FPL 의 "Man Utd" 같은 줄임 대신) */
  nameEnFull: string;
}

export const BIG6_CLUBS: readonly Big6Club[] = [
  { slug: "arsenal", shortName: "ARS", wikidataQid: "Q9617", nameKo: "아스널", nameEnFull: "Arsenal" },
  { slug: "chelsea", shortName: "CHE", wikidataQid: "Q9616", nameKo: "첼시", nameEnFull: "Chelsea" },
  { slug: "liverpool", shortName: "LIV", wikidataQid: "Q1130849", nameKo: "리버풀", nameEnFull: "Liverpool" },
  { slug: "manchester-city", shortName: "MCI", wikidataQid: "Q50602", nameKo: "맨체스터 시티", nameEnFull: "Manchester City" },
  { slug: "manchester-united", shortName: "MUN", wikidataQid: "Q18656", nameKo: "맨체스터 유나이티드", nameEnFull: "Manchester United" },
  { slug: "tottenham-hotspur", shortName: "TOT", wikidataQid: "Q18741", nameKo: "토트넘 홋스퍼", nameEnFull: "Tottenham Hotspur" },
];

/** 화면 안내 문구용: "아스널·첼시·…" */
export const BIG6_NAMES_KO = BIG6_CLUBS.map((c) => c.nameKo).join("·");

export function big6BySlug(slug: string): Big6Club | null {
  return BIG6_CLUBS.find((c) => c.slug === slug) ?? null;
}

/** 구단 약칭 → 구단 페이지 주소. 빅6가 아니면 null (링크 없이 글자만) */
export function clubHref(shortName: string | null | undefined): string | null {
  const c = BIG6_CLUBS.find((x) => x.shortName === shortName);
  return c ? `/clubs/${c.slug}` : null;
}
