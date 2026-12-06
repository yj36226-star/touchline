// 1군 스쿼드 판별 (Phase 1c, 2026-12-05 사용자 결정: 빅4 1군 스쿼드 전원, 같은 날 빅6로 확대).
// FPL bootstrap 의 구단 선수 목록에는 이미 팀을 떠난 선수도 남아 있다. FPL status 로 걸러 낸다.
// 화면(구단 페이지 스쿼드)과 시드 선정이 같은 기준을 쓰도록 여기 한 곳에 둔다.

/**
 * 스쿼드에서 뺄 FPL 상태.
 * - u: 이적·임대로 팀을 떠남 (FPL news 예: "Has joined ... on loan for the rest of the season")
 * - n: 리그 출전 자격 없음 (임대 원소속팀 상대 등)
 * 부상 i · 징계 s · 불확실 d 는 1군 소속이므로 포함한다.
 */
export const SQUAD_EXCLUDED_FPL_STATUS = ["u", "n"] as const;

/** FPL 상태로 1군 스쿼드 소속인지. 상태를 모르면(null) 소속으로 본다. */
export function isSquadMember(fplStatus: string | null | undefined): boolean {
  return (
    !fplStatus ||
    !(SQUAD_EXCLUDED_FPL_STATUS as readonly string[]).includes(fplStatus)
  );
}
