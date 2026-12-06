"use server";
// 승부예측 서버 액션: 화면은 이것만 부르고, 이것은 lib/league/votes.ts 를 그대로 부른다.
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { getCurrentMember } from "@/lib/community/session";
import { castVote } from "@/lib/league/votes";

export async function castVoteAction(matchId: number, pick: string) {
  const res = await castVote(prisma, await getCurrentMember(), {
    matchId,
    pick,
  });
  if (res.ok) revalidatePath("/predictions", "layout");
  return res;
}
