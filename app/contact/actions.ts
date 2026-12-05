"use server";
// 문의 보내기 서버 액션 (Phase 7). 클라이언트는 이 함수만 부르고 DB 에는 닿지 않는다.
// 순서: 함정 칸 → 너무 빠른 제출 → 검증(zod) → 같은 출처·하루 전체 제한 → 저장.
// 알림 메일은 아직 없다 (나중 자리: .env.example 의 CONTACT_NOTIFY_EMAIL 등, docs/decisions.md).
import { headers } from "next/headers";
import { prisma } from "@/lib/db/client";
import {
  HONEYPOT_FIELD,
  STARTED_AT_FIELD,
  checkTiming,
  decideRate,
  isHoneypotFilled,
  parseContact,
  type ContactFieldErrors,
  type ContactKind,
} from "@/lib/contact/rules";
import { clientIpFrom, countRecent, hashIp, saveContact } from "@/lib/contact/store";

export type ContactState =
  | { status: "idle" }
  | { status: "error"; message: string; errors: ContactFieldErrors }
  | { status: "sent"; kind: ContactKind; hasReplyEmail: boolean };

const text = (fd: FormData, name: string): string | undefined => {
  const v = fd.get(name);
  return typeof v === "string" ? v : undefined;
};

export async function submitContact(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const now = Date.now();
  const raw = {
    kind: text(formData, "kind"),
    subject: text(formData, "subject"),
    pageUrl: text(formData, "pageUrl"),
    body: text(formData, "body"),
    replyEmail: text(formData, "replyEmail"),
  };

  // 1) 함정 칸: 사람에게는 안 보이는 칸이 채워졌으면 저장하지 않고, 자동 프로그램에게는 접수된 것처럼 보인다
  if (isHoneypotFilled(formData.get(HONEYPOT_FIELD))) {
    const kind = parseContact(raw);
    return { status: "sent", kind: kind.ok ? kind.data.kind : "other", hasReplyEmail: false };
  }

  // 2) 너무 빠른 제출
  const timing = checkTiming(formData.get(STARTED_AT_FIELD), now);
  if (timing === "too_fast" || timing === "missing") {
    return { status: "error", message: "조금 너무 빨리 보냈습니다. 몇 초 뒤에 다시 보내 주세요.", errors: {} };
  }
  if (timing === "stale") {
    return { status: "error", message: "화면을 연 지 오래되었습니다. 내용을 복사해 두고 페이지를 새로 고친 뒤 다시 보내 주세요.", errors: {} };
  }

  // 3) 검증
  const parsed = parseContact(raw);
  if (!parsed.ok) {
    return { status: "error", message: "입력한 내용을 확인해 주세요.", errors: parsed.errors };
  }

  // 4) 보내는 횟수 제한 (IP 는 해시만)
  const ipHash = hashIp(clientIpFrom(await headers()));
  const recent = await countRecent(prisma, ipHash, new Date(now));
  const rate = decideRate(recent.fromSource, recent.today);
  if (rate === "source_limit") {
    return { status: "error", message: "짧은 시간에 여러 번 보냈습니다. 10분쯤 뒤에 다시 보내 주세요.", errors: {} };
  }
  if (rate === "global_limit") {
    return { status: "error", message: "오늘은 문의가 많아 더 받지 못합니다. 내일 다시 보내 주세요.", errors: {} };
  }

  // 5) 저장
  try {
    await saveContact(prisma, parsed.data, ipHash);
  } catch {
    return { status: "error", message: "저장하지 못했습니다. 잠시 뒤 다시 보내 주세요.", errors: {} };
  }
  return { status: "sent", kind: parsed.data.kind, hasReplyEmail: parsed.data.replyEmail !== undefined };
}
