"use client";
// 문의 양식 (시안 B "종류 먼저 고르기", docs/design/variants/contact/b.html).
// 저장은 서버 액션 submitContact 만. 여기서는 같은 규칙(lib/contact/rules.ts)으로 미리 알려 주기만 한다.
// 받은 내용은 화면에 다시 그리지 않는다 (접수 완료 화면에는 종류 이름만).
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { submitContact, type ContactState } from "@/app/contact/actions";
import {
  CONTACT_KINDS,
  CONTACT_LIMITS,
  HONEYPOT_FIELD,
  STARTED_AT_FIELD,
  charCount,
  contactKindLabel,
  parseContact,
  type ContactField,
  type ContactFieldErrors,
  isContactKind,
  type ContactKind,
} from "@/lib/contact/rules";

// 종류마다 달라지는 칸 (시안: "종류를 고르면 그에 맞는 칸이 나옵니다")
const KIND_FIELDS: Record<ContactKind, { pageUrlLabel: string | null; bodyPlaceholder: string }> = {
  error: { pageUrlLabel: "문제가 있는 화면 주소", bodyPlaceholder: "무엇이 어떻게 다른지 적어 주세요. 근거 링크가 있으면 함께." },
  correction: { pageUrlLabel: "틀린 내용이 있는 화면 주소", bodyPlaceholder: "어떤 기록이 틀렸고 맞는 값은 무엇인지, 근거 링크(구단 공식 발표 등)와 함께 적어 주세요." },
  takedown: { pageUrlLabel: "내릴 엠블럼·사진이 있는 화면 주소", bodyPlaceholder: "어떤 엠블럼·사진인지와 권리자(또는 대리인)라는 것을 알 수 있게 적어 주세요." },
  partnership: { pageUrlLabel: null, bodyPlaceholder: "어떤 협업을 바라시는지 적어 주세요. 배팅 광고는 받지 않습니다." },
  other: { pageUrlLabel: null, bodyPlaceholder: "자유롭게 적어 주세요." },
};

const FIELD_ORDER: ContactField[] = ["kind", "subject", "pageUrl", "body", "replyEmail"];
const FIELD_ID: Record<ContactField, string> = {
  kind: "contact-kind-error",
  subject: "contact-subject",
  pageUrl: "contact-page-url",
  body: "contact-body",
  replyEmail: "contact-email",
};

const inputClass =
  "min-h-11 w-full min-w-0 border border-surface-hover bg-bg px-3.5 py-3 text-[15px] text-ink aria-[invalid=true]:border-warn";

function Label({ htmlFor, children, required }: { htmlFor: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="text-[14px] font-bold">
      {children}
      {required ? <span className="ml-1 text-[12px] font-bold text-warn">필수</span> : <span className="ml-1 text-[12px] font-normal text-ink-muted">선택</span>}
    </label>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="m-0 text-[13px] font-bold text-warn-ink">
      {message}
    </p>
  );
}

const noSubscribe = () => () => {};
function kindFromUrl(): ContactKind | null {
  const k = new URLSearchParams(window.location.search).get("kind");
  return isContactKind(k) ? k : null;
}

export function ContactArea() {
  // "다른 문의 보내기" 때 양식을 처음 상태로 (서버 액션 상태까지 새로)
  const [round, setRound] = useState(0);
  return <ContactForm key={round} readKindFromUrl={round === 0} onReset={() => setRound((r) => r + 1)} />;
}

function ContactForm({ readKindFromUrl, onReset }: { readKindFromUrl: boolean; onReset: () => void }) {
  const [state, dispatch, pending] = useActionState<ContactState, FormData>(submitContact, { status: "idle" });
  // 고른 종류. 아직 안 골랐으면 주소의 ?kind= (모르는 값은 무시), 그것도 없으면 오류 제보
  const [picked, setKind] = useState<ContactKind | null>(null);
  const urlKind = useSyncExternalStore(noSubscribe, kindFromUrl, () => null);
  const kind: ContactKind = picked ?? (readKindFromUrl ? urlKind : null) ?? "error";
  const [body, setBody] = useState("");
  const [clientErrors, setClientErrors] = useState<ContactFieldErrors | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const startedRef = useRef(0);
  const sentRef = useRef<HTMLHeadingElement>(null);

  // 화면을 연 시각 (너무 빠른 제출 거르기). 서버에서 미리 그린 값이 아니라 브라우저에서 연 시각
  // (숨은 칸에 두면 다시 그릴 때 React 가 기본값으로 되돌리므로 ref 에 두고 보낼 때 붙인다.)
  // data-ready: 화면 준비 완료 표시 (e2e 가 기다린다)
  useEffect(() => {
    startedRef.current = Date.now();
    formRef.current?.setAttribute("data-ready", "true");
  }, []);

  const errors: ContactFieldErrors = clientErrors ?? (state.status === "error" ? state.errors : {});
  const message = clientErrors ? "입력한 내용을 확인해 주세요." : state.status === "error" ? state.message : null;

  // 서버가 돌려준 오류: 첫 오류 칸으로 초점
  useEffect(() => {
    if (state.status === "error") focusFirst(state.errors);
    if (state.status === "sent") sentRef.current?.focus();
  }, [state]);

  function focusFirst(errs: ContactFieldErrors) {
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (!first) return;
    const el = first === "kind" ? formRef.current?.querySelector<HTMLInputElement>('input[name="kind"]') : document.getElementById(FIELD_ID[first]);
    el?.focus();
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const fd = new FormData(e.currentTarget);
    const check = parseContact(Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")));
    if (!check.ok) {
      setClientErrors(check.errors);
      focusFirst(check.errors);
      return;
    }
    setClientErrors(null);
    if (startedRef.current > 0) fd.set(STARTED_AT_FIELD, String(startedRef.current));
    startTransition(() => dispatch(fd));
  }

  if (state.status === "sent") {
    return (
      <section className="card" aria-labelledby="contact-sent">
        <h2 id="contact-sent" ref={sentRef} tabIndex={-1} className="m-0 text-[22px] font-bold">
          문의를 접수했습니다
        </h2>
        <p className="mt-2 mb-0 text-[15px] text-ink-muted">
          {contactKindLabel(state.kind)} 문의를 받았습니다. 보통 3일 안에 확인합니다.
        </p>
        <p className="mt-1 mb-0 text-[15px] text-ink-muted">
          {state.hasReplyEmail
            ? "답장은 적어 주신 메일로 보내고, 처리가 끝나면 메일 주소를 지웁니다."
            : "답장 받을 메일을 적지 않아 따로 답장은 드리지 않습니다. 고친 내용은 화면에 반영됩니다."}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/" className="inline-flex min-h-11 items-center bg-tile2 px-4 text-[15px] font-bold text-ink no-underline hover:bg-surface-hover">
            홈으로
          </Link>
          <button type="button" onClick={onReset} className="inline-flex min-h-11 cursor-pointer items-center border border-accent bg-transparent px-4 text-[15px] font-bold text-accent hover:bg-accent-soft">
            다른 문의 보내기
          </button>
        </div>
      </section>
    );
  }

  const fields = KIND_FIELDS[kind];
  const count = charCount(body);
  const over = count > CONTACT_LIMITS.bodyMax;
  const describedBy = (field: ContactField, extra?: string) => [errors[field] ? `${FIELD_ID[field]}-error` : null, extra].filter(Boolean).join(" ") || undefined;

  return (
    <section className="card" aria-label="문의 양식">
      <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={pending}>
        {message ? (
          <p role="alert" className="m-0 mb-4 bg-warn-soft px-4 py-3 text-[14px] font-bold text-warn-ink">
            {message}
          </p>
        ) : null}

        <fieldset className="m-0 mb-[18px] border-0 p-0" aria-describedby={errors.kind ? FIELD_ID.kind : undefined}>
          <legend className="sr-only">문의 종류</legend>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0">
            {CONTACT_KINDS.map((k) => (
              <li key={k.value} className="relative">
                <input
                  type="radio"
                  name="kind"
                  id={`contact-kind-${k.value}`}
                  value={k.value}
                  checked={kind === k.value}
                  onChange={() => setKind(k.value)}
                  className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
                />
                <label
                  htmlFor={`contact-kind-${k.value}`}
                  className="flex min-h-[84px] cursor-pointer flex-col gap-1 border border-surface-hover bg-bg p-3.5 peer-checked:border-accent peer-checked:bg-[#16233F] peer-checked:shadow-[inset_3px_0_0_var(--color-accent)] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
                >
                  <b className="text-[15px]">{k.label}</b>
                  <span className="text-[13px] text-ink-muted">{k.desc}</span>
                </label>
              </li>
            ))}
          </ul>
          <FieldError id={FIELD_ID.kind} message={errors.kind} />
        </fieldset>

        <div className="grid gap-x-6 lg:grid-cols-[2fr_1fr]">
          <div>
            <div className="mb-[18px] flex flex-col gap-1.5">
              <Label htmlFor={FIELD_ID.subject}>제목</Label>
              <input
                id={FIELD_ID.subject}
                name="subject"
                type="text"
                maxLength={CONTACT_LIMITS.subjectMax}
                placeholder="한 줄로 요약해 주세요"
                aria-invalid={errors.subject ? true : undefined}
                aria-describedby={describedBy("subject")}
                className={inputClass}
              />
              <FieldError id={`${FIELD_ID.subject}-error`} message={errors.subject} />
            </div>
            {fields.pageUrlLabel ? (
              <div className="mb-[18px] flex flex-col gap-1.5">
                <Label htmlFor={FIELD_ID.pageUrl}>{fields.pageUrlLabel}</Label>
                <input
                  id={FIELD_ID.pageUrl}
                  name="pageUrl"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  maxLength={CONTACT_LIMITS.pageUrlMax}
                  placeholder="https://touchline… /players/bukayo-saka"
                  aria-invalid={errors.pageUrl ? true : undefined}
                  aria-describedby={describedBy("pageUrl")}
                  className={inputClass}
                />
                <FieldError id={`${FIELD_ID.pageUrl}-error`} message={errors.pageUrl} />
              </div>
            ) : null}
            <div className="mb-[18px] flex flex-col gap-1.5">
              <Label htmlFor={FIELD_ID.body} required>
                내용
              </Label>
              <textarea
                id={FIELD_ID.body}
                name="body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={fields.bodyPlaceholder}
                aria-required="true"
                aria-invalid={errors.body ? true : undefined}
                aria-describedby={describedBy("body", "contact-body-count")}
                className={`${inputClass} min-h-[180px] resize-y leading-relaxed`}
              />
              <FieldError id={`${FIELD_ID.body}-error`} message={errors.body} />
              <span id="contact-body-count" className={`num text-right text-[13px] ${over ? "font-bold text-warn-ink" : "text-ink-muted"}`}>
                {count.toLocaleString("ko-KR")} / {CONTACT_LIMITS.bodyMax.toLocaleString("ko-KR")}자
              </span>
            </div>
          </div>

          <div>
            <div className="mb-[18px] flex flex-col gap-1.5">
              <Label htmlFor={FIELD_ID.replyEmail}>답장 받을 메일</Label>
              <input
                id={FIELD_ID.replyEmail}
                name="replyEmail"
                type="email"
                autoComplete="email"
                maxLength={CONTACT_LIMITS.emailMax}
                placeholder="you@example.com"
                aria-invalid={errors.replyEmail ? true : undefined}
                aria-describedby={describedBy("replyEmail", "contact-email-hint")}
                className={inputClass}
              />
              <FieldError id={`${FIELD_ID.replyEmail}-error`} message={errors.replyEmail} />
              <span id="contact-email-hint" className="text-[13px] text-ink-muted">
                답장에만 쓰고, 처리가 끝나면 지웁니다.
              </span>
            </div>
            <p className="m-0 bg-tile2 px-4 py-3.5 text-[13px] leading-relaxed text-ink-muted">
              루머·이적설 제보는 받지 않습니다.
              <br />
              엠블럼·사진 삭제 요청은 확인 즉시 내립니다.
            </p>

            {/* 함정 칸: 사람에게는 보이지 않는다. 자동 프로그램이 채우면 저장하지 않는다 */}
            <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
              <label htmlFor="contact-website">웹사이트 (비워 두세요)</label>
              <input id="contact-website" name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="mt-[18px] inline-flex min-h-12 w-full cursor-pointer items-center justify-center border-0 bg-accent px-7 text-[16px] font-bold text-on-accent hover:bg-accent-hover disabled:cursor-wait disabled:opacity-70"
            >
              {pending ? "보내는 중…" : "보내기"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
