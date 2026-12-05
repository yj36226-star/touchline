// 게시판 화면이 서버에서 읽는 것 (Phase 9). lib/community 함수를 부르고 화면 모양으로만 바꾼다.
import "server-only";
import { prisma } from "@/lib/db/client";
import { listTagOptions } from "@/lib/community/posts";
import type { CommentView } from "@/lib/community/posts";
import type { CommentItemData } from "./Comments";
import type { TagOptionClub, TagOptionPlayer } from "./PostEditor";
import { relativeTime } from "./format";

export async function loadTagOptions(): Promise<{ clubs: TagOptionClub[]; players: TagOptionPlayer[] }> {
  const { clubs, players } = await listTagOptions(prisma);
  const name = new Map(clubs.map((c) => [c.id, c.nameKo]));
  return {
    clubs,
    players: players.map((p) => ({ id: p.id, nameKo: p.nameKo, nameEn: p.nameEn, clubId: p.clubId, clubName: p.clubId ? (name.get(p.clubId) ?? null) : null })),
  };
}

/** 댓글에 "12분 전" 같은 표시를 서버에서 붙인다 (브라우저 시계와 어긋나지 않게) */
export function withWhen(list: CommentView[], now: Date): CommentItemData[] {
  return list.map((c) => ({ ...c, when: relativeTime(c.createdAt, now), replies: withWhen(c.replies, now) }));
}
