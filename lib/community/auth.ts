// 회원 가입·로그인·세션 (Phase 9). 쿠키는 session.ts, 이 파일은 DB 만 다룬다.
// 메일+비밀번호(argon2id). 소셜 로그인은 social.ts 자리만 (환경 변수가 있을 때 켠다).
import { MEMBER_LOCK, MEMBER_SESSION, TERMS_VERSION } from "./config";
import {
  audit,
  burnPasswordTime,
  computeLock,
  formatKst,
  hashPassword,
  isUniqueViolation,
  keyHash,
  newToken,
  tokenHash,
  verifyPassword,
  type Db,
} from "./core";
import { fail, ok, type Result } from "./result";
import { fieldErrorsOf, signInSchema, signUpSchema, type SignInInput, type SignUpInput } from "./rules";

export interface Viewer {
  id: number;
  nickname: string;
  status: "active" | "suspended" | "withdrawn";
  suspendedUntil: Date | null;
  /** 글·댓글·평점·공감·판정을 할 수 있는지 (활동 중 + 정지 아님) */
  canWrite: boolean;
}

export interface SessionResult {
  userId: number;
  sessionToken: string;
  expiresAt: Date;
}

export interface RequestCtx {
  ipHash: string;
  now?: Date;
}

async function createSession(db: Db, userId: number, now: Date): Promise<SessionResult> {
  const sessionToken = newToken();
  const expiresAt = new Date(now.getTime() + MEMBER_SESSION.maxAgeMs);
  await db.userSession.create({
    data: { tokenHash: tokenHash(sessionToken), userId, createdAt: now, lastSeenAt: now, expiresAt },
  });
  return { userId, sessionToken, expiresAt };
}

export async function signUp(db: Db, input: SignUpInput, ctx: RequestCtx): Promise<Result<SessionResult>> {
  const now = ctx.now ?? new Date();
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    const errors = fieldErrorsOf(parsed.error);
    const consent = ["ageOver14", "agreeTerms", "agreePrivacy"].find((k) => errors[k]);
    if (consent) return fail("CONSENT_REQUIRED", errors[consent], errors);
    return fail("VALIDATION", "입력한 내용을 확인해 주세요.", errors);
  }
  const { email, password, nickname } = parsed.data;

  const [emailTaken, nickTaken] = await Promise.all([
    db.user.findUnique({ where: { email }, select: { id: true } }),
    db.user.findUnique({ where: { nickname }, select: { id: true } }),
  ]);
  if (emailTaken) return fail("DUPLICATE_EMAIL", "이미 가입한 메일 주소입니다. 로그인해 주세요.", { email: "이미 가입한 메일 주소입니다." });
  if (nickTaken) return fail("DUPLICATE_NICKNAME", "이미 쓰는 닉네임입니다.", { nickname: "이미 쓰는 닉네임입니다." });

  const passwordHash = await hashPassword(password);
  let userId: number;
  try {
    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        nickname,
        ageConfirmedAt: now,
        termsAgreedAt: now,
        privacyAgreedAt: now,
        termsVersion: TERMS_VERSION,
        createdAt: now,
      },
      select: { id: true },
    });
    userId = user.id;
  } catch (err) {
    if (isUniqueViolation(err)) return fail("DUPLICATE_NICKNAME", "이미 쓰는 메일 주소 또는 닉네임입니다.");
    throw err;
  }
  await audit(db, { actorType: "member", actorName: String(userId), action: "member_signup", targetType: "user", targetId: userId, at: now });
  return ok(await createSession(db, userId, now));
}

export async function signIn(db: Db, input: SignInInput, ctx: RequestCtx): Promise<Result<SessionResult>> {
  const now = ctx.now ?? new Date();
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "메일과 비밀번호를 확인해 주세요.", fieldErrorsOf(parsed.error));
  const { email, password } = parsed.data;
  const kh = keyHash(email);

  const attempts = await db.authAttempt.findMany({
    where: { scope: "member", keyHash: kh, createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { success: true, createdAt: true },
  });
  // 회원은 "15분 안에" 5번: 15분보다 오래된 실패는 세지 않는다
  const recent = attempts.filter((a) => a.success || now.getTime() - a.createdAt.getTime() <= MEMBER_LOCK.windowMs);
  const lock = computeLock(recent, now, MEMBER_LOCK);
  if (lock.locked && lock.lockedUntil) {
    return fail("LOCKED", `비밀번호를 여러 번 틀려 잠시 잠겼습니다. ${formatKst(lock.lockedUntil)} 이후에 다시 시도해 주세요.`);
  }

  const user = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, status: true } });
  let good = false;
  if (user && user.status !== "withdrawn") good = await verifyPassword(user.passwordHash, password);
  else await burnPasswordTime(password);

  await db.authAttempt.create({ data: { scope: "member", keyHash: kh, ipHash: ctx.ipHash, success: good, createdAt: now } });
  if (!good || !user) return fail("INVALID_CREDENTIALS", "메일 주소 또는 비밀번호가 맞지 않습니다.");
  return ok(await createSession(db, user.id, now));
}

export async function signOut(db: Db, sessionToken: string | null | undefined): Promise<void> {
  if (!sessionToken) return;
  await db.userSession.deleteMany({ where: { tokenHash: tokenHash(sessionToken) } });
}

/** 마지막 활동 시각은 5분에 한 번만 고친다 (글 읽을 때마다 쓰기가 생기지 않게) */
const TOUCH_EVERY_MS = 5 * 60 * 1000;

export async function getMemberBySessionToken(db: Db, sessionToken: string | null | undefined, now = new Date()): Promise<Viewer | null> {
  if (!sessionToken) return null;
  const session = await db.userSession.findUnique({
    where: { tokenHash: tokenHash(sessionToken) },
    select: { id: true, expiresAt: true, lastSeenAt: true, user: { select: { id: true, nickname: true, status: true, suspendedUntil: true } } },
  });
  if (!session) return null;
  if (session.expiresAt <= now) {
    await db.userSession.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  const u = session.user;
  if (u.status === "withdrawn") return null;

  let status = u.status;
  let suspendedUntil = u.suspendedUntil;
  // 정지 기간이 끝났으면 풀어 준다
  if (status === "suspended" && suspendedUntil && suspendedUntil <= now) {
    await db.user.update({ where: { id: u.id }, data: { status: "active", suspendedUntil: null } });
    status = "active";
    suspendedUntil = null;
  }

  const data: { lastSeenAt?: Date; expiresAt?: Date } = {};
  if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_EVERY_MS) data.lastSeenAt = now;
  if (session.expiresAt.getTime() - now.getTime() < MEMBER_SESSION.renewWhenLeftMs) data.expiresAt = new Date(now.getTime() + MEMBER_SESSION.maxAgeMs);
  if (Object.keys(data).length) await db.userSession.update({ where: { id: session.id }, data });

  return { id: u.id, nickname: u.nickname, status, suspendedUntil, canWrite: status === "active" };
}

/** 쓰기 권한 검사: 로그인 안 함 → UNAUTHENTICATED, 정지 → SUSPENDED */
export function requireWriter(viewer: Viewer | null): Result<Viewer> {
  if (!viewer) return fail("UNAUTHENTICATED", "로그인이 필요합니다.");
  if (!viewer.canWrite) {
    const until = viewer.suspendedUntil ? ` ${formatKst(viewer.suspendedUntil)}까지` : "";
    return fail("SUSPENDED", `운영 원칙 위반으로${until} 글쓰기가 정지되었습니다.`);
  }
  return ok(viewer);
}
