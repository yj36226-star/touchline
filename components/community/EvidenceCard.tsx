"use client";
// 근거 카드 (C 분석 노트 · A 글쓰기 선택 기능). 숫자는 서버가 터치라인 DB 로 채워 고정한 값만 보여 준다.
// "지금 수치 보기"는 서버 액션으로 지금 값을 다시 계산해 옆에 비교한다(카드 값은 바뀌지 않음).
import { useState, useTransition, type ReactNode } from "react";
import { currentEvidenceAction } from "@/app/board/actions";
import type { EvidenceSnapshot } from "@/lib/community/evidence";
import { formatCount, formatDay, percentileText } from "./format";

type CardData = Pick<
  EvidenceSnapshot,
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
> & { id?: number };

export function EvidenceCard({
  card,
  index,
  action,
  compact = false,
  fixedNote = "쓴 날 수치로 고정",
}: {
  card: CardData;
  /** 글 안 순서 (근거1 = 0) */
  index?: number;
  action?: ReactNode;
  compact?: boolean;
  fixedNote?: string;
}) {
  const [now, setNow] = useState<EvidenceSnapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pct = percentileText(card.percentile);
  const low = card.lowSample || card.ratingWithheld;

  function loadNow() {
    if (!card.id) return;
    start(async () => {
      const res = await currentEvidenceAction(card.id!);
      if (res.ok) {
        setNow(res.data);
        setErr(null);
      } else setErr(res.message);
    });
  }

  return (
    <div
      className={`cm-evc ${low ? "low" : ""}`}
      id={index !== undefined ? `evidence-${index + 1}` : undefined}
      data-testid="evidence-card"
    >
      <div className="k">
        <span>
          {index !== undefined ? (
            <b className="mr-1.5 text-accent">근거{index + 1}</b>
          ) : null}
          {card.label} · {card.playerName}
        </span>
        <span className="flex items-center gap-2">
          {low ? (
            <span className="cm-lab w">표본 부족</span>
          ) : (
            <span className="cm-lab ex">터치라인 수치</span>
          )}
          {action}
        </span>
      </div>
      <div className="k">
        <strong className={compact ? "!text-[20px]" : ""}>
          {card.display}
        </strong>
        <span className="text-[13px] text-ink-muted">
          {pct ?? (low ? "표본이 적어 백분위를 내지 않습니다" : "백분위 없음")}
          {card.poolMeanDisplay ? ` · 평균 ${card.poolMeanDisplay}` : ""}
        </span>
      </div>
      {card.percentile !== null && !compact ? (
        <div className="cm-track" aria-hidden="true">
          <span
            style={{ width: `${Math.max(2, Math.min(100, card.percentile))}%` }}
          />
        </div>
      ) : null}
      <p className="src">
        {card.poolDescription}
        {card.poolSize ? ` ${formatCount(card.poolSize)}명 비교` : ""} · 출전{" "}
        {formatCount(card.minutes)}분 · {formatDay(new Date(card.asOf))} 기준 ·{" "}
        {fixedNote}
        {card.id ? (
          <>
            {" · "}
            <button
              type="button"
              onClick={loadNow}
              disabled={pending}
              className="inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 text-[12px] text-accent underline"
            >
              {pending ? "계산하는 중…" : "지금 수치 보기"}
            </button>
          </>
        ) : null}
      </p>
      {now ? (
        <p className="src !text-ink" role="status">
          지금 수치: <b className="num">{now.display}</b>
          {percentileText(now.percentile)
            ? ` · ${percentileText(now.percentile)}`
            : ""}{" "}
          · 출전 {formatCount(now.minutes)}분 · {formatDay(new Date(now.asOf))}{" "}
          기준
        </p>
      ) : null}
      {err ? (
        <p className="cm-err mt-1" role="status">
          {err}
        </p>
      ) : null}
    </div>
  );
}
