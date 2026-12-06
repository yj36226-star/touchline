"use client";
// 내 정보(/me) 양식 (Phase 9 보충): 닉네임 바꾸기 · 탈퇴. 저장·검사는 서버 액션(app/me/actions.ts) → lib/community/auth.ts.
// 화면은 닉네임 글자 규칙만 미리 알려 준다(lib/community/rules.ts, 순수). 30일 제한·중복·비밀번호 확인은 서버가 정한다.
import { useActionState, useEffect, useRef, useState } from "react";
import {
  changeNicknameAction,
  withdrawAction,
  type AccountFormState,
} from "@/app/me/actions";
import { COMMUNITY_LIMITS, NICKNAME_CHANGE_DAYS } from "@/lib/community/config";
import { FieldError } from "./AuthForms";

export function NicknameForm({
  current,
  blockedNote,
}: {
  current: string;
  blockedNote: string | null;
}) {
  const [state, dispatch, pending] = useActionState<AccountFormState, FormData>(
    changeNicknameAction,
    { status: "idle" },
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const error =
    state.status === "error" ? (state.fieldErrors.nickname ?? null) : null;
  const okBox =
    state.status === "ok" ? (
      <p role="status" className="cm-okbox mb-3" data-testid="nickname-ok">
        {state.message}
      </p>
    ) : null;

  useEffect(() => {
    if (state.status === "error") inputRef.current?.focus();
  }, [state]);

  // 바꾼 뒤에는 화면이 다시 그려지며 30일 안내로 바뀐다. 성공 문장은 그 위에 남긴다.
  if (blockedNote) {
    return (
      <>
        {okBox}
        <p className="cm-note" data-testid="nickname-blocked">
          {blockedNote}
        </p>
      </>
    );
  }
  return (
    <form action={dispatch} aria-label="닉네임 바꾸기" noValidate>
      <div className="cm-field">
        <label htmlFor="nick-new">새 닉네임</label>
        <input
          ref={inputRef}
          id="nick-new"
          name="nickname"
          className="cm-input"
          autoComplete="nickname"
          placeholder={current}
          maxLength={COMMUNITY_LIMITS.nicknameMax * 2}
          aria-invalid={error ? true : undefined}
          aria-describedby={["nick-hint", error ? "nick-error" : null]
            .filter(Boolean)
            .join(" ")}
          required
        />
        <span id="nick-hint" className="hint">
          {COMMUNITY_LIMITS.nicknameMin}~{COMMUNITY_LIMITS.nicknameMax}자 ·
          바꾸면 {NICKNAME_CHANGE_DAYS}일 동안 다시 바꿀 수 없습니다. 지난
          글에도 새 닉네임이 보입니다.
        </span>
        <FieldError id="nick-error" message={error ?? undefined} />
      </div>
      {state.status === "error" && !error ? (
        <p role="alert" className="cm-warnbox mb-3">
          {state.message}
        </p>
      ) : null}
      {okBox}
      <button type="submit" className="cm-btn" disabled={pending}>
        {pending ? "바꾸는 중…" : "닉네임 바꾸기"}
      </button>
    </form>
  );
}

export function WithdrawForm() {
  const [open, setOpen] = useState(false);
  const [state, dispatch, pending] = useActionState<AccountFormState, FormData>(
    withdrawAction,
    { status: "idle" },
  );
  const pwRef = useRef<HTMLInputElement>(null);
  const errors = state.status === "error" ? state.fieldErrors : {};

  useEffect(() => {
    if (open) pwRef.current?.focus();
  }, [open, state]);

  if (!open) {
    return (
      <button
        type="button"
        className="cm-btn ghost"
        onClick={() => setOpen(true)}
        data-testid="withdraw-open"
      >
        탈퇴하기
      </button>
    );
  }
  return (
    <form
      action={dispatch}
      aria-label="탈퇴 확인"
      className="cm-warnbox"
      data-testid="withdraw-form"
      noValidate
    >
      <p className="m-0 mb-2 font-bold">탈퇴하면 되돌릴 수 없습니다.</p>
      <ul className="m-0 mb-3 pl-5">
        <li>
          글은 &apos;탈퇴 회원&apos;으로 남고 메일·비밀번호는 바로 지워집니다.
        </li>
        <li>
          댓글·경기 평점도 &apos;탈퇴 회원&apos;으로 남습니다. 지우고 싶은 글은
          탈퇴 전에 지워 주세요.
        </li>
        <li>
          공감·근거 판정 기록은 함께 지워집니다. 같은 메일로 다시 가입할 수
          있습니다.
        </li>
      </ul>
      <div className="cm-field">
        <label htmlFor="wd-password">비밀번호 다시 입력</label>
        <input
          ref={pwRef}
          id="wd-password"
          name="password"
          type="password"
          className="cm-input"
          autoComplete="current-password"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? "wd-password-error" : undefined}
          required
        />
        <FieldError id="wd-password-error" message={errors.password} />
      </div>
      <label className="mb-3 flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          name="confirm"
          className="h-5 w-5"
          aria-describedby={errors.confirm ? "wd-confirm-error" : undefined}
        />
        <span>위 내용을 확인했고 탈퇴합니다.</span>
      </label>
      <FieldError id="wd-confirm-error" message={errors.confirm} />
      {state.status === "error" && !errors.password && !errors.confirm ? (
        <p role="alert" className="m-0 mb-3 font-bold">
          {state.message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="cm-btn warnb" disabled={pending}>
          {pending ? "탈퇴하는 중…" : "탈퇴 확정"}
        </button>
        <button
          type="button"
          className="cm-btn ghost"
          onClick={() => setOpen(false)}
          disabled={pending}
        >
          그만두기
        </button>
      </div>
    </form>
  );
}
