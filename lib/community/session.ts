// 쿠키·요청 정보 (Phase 9). 서버 액션·서버 컴포넌트 전용 (next/headers).
// 회원 쿠키 tl_session: httpOnly · secure(배포) · sameSite=lax. 운영자 쿠키 tl_admin: httpOnly · secure(배포) · sameSite=strict.
// 쿠키에는 무작위 토큰만, DB 에는 그 SHA-256 만 둔다.
import "server-only";
import { cookies, headers } from "next/headers";
import { prisma } from "../db/client";
import { clientIpFrom, hashIp } from "../contact/store";
import { getAdminBySessionToken, type AdminViewer } from "./adminAuth";
import { getMemberBySessionToken, type Viewer } from "./auth";
import { ADMIN_SESSION, MEMBER_SESSION } from "./config";

const secure = process.env.NODE_ENV === "production";

/** 요청 보낸 곳 IP 의 HMAC 해시 (원문 IP 는 저장하지 않는다) */
export async function getRequestIpHash(): Promise<string> {
  return hashIp(clientIpFrom(await headers()));
}

// ── 회원 ──

export async function getCurrentMember(): Promise<Viewer | null> {
  const token = (await cookies()).get(MEMBER_SESSION.cookie)?.value;
  return getMemberBySessionToken(prisma, token);
}

/** 서버 액션에서만 부를 수 있다 (서버 컴포넌트는 쿠키를 쓸 수 없다) */
export async function setMemberSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  (await cookies()).set(MEMBER_SESSION.cookie, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearMemberSessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  const token = store.get(MEMBER_SESSION.cookie)?.value;
  store.delete(MEMBER_SESSION.cookie);
  return token;
}

// ── 운영자 ──

export async function getCurrentAdmin(): Promise<AdminViewer | null> {
  const token = (await cookies()).get(ADMIN_SESSION.cookie)?.value;
  return getAdminBySessionToken(prisma, token);
}

export async function setAdminSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  (await cookies()).set(ADMIN_SESSION.cookie, token, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearAdminSessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION.cookie)?.value;
  store.delete(ADMIN_SESSION.cookie);
  return token;
}
