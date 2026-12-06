"use client";
// 게시판의 작은 상호작용: 공감 · 신고 창 · 근거 판정 · 답변 채택 (Phase 9).
// 모두 서버 액션(app/board/actions.ts) → lib/community/* 를 부른다. 로그인이 필요하면 로그인 링크를 보여 준다.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import {
  acceptAnswerAction,
  judgeEvidenceAction,
  submitReportAction,
  toggleLikeAction,
} from "@/app/board/actions";
import { COMMUNITY_LIMITS } from "@/lib/community/config";
import { REPORT_REASONS, type ReportReasonValue } from "@/lib/community/labels";
import type { Failure } from "@/lib/community/result";
import { formatCount } from "./format";

/** 실패 문장 + 로그인 필요하면 로그인 링크 */
export function ActionError({ failure }: { failure: Failure | null }) {
  const pathname = usePathname();
  if (!failure) return null;
  return (
    <p className="cm-err mt-1" role="alert">
      {failure.message}
      {failure.code === "UNAUTHENTICATED" ? (
        <>
          {" "}
          <Link
            href={`/login?next=${encodeURIComponent(pathname)}`}
            className="text-accent underline"
          >
            로그인하기
          </Link>
        </>
      ) : null}
    </p>
  );
}

export function LikeButton({
  targetType,
  targetId,
  liked: initialLiked,
  count: initialCount,
  variant = "btn",
}: {
  targetType: "post" | "comment" | "rating";
  targetId: number;
  liked: boolean;
  count: number;
  variant?: "btn" | "mini";
}) {
  const [state, setState] = useState({
    liked: initialLiked,
    count: initialCount,
  });
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        aria-pressed={state.liked}
        disabled={pending}
        className={
          variant === "btn" ? `cm-btn sm ${state.liked ? "on" : "ghost"}` : ""
        }
        onClick={() =>
          start(async () => {
            const res = await toggleLikeAction(targetType, targetId);
            if (res.ok) {
              setState(res.data);
              setFailure(null);
            } else setFailure(res);
          })
        }
      >
        공감 <span className="num">{formatCount(state.count)}</span>
      </button>
      <ActionError failure={failure} />
    </span>
  );
}

const TARGET_NAME = {
  post: "글",
  comment: "댓글",
  rating: "한 줄 평",
} as const;

/** 신고 창 (시안 a-view: 사유 6가지, 기타는 직접 적기). 신고한 사람은 글쓴이에게 알려지지 않는다 */
export function ReportButton({
  targetType,
  targetId,
  variant = "btn",
}: {
  targetType: "post" | "comment" | "rating";
  targetId: number;
  variant?: "btn" | "mini";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReasonValue | null>(null);
  const [detail, setDetail] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState<null | { autoHidden: boolean }>(null);
  const [pending, start] = useTransition();
  const uid = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const name = TARGET_NAME[targetType];

  if (done) {
    return (
      <p className="cm-okbox w-full" role="status">
        신고를 접수했습니다.
        {done.autoHidden
          ? " 운영자가 확인할 때까지 이 글을 가렸습니다."
          : " 운영자가 확인합니다."}
      </p>
    );
  }

  return (
    <div className={open ? "w-full" : "inline-block"}>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls={`${uid}-dlg`}
        className={variant === "btn" ? "cm-btn sm warnb" : ""}
        onClick={() => setOpen((o) => !o)}
      >
        신고
      </button>
      {open ? (
        <div
          id={`${uid}-dlg`}
          role="group"
          aria-labelledby={`${uid}-h`}
          className="cm-report mt-3 max-w-[520px]"
        >
          <h3 id={`${uid}-h`} className="m-0 mb-1 text-[16px] font-bold">
            이 {name} 신고
          </h3>
          <p className="m-0 text-[13px] text-ink-muted">
            신고한 사람은 글쓴이에게 알려지지 않습니다. 3명이 신고하면 운영자
            확인 전까지 자동으로 가립니다.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!reason) {
                setFailure({
                  ok: false,
                  code: "VALIDATION",
                  message: "신고 사유를 골라 주세요.",
                });
                return;
              }
              start(async () => {
                const res = await submitReportAction({
                  targetType,
                  targetId,
                  reason,
                  detail: reason === "other" ? detail : undefined,
                });
                if (res.ok) setDone({ autoHidden: res.data.autoHidden });
                else setFailure(res);
              });
            }}
          >
            <fieldset>
              <legend className="sr-only">신고 사유</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.value} className="opt">
                  <input
                    type="radio"
                    name={`${uid}-reason`}
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                  />
                  {r.label} <span>{r.desc}</span>
                </label>
              ))}
            </fieldset>
            {reason === "other" ? (
              <div className="cm-field">
                <label htmlFor={`${uid}-detail`}>기타 사유</label>
                <input
                  id={`${uid}-detail`}
                  className="cm-input"
                  maxLength={COMMUNITY_LIMITS.reportDetailMax}
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                />
              </div>
            ) : null}
            <ActionError failure={failure} />
            <div className="mt-2 flex gap-2">
              <button type="submit" className="cm-btn sm" disabled={pending}>
                {pending ? "보내는 중…" : "신고 보내기"}
              </button>
              <button
                type="button"
                className="cm-btn sm ghost"
                onClick={() => {
                  setOpen(false);
                  btnRef.current?.focus();
                }}
              >
                취소
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

/** C 근거 판정: 근거 충분 / 부족 (자기 글은 판정 못 함 — 서버가 FORBIDDEN) */
export function JudgeBox({
  postId,
  judged,
  summary,
  isAuthor,
}: {
  postId: number;
  judged: "sufficient" | "insufficient" | null;
  summary: {
    sufficient: number;
    insufficient: number;
    ratio: number | null;
  } | null;
  isAuthor: boolean;
}) {
  const [mine, setMine] = useState(judged);
  const [sum, setSum] = useState(summary);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, start] = useTransition();
  const total = sum ? sum.sufficient + sum.insufficient : 0;
  const pick = (verdict: "sufficient" | "insufficient") =>
    start(async () => {
      const res = await judgeEvidenceAction(postId, verdict);
      if (res.ok) {
        setMine(verdict);
        setSum(res.data);
        setFailure(null);
      } else setFailure(res);
    });
  return (
    <div className="mt-5 bg-tile2 p-4">
      <p className="m-0 mb-2.5 font-bold" id={`judge-${postId}`}>
        이 노트의 근거가 충분한가요?
      </p>
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-labelledby={`judge-${postId}`}
      >
        {isAuthor ? (
          <span className="text-[13px] text-ink-muted">
            내 노트는 판정할 수 없습니다.
          </span>
        ) : (
          <>
            <button
              type="button"
              className={`cm-btn sm ${mine === "sufficient" ? "" : "ghost"}`}
              aria-pressed={mine === "sufficient"}
              disabled={pending}
              onClick={() => pick("sufficient")}
            >
              근거 충분
            </button>
            <button
              type="button"
              className={`cm-btn sm ${mine === "insufficient" ? "" : "ghost"}`}
              aria-pressed={mine === "insufficient"}
              disabled={pending}
              onClick={() => pick("insufficient")}
            >
              근거 부족
            </button>
          </>
        )}
        <span className="text-[13px] text-ink-muted" role="status">
          {total
            ? `독자 ${formatCount(total)}명 · ${sum?.ratio ?? 0}% 충분`
            : "아직 판정 없음"}
        </span>
      </div>
      <ActionError failure={failure} />
    </div>
  );
}

export function AcceptButton({
  postId,
  commentId,
}: {
  postId: number;
  commentId: number;
}) {
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await acceptAnswerAction(postId, commentId);
            setFailure(res.ok ? null : res);
          })
        }
      >
        답변 채택
      </button>
      <ActionError failure={failure} />
    </>
  );
}
