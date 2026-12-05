// 수집·시드 기준 상수.
// 나중에 다른 구단으로 넓힐 때는 SEED_TARGET_CLUBS 에 FPL short_name 을 더하면 된다.
import { SQUAD_EXCLUDED_FPL_STATUS } from "../lib/league/squad";
import { BIG6_SHORT_NAMES } from "../lib/sources/clubs";

/**
 * 시드 대상 구단 (FPL short_name). 빅6: 아스널·첼시·리버풀·맨시티·맨유·토트넘
 * (2026-12-05 사용자 결정: 빅4로 시작, 같은 날 토트넘·맨시티 추가). 목록은 lib/sources/clubs.ts 한 곳에 둔다.
 */
export const SEED_TARGET_CLUBS = BIG6_SHORT_NAMES;

/**
 * 시드 모드 (2026-12-05 사용자 결정: 빅6 1군 스쿼드 전원).
 * - all: 대상 구단 1군 스쿼드 전원. 출전 0분 선수도 포함 (화면에서 표본 부족·정보 없음 처리)
 * - top: 구단별 골키퍼 GOALKEEPERS_PER_CLUB 명 + 필드 출전시간 상위 OUTFIELD_PER_CLUB 명 (이전 기준, 출전 0분 제외)
 */
export const SEED_MODE: "all" | "top" = "all";

/** top 모드: 구단별 골키퍼 수 (출전시간 순) */
export const GOALKEEPERS_PER_CLUB = 1;

/** top 모드: 구단별 필드 플레이어 수 (골키퍼 제외, 출전시간 순) */
export const OUTFIELD_PER_CLUB = 4;

/**
 * 시드에서 뺄 FPL 상태 = 1군 스쿼드에서 빠진 선수. u = 이적·임대로 팀을 떠남, n = 리그 출전 자격 없음.
 * (부상 i·징계 s·불확실 d 는 1군 소속이므로 포함). 기준은 lib/league/squad.ts 한 곳에 둔다.
 */
export const EXCLUDED_FPL_STATUS = SQUAD_EXCLUDED_FPL_STATUS;

/** 경기 후 갱신: 경기 종료(finished) 후 이 시간 안의 경기만 다시 본다 */
export const AFTER_MATCH_LOOKBACK_HOURS = 48;

export const SEED_SELECT_OPTIONS = {
  mode: SEED_MODE,
  clubs: SEED_TARGET_CLUBS,
  goalkeepers: GOALKEEPERS_PER_CLUB,
  outfield: OUTFIELD_PER_CLUB,
  excludedStatus: EXCLUDED_FPL_STATUS,
} as const;
