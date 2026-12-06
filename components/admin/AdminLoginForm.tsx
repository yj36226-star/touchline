"use client";
// 운영자 로그인 양식 (시안 admin/login.html, 2단계 칸은 빼고 비밀번호만 — 2026-12-05 사용자 결정).
import { useActionState } from "react";
import { adminSignInAction, type AdminLoginState } from "@/app/admin/actions";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState<AdminLoginState, FormData>(
    adminSignInAction,
    { status: "idle" },
  );
  return (
    <form action={action} aria-label="운영자 로그인">
      {state.status === "error" ? (
        <p role="alert" className="cm-warnbox mb-4">
          {state.message}
        </p>
      ) : null}
      <div className="cm-field">
        <label htmlFor="admin-pw">비밀번호</label>
        <input
          id="admin-pw"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="cm-input"
        />
      </div>
      <button type="submit" className="cm-btn w-full" disabled={pending}>
        {pending ? "확인하는 중…" : "로그인"}
      </button>
    </form>
  );
}
