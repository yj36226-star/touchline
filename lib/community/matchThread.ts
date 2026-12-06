// 승부예측 댓글방 (Phase 11). 경기마다 운영자 글 1개를 처음 열릴 때 만들고, 사람들은 그 글에 댓글을 단다.
// 게시판 목록에는 나오지 않는다(listPosts 가 matchId 있는 글을 뺀다). 댓글 규칙·신고·공감은 게시판 댓글과 같다.
import type { DbOrTx } from "./core";
import { similarityKey } from "./moderation";

export async function ensureMatchThread(
  db: DbOrTx,
  matchId: number,
  title: string,
): Promise<number> {
  const found = await db.post.findUnique({
    where: { matchId },
    select: { id: true },
  });
  if (found) return found.id;
  try {
    const created = await db.post.create({
      data: {
        kind: "board",
        category: "discussion",
        title,
        body: "터치라인의 승부예측을 보고, 여러분의 예상과 이유를 댓글로 남겨 주세요.",
        byAdmin: true,
        authorId: null,
        matchId,
        similarityKey: similarityKey(`match-${matchId}`),
      },
      select: { id: true },
    });
    return created.id;
  } catch {
    // 두 사람이 동시에 처음 열면 한쪽이 유일값 충돌 → 이미 만들어진 글을 쓴다
    const again = await db.post.findUnique({
      where: { matchId },
      select: { id: true },
    });
    if (again) return again.id;
    throw new Error("승부예측 댓글방을 만들지 못했습니다.");
  }
}
