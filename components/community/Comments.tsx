"use client";
// 댓글·답글 (한 단계) — 시안 a-view(댓글), c-view(반론과 댓글, 근거 카드 붙이기).
// 가려진 댓글은 "가려진 댓글 · 사유"만, 글쓴이 본인에게는 원문도 보인다(서버가 정한다).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { addCommentAction, updateCommentAction } from "@/app/board/actions";
import { COMMUNITY_LIMITS as L } from "@/lib/community/config";
import type { CommentView } from "@/lib/community/posts";
import type { EvidenceSnapshot } from "@/lib/community/evidence";
import type { Failure } from "@/lib/community/result";
import { charCount, previewModeration } from "@/lib/community/rules";
import { EvidenceCard } from "./EvidenceCard";
import { EvidencePicker, type PickerPlayer } from "./EvidencePicker";
import {
  AcceptButton,
  ActionError,
  LikeButton,
  ReportButton,
} from "./Interactive";
import { formatCount, initialOf } from "./format";
import { TextBody } from "./client-parts";

export type CommentItemData = Omit<CommentView, "replies"> & {
  when: string;
  replies: CommentItemData[];
};

export interface CommentsProps {
  postId: number;
  comments: CommentItemData[];
  total: number;
  sort: "latest" | "likes";
  loggedIn: boolean;
  canWrite: boolean;
  /** 질문 글 글쓴이: 답변 채택 버튼 */
  canAccept: boolean;
  kind: "board" | "note";
  players: PickerPlayer[];
}

type Card = Pick<
  EvidenceSnapshot,
  | "playerId"
  | "metricKey"
  | "playerName"
  | "label"
  | "display"
  | "percentile"
  | "poolMeanDisplay"
  | "poolDescription"
  | "poolSize"
  | "minutes"
  | "lowSample"
  | "ratingWithheld"
  | "asOf"
>;

function CommentForm({
  postId,
  parentId,
  initialBody = "",
  commentId,
  kind,
  players,
  onDone,
  label,
}: {
  postId: number;
  parentId?: number;
  initialBody?: string;
  commentId?: number;
  kind: "board" | "note";
  players: PickerPlayer[];
  onDone?: () => void;
  label: string;
}) {
  const uid = useId();
  const [body, setBody] = useState(initialBody);
  const [cards, setCards] = useState<Card[]>([]);
  const [picker, setPicker] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const preview = previewModeration({ body });
  const editing = commentId !== undefined;

  return (
    <form
      className="mt-3"
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        start(async () => {
          const res = editing
            ? await updateCommentAction(commentId!, body)
            : await addCommentAction({
                postId,
                parentId: parentId ?? null,
                body,
                evidence: cards.map((c) => ({
                  playerId: c.playerId,
                  metricKey: c.metricKey,
                })),
              });
          if (!res.ok) {
            setFailure(res);
            return;
          }
          setFailure(null);
          setBody("");
          setCards([]);
          setPicker(false);
          setNotice(
            res.data.status === "hidden"
              ? "올렸지만 규칙 검사로 운영자 확인 전까지 가려졌습니다."
              : res.data.maskedPersonalInfo
                ? "전화번호·메일 모양 글자를 ●●● 로 가려 올렸습니다."
                : null,
          );
          onDone?.();
        });
      }}
    >
      <label htmlFor={`${uid}-body`} className="sr-only">
        {label}
      </label>
      <textarea
        id={`${uid}-body`}
        className="cm-input !min-h-24"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={
          kind === "note"
            ? "반론이라면 근거 카드를 붙여 주세요"
            : "플레이와 기록 이야기를 남겨 주세요. 선수 인격·사생활 언급은 가려집니다."
        }
        aria-describedby={`${uid}-count`}
      />
      {cards.map((c, i) => (
        <EvidenceCard
          key={`${c.playerId}:${c.metricKey}`}
          card={c}
          compact
          fixedNote="올리는 순간의 수치로 고정"
          action={
            <button
              type="button"
              className="cm-btn sm line"
              onClick={() => setCards(cards.filter((x) => x !== c))}
              aria-label={`근거${i + 1} 빼기`}
            >
              빼기
            </button>
          }
        />
      ))}
      {picker ? (
        <div className="mt-2">
          <EvidencePicker
            players={players}
            attached={new Set(cards.map((c) => `${c.playerId}:${c.metricKey}`))}
            onAttach={(s) => setCards((cs) => [...cs, s])}
            max={L.evidencePerComment}
            onClose={() => setPicker(false)}
          />
        </div>
      ) : null}
      {preview.blocked ? (
        <p className="cm-warnbox mt-2">{preview.blocked.message}</p>
      ) : null}
      {preview.warnings.map((w) => (
        <p key={w.kind} className="cm-warnbox mt-2" role="status">
          {w.message}
        </p>
      ))}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span id={`${uid}-count`} className="cm-count">
          {formatCount(charCount(body))} / {formatCount(L.commentMax)}자
        </span>
        <span className="flex flex-wrap gap-2">
          {!editing && !picker && cards.length < L.evidencePerComment ? (
            <button
              type="button"
              className="cm-btn sm ghost"
              onClick={() => setPicker(true)}
            >
              + 근거 카드 붙이기
            </button>
          ) : null}
          {onDone ? (
            <button type="button" className="cm-btn sm line" onClick={onDone}>
              취소
            </button>
          ) : null}
          <button
            type="submit"
            className="cm-btn sm"
            disabled={pending || Boolean(preview.blocked)}
          >
            {pending
              ? "올리는 중…"
              : editing
                ? "고치기"
                : parentId
                  ? "답글 남기기"
                  : "댓글 남기기"}
          </button>
        </span>
      </div>
      <ActionError failure={failure} />
      {notice ? (
        <p className="cm-note mt-2" role="status">
          {notice}
        </p>
      ) : null}
    </form>
  );
}

function CommentItem({
  c,
  props,
  reply,
}: {
  c: CommentItemData;
  props: CommentsProps;
  reply?: boolean;
}) {
  const [mode, setMode] = useState<null | "reply" | "edit">(null);
  const when = c.when;
  const name =
    c.author === null
      ? null
      : "withdrawn" in c.author
        ? "탈퇴 회원"
        : c.author.nickname;
  const gone = c.status !== "public" && c.body === null;

  if (gone) {
    return (
      <li
        className={`cm-cmt ${reply ? "reply" : ""}`}
        data-testid="comment-hidden"
      >
        <div className="who">
          <span className="cm-ava" aria-hidden="true">
            ?
          </span>
          <b>{c.status === "deleted" ? "지워진 댓글" : "가려진 댓글"}</b>
          {when ? <span>{when}</span> : null}
        </div>
        <p className="cm-gone">
          {c.hidden
            ? `${c.hidden.reasonLabel}. 운영자가 확인한 뒤 되돌리거나 지웁니다.`
            : "운영자가 지운 댓글입니다."}
        </p>
        {c.replies.length ? (
          <ul className="cm-cmts">
            {c.replies.map((r) => (
              <CommentItem key={r.id} c={r} props={props} reply />
            ))}
          </ul>
        ) : null}
      </li>
    );
  }

  return (
    <li className={`cm-cmt ${reply ? "reply" : ""}`} data-testid="comment">
      <div className="who">
        <span className="cm-ava" aria-hidden="true">
          {initialOf(name)}
        </span>
        <b>{name ?? "알 수 없음"}</b>
        {c.isPostAuthor ? <span className="cm-lab ex">글쓴이</span> : null}
        {c.isAccepted ? <span className="cm-lab ok">채택된 답변</span> : null}
        {c.evidence.length ? (
          <span className="cm-lab q">근거 {c.evidence.length}</span>
        ) : null}
        {c.hidden ? (
          <span className="cm-lab w">
            가려짐 · {c.hidden.reasonLabel} (나에게만 보임)
          </span>
        ) : null}
        {when ? <span>{when}</span> : null}
      </div>
      <p className="cm-cmt-body">
        <TextBody segments={c.bodySegments} />
      </p>
      {c.evidence.map((e) => (
        <EvidenceCard key={e.id} card={e} compact />
      ))}
      {mode === "edit" ? (
        <CommentForm
          postId={props.postId}
          commentId={c.id}
          initialBody={c.body ?? ""}
          kind={props.kind}
          players={props.players}
          onDone={() => setMode(null)}
          label="댓글 고치기"
        />
      ) : (
        <div className="cm-mini">
          <LikeButton
            targetType="comment"
            targetId={c.id}
            liked={c.viewer.liked}
            count={c.likeCount}
            variant="mini"
          />
          {!reply && props.canWrite ? (
            <button
              type="button"
              aria-expanded={mode === "reply"}
              onClick={() => setMode(mode === "reply" ? null : "reply")}
            >
              답글
            </button>
          ) : null}
          {c.viewer.isAuthor && props.canWrite ? (
            <button type="button" onClick={() => setMode("edit")}>
              고치기
            </button>
          ) : null}
          {props.canAccept && !reply && !c.isAccepted && !c.viewer.isAuthor ? (
            <AcceptButton postId={props.postId} commentId={c.id} />
          ) : null}
          {props.loggedIn && !c.viewer.isAuthor ? (
            <ReportButton targetType="comment" targetId={c.id} variant="mini" />
          ) : null}
        </div>
      )}
      {mode === "reply" ? (
        <CommentForm
          postId={props.postId}
          parentId={c.id}
          kind={props.kind}
          players={props.players}
          onDone={() => setMode(null)}
          label="답글 쓰기"
        />
      ) : null}
      {c.replies.length ? (
        <ul className="cm-cmts">
          {c.replies.map((r) => (
            <CommentItem key={r.id} c={r} props={props} reply />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function Comments(props: CommentsProps) {
  const pathname = usePathname();
  const heading = props.kind === "note" ? "반론과 댓글" : "댓글";
  return (
    <section aria-labelledby="comments-h" className="mt-8">
      <h2 id="comments-h" className="m-0 mb-1 text-[18px] font-bold">
        {heading} <span className="num">{formatCount(props.total)}</span>
      </h2>
      <p className="m-0 mb-2 text-[13px] text-ink-muted">
        {props.sort === "latest" ? (
          <>
            최신순 ·{" "}
            <Link
              href={`${pathname}?sort=likes#comments-h`}
              className="inline-flex min-h-11 items-center text-accent underline"
            >
              공감순
            </Link>
          </>
        ) : (
          <>
            공감순 ·{" "}
            <Link
              href={`${pathname}#comments-h`}
              className="inline-flex min-h-11 items-center text-accent underline"
            >
              최신순
            </Link>
          </>
        )}
      </p>
      {props.comments.length ? (
        <ul className="cm-cmts">
          {props.comments.map((c) => (
            <CommentItem key={c.id} c={c} props={props} />
          ))}
        </ul>
      ) : (
        <p className="cm-note">아직 댓글이 없습니다.</p>
      )}
      {props.canWrite ? (
        <CommentForm
          postId={props.postId}
          kind={props.kind}
          players={props.players}
          label="댓글 쓰기"
        />
      ) : props.loggedIn ? (
        <p className="cm-note mt-3">
          지금은 글쓰기가 멈춘 상태라 댓글을 남길 수 없습니다.
        </p>
      ) : (
        <p className="cm-note mt-3">
          댓글은 회원만 남길 수 있습니다.{" "}
          <Link
            href={`/login?next=${encodeURIComponent(pathname)}`}
            className="text-accent underline"
          >
            로그인
          </Link>{" "}
          ·{" "}
          <Link
            href={`/signup?next=${encodeURIComponent(pathname)}`}
            className="text-accent underline"
          >
            회원 가입
          </Link>
        </p>
      )}
    </section>
  );
}
