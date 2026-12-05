// 수집·시드 기준 상수 (메인 추가 지시 A).
// 나중에 약 100명으로 넓힐 때는 SEED_TARGET_CLUBS 를 20개 구단 전체로 바꾸면 된다.

/** 시드 대상 구단 (FPL short_name). 빅4: 아스널·첼시·리버풀·맨유 (2026-12-05 사용자 결정) */
export const SEED_TARGET_CLUBS = ["ARS", "CHE", "LIV", "MUN"] as const;

/** 구단별 시드 인원: 이번 시즌 출전시간 상위 N명 */
export const PLAYERS_PER_CLUB = 5;

/**
 * 시드에서 뺄 FPL 상태. u = 이적·임대로 팀을 떠남, n = 리그 출전 자격 없음.
 * (부상 i·징계 s·불확실 d 는 주전급일 수 있으므로 포함)
 */
export const EXCLUDED_FPL_STATUS = ["u", "n"] as const;

/** 경기 후 갱신: 경기 종료(finished) 후 이 시간 안의 경기만 다시 본다 */
export const AFTER_MATCH_LOOKBACK_HOURS = 48;
