"use client";
// 운영자 처리 양식 (시안 admin/a-reports.html): 신고 처리(사유 필수), 글 여러 개 가리기·되살리기, 공지 고정, 공지 쓰기.
// 모든 처리는 서버가 "누가·언제·왜" 처리 기록(AuditLog)에 남긴다. 화면은 사유를 꼭 받는다.
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  createNoticePostAction,
  resolveReportsAction,
  setNoticeAction,
  setPostsStatusAction,
} from "@/app/admin/actions";
import { COMMUNITY_LIMITS as L } from "@/lib/community/config";
import { REPORT_DECISIONS, type ReportDecision } from "@/lib/community/labels";
import type { ModTargetType } from "@/lib/community/reports";
import type { Failure } from "@/lib/community/result";
import { charCount } from "@/lib/community/rules";

function Msg({ failure, ok }: { failure: Failure | null; ok: string | null }) {
  if (failure)
    return (
      <p className="cm-warnbox mt-2" role="alert">
        {failure.fieldErrors?.reason ?? failure.message}
      </p>
    );
  if (ok)
    return (
      <p className="cm-okbox mt-2" role="status">
        {ok}
      </p>
    );
  return null;
}

/** 신고 처리: 그대로 두기 / 가림 유지 / 지우기 / 지우고 7일 정지 + 사유(필수) */
export function ReportResolver({
  targetType,
  targetId,
}: {
  targetType: ModTargetType;
  targetId: number;
}) {
  const uid = useId();
  const router = useRouter();
  const [decision, setDecision] = useState<ReportDecision | null>(null);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-4"
      aria-label="신고 처리"
      data-testid="report-resolver"
      onSubmit={(e) => {
        e.preventDefault();
        if (!decision) {
          setFailure({
            ok: false,
            code: "VALIDATION",
            message: "처리 방법을 골라 주세요.",
          });
          return;
        }
        start(async () => {
          const res = await resolveReportsAction({
            targetType,
            targetId,
            decision,
            reason,
          });
          if (res.ok) {
            setFailure(null);
            setOk("처리했습니다. 처리 기록에 남겼습니다.");
            router.refresh();
          } else {
            setOk(null);
            setFailure(res);
          }
        });
      }}
    >
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-[14px] font-bold">처리 방법</legend>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {REPORT_DECISIONS.map((d) => (
            <label key={d.value} className="cm-check !mb-0 bg-tile2 px-3">
              <input
                type="radio"
                name={`${uid}-d`}
                value={d.value}
                checked={decision === d.value}
                onChange={() => setDecision(d.value)}
              />
              <span>
                {d.label}
                {d.desc ? (
                  <small className="block text-ink-muted">{d.desc}</small>
                ) : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="cm-field mt-3">
        <label htmlFor={`${uid}-r`}>
          처리 사유 <span className="cm-req">필수</span>
        </label>
        <input
          id={`${uid}-r`}
          className="cm-input"
          value={reason}
          maxLength={L.adminReasonMax}
          onChange={(e) => setReason(e.target.value)}
          placeholder="예: 이적설 · 공식 링크 없음 확인"
        />
      </div>
      <button
        type="submit"
        className={`cm-btn ${decision === "delete" || decision === "delete_suspend" ? "warnb" : ""}`}
        disabled={pending}
      >
        {pending ? "처리하는 중…" : "처리하기"}
      </button>
      <Msg failure={failure} ok={ok} />
    </form>
  );
}

export interface PostPick {
  id: number;
  kind: "board" | "note";
  title: string;
  isNotice: boolean;
  status: "public" | "hidden" | "deleted";
  hiddenReasonLabel: string | null;
  author: string;
  openReports: number;
  /** 한국 시간 글자 (서버에서 만듦) */
  when: string;
}

const KIND_NAME = { board: "토론판", note: "분석 노트" } as const;
const STATUS_NAME = {
  public: "공개",
  hidden: "가림",
  deleted: "지움",
} as const;

/** 게시글 관리: 고른 글 가리기·되살리기, 공지 고정·풀기 (사유 필수) */
export function PostsManager({ posts }: { posts: PostPick[] }) {
  const uid = useId();
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: true } | Failure>, done: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        setFailure(null);
        setOk(done);
        setPicked([]);
        router.refresh();
      } else {
        setOk(null);
        setFailure(res);
      }
    });

  const one =
    picked.length === 1 ? posts.find((p) => p.id === picked[0]) : undefined;
  const toggle = (id: number) =>
    setPicked(
      picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id],
    );

  return (
    <div data-testid="posts-manager">
      <div className="overflow-x-auto">
        <table className="cm-table min-w-[640px]">
          <thead>
            <tr>
              <th scope="col" className="w-12">
                <span className="sr-only">고르기</span>
              </th>
              <th scope="col">글</th>
              <th scope="col">쓴 사람</th>
              <th scope="col">상태</th>
              <th scope="col" className="r">
                열린 신고
              </th>
              <th scope="col">쓴 때</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => (
              <tr
                key={p.id}
                className={picked.includes(p.id) ? "sel" : undefined}
              >
                <td>
                  <label className="inline-flex min-h-11 min-w-11 items-center justify-center">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[var(--color-accent)]"
                      checked={picked.includes(p.id)}
                      disabled={p.status === "deleted"}
                      onChange={() => toggle(p.id)}
                      aria-label={`${p.title} 고르기`}
                    />
                  </label>
                </td>
                <td>
                  <a
                    href={`/board/posts/${p.id}`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex min-h-11 items-center text-ink hover:text-accent"
                  >
                    {p.isNotice ? (
                      <span className="cm-lab ops mr-1.5">공지</span>
                    ) : null}
                    {p.title}
                  </a>
                  <br />
                  <small className="text-ink-muted">
                    #{p.id} · {KIND_NAME[p.kind]}
                  </small>
                </td>
                <td>{p.author}</td>
                <td>
                  <span
                    className={`cm-st ${p.status === "public" ? "ok" : p.status === "hidden" ? "warn" : "bad"}`}
                  >
                    {STATUS_NAME[p.status]}
                  </span>
                  {p.hiddenReasonLabel ? (
                    <small className="block text-ink-muted">
                      {p.hiddenReasonLabel}
                    </small>
                  ) : null}
                </td>
                <td className="r">{p.openReports}</td>
                <td className="num">{p.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 grid gap-2 bg-tile2 p-3">
        <p className="m-0 text-[14px]">
          고른 글 <b className="num">{picked.length}</b>개
        </p>
        <div className="cm-field !mb-0">
          <label htmlFor={`${uid}-r`}>
            처리 사유 <span className="cm-req">필수</span>
          </label>
          <input
            id={`${uid}-r`}
            className="cm-input"
            value={reason}
            maxLength={L.adminReasonMax}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="cm-btn warnb"
            disabled={pending || !picked.length}
            onClick={() =>
              run(
                () =>
                  setPostsStatusAction({
                    postIds: picked,
                    status: "hidden",
                    reason,
                  }),
                `${picked.length}개를 가렸습니다.`,
              )
            }
          >
            가리기
          </button>
          <button
            type="button"
            className="cm-btn line"
            disabled={pending || !picked.length}
            onClick={() =>
              run(
                () =>
                  setPostsStatusAction({
                    postIds: picked,
                    status: "public",
                    reason,
                  }),
                `${picked.length}개를 되살렸습니다.`,
              )
            }
          >
            되살리기
          </button>
          <button
            type="button"
            className="cm-btn line"
            disabled={pending || !one}
            onClick={() =>
              one &&
              run(
                () =>
                  setNoticeAction({
                    postId: one.id,
                    pinned: !one.isNotice,
                    reason,
                  }),
                one.isNotice ? "공지를 풀었습니다." : "공지로 고정했습니다.",
              )
            }
          >
            {one?.isNotice ? "공지 풀기" : "공지로 고정"}{" "}
            <span className="sr-only">(글 하나만 골랐을 때)</span>
          </button>
        </div>
        <Msg failure={failure} ok={ok} />
      </div>
    </div>
  );
}

/** 운영자 공지 쓰기 (토론판·분석 노트 맨 위 고정) */
export function NoticeForm() {
  const uid = useId();
  const router = useRouter();
  const [kind, setKind] = useState<"board" | "note">("board");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      aria-label="공지 쓰기"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createNoticePostAction({ kind, title, body });
          if (res.ok) {
            setFailure(null);
            setOk(`공지를 올렸습니다 (글 #${res.data.postId}).`);
            setTitle("");
            setBody("");
            router.refresh();
          } else {
            setOk(null);
            setFailure(res);
          }
        });
      }}
    >
      <div className="cm-seg mb-3" role="group" aria-label="게시판">
        <button
          type="button"
          aria-pressed={kind === "board"}
          onClick={() => setKind("board")}
        >
          태그 토론판
        </button>
        <button
          type="button"
          aria-pressed={kind === "note"}
          onClick={() => setKind("note")}
        >
          분석 노트
        </button>
      </div>
      <div className="cm-field">
        <label htmlFor={`${uid}-t`}>제목</label>
        <input
          id={`${uid}-t`}
          className="cm-input"
          value={title}
          maxLength={L.titleMax}
          onChange={(e) => setTitle(e.target.value)}
        />
        {failure?.fieldErrors?.title ? (
          <span className="cm-err">{failure.fieldErrors.title}</span>
        ) : null}
      </div>
      <div className="cm-field">
        <label htmlFor={`${uid}-b`}>본문</label>
        <textarea
          id={`${uid}-b`}
          className="cm-input !min-h-32"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <span className="cm-count">
          {charCount(body).toLocaleString("ko-KR")}자
        </span>
        {failure?.fieldErrors?.body ? (
          <span className="cm-err">{failure.fieldErrors.body}</span>
        ) : null}
      </div>
      <button type="submit" className="cm-btn" disabled={pending}>
        {pending ? "올리는 중…" : "공지 올리기"}
      </button>
      <Msg
        failure={
          failure && !failure.fieldErrors?.title && !failure.fieldErrors?.body
            ? failure
            : null
        }
        ok={ok}
      />
    </form>
  );
}
