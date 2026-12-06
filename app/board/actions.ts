"use server";
// 게시판 서버 액션 (Phase 9). 화면은 이 함수들만 부르고, 이 함수들은 lib/community/* 를 그대로 부른다
// (서버 로직을 화면에서 다시 만들지 않는다 — docs/community-interface.md 8장).
// 결과는 서버 함수의 Result 를 그대로 돌려준다(던지지 않음). 성공하면 게시판 화면을 새로 그린다.
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { getCurrentMember } from "@/lib/community/session";
import { acceptAnswer, addComment, createPost, judgeEvidence, toggleLike, updateComment, updatePost } from "@/lib/community/posts";
import { submitReport } from "@/lib/community/reports";
import { submitRatings } from "@/lib/community/ratings";
import { buildEvidenceSnapshot, getCurrentEvidence, listEvidenceOptions, type EvidenceOption, type EvidenceSnapshot } from "@/lib/community/evidence";
import { fail, type Result } from "@/lib/community/result";
import type { CommentInput, EvidencePick, PostInput, RatingsInput, ReportInput } from "@/lib/community/rules";

const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0 && v < 2 ** 31;
const badId = () => fail("VALIDATION", "잘못된 요청입니다. 페이지를 새로 고쳐 주세요.");

function refreshBoard() {
  revalidatePath("/board", "layout");
}

export async function createPostAction(input: PostInput) {
  const res = await createPost(prisma, await getCurrentMember(), input);
  if (res.ok) refreshBoard();
  return res;
}

export async function updatePostAction(postId: number, input: PostInput) {
  if (!isId(postId)) return badId();
  const res = await updatePost(prisma, await getCurrentMember(), postId, input);
  if (res.ok) refreshBoard();
  return res;
}

export async function addCommentAction(input: CommentInput) {
  const res = await addComment(prisma, await getCurrentMember(), input);
  if (res.ok) refreshBoard();
  return res;
}

export async function updateCommentAction(commentId: number, body: string) {
  if (!isId(commentId) || typeof body !== "string") return badId();
  const res = await updateComment(prisma, await getCurrentMember(), commentId, { body });
  if (res.ok) refreshBoard();
  return res;
}

export async function toggleLikeAction(targetType: "post" | "comment" | "rating", targetId: number) {
  if (!isId(targetId) || !["post", "comment", "rating"].includes(targetType)) return badId();
  const res = await toggleLike(prisma, await getCurrentMember(), { targetType, targetId });
  if (res.ok) refreshBoard();
  return res;
}

export async function acceptAnswerAction(postId: number, commentId: number) {
  if (!isId(postId) || !isId(commentId)) return badId();
  const res = await acceptAnswer(prisma, await getCurrentMember(), { postId, commentId });
  if (res.ok) refreshBoard();
  return res;
}

export async function judgeEvidenceAction(postId: number, verdict: "sufficient" | "insufficient") {
  if (!isId(postId) || (verdict !== "sufficient" && verdict !== "insufficient")) return badId();
  const res = await judgeEvidence(prisma, await getCurrentMember(), { postId, verdict });
  if (res.ok) refreshBoard();
  return res;
}

export async function submitReportAction(input: ReportInput) {
  const res = await submitReport(prisma, await getCurrentMember(), input);
  if (res.ok) refreshBoard();
  return res;
}

export async function submitRatingsAction(input: RatingsInput) {
  const res = await submitRatings(prisma, await getCurrentMember(), input);
  if (res.ok) refreshBoard();
  return res;
}

// ── 근거 카드 고르기 (읽기 전용: 선수 지표의 지금 수치) ──

export async function evidenceOptionsAction(playerId: number): Promise<Result<EvidenceOption[]>> {
  if (!isId(playerId)) return badId();
  return { ok: true, data: await listEvidenceOptions(prisma, playerId) };
}

/** 고른 카드 미리 보기 (저장 때는 서버가 다시 계산해 고정한다) */
export async function evidencePreviewAction(pick: EvidencePick): Promise<Result<EvidenceSnapshot>> {
  if (!pick || !isId(pick.playerId) || typeof pick.metricKey !== "string" || pick.metricKey.length > 40) return badId();
  const snap = await buildEvidenceSnapshot(prisma, { playerId: pick.playerId, metricKey: pick.metricKey });
  if (!snap) return fail("EVIDENCE_INVALID", "이 선수·지표의 수치를 찾지 못했습니다.");
  return { ok: true, data: snap };
}

/** "지금 수치 보기" */
export async function currentEvidenceAction(cardId: number): Promise<Result<EvidenceSnapshot>> {
  if (!isId(cardId)) return badId();
  const snap = await getCurrentEvidence(prisma, cardId);
  if (!snap) return fail("NOT_FOUND", "지금 수치를 계산하지 못했습니다(시즌 기록 없음).");
  return { ok: true, data: snap };
}
