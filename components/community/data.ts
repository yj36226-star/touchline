// 게시판 화면이 서버에서 읽는 것 (Phase 9). lib/community 함수를 부르고 화면 모양으로만 바꾼다.
import "server-only";
import { connection } from "next/server";
import { prisma } from "@/lib/db/client";
import { listTagOptions } from "@/lib/community/posts";
import { listTakenDownCrestShortNames } from "@/lib/db/queries/clubs";
import { getCurrentMember } from "@/lib/community/session";
import type { CommentView } from "@/lib/community/posts";
import type { CommentItemData } from "./Comments";
import type { TagOptionClub, TagOptionPlayer } from "./PostEditor";
import { relativeTime } from "./format";

export async function loadTagOptions(): Promise<{ clubs: TagOptionClub[]; players: TagOptionPlayer[]; takenDownCrests: string[] }> {
  const [{ clubs, players }, takenDownCrests] = await Promise.all([listTagOptions(prisma), listTakenDownCrestShortNames()]);
  const name = new Map(clubs.map((c) => [c.id, c.nameKo]));
  return {
    clubs,
    players: players.map((p) => ({ id: p.id, nameKo: p.nameKo, nameEn: p.nameEn, clubId: p.clubId, clubName: p.clubId ? (name.get(p.clubId) ?? null) : null })),
    takenDownCrests,
  };
}

/** 댓글에 "12분 전" 같은 표시를 서버에서 붙인다 (브라우저 시계와 어긋나지 않게) */
export function withWhen(list: CommentView[], now: Date): CommentItemData[] {
  return list.map((c) => ({ ...c, when: relativeTime(c.createdAt, now), replies: withWhen(c.replies, now) }));
}

/**
 * 요청 때만 그리는 화면의 회원 읽기. connection() 을 먼저 불러 "지금 시각"을 쓰는 서버 함수가
 * 미리 그리기(prerender) 단계에서 돌지 않게 한다(cacheComponents). Suspense 안에서만 부른다.
 */
export async function requestMember() {
  await connection();
  return getCurrentMember();
}
