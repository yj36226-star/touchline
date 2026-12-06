"use client";
// 내 예상 고르기 (승·무·패). 킥오프 전까지 바꿀 수 있다. 손님에게는 로그인 안내.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { castVoteAction } from "@/app/predictions/actions";

type Pick = "H" | "D" | "A";

export function VoteBox({
  matchId,
  homeName,
  awayName,
  myPick,
  open,
  loggedIn,
  canWrite,
  next,
}: {
  matchId: number;
  homeName: string;
  awayName: string;
  myPick: Pick | null;
  open: boolean;
  loggedIn: boolean;
  canWrite: boolean;
  next: string;
}) {
  const router = useRouter();
  const [pick, setPick] = useState<Pick | null>(myPick);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const items: { key: Pick; label: string }[] = [
    { key: "H", label: `${homeName} 승` },
    { key: "D", label: "무승부" },
    { key: "A", label: `${awayName} 승` },
  ];
  const enabled = open && loggedIn && canWrite;

  function choose(k: Pick) {
    if (!enabled || pending || k === pick) return;
    const before = pick;
    setPick(k);
    setError(null);
    start(async () => {
      const res = await castVoteAction(matchId, k);
      if (!res.ok) {
        setPick(before);
        setError(res.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div>
      <div
        role="group"
        aria-label={`${homeName} 대 ${awayName} 내 예상`}
        className="grid grid-cols-3 gap-1.5"
      >
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            aria-pressed={pick === it.key}
            disabled={!enabled}
            onClick={() => choose(it.key)}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[10px] border-0 bg-card px-1 text-[15px] font-bold text-ink enabled:cursor-pointer enabled:hover:bg-surface-hover disabled:opacity-60 aria-pressed:bg-accent-soft aria-pressed:shadow-[inset_0_0_0_2px_var(--color-accent)] aria-pressed:disabled:opacity-100"
          >
            {it.label}
            {pick === it.key ? (
              <small className="text-[12px] font-medium text-ink-muted">
                선택함
              </small>
            ) : null}
          </button>
        ))}
      </div>
      <p
        className="m-0 mt-2 min-h-5 text-[13px] text-ink-muted"
        aria-live="polite"
      >
        {error ? (
          <span className="text-warn">{error}</span>
        ) : !open ? (
          "킥오프가 지나 투표가 닫혔습니다."
        ) : !loggedIn ? (
          <>
            회원만 고를 수 있습니다.{" "}
            <Link
              href={`/login?next=${encodeURIComponent(next)}`}
              className="text-accent underline"
            >
              로그인
            </Link>{" "}
            ·{" "}
            <Link
              href={`/signup?next=${encodeURIComponent(next)}`}
              className="text-accent underline"
            >
              회원 가입
            </Link>
          </>
        ) : !canWrite ? (
          "지금은 글쓰기·투표가 멈춘 상태입니다."
        ) : pick ? (
          "킥오프 전까지 바꿀 수 있습니다."
        ) : (
          "먼저 내 예상을 고르면 팬 투표 비율이 열립니다."
        )}
      </p>
    </div>
  );
}
