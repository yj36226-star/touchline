"use server";
// 운영자 서버 액션 (Phase 9, 운영자 시안 A 관제 보드). 맨 앞에서 getCurrentAdmin() — 없으면 서버 함수가 ADMIN_REQUIRED 를 돌려준다.
// 로그인은 비밀번호만(2026-12-05 사용자 결정). 잠금·30분 자동 로그아웃·기록은 lib/community/adminAuth.ts 가 한다.
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { adminSignIn, adminSignOut } from "@/lib/community/adminAuth";
import { createNoticePost, resolveReports, setNotice, setPostsStatus, updateContact } from "@/lib/community/admin";
import { restoreCrest, restorePhoto, takeDownCrest, takeDownPhoto } from "@/lib/community/takedown";
import { clearAdminSessionCookie, getCurrentAdmin, getRequestIpHash, setAdminSessionCookie } from "@/lib/community/session";
import type { ContactStatusValue, ReportDecision } from "@/lib/community/labels";
import type { ModTargetType } from "@/lib/community/reports";

export type AdminLoginState = { status: "idle" } | { status: "error"; message: string };

export async function adminSignInAction(_prev: AdminLoginState, fd: FormData): Promise<AdminLoginState> {
  const pw = fd.get("password");
  const res = await adminSignIn(prisma, { password: typeof pw === "string" ? pw : "" }, { ipHash: await getRequestIpHash() });
  if (!res.ok) return { status: "error", message: res.message };
  await setAdminSessionCookie(res.data.sessionToken, res.data.expiresAt);
  redirect("/admin");
}

export async function adminSignOutAction(): Promise<void> {
  const token = await clearAdminSessionCookie();
  await adminSignOut(prisma, token);
  redirect("/admin/login");
}

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/board", "layout");
}

export async function resolveReportsAction(input: { targetType: ModTargetType; targetId: number; decision: ReportDecision; reason: string }) {
  const res = await resolveReports(prisma, await getCurrentAdmin(), input);
  if (res.ok) refresh();
  return res;
}

export async function setPostsStatusAction(input: { postIds: number[]; status: "public" | "hidden"; reason: string }) {
  const res = await setPostsStatus(prisma, await getCurrentAdmin(), input);
  if (res.ok) refresh();
  return res;
}

export async function setNoticeAction(input: { postId: number; pinned: boolean; reason: string }) {
  const res = await setNotice(prisma, await getCurrentAdmin(), input);
  if (res.ok) refresh();
  return res;
}

export async function createNoticePostAction(input: { kind: "board" | "note"; title: string; body: string }) {
  const res = await createNoticePost(prisma, await getCurrentAdmin(), input);
  if (res.ok) refresh();
  return res;
}

export async function updateContactAction(input: { id: number; status?: ContactStatusValue; adminNote?: string | null }) {
  const res = await updateContact(prisma, await getCurrentAdmin(), input);
  if (res.ok) refresh();
  return res;
}

// 엠블럼·선수 사진 "먼저 내리기"·되돌리기 (Phase 9 보충, docs/community-interface.md 3-9). 사유 필수, 처리 기록은 서버가 남긴다.
// 화면 조회가 'use cache'(hours)라서 성공하면 태그를 바로 만료시킨다: 엠블럼 → "clubs", 사진 → "players".

export async function takeDownCrestAction(input: { clubSlug: string; reason: string }) {
  const res = await takeDownCrest(prisma, await getCurrentAdmin(), input);
  if (res.ok) {
    updateTag("clubs");
    refresh();
  }
  return res;
}

export async function restoreCrestAction(input: { clubSlug: string; reason: string }) {
  const res = await restoreCrest(prisma, await getCurrentAdmin(), input);
  if (res.ok) {
    updateTag("clubs");
    refresh();
  }
  return res;
}

export async function takeDownPhotoAction(input: { playerSlug: string; reason: string }) {
  const res = await takeDownPhoto(prisma, await getCurrentAdmin(), input);
  if (res.ok) {
    updateTag("players");
    refresh();
  }
  return res;
}

export async function restorePhotoAction(input: { playerSlug: string; reason: string }) {
  const res = await restorePhoto(prisma, await getCurrentAdmin(), input);
  if (res.ok) {
    updateTag("players");
    refresh();
  }
  return res;
}
