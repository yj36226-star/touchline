"use client";
// 회원 가입·로그인 양식 (Phase 9). 저장·검사는 서버 액션(app/login/actions.ts)이 lib/community/auth.ts 로 한다.
// 화면은 같은 규칙(lib/community/rules.ts, 순수)으로 미리 알려 주기만 한다.
import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  signInAction,
  signUpAction,
  type AuthFormState,
} from "@/app/login/actions";
import { COMMUNITY_LIMITS } from "@/lib/community/config";
import { fieldErrorsOf, signUpSchema } from "@/lib/community/rules";
import { HONEYPOT_FIELD, STARTED_AT_FIELD } from "@/lib/contact/rules";

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="cm-err">
      {message}
    </p>
  );
}

export function FormMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="cm-warnbox mb-4">
      {message}
    </p>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="cm-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? (
        <span id={`${id}-hint`} className="hint">
          {hint}
        </span>
      ) : null}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

const describedBy = (id: string, error?: string, hint?: boolean) =>
  [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ") || undefined;

const CONSENT_FIELDS = ["ageOver14", "agreeTerms", "agreePrivacy"] as const;

const SIGNUP_ORDER = [
  "email",
  "nickname",
  "password",
  "passwordConfirm",
  "ageOver14",
  "agreeTerms",
  "agreePrivacy",
];

export function SignUpForm({ next }: { next: string }) {
  const [state, dispatch, pending] = useActionState<AuthFormState, FormData>(
    signUpAction,
    { status: "idle" },
  );
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [clientErrors, setClientErrors] = useState<Record<
    string,
    string
  > | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const startedRef = useRef(0);

  useEffect(() => {
    startedRef.current = Date.now();
    formRef.current?.setAttribute("data-ready", "true");
  }, []);

  const errors =
    clientErrors ?? (state.status === "error" ? state.fieldErrors : {});
  const message = clientErrors
    ? "입력한 내용을 확인해 주세요."
    : state.status === "error"
      ? state.message
      : null;

  useEffect(() => {
    if (state.status === "error") focusFirst(state.fieldErrors);
  }, [state]);

  function focusFirst(errs: Record<string, string>) {
    const first = SIGNUP_ORDER.find((k) => errs[k]);
    if (first) document.getElementById(`su-${first}`)?.focus();
  }

  // "모두 동의": 세 칸을 한꺼번에 켜고 끈다. 세 칸을 하나씩 바꾸면 "모두 동의" 칸도 따라간다.
  const allRef = useRef<HTMLInputElement>(null);
  const consentBox = (name: string) =>
    formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
  function toggleAll(checked: boolean) {
    for (const n of CONSENT_FIELDS) {
      const box = consentBox(n);
      if (box) box.checked = checked;
    }
    if (checked) setClientErrors(null);
  }
  function syncAll() {
    if (allRef.current)
      allRef.current.checked = CONSENT_FIELDS.every(
        (n) => consentBox(n)?.checked,
      );
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const fd = new FormData(e.currentTarget);
    const check = signUpSchema.safeParse({
      email: fd.get("email"),
      password: fd.get("password"),
      nickname: fd.get("nickname"),
      ageOver14: fd.get("ageOver14") === "on",
      agreeTerms: fd.get("agreeTerms") === "on",
      agreePrivacy: fd.get("agreePrivacy") === "on",
    });
    const errs = check.success ? {} : fieldErrorsOf(check.error);
    if (fd.get("password") !== fd.get("passwordConfirm"))
      errs.passwordConfirm = "두 비밀번호가 다릅니다.";
    if (Object.keys(errs).length) {
      setClientErrors(errs);
      focusFirst(errs);
      return;
    }
    setClientErrors(null);
    if (startedRef.current > 0)
      fd.set(STARTED_AT_FIELD, String(startedRef.current));
    startTransition(() => dispatch(fd));
  }

  const L = COMMUNITY_LIMITS;
  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      aria-label="회원 가입"
      className="relative"
    >
      <FormMessage message={message} />
      <input type="hidden" name="next" value={next} />
      <Field
        id="su-email"
        label="메일 주소"
        error={errors.email}
        hint="로그인에만 씁니다. 다른 회원에게 보이지 않습니다."
      >
        <input
          id="su-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          className="cm-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy("su-email", errors.email, true)}
        />
      </Field>
      <Field
        id="su-nickname"
        label="닉네임"
        error={errors.nickname}
        hint={`${L.nicknameMin}~${L.nicknameMax}자, 한글·영문·숫자·밑줄(_). 글쓴이로 보이는 이름입니다. 실명·전화번호는 쓰지 마세요.`}
      >
        <input
          id="su-nickname"
          name="nickname"
          type="text"
          autoComplete="nickname"
          className="cm-input"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          aria-invalid={errors.nickname ? true : undefined}
          aria-describedby={describedBy("su-nickname", errors.nickname, true)}
        />
      </Field>
      <Field
        id="su-password"
        label="비밀번호"
        error={errors.password}
        hint={`${L.passwordMin}자 이상. 다른 사이트와 다른 비밀번호를 쓰세요.`}
      >
        <input
          id="su-password"
          name="password"
          type="password"
          autoComplete="new-password"
          className="cm-input"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={describedBy("su-password", errors.password, true)}
        />
      </Field>
      <Field
        id="su-passwordConfirm"
        label="비밀번호 한 번 더"
        error={errors.passwordConfirm}
      >
        <input
          id="su-passwordConfirm"
          name="passwordConfirm"
          type="password"
          autoComplete="new-password"
          className="cm-input"
          aria-invalid={errors.passwordConfirm ? true : undefined}
          aria-describedby={describedBy(
            "su-passwordConfirm",
            errors.passwordConfirm,
          )}
        />
      </Field>

      <fieldset className="m-0 mb-4 border-0 p-0">
        <legend className="mb-1 text-[14px] font-bold">
          확인과 동의 <span className="cm-req">모두 필수</span>
        </legend>
        <label className="cm-check font-bold">
          <input
            id="su-agreeAll"
            ref={allRef}
            type="checkbox"
            onChange={(e) => toggleAll(e.target.checked)}
          />
          <span>모두 동의합니다 (아래 세 가지)</span>
        </label>
        <label className="cm-check">
          <input
            id="su-ageOver14"
            onChange={syncAll}
            type="checkbox"
            name="ageOver14"
            aria-invalid={errors.ageOver14 ? true : undefined}
            aria-describedby={
              errors.ageOver14 ? "su-ageOver14-error" : undefined
            }
          />
          <span>만 14세 이상입니다. (만 14세 미만은 가입할 수 없습니다)</span>
        </label>
        <FieldError id="su-ageOver14-error" message={errors.ageOver14} />
        <label className="cm-check">
          <input
            id="su-agreeTerms"
            onChange={syncAll}
            type="checkbox"
            name="agreeTerms"
            aria-invalid={errors.agreeTerms ? true : undefined}
            aria-describedby={
              errors.agreeTerms ? "su-agreeTerms-error" : undefined
            }
          />
          <span>
            <Link
              href="/terms"
              target="_blank"
              className="text-accent underline"
            >
              이용약관<span className="sr-only"> (새 탭에서 열림)</span>
            </Link>
            에 동의합니다. (게시판 규칙 포함)
          </span>
        </label>
        <FieldError id="su-agreeTerms-error" message={errors.agreeTerms} />
        <label className="cm-check">
          <input
            id="su-agreePrivacy"
            onChange={syncAll}
            type="checkbox"
            name="agreePrivacy"
            aria-invalid={errors.agreePrivacy ? true : undefined}
            aria-describedby={
              errors.agreePrivacy ? "su-agreePrivacy-error" : undefined
            }
          />
          <span>
            <Link
              href="/privacy"
              target="_blank"
              className="text-accent underline"
            >
              개인정보처리방침<span className="sr-only"> (새 탭에서 열림)</span>
            </Link>
            의 개인정보 수집·이용(메일 주소·닉네임·접속 기록)에 동의합니다.
          </span>
        </label>
        <FieldError id="su-agreePrivacy-error" message={errors.agreePrivacy} />
      </fieldset>

      {/* 함정 칸: 사람에게는 보이지 않는다 */}
      <div
        aria-hidden="true"
        className="absolute -left-[10000px] h-px w-px overflow-hidden"
      >
        <label htmlFor="su-website">웹사이트 (비워 두세요)</label>
        <input
          id="su-website"
          name={HONEYPOT_FIELD}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      <button type="submit" disabled={pending} className="cm-btn w-full">
        {pending ? "가입하는 중…" : "가입하기"}
      </button>
    </form>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, dispatch, pending] = useActionState<AuthFormState, FormData>(
    signInAction,
    { status: "idle" },
  );
  const [email, setEmail] = useState("");
  const message = state.status === "error" ? state.message : null;
  const errors = state.status === "error" ? state.fieldErrors : {};

  useEffect(() => {
    if (state.status === "error")
      document
        .getElementById(errors.email ? "li-email" : "li-password")
        ?.focus();
  }, [state, errors.email]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
      noValidate
      aria-label="로그인"
    >
      <FormMessage message={message} />
      <input type="hidden" name="next" value={next} />
      <Field id="li-email" label="메일 주소" error={errors.email}>
        <input
          id="li-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          className="cm-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy("li-email", errors.email)}
        />
      </Field>
      <Field id="li-password" label="비밀번호" error={errors.password}>
        <input
          id="li-password"
          name="password"
          type="password"
          autoComplete="current-password"
          className="cm-input"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={describedBy("li-password", errors.password)}
        />
      </Field>
      <button type="submit" disabled={pending} className="cm-btn w-full">
        {pending ? "확인하는 중…" : "로그인"}
      </button>
    </form>
  );
}
