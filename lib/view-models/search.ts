// 선수 검색 (순수 함수). 시드 인원이 적어 메모리에서 거른다.
// 한글 이름·영문 이름·slug 에서 찾고, 영문은 발음 기호와 대소문자를 무시한다.
import type { PlayerSummaryView } from "./player";

export function normalizeQuery(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ø/gi, "o")
    .toLowerCase()
    .replace(/[\s\-·.]+/g, "");
}

export function searchPlayers(players: PlayerSummaryView[], rawQuery: string | undefined | null): PlayerSummaryView[] {
  const q = normalizeQuery((rawQuery ?? "").slice(0, 50));
  if (!q) return players;
  return players.filter((p) =>
    [p.nameKo ?? "", p.nameEn, p.slug].some((field) => normalizeQuery(field).includes(q)),
  );
}

/** 구단별로 묶기 (구단 없는 선수는 마지막) */
export function groupByClub(players: PlayerSummaryView[]): { club: PlayerSummaryView["club"]; players: PlayerSummaryView[] }[] {
  const groups = new Map<string, { club: PlayerSummaryView["club"]; players: PlayerSummaryView[] }>();
  for (const p of players) {
    const key = p.club?.shortName ?? "~none";
    const g = groups.get(key) ?? { club: p.club, players: [] };
    g.players.push(p);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "~none" ? 1 : b === "~none" ? -1 : 0))
    .map(([, g]) => g);
}
