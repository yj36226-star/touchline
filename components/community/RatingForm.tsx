"use client";
// 내 평점 매기기 (시안 board/b-write.html). 1~10 점 + 한 줄 평(선택, 60자). 매긴 선수만 저장, 마감 전까지 고칠 수 있다.
// 1인 1표·뛴 선수만·열림/닫힘은 서버(submitRatings)가 지킨다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { submitRatingsAction } from "@/app/board/actions";
import { COMMUNITY_LIMITS as L } from "@/lib/community/config";
import type { Failure } from "@/lib/community/result";
import { charCount } from "@/lib/community/rules";
import { ActionError } from "./Interactive";

export interface RateSide {
  clubName: string;
  players: {
    playerId: number;
    name: string;
    position: string;
    minutes: number;
  }[];
}

export function RatingForm({
  matchId,
  sides,
  mine,
  backHref,
}: {
  matchId: number;
  sides: RateSide[];
  mine: Record<number, { score: number; comment: string | null }>;
  backHref: string;
}) {
  const uid = useId();
  const router = useRouter();
  const [side, setSide] = useState(0);
  const [scores, setScores] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      Object.entries(mine).map(([k, v]) => [Number(k), v.score]),
    ),
  );
  const [comments, setComments] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      Object.entries(mine).map(([k, v]) => [Number(k), v.comment ?? ""]),
    ),
  );
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState<null | {
    saved: number;
    hiddenComments: number;
  }>(null);
  const [pending, start] = useTransition();

  const picked = Object.keys(scores).length;

  return (
    <form
      aria-label="내 평점"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const ratings = Object.entries(scores).map(([pid, score]) => {
          const comment = (comments[Number(pid)] ?? "").trim();
          return {
            playerId: Number(pid),
            score,
            ...(comment ? { comment } : {}),
          };
        });
        if (!ratings.length) {
          setFailure({
            ok: false,
            code: "VALIDATION",
            message: "평점을 하나 이상 매겨 주세요.",
          });
          return;
        }
        start(async () => {
          const res = await submitRatingsAction({ matchId, ratings });
          if (res.ok) {
            setDone(res.data);
            setFailure(null);
            router.refresh();
          } else {
            setDone(null);
            setFailure(res);
          }
        });
      }}
    >
      <div className="cm-seg mb-2" role="group" aria-label="구단">
        {sides.map((s, i) => (
          <button
            key={s.clubName}
            type="button"
            aria-pressed={side === i}
            onClick={() => setSide(i)}
          >
            {s.clubName} {s.players.length}명
          </button>
        ))}
      </div>
      {sides.map((s, i) => (
        <div key={s.clubName} hidden={side !== i}>
          {s.players.length === 0 ? (
            <p className="cm-note">이 경기에 뛴 선수 기록이 없습니다.</p>
          ) : null}
          {s.players.map((p) => {
            const name = `${uid}-p${p.playerId}`;
            const saved = mine[p.playerId];
            return (
              <fieldset
                key={p.playerId}
                className="m-0 border-0 py-4 shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none"
                data-testid="rate-player"
              >
                <legend className="float-left mb-2.5 flex w-full items-baseline justify-between gap-2 p-0">
                  <b className="text-[16px]">
                    {p.name}
                    {saved ? (
                      <span className="ml-1.5 text-[13px] font-medium text-up-ink">
                        · 낸 평점 {saved.score}
                      </span>
                    ) : null}
                  </b>
                  <span className="text-[13px] text-ink-muted">
                    {p.position} · {p.minutes}분
                  </span>
                </legend>
                <div
                  className="cm-pick clear-both"
                  role="radiogroup"
                  aria-label={`${p.name} 평점`}
                >
                  {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
                    <label key={n}>
                      <input
                        type="radio"
                        name={name}
                        value={n}
                        checked={scores[p.playerId] === n}
                        onChange={() =>
                          setScores({ ...scores, [p.playerId]: n })
                        }
                        aria-label={`${n}점`}
                      />
                      <span aria-hidden="true">{n}</span>
                    </label>
                  ))}
                </div>
                <label htmlFor={`${name}-c`} className="sr-only">
                  {p.name} 한 줄 평
                </label>
                <input
                  id={`${name}-c`}
                  className="cm-input mt-2.5"
                  placeholder={`한 줄 평 (선택, ${L.ratingCommentMax}자) — 경기 안의 플레이만`}
                  value={comments[p.playerId] ?? ""}
                  onChange={(e) =>
                    setComments({ ...comments, [p.playerId]: e.target.value })
                  }
                  aria-describedby={`${name}-n`}
                />
                <span id={`${name}-n`} className="cm-count mt-1 block">
                  {charCount(comments[p.playerId] ?? "")} / {L.ratingCommentMax}
                  자
                </span>
              </fieldset>
            );
          })}
        </div>
      ))}
      <p className="cm-warnbox mt-3">
        한 줄 평에 경기 밖 이야기(외모·가족)나 욕설이 있으면 평점은 남고 한 줄
        평만 가려집니다.
      </p>
      <ActionError failure={failure} />
      {done ? (
        <p className="cm-okbox mt-3" role="status">
          평점 {done.saved}개를 저장했습니다.
          {done.hiddenComments
            ? ` 한 줄 평 ${done.hiddenComments}개는 규칙 검사로 가려졌습니다.`
            : ""}{" "}
          마감 전까지 다시 고칠 수 있어요.
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="submit" className="cm-btn" disabled={pending}>
          {pending ? "저장하는 중…" : "평점 저장"}
        </button>
        <Link href={backHref} className="cm-btn ghost">
          평점 표로
        </Link>
        <span className="text-[13px] text-ink-muted">매긴 선수 {picked}명</span>
      </div>
    </form>
  );
}
