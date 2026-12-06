// 문의 저장·읽기 (서버 전용: 서버 액션 app/contact/actions.ts 와 scripts/contact.ts 만 쓴다).
// 클라이언트에서 DB 를 직접 만지지 않는다. IP 는 원문을 저장하지 않고 HMAC-SHA256 해시만 둔다.
import { createHmac, randomBytes } from "node:crypto";
import type { PrismaClient } from "../db/generated/client";
import { CONTACT_LIMITS, type ContactInput } from "./rules";

// 해시 열쇠: .env.local 의 CONTACT_IP_SALT. 없으면 서버가 켜질 때마다 새로 만든다
// (그러면 서버를 다시 켠 뒤에는 같은 출처 제한이 처음부터 다시 센다 — 개발용으로는 충분).
let fallbackSalt: string | null = null;
function ipSalt(): string {
  const fromEnv = process.env.CONTACT_IP_SALT?.trim();
  if (fromEnv) return fromEnv;
  fallbackSalt ??= randomBytes(32).toString("hex");
  return fallbackSalt;
}

export function hashIp(ip: string, salt: string = ipSalt()): string {
  return createHmac("sha256", salt).update(ip).digest("hex");
}

/** 요청 머리에서 보낸 곳 IP. 배포(Vercel)에서는 프록시가 x-real-ip·x-forwarded-for 를 채운다 */
export function clientIpFrom(h: { get(name: string): string | null }): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (fwd) return fwd.slice(0, 64);
  return "unknown";
}

type Db = Pick<PrismaClient, "contactMessage">;

export async function countRecent(db: Db, ipHash: string, now: Date) {
  const sourceSince = new Date(now.getTime() - CONTACT_LIMITS.sourceWindowMs);
  const daySince = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [fromSource, today] = await Promise.all([
    db.contactMessage.count({ where: { ipHash, createdAt: { gte: sourceSince } } }),
    db.contactMessage.count({ where: { createdAt: { gte: daySince } } }),
  ]);
  return { fromSource, today };
}

export async function saveContact(db: Db, input: ContactInput, ipHash: string) {
  const row = await db.contactMessage.create({
    data: {
      kind: input.kind,
      subject: input.subject ?? null,
      body: input.body,
      pageUrl: input.pageUrl ?? null,
      replyEmail: input.replyEmail ?? null,
      ipHash,
    },
    select: { id: true },
  });
  return row.id;
}

export async function listContacts(db: Db, opts: { limit: number; includeDone: boolean }) {
  return db.contactMessage.findMany({
    where: opts.includeDone ? {} : { status: { not: "done" } }, // 새 문의·확인 중·답장함 (Phase 9 에서 상태가 4단계로 늘었다)
    orderBy: { createdAt: "desc" },
    take: opts.limit,
    select: { id: true, kind: true, subject: true, body: true, pageUrl: true, replyEmail: true, status: true, createdAt: true, handledAt: true },
  });
}

/** 처리 완료: 상태를 done 으로, 답장 메일은 지운다 (답장에만 쓰고 처리 후 지운다는 약속) */
export async function markContactDone(db: Db, id: number, now: Date) {
  return db.contactMessage.update({
    where: { id },
    data: { status: "done", handledAt: now, replyEmail: null },
    select: { id: true, status: true, handledAt: true },
  });
}
