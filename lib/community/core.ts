// 게시판 서버 공통 도구 (Phase 9): DB 타입, 토큰·해시, 비밀번호, 처리 기록, 시간.
// 서버 전용 (node:crypto, argon2). 클라이언트 컴포넌트에서 import 하지 않는다.
// "server-only" 는 테스트(vitest)에서 막히므로 넣지 않는다. 쿠키를 다루는 session.ts 에만 넣는다.
import { createHash, randomBytes } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import type { Prisma, PrismaClient } from "../db/generated/client";
import { hashIp } from "../contact/store";
import type { AuditAction } from "./config";

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;
export type DbOrTx = Db | Tx;

// ── 토큰 ──

/** 세션 토큰 원문 (쿠키에만 둔다). 32바이트 무작위 */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** DB 에는 토큰의 SHA-256 만 둔다. DB 가 새어도 쿠키를 만들 수 없다 */
export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** 메일 등 식별 값의 HMAC (원문 없이 잠금 계산). 열쇠는 문의와 같은 CONTACT_IP_SALT */
export function keyHash(value: string): string {
  return hashIp(`key:${value.trim().toLowerCase()}`);
}

// ── 비밀번호 (argon2id) ──

export function hashPassword(password: string): Promise<string> {
  return argonHash(password);
}

export async function verifyPassword(
  hashed: string,
  password: string,
): Promise<boolean> {
  try {
    return await argonVerify(hashed, password);
  } catch {
    return false;
  }
}

/** 없는 메일로 로그인할 때도 비슷한 시간이 걸리게 (메일이 있는지 시간으로 알아내지 못하게) */
let dummyHash: Promise<string> | null = null;
export async function burnPasswordTime(password: string): Promise<void> {
  dummyHash ??= argonHash("touchline-dummy-password");
  await verifyPassword(await dummyHash, password);
}

// ── 처리 기록 ──

export interface AuditEntry {
  actorType: "admin" | "system" | "member";
  actorName: string;
  action: AuditAction;
  targetType?: string | null;
  targetId?: number | null;
  reason?: string | null;
  at?: Date;
}

export async function audit(db: DbOrTx, e: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      actorType: e.actorType,
      actorName: e.actorName.slice(0, 100),
      action: e.action,
      targetType: e.targetType ?? null,
      targetId: e.targetId ?? null,
      reason: e.reason ? e.reason.slice(0, 500) : null,
      ...(e.at ? { createdAt: e.at } : {}),
    },
  });
}

// ── 잠금 계산 (회원·운영자 공통, 순수) ──

/**
 * 연달아 틀린 횟수로 잠금 여부를 계산한다.
 * attempts: 최근 시도 (새것 → 옛것). 가장 최근 성공 이전 실패는 세지 않는다.
 * 잠김: 연속 실패 ≥ maxFailures 이고 now < 마지막 실패 + lockMs.
 * 잠긴 동안의 시도는 기록하지 않으므로(비밀번호를 보지도 않음), 잠금이 풀린 뒤 또 틀리면 바로 다시 잠긴다.
 */
export function computeLock(
  attempts: { success: boolean; createdAt: Date }[],
  now: Date,
  opts: { maxFailures: number; lockMs: number },
): { locked: boolean; lockedUntil: Date | null; consecutiveFailures: number } {
  let consecutiveFailures = 0;
  for (const a of attempts) {
    if (a.success) break;
    consecutiveFailures += 1;
  }
  if (consecutiveFailures < opts.maxFailures)
    return { locked: false, lockedUntil: null, consecutiveFailures };
  const lastFailure = attempts[0].createdAt;
  const lockedUntil = new Date(lastFailure.getTime() + opts.lockMs);
  return { locked: now < lockedUntil, lockedUntil, consecutiveFailures };
}

// ── 시간 ──

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 한국 시간 그날 0시 (UTC Date) */
export function kstDayStart(now: Date, daysAgo = 0): Date {
  const k = new Date(now.getTime() + KST_OFFSET_MS);
  return new Date(
    Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - daysAgo) -
      KST_OFFSET_MS,
  );
}

/** 화면 문장용 한국 시간 "12월 6일 21:30" */
export function formatKst(d: Date): string {
  const k = new Date(d.getTime() + KST_OFFSET_MS);
  const hh = String(k.getUTCHours()).padStart(2, "0");
  const mm = String(k.getUTCMinutes()).padStart(2, "0");
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 ${hh}:${mm}`;
}

/** Prisma 유일 제약 위반(P2002)인지 */
export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "P2002"
  );
}
