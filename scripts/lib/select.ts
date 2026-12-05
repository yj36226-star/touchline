// 시드 대상 선정·슬러그 같은 순수 함수 (테스트 대상).
import type { FplBootstrap, FplElement } from "../../lib/sources/fpl";
import { parseStrictIsoDate } from "../../lib/db/validation";
import { normalizeName } from "../../lib/sources/matching";

export interface SelectOptions {
  /** all = 대상 구단 1군 스쿼드 전원 (출전 0분 포함), top = 골키퍼 N + 필드 출전시간 상위 M (출전 0분 제외) */
  mode: "all" | "top";
  clubs: readonly string[];
  /** top 모드: 구단별 골키퍼 수 (출전시간 순) */
  goalkeepers: number;
  /** top 모드: 구단별 필드 플레이어 수 (골키퍼 제외, 출전시간 순) */
  outfield: number;
  /** 스쿼드에서 뺄 FPL 상태 (팀을 떠난 선수) */
  excludedStatus: readonly string[];
}

export interface SelectShortage {
  club: string;
  kind: "GK" | "OUTFIELD";
  wanted: number;
  got: number;
}

const byMinutes = (a: FplElement, b: FplElement) => b.minutes - a.minutes || b.starts - a.starts || a.id - b.id;

/**
 * 대상 구단별 시드 선수를 고른다. 결과는 구단 순서 → 골키퍼 먼저 → 출전시간 순 (실행마다 같은 결과).
 * - all (2026-12-05 사용자 결정): 제외 상태(팀을 떠남)가 아닌 선수 전원. 출전 0분도 포함.
 * - top: 골키퍼 N명 + 필드 출전시간 상위 M명. 출전시간 0분은 고르지 않는다. 동률이면 선발 수 → FPL id 순.
 */
export function selectSeedTargets(
  boot: Pick<FplBootstrap, "teams" | "elements">,
  opts: SelectOptions,
): { targets: FplElement[]; missingClubs: string[]; shortages: SelectShortage[]; excluded: FplElement[] } {
  const teamByShort = new Map(boot.teams.map((t) => [t.short_name, t]));
  const targets: FplElement[] = [];
  const missingClubs: string[] = [];
  const shortages: SelectShortage[] = [];
  const excluded: FplElement[] = [];
  for (const short of opts.clubs) {
    const team = teamByShort.get(short);
    if (!team) {
      missingClubs.push(short);
      continue;
    }
    const squad: FplElement[] = [];
    for (const e of boot.elements.filter((x) => x.team === team.id)) {
      if (opts.excludedStatus.includes(e.status)) excluded.push(e);
      else squad.push(e);
    }
    squad.sort(byMinutes);
    if (opts.mode === "all") {
      targets.push(...squad.filter((e) => e.element_type === 1), ...squad.filter((e) => e.element_type !== 1));
      continue;
    }
    const pool = squad.filter((e) => e.minutes > 0);
    const gks = pool.filter((e) => e.element_type === 1).slice(0, opts.goalkeepers);
    const chosen = pool.filter((e) => e.element_type !== 1).slice(0, opts.outfield);
    if (gks.length < opts.goalkeepers) shortages.push({ club: short, kind: "GK", wanted: opts.goalkeepers, got: gks.length });
    if (chosen.length < opts.outfield) shortages.push({ club: short, kind: "OUTFIELD", wanted: opts.outfield, got: chosen.length });
    targets.push(...gks, ...chosen);
  }
  return { targets, missingClubs, shortages, excluded };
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
