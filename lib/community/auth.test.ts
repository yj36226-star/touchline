import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hash } from "@node-rs/argon2";
import {
  adminConfigFromEnv,
  adminSignIn,
  adminSignOut,
  getAdminBySessionToken,
  type AdminConfig,
} from "./adminAuth";
import {
  getMemberBySessionToken,
  requireWriter,
  signIn,
  signOut,
  signUp,
} from "./auth";
import { computeLock, kstDayStart, tokenHash } from "./core";
import { enabledSocialProviders } from "./social";
import { createTestDb, makeUser, NOW, type TestDb } from "./__tests__/testDb";

let t: TestDb;
beforeEach(() => {
  t = createTestDb();
});
afterEach(async () => {
  await t.close();
});

const ctx = (now = NOW) => ({ ipHash: "a".repeat(64), now });
const good = {
  email: "Fan@Example.com",
  password: "long-password-123",
  nickname: "북런던팬",
  ageOver14: true,
  agreeTerms: true,
  agreePrivacy: true,
} as const;
const min = (n: number) => n * 60 * 1000;

describe("회원 가입", () => {
  it("만 14세 확인·약관·개인정보 동의가 하나라도 없으면 CONSENT_REQUIRED", async () => {
    for (const k of ["ageOver14", "agreeTerms", "agreePrivacy"] as const) {
      const r = await signUp(t.db, { ...good, [k]: false } as never, ctx());
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("CONSENT_REQUIRED");
    }
    expect(await t.db.user.count()).toBe(0);
  });

  it("가입하면 동의 시각·약관 판이 남고, 비밀번호는 argon2 해시, 메일은 소문자, 세션은 해시로만", async () => {
    const r = await signUp(t.db, good, ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const u = await t.db.user.findUniqueOrThrow({
      where: { id: r.data.userId },
    });
    expect(u.email).toBe("fan@example.com");
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    expect(u.passwordHash).not.toContain(good.password);
    expect(u.ageConfirmedAt).toEqual(NOW);
    expect(u.termsAgreedAt).toEqual(NOW);
    expect(u.privacyAgreedAt).toEqual(NOW);
    expect(u.termsVersion.length).toBeGreaterThan(0);
    const s = await t.db.userSession.findFirstOrThrow({
      where: { userId: u.id },
    });
    expect(s.tokenHash).toBe(tokenHash(r.data.sessionToken));
    expect(s.tokenHash).not.toBe(r.data.sessionToken);
  });

  it("같은 메일·닉네임은 막는다", async () => {
    await signUp(t.db, good, ctx());
    const e = await signUp(t.db, { ...good, nickname: "다른닉" }, ctx());
    expect(!e.ok && e.code).toBe("DUPLICATE_EMAIL");
    const n = await signUp(
      t.db,
      { ...good, email: "other@example.com" },
      ctx(),
    );
    expect(!n.ok && n.code).toBe("DUPLICATE_NICKNAME");
  });

  it("닉네임 규칙: 전화번호·메일 모양, 운영자 사칭, 특수 문자, 길이", async () => {
    for (const nickname of [
      "01012345678",
      "운영자짱",
      "admin_kim",
      "<b>x</b>",
      "가",
      "열세글자넘는닉네임입니다요",
    ]) {
      const r = await signUp(t.db, { ...good, nickname }, ctx());
      expect(r.ok, nickname).toBe(false);
      if (!r.ok) expect(r.fieldErrors?.nickname, nickname).toBeTruthy();
    }
  });

  it("짧은 비밀번호·메일과 같은 비밀번호는 거절", async () => {
    expect((await signUp(t.db, { ...good, password: "short" }, ctx())).ok).toBe(
      false,
    );
    expect(
      (await signUp(t.db, { ...good, password: "fan@example.com" }, ctx())).ok,
    ).toBe(false);
  });
});

describe("회원 로그인·잠금", () => {
  beforeEach(async () => {
    await signUp(t.db, good, ctx());
  });

  it("맞으면 세션, 틀리면 같은 문장 (없는 메일도 같은 문장)", async () => {
    expect(
      (
        await signIn(
          t.db,
          { email: "FAN@example.com", password: good.password },
          ctx(),
        )
      ).ok,
    ).toBe(true);
    const wrong = await signIn(
      t.db,
      { email: good.email, password: "nope-nope-nope" },
      ctx(),
    );
    const missing = await signIn(
      t.db,
      { email: "nobody@example.com", password: "nope-nope-nope" },
      ctx(),
    );
    expect(!wrong.ok && wrong.message).toBe(!missing.ok && missing.message);
    expect(!wrong.ok && wrong.code).toBe("INVALID_CREDENTIALS");
  });

  it("15분 안에 5번 틀리면 잠기고, 잠긴 동안 맞는 비밀번호도 거절, 15분 뒤 풀림", async () => {
    for (let i = 0; i < 5; i++)
      await signIn(
        t.db,
        { email: good.email, password: `wrong-${i}-xxxx` },
        ctx(new Date(NOW.getTime() + i * 1000)),
      );
    const locked = await signIn(
      t.db,
      { email: good.email, password: good.password },
      ctx(new Date(NOW.getTime() + min(5))),
    );
    expect(!locked.ok && locked.code).toBe("LOCKED");
    const after = await signIn(
      t.db,
      { email: good.email, password: good.password },
      ctx(new Date(NOW.getTime() + min(16))),
    );
    expect(after.ok).toBe(true);
  });

  it("오래된 실패(15분 넘음)는 세지 않는다", async () => {
    for (let i = 0; i < 4; i++)
      await signIn(
        t.db,
        { email: good.email, password: `wrong-${i}-xxxx` },
        ctx(),
      );
    const later = new Date(NOW.getTime() + min(20));
    await signIn(
      t.db,
      { email: good.email, password: "wrong-again-xxxx" },
      ctx(later),
    );
    const r = await signIn(
      t.db,
      { email: good.email, password: good.password },
      ctx(new Date(later.getTime() + 1000)),
    );
    expect(r.ok).toBe(true);
  });
});

describe("회원 세션", () => {
  it("만료된 세션은 null, 로그아웃하면 null", async () => {
    const r = await signUp(t.db, good, ctx());
    if (!r.ok) throw new Error("가입 실패");
    expect(
      await getMemberBySessionToken(t.db, r.data.sessionToken, NOW),
    ).toMatchObject({ nickname: "북런던팬", canWrite: true });
    expect(
      await getMemberBySessionToken(
        t.db,
        r.data.sessionToken,
        new Date(r.data.expiresAt.getTime() + 1),
      ),
    ).toBeNull();
    const r2 = await signIn(
      t.db,
      { email: good.email, password: good.password },
      ctx(),
    );
    if (!r2.ok) throw new Error("로그인 실패");
    await signOut(t.db, r2.data.sessionToken);
    expect(
      await getMemberBySessionToken(t.db, r2.data.sessionToken, NOW),
    ).toBeNull();
    expect(
      await getMemberBySessionToken(t.db, "made-up-token", NOW),
    ).toBeNull();
  });

  it("정지 회원은 글쓰기 불가, 정지 기간이 끝나면 자동으로 풀림", async () => {
    const r = await signUp(t.db, good, ctx());
    if (!r.ok) throw new Error("가입 실패");
    await t.db.user.update({
      where: { id: r.data.userId },
      data: {
        status: "suspended",
        suspendedUntil: new Date(NOW.getTime() + min(60)),
      },
    });
    const v = await getMemberBySessionToken(t.db, r.data.sessionToken, NOW);
    expect(v?.canWrite).toBe(false);
    const w = requireWriter(v);
    expect(!w.ok && w.code).toBe("SUSPENDED");
    const later = await getMemberBySessionToken(
      t.db,
      r.data.sessionToken,
      new Date(NOW.getTime() + min(61)),
    );
    expect(later?.canWrite).toBe(true);
    expect(requireWriter(null).ok).toBe(false);
  });

  it("탈퇴 회원 세션은 쓸 수 없다", async () => {
    const v = await makeUser(t.db);
    await t.db.user.update({
      where: { id: v.id },
      data: { status: "withdrawn" },
    });
    await t.db.userSession.create({
      data: {
        tokenHash: tokenHash("tok"),
        userId: v.id,
        expiresAt: new Date(NOW.getTime() + min(60)),
      },
    });
    expect(await getMemberBySessionToken(t.db, "tok", NOW)).toBeNull();
  });
});

describe("운영자 로그인 (비밀번호만)", () => {
  let config: AdminConfig;
  beforeEach(async () => {
    config = {
      passwordHash: await hash("admin-password-very-long"),
      name: "운영자1",
    };
  });
  const sign = (password: string, now = NOW) =>
    adminSignIn(t.db, { password }, { ipHash: "b".repeat(64), now, config });

  it("비밀번호 설정이 없으면 운영자 로그인이 꺼진다", async () => {
    const r = await adminSignIn(
      t.db,
      { password: "x" },
      {
        ipHash: "b".repeat(64),
        now: NOW,
        config: { passwordHash: null, name: "운영자" },
      },
    );
    expect(!r.ok && r.code).toBe("ADMIN_DISABLED");
  });

  it("환경 변수 해시는 그대로 또는 base64 둘 다 읽는다", async () => {
    const h = config.passwordHash!;
    expect(adminConfigFromEnv({ ADMIN_PASSWORD_HASH: h }).passwordHash).toBe(h);
    expect(
      adminConfigFromEnv({
        ADMIN_PASSWORD_HASH: Buffer.from(h).toString("base64"),
        ADMIN_NAME: "운영자2",
      }),
    ).toEqual({ passwordHash: h, name: "운영자2" });
    expect(
      adminConfigFromEnv({ ADMIN_PASSWORD_HASH: "garbage" }).passwordHash,
    ).toBeNull();
    expect(adminConfigFromEnv({}).name).toBe("운영자");
  });

  it("5번 연달아 틀리면 15분 잠금 (맞는 비밀번호도 거절), 처리 기록에 남음", async () => {
    for (let i = 0; i < 4; i++)
      expect((await sign(`wrong-${i}`)).ok).toBe(false);
    const fifth = await sign("wrong-5");
    expect(!fifth.ok && fifth.code).toBe("LOCKED");
    const during = await sign(
      "admin-password-very-long",
      new Date(NOW.getTime() + min(14)),
    );
    expect(!during.ok && during.code).toBe("LOCKED");
    const after = await sign(
      "admin-password-very-long",
      new Date(NOW.getTime() + min(16)),
    );
    expect(after.ok).toBe(true);
    const actions = (
      await t.db.auditLog.findMany({ orderBy: { id: "asc" } })
    ).map((a) => a.action);
    expect(actions.filter((a) => a === "admin_login_failed")).toHaveLength(5);
    expect(actions).toContain("admin_locked");
    expect(actions.at(-1)).toBe("admin_login");
  });

  it("잠금이 풀린 뒤 또 틀리면 바로 다시 잠긴다 (15분에 1번씩만 시도 가능)", async () => {
    for (let i = 0; i < 5; i++) await sign(`wrong-${i}`);
    const again = await sign("wrong-again", new Date(NOW.getTime() + min(16)));
    expect(!again.ok && again.code).toBe("LOCKED");
    const next = await sign(
      "admin-password-very-long",
      new Date(NOW.getTime() + min(20)),
    );
    expect(!next.ok && next.code).toBe("LOCKED");
  });

  it("성공하면 연속 실패가 끊긴다", async () => {
    for (let i = 0; i < 4; i++) await sign(`wrong-${i}`);
    expect((await sign("admin-password-very-long")).ok).toBe(true);
    for (let i = 0; i < 4; i++) await sign(`wrong-b${i}`);
    expect((await sign("admin-password-very-long")).ok).toBe(true);
  });

  it("30분 쉬면 로그아웃(기록), 활동하면 이어짐, 로그아웃하면 끝", async () => {
    const r = await sign("admin-password-very-long");
    if (!r.ok) throw new Error("로그인 실패");
    const tok = r.data.sessionToken;
    expect(
      await getAdminBySessionToken(
        t.db,
        tok,
        new Date(NOW.getTime() + min(29)),
        config,
      ),
    ).toMatchObject({ name: "운영자1" });
    // 29분에 활동했으므로 58분에도 살아 있다
    expect(
      await getAdminBySessionToken(
        t.db,
        tok,
        new Date(NOW.getTime() + min(58)),
        config,
      ),
    ).not.toBeNull();
    // 그 뒤 31분 쉼
    expect(
      await getAdminBySessionToken(
        t.db,
        tok,
        new Date(NOW.getTime() + min(90)),
        config,
      ),
    ).toBeNull();
    expect(
      await getAdminBySessionToken(
        t.db,
        tok,
        new Date(NOW.getTime() + min(91)),
        config,
      ),
    ).toBeNull();
    expect(
      (await t.db.auditLog.findMany({ where: { action: "admin_timeout" } }))
        .length,
    ).toBe(1);

    const r2 = await sign(
      "admin-password-very-long",
      new Date(NOW.getTime() + min(100)),
    );
    if (!r2.ok) throw new Error("로그인 실패");
    await adminSignOut(
      t.db,
      r2.data.sessionToken,
      new Date(NOW.getTime() + min(101)),
      config,
    );
    expect(
      await getAdminBySessionToken(
        t.db,
        r2.data.sessionToken,
        new Date(NOW.getTime() + min(102)),
        config,
      ),
    ).toBeNull();
    expect(
      await t.db.auditLog.count({ where: { action: "admin_logout" } }),
    ).toBe(1);
  });

  it("회원 세션 토큰으로는 운영자가 될 수 없다", async () => {
    const m = await signUp(t.db, good, ctx());
    if (!m.ok) throw new Error("가입 실패");
    expect(
      await getAdminBySessionToken(t.db, m.data.sessionToken, NOW, config),
    ).toBeNull();
  });
});

describe("공통 도구", () => {
  it("잠금 계산: 성공 이전 실패는 세지 않는다", () => {
    const at = (s: number) => new Date(NOW.getTime() - s * 1000);
    const fails = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        success: false,
        createdAt: at(i),
      }));
    expect(
      computeLock(fails(5), NOW, { maxFailures: 5, lockMs: min(15) }).locked,
    ).toBe(true);
    expect(
      computeLock(
        [...fails(4), { success: true, createdAt: at(10) }, ...fails(3)],
        NOW,
        { maxFailures: 5, lockMs: min(15) },
      ).locked,
    ).toBe(false);
  });
  it("한국 시간 하루 시작", () => {
    expect(kstDayStart(new Date("2026-12-05T16:00:00Z")).toISOString()).toBe(
      "2026-12-05T15:00:00.000Z",
    );
    expect(kstDayStart(new Date("2026-12-05T14:59:00Z")).toISOString()).toBe(
      "2026-12-04T15:00:00.000Z",
    );
  });
  it("소셜 로그인은 키 짝이 둘 다 있을 때만 켜진다", () => {
    expect(enabledSocialProviders({})).toEqual([]);
    expect(enabledSocialProviders({ KAKAO_CLIENT_ID: "x" })).toEqual([]);
    expect(
      enabledSocialProviders({
        KAKAO_CLIENT_ID: "x",
        KAKAO_CLIENT_SECRET: "y",
      }),
    ).toEqual([{ id: "kakao", label: "카카오" }]);
  });
});
