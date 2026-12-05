"use server";
// 회원 가입·로그인·로그아웃 서버 액션 (Phase 9). 서버 함수는 lib/community/auth.ts 그대로 부른다(docs/community-interface.md 3-1).
// 가입 양식에는 문의 양식과 같은 함정 칸·3초 검사를 붙인다(자동 가입 거르기).
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { signIn, signOut, signUp } from "@/lib/community/auth";
import { clearMemberSessionCookie, getRequestIpHash, setMemberSessionCookie } from "@/lib/community/session";
import { HONEYPOT_FIELD, STARTED_AT_FIELD, checkTiming, isHoneypotFilled } from "@/lib/contact/rules";
import { safeNextPath } from "@/components/community/format";

export type AuthFormState = { status: "idle" } | { status: "error"; message: string; fieldErrors: Record<string, string> };

const str = (fd: FormData, name: string): string => {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
};

export async function signUpAction(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  if (isHoneypotFilled(fd.get(HONEYPOT_FIELD))) return { status: "error", message: "가입하지 못했습니다. 페이지를 새로 고친 뒤 다시 해 주세요.", fieldErrors: {} };
  const timing = checkTiming(fd.get(STARTED_AT_FIELD), now);
  if (timing === "too_fast" || timing === "missing") return { status: "error", message: "조금 너무 빨리 보냈습니다. 몇 초 뒤에 다시 눌러 주세요.", fieldErrors: {} };
  if (timing === "stale") return { status: "error", message: "화면을 연 지 오래되었습니다. 페이지를 새로 고친 뒤 다시 해 주세요.", fieldErrors: {} };

  const input = {
    email: str(fd, "email"),
    password: str(fd, "password"),
    nickname: str(fd, "nickname"),
    ageOver14: fd.get("ageOver14") === "on",
    agreeTerms: fd.get("agreeTerms") === "on",
    agreePrivacy: fd.get("agreePrivacy") === "on",
  };
  // 비밀번호 확인 칸은 화면에서만 쓰는 칸 (서버 함수에는 넘기지 않는다)
  if (input.password !== str(fd, "passwordConfirm")) {
    return { status: "error", message: "입력한 내용을 확인해 주세요.", fieldErrors: { passwordConfirm: "두 비밀번호가 다릅니다." } };
  }
  const res = await signUp(prisma, input as Parameters<typeof signUp>[1], { ipHash: await getRequestIpHash() });
  if (!res.ok) return { status: "error", message: res.message, fieldErrors: res.fieldErrors ?? {} };
  await setMemberSessionCookie(res.data.sessionToken, res.data.expiresAt);
  revalidatePath("/", "layout");
  redirect(safeNextPath(str(fd, "next") || "/board"));
}

export async function signInAction(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const res = await signIn(prisma, { email: str(fd, "email"), password: str(fd, "password") }, { ipHash: await getRequestIpHash() });
  if (!res.ok) return { status: "error", message: res.message, fieldErrors: res.fieldErrors ?? {} };
  await setMemberSessionCookie(res.data.sessionToken, res.data.expiresAt);
  revalidatePath("/", "layout");
  redirect(safeNextPath(str(fd, "next") || "/board"));
}

export async function signOutAction(): Promise<void> {
  const token = await clearMemberSessionCookie();
  await signOut(prisma, token);
  revalidatePath("/", "layout");
  redirect("/board");
}
