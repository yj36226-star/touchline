// 내린 사진·엠블럼을 화면 조회 결과에서 빼는 순수 함수 (Phase 9 보충). lib/db/queries 가 쓴다.
// 사진 행에 takenDownAt 이 있으면(운영자·터미널이 "먼저 내리기") 사진이 없는 것처럼 null → 화면은 이니셜 아바타.

/** 사진 select 에 더하는 칸 */
export const PHOTO_TAKEDOWN_FIELDS = { takenDownAt: true } as const;

export function visiblePhoto<P extends { takenDownAt: Date | null }>(photo: P | null | undefined): Omit<P, "takenDownAt"> | null {
  if (!photo || photo.takenDownAt) return null;
  const { takenDownAt: _down, ...rest } = photo;
  void _down;
  return rest;
}

/** 행의 photo 칸을 visiblePhoto 로 바꾼다 */
export function withVisiblePhoto<R extends { photo: { takenDownAt: Date | null } | null }>(row: R): Omit<R, "photo"> & { photo: Omit<NonNullable<R["photo"]>, "takenDownAt"> | null } {
  return { ...row, photo: visiblePhoto(row.photo) };
}
