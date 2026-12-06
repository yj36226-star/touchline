"use server";
// 내 정보 서버 액션 (Phase 9 보충): 닉네임 바꾸기 · 탈퇴. 규칙(30일 1번·중복·비밀번호 확인·잠금)은 서버 함수(lib/community/auth.ts)가 정한다.
// 탈퇴는 성공하면 세션 쿠키를 지우고 탈퇴 완료 화면으로 보낸다(docs/community-interface.md 3-1·8장).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { changeNickname, withdraw } from "@/lib/community/auth";
import { clearMemberSessionCookie, getCurrentMember, getRequestIpHash } from "@/lib/community/session";

export type AccountFormState =
  | { status: "idle" }
  | { status: "ok"; message: string }
  | { status: "error"; message: string; fieldErrors: Record<string, string> };

const str = (fd: FormData, name: string): string => {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
};

export async function changeNicknameAction(_prev: AccountFormState, fd: FormData): Promise<AccountFormState> {
  const res = await changeNickname(prisma, await getCurrentMember(), { nickname: str(fd, "nickname") });
  if (!res.ok) return { status: "error", message: res.message, fieldErrors: res.fieldErrors ?? {} };
  revalidatePath("/", "layout");
  return { status: "ok", message: `닉네임을 "${res.data.nickname}"(으)로 바꿨습니다. 다음 변경은 30일 뒤에 할 수 있습니다.` };
}

export async function withdrawAction(_prev: AccountFormState, fd: FormData): Promise<AccountFormState> {
  // 확인 단계: 안내를 읽었다는 체크가 없으면 서버 함수까지 가지 않는다
  if (fd.get("confirm") !== "on") {
    return { status: "error", message: "안내 내용을 확인했다는 칸에 체크해 주세요.", fieldErrors: { confirm: "체크해 주세요." } };
  }
  const res = await withdraw(prisma, await getCurrentMember(), { password: str(fd, "password") }, { ipHash: await getRequestIpHash() });
  if (!res.ok) return { status: "error", message: res.message, fieldErrors: res.fieldErrors ?? {} };
  await clearMemberSessionCookie();
  revalidatePath("/", "layout");
  redirect("/me/bye");
}
