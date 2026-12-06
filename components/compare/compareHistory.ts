// 선수 비교 기록 (이 브라우저에만 저장, 서버로 보내지 않음). 2026-12-06 사용자 요청.
// - 최근 고른 선수: 검색 칸을 비웠을 때 먼저 보여 준다.
// - 최근 비교한 두 선수: 비교 화면 위에 바로 가기로 보여 준다.

export interface RecentCompare {
  a: string;
  b: string;
  aName: string;
  bName: string;
  at: number;
}

const PLAYERS_KEY = "touchline:compare-recent-players";
const COMPARES_KEY = "touchline:compare-history";
const EVENT = "touchline:compare-history-change";
export const MAX_RECENT_PLAYERS = 8;
export const MAX_RECENT_COMPARES = 10;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)는 기록 없이 동작
  }
}

export function parseRecentPlayers(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v)
      ? v
          .filter((x): x is string => typeof x === "string")
          .slice(0, MAX_RECENT_PLAYERS)
      : [];
  } catch {
    return [];
  }
}

export function parseRecentCompares(raw: string | null): RecentCompare[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (x): x is RecentCompare =>
          !!x &&
          typeof x === "object" &&
          typeof x.a === "string" &&
          typeof x.b === "string" &&
          typeof x.aName === "string" &&
          typeof x.bName === "string" &&
          typeof x.at === "number",
      )
      .slice(0, MAX_RECENT_COMPARES);
  } catch {
    return [];
  }
}

/** 순수 함수: 맨 앞에 넣고 중복 제거, 최대 개수까지 */
export function pushRecentPlayer(list: string[], slug: string): string[] {
  return [slug, ...list.filter((s) => s !== slug)].slice(0, MAX_RECENT_PLAYERS);
}

/** 순수 함수: 같은 두 선수(순서 무관)는 하나로 */
export function pushRecentCompare(
  list: RecentCompare[],
  item: RecentCompare,
): RecentCompare[] {
  const same = (x: RecentCompare) =>
    (x.a === item.a && x.b === item.b) || (x.a === item.b && x.b === item.a);
  return [item, ...list.filter((x) => !same(x))].slice(0, MAX_RECENT_COMPARES);
}

export function rememberPlayer(slug: string) {
  write(
    PLAYERS_KEY,
    pushRecentPlayer(parseRecentPlayers(read(PLAYERS_KEY)), slug),
  );
}

export function rememberCompare(item: RecentCompare) {
  write(
    COMPARES_KEY,
    pushRecentCompare(parseRecentCompares(read(COMPARES_KEY)), item),
  );
}

export function clearHistory() {
  try {
    window.localStorage.removeItem(PLAYERS_KEY);
    window.localStorage.removeItem(COMPARES_KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // 무시
  }
}

// useSyncExternalStore 용
export function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}
export const playersSnapshot = () => read(PLAYERS_KEY);
export const comparesSnapshot = () => read(COMPARES_KEY);
export const serverSnapshot = () => null;
