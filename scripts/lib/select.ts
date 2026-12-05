// 시드 대상 선정·슬러그 같은 순수 함수 (테스트 대상).
import type { FplBootstrap, FplElement } from "../../lib/sources/fpl";
import { normalizeName } from "../../lib/sources/matching";

export interface SelectOptions {
  clubs: readonly string[];
  perClub: number;
  excludedStatus: readonly string[];
}

/**
 * 대상 구단별로 이번 시즌 출전시간 상위 N명을 고른다.
 * 동률이면 선발 수 → FPL id 순 (실행마다 같은 결과).
 * 출전시간이 0인 선수는 고르지 않는다.
 */
export function selectSeedTargets(
  boot: Pick<FplBootstrap, "teams" | "elements">,
  opts: SelectOptions,
): { targets: FplElement[]; missingClubs: string[] } {
  const teamByShort = new Map(boot.teams.map((t) => [t.short_name, t]));
  const targets: FplElement[] = [];
  const missingClubs: string[] = [];
  for (const short of opts.clubs) {
    const team = teamByShort.get(short);
    if (!team) {
      missingClubs.push(short);
      continue;
    }
    const pool = boot.elements
      .filter((e) => e.team === team.id && e.minutes > 0 && !opts.excludedStatus.includes(e.status))
      .sort((a, b) => b.minutes - a.minutes || b.starts - a.starts || a.id - b.id);
    targets.push(...pool.slice(0, opts.perClub));
  }
  return { targets, missingClubs };
}

export function slugify(name: string): string {
  return normalizeName(name).replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "player";
}

/** "1995-09-15" → UTC 자정 Date. 형식이 틀리면 null. */
export function parseIsoDate(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 위키데이터 등에서 온 구단 영어 이름 → 3~4글자 약칭 (FPL 에 없는 구단용) */
export function deriveShortName(nameEn: string): string {
  const words = nameEn
    .replace(/\b(F\.?C\.?|A\.?F\.?C\.?|C\.?F\.?|S\.?C\.?|club|football|de|fútbol|futbol)\b/gi, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return nameEn.slice(0, 3).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
