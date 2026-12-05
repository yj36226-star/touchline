// 시드 대상 선정·슬러그 같은 순수 함수 (테스트 대상).
import type { FplBootstrap, FplElement } from "../../lib/sources/fpl";
import { parseStrictIsoDate } from "../../lib/db/validation";
import { normalizeName } from "../../lib/sources/matching";

export interface SelectOptions {
  clubs: readonly string[];
  /** 구단별 골키퍼 수 (출전시간 순) */
  goalkeepers: number;
  /** 구단별 필드 플레이어 수 (골키퍼 제외, 출전시간 순) */
  outfield: number;
  /** 필드 플레이어 중 최소 공격수(FPL FWD) 수. 0 이면 보정하지 않는다 */
  minForwards: number;
  excludedStatus: readonly string[];
}

export interface SelectShortage {
  club: string;
  kind: "GK" | "OUTFIELD" | "FWD";
  wanted: number;
  got: number;
}

const byMinutes = (a: FplElement, b: FplElement) => b.minutes - a.minutes || b.starts - a.starts || a.id - b.id;

/**
 * 대상 구단별로 골키퍼 N명 + 필드 플레이어 출전시간 상위 M명을 고른다 (2026-12-05 사용자 결정).
 * 동률이면 선발 수 → FPL id 순 (실행마다 같은 결과). 출전시간 0분·제외 상태 선수는 고르지 않는다.
 * minForwards > 0 이면 필드 선택에 공격수가 부족할 때 출전시간이 가장 적은 비공격수를 공격수로 바꾼다.
 */
export function selectSeedTargets(
  boot: Pick<FplBootstrap, "teams" | "elements">,
  opts: SelectOptions,
): { targets: FplElement[]; missingClubs: string[]; shortages: SelectShortage[] } {
  const teamByShort = new Map(boot.teams.map((t) => [t.short_name, t]));
  const targets: FplElement[] = [];
  const missingClubs: string[] = [];
  const shortages: SelectShortage[] = [];
  for (const short of opts.clubs) {
    const team = teamByShort.get(short);
    if (!team) {
      missingClubs.push(short);
      continue;
    }
    const pool = boot.elements
      .filter((e) => e.team === team.id && e.minutes > 0 && !opts.excludedStatus.includes(e.status))
      .sort(byMinutes);
    const gks = pool.filter((e) => e.element_type === 1).slice(0, opts.goalkeepers);
    const field = pool.filter((e) => e.element_type !== 1);
    const chosen = field.slice(0, opts.outfield);

    if (opts.minForwards > 0) {
      const spare = field.filter((e) => e.element_type === 4 && !chosen.includes(e));
      while (chosen.filter((e) => e.element_type === 4).length < opts.minForwards && spare.length > 0) {
        // chosen 은 출전시간 순이므로 뒤에서 첫 비공격수가 출전시간이 가장 적은 비공격수
        const lastNonFwd = [...chosen].reverse().find((e) => e.element_type !== 4);
        if (!lastNonFwd) break;
        chosen.splice(chosen.indexOf(lastNonFwd), 1, spare.shift()!);
      }
      chosen.sort(byMinutes);
      const fwd = chosen.filter((e) => e.element_type === 4).length;
      if (fwd < opts.minForwards) shortages.push({ club: short, kind: "FWD", wanted: opts.minForwards, got: fwd });
    }
    if (gks.length < opts.goalkeepers) shortages.push({ club: short, kind: "GK", wanted: opts.goalkeepers, got: gks.length });
    if (chosen.length < opts.outfield) shortages.push({ club: short, kind: "OUTFIELD", wanted: opts.outfield, got: chosen.length });
    targets.push(...gks, ...chosen);
  }
  return { targets, missingClubs, shortages };
}

export function slugify(name: string): string {
  return normalizeName(name).replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "player";
}

/** "1995-09-15" → UTC 자정 Date. 형식이 틀리거나 없는 날짜(2026-02-30)면 null. */
export function parseIsoDate(s: string | null | undefined): Date | null {
  return s ? parseStrictIsoDate(s) : null;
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
