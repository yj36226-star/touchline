// 수집·시드 기준 상수 (메인 추가 지시 A).
// 나중에 약 100명으로 넓힐 때는 SEED_TARGET_CLUBS 를 20개 구단 전체로 바꾸면 된다.

/** 시드 대상 구단 (FPL short_name). 빅4: 아스널·첼시·리버풀·맨유 (2026-12-05 사용자 결정) */
export const SEED_TARGET_CLUBS = ["ARS", "CHE", "LIV", "MUN"] as const;

/** 구단별 골키퍼 수: 이번 시즌 출전시간 1위 골키퍼 (2026-12-05 사용자 결정) */
export const GOALKEEPERS_PER_CLUB = 1;

/** 구단별 필드 플레이어 수: 골키퍼 제외 출전시간 상위 N명 (2026-12-05 사용자 결정) */
export const OUTFIELD_PER_CLUB = 4;

/**
 * 구단별 최소 공격수(FPL FWD) 수. 필드 상위 N명에 공격수가 이보다 적으면
 * 출전시간이 가장 적은 비공격수를 출전시간 최상위 공격수로 바꾼다.
 * 사용자가 아직 정하지 않아 0 (끔). 나중에 1 로 바꿀 수 있다.
 */
export const MIN_FORWARDS_PER_CLUB = 0;

/** 구단별 시드 인원 합계 (골키퍼 + 필드) */
export const PLAYERS_PER_CLUB = GOALKEEPERS_PER_CLUB + OUTFIELD_PER_CLUB;

/**
 * 시드에서 뺄 FPL 상태. u = 이적·임대로 팀을 떠남, n = 리그 출전 자격 없음.
 * (부상 i·징계 s·불확실 d 는 주전급일 수 있으므로 포함)
 */
export const EXCLUDED_FPL_STATUS = ["u", "n"] as const;

/** 경기 후 갱신: 경기 종료(finished) 후 이 시간 안의 경기만 다시 본다 */
export const AFTER_MATCH_LOOKBACK_HOURS = 48;

export const SEED_SELECT_OPTIONS = {
  clubs: SEED_TARGET_CLUBS,
  goalkeepers: GOALKEEPERS_PER_CLUB,
  outfield: OUTFIELD_PER_CLUB,
  minForwards: MIN_FORWARDS_PER_CLUB,
  excludedStatus: EXCLUDED_FPL_STATUS,
} as const;
