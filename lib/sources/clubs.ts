// 프리미어리그 구단 메타데이터 (FPL short_name 기준).
// - 색은 구단 대표색을 근사한 HEX. 엠블럼(2026-12-05 사용자 결정으로 허용)이 없거나 내렸을 때 화면이 쓰는 색상 칩.
//   엠블럼 이미지는 lib/sources/crests.ts · content/crests/crests.json · public/crests/ (Phase 4d). 리그 로고는 금지.
// - wikidataQid: 위키데이터 소속 이력(P54)의 구단을 FPL 구단과 같은 행으로 합치기 위해 쓴다.
//   2026-12-05 위키데이터 라벨 조회로 확인함.
// - 승격·강등으로 FPL 구단이 바뀌면 여기에 추가한다. 없는 구단은 FPL 영어 이름과 회색 칩으로 대체되고 로그가 남는다.

export interface ClubMeta {
  nameKo: string;
  wikidataQid: string;
  color: string;
}

export const CLUB_META: Record<string, ClubMeta> = {
  ARS: { nameKo: "아스널", wikidataQid: "Q9617", color: "#EF0107" },
  AVL: { nameKo: "아스톤 빌라", wikidataQid: "Q18711", color: "#670E36" },
  BOU: { nameKo: "본머스", wikidataQid: "Q19568", color: "#DA291C" },
  BRE: { nameKo: "브렌트퍼드", wikidataQid: "Q19571", color: "#E30613" },
  BHA: { nameKo: "브라이턴", wikidataQid: "Q19453", color: "#0057B8" },
  BUR: { nameKo: "번리", wikidataQid: "Q19458", color: "#6C1D45" },
  CHE: { nameKo: "첼시", wikidataQid: "Q9616", color: "#034694" },
  COV: { nameKo: "코번트리 시티", wikidataQid: "Q19580", color: "#59CBE8" },
  CRY: { nameKo: "크리스털 팰리스", wikidataQid: "Q19467", color: "#1B458F" },
  EVE: { nameKo: "에버턴", wikidataQid: "Q5794", color: "#003399" },
  FUL: { nameKo: "풀럼", wikidataQid: "Q18708", color: "#000000" },
  HUL: { nameKo: "헐 시티", wikidataQid: "Q19477", color: "#F5A12D" },
  IPS: { nameKo: "입스위치 타운", wikidataQid: "Q9653", color: "#0044A9" },
  LEE: { nameKo: "리즈 유나이티드", wikidataQid: "Q1128631", color: "#FFCD00" },
  LIV: { nameKo: "리버풀", wikidataQid: "Q1130849", color: "#C8102E" },
  MCI: { nameKo: "맨체스터 시티", wikidataQid: "Q50602", color: "#6CABDD" },
  MUN: { nameKo: "맨체스터 유나이티드", wikidataQid: "Q18656", color: "#DA291C" },
  NEW: { nameKo: "뉴캐슬 유나이티드", wikidataQid: "Q18716", color: "#241F20" },
  NFO: { nameKo: "노팅엄 포리스트", wikidataQid: "Q19490", color: "#DD0000" },
  SUN: { nameKo: "선덜랜드", wikidataQid: "Q18739", color: "#EB172B" },
  TOT: { nameKo: "토트넘 홋스퍼", wikidataQid: "Q18741", color: "#132257" },
};

/**
 * 깊게 다루는 구단 = 빅6 (FPL short_name, 약칭 순). 시드 대상·엠블럼 작업 순서의 기준.
 * 2026-12-05 사용자 결정: 빅4(아스널·첼시·리버풀·맨유)로 시작, 같은 날 토트넘·맨시티 추가 (docs/decisions.md).
 */
export const BIG6_SHORT_NAMES = ["ARS", "CHE", "LIV", "MCI", "MUN", "TOT"] as const;

/** FPL 에 없는 구단(커리어 이력의 해외 구단 등)에 쓰는 중립 색상 칩. */
export const NEUTRAL_CLUB_COLOR = "#6B7280";
