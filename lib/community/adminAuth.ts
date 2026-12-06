// 운영자 로그인 (Phase 9). 2026-12-05 사용자 결정: 비밀번호만 (2단계 인증 없음).
// 대신 비용 없는 기본 보호: 5번 연달아 틀리면 15분 잠금, 30분 쉬면 로그아웃, 로그인·처리 기록.
// 운영자는 1명. 비밀번호 해시는 환경 변수 ADMIN_PASSWORD_HASH (만들기: npm run admin:hash), 이름은 ADMIN_NAME.
import { ADMIN_LOCK, ADMIN_SESSION, DEFAULT_ADMIN_NAME } from "./config";
import {
  audit,
  computeLock,
  formatKst,
  keyHash,
  newToken,
  tokenHash,
  verifyPassword,
  type Db,
} from "./core";
import { fail, ok, type Result } from "./result";

export interface AdminConfig {
  /** argon2 해시 문자열. null 이면 운영자 로그인이 꺼진다 */
  passwordHash: string | null;
  name: string;
}

export interface AdminViewer {
  name: string;
  sessionId: number;
  /** 이 세션 로그인 시각 */
  loggedInAt: Date;
}

/**
 * 환경 변수 → 운영자 설정.
 * ADMIN_PASSWORD_HASH 는 "$argon2id$…" 그대로 또는 base64 로 감싼 값 둘 다 받는다.
 * (Next.js 는 .env 값의 "$" 를 변수로 풀어 버리므로 admin:hash 는 base64 로 출력한다)
 */
export function adminConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): AdminConfig {
  const raw = env.ADMIN_PASSWORD_HASH?.trim() ?? "";
  let passwordHash: string | null = null;
  if (raw.startsWith("$argon2")) passwordHash = raw;
  else if (raw) {
    const decoded = Buffer.from(raw, "base64").toString("utf8");
    if (decoded.startsWith("$argon2")) passwordHash = decoded;
  }
  const name = env.ADMIN_NAME?.trim().slice(0, 30) || DEFAULT_ADMIN_NAME;
  return { passwordHash, name };
}

const ADMIN_KEY = () => keyHash("admin");

export async function adminSignIn(
  db: Db,
  input: { password: string },
  ctx: { ipHash: string; now?: Date; config?: AdminConfig },
): Promise<Result<{ sessionToken: string; expiresAt: Date }>> {
  const now = ctx.now ?? new Date();
  const config = ctx.config ?? adminConfigFromEnv();
  if (!config.passwordHash)
    return fail(
      "ADMIN_DISABLED",
      "운영자 비밀번호가 설정되지 않았습니다. 서버 환경 변수 ADMIN_PASSWORD_HASH 를 확인해 주세요.",
    );
  const password = typeof input.password === "string" ? input.password : "";
  if (!password || password.length > 512)
    return fail("INVALID_CREDENTIALS", "비밀번호가 맞지 않습니다.");

  const kh = ADMIN_KEY();
  const attempts = await db.authAttempt.findMany({
    where: { scope: "admin", keyHash: kh },
    orderBy: { createdAt: "desc" },
    take: ADMIN_LOCK.maxFailures + 5,
    select: { success: true, createdAt: true },
  });
  const lock = computeLock(attempts, now, ADMIN_LOCK);
  if (lock.locked && lock.lockedUntil) {
    // 잠긴 동안에는 비밀번호를 확인하지 않는다 (맞는 비밀번호여도 거절)
    return fail(
      "LOCKED",
      `비밀번호를 ${ADMIN_LOCK.maxFailures}번 틀려 잠겼습니다. ${formatKst(lock.lockedUntil)} 이후에 다시 시도해 주세요.`,
    );
  }

  const good = await verifyPassword(config.passwordHash, password);
  await db.authAttempt.create({
    data: {
      scope: "admin",
      keyHash: kh,
      ipHash: ctx.ipHash,
      success: good,
      createdAt: now,
    },
  });

  if (!good) {
    await audit(db, {
      actorType: "admin",
      actorName: config.name,
      action: "admin_login_failed",
      reason: `연속 실패 ${lock.consecutiveFailures + 1}회`,
      at: now,
    });
    if (lock.consecutiveFailures + 1 >= ADMIN_LOCK.maxFailures) {
      await audit(db, {
        actorType: "system",
        actorName: "자동 규칙",
        action: "admin_locked",
        reason: `${ADMIN_LOCK.lockMs / 60000}분 잠금`,
        at: now,
      });
      return fail(
        "LOCKED",
        `비밀번호를 ${ADMIN_LOCK.maxFailures}번 틀려 ${ADMIN_LOCK.lockMs / 60000}분 동안 잠겼습니다.`,
      );
    }
    return fail("INVALID_CREDENTIALS", "비밀번호가 맞지 않습니다.");
  }

  const sessionToken = newToken();
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION.maxAgeMs);
  const session = await db.adminSession.create({
    data: {
      tokenHash: tokenHash(sessionToken),
      createdAt: now,
      lastSeenAt: now,
      expiresAt,
    },
    select: { id: true },
  });
  await audit(db, {
    actorType: "admin",
    actorName: config.name,
    action: "admin_login",
    targetType: "admin_session",
    targetId: session.id,
    at: now,
  });
  return ok({ sessionToken, expiresAt });
}

/**
 * 운영자 세션 확인. 30분 넘게 쉬었거나 12시간이 지났으면 끝내고 기록한 뒤 null.
 * 확인할 때마다 마지막 활동 시각을 고친다 (운영자 화면을 보는 것 자체가 활동).
 */
export async function getAdminBySessionToken(
  db: Db,
  sessionToken: string | null | undefined,
  now = new Date(),
  config: AdminConfig = adminConfigFromEnv(),
): Promise<AdminViewer | null> {
  if (!sessionToken || !config.passwordHash) return null;
  const s = await db.adminSession.findUnique({
    where: { tokenHash: tokenHash(sessionToken) },
  });
  if (!s || s.endedAt) return null;
  const idle = now.getTime() - s.lastSeenAt.getTime() > ADMIN_SESSION.idleMs;
  if (idle || now >= s.expiresAt) {
    await db.adminSession.update({
      where: { id: s.id },
      data: { endedAt: now },
    });
    await audit(db, {
      actorType: "system",
      actorName: "자동 규칙",
      action: "admin_timeout",
      targetType: "admin_session",
      targetId: s.id,
      reason: idle ? "30분 동안 활동 없음" : "최대 유지 시간 지남",
      at: now,
    });
    return null;
  }
  await db.adminSession.update({
    where: { id: s.id },
    data: { lastSeenAt: now },
  });
  return { name: config.name, sessionId: s.id, loggedInAt: s.createdAt };
}

export async function adminSignOut(
  db: Db,
  sessionToken: string | null | undefined,
  now = new Date(),
  config: AdminConfig = adminConfigFromEnv(),
): Promise<void> {
  if (!sessionToken) return;
  const s = await db.adminSession.findUnique({
    where: { tokenHash: tokenHash(sessionToken) },
    select: { id: true, endedAt: true },
  });
  if (!s || s.endedAt) return;
  await db.adminSession.update({ where: { id: s.id }, data: { endedAt: now } });
  await audit(db, {
    actorType: "admin",
    actorName: config.name,
    action: "admin_logout",
    targetType: "admin_session",
    targetId: s.id,
    at: now,
  });
}
