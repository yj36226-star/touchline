"use client";
// 근거 카드 고르기 (시안 c-write 오른쪽 "근거 카드 고르기"). 선수 → 지표를 고르면 서버가 터치라인 DB 수치를 채운다.
// 화면은 선수 id·지표 이름만 서버로 보낸다. 숫자를 직접 적어 카드처럼 꾸밀 수 없다.
import { useId, useMemo, useState, useTransition } from "react";
import {
  evidenceOptionsAction,
  evidencePreviewAction,
} from "@/app/board/actions";
import type {
  EvidenceOption,
  EvidenceSnapshot,
} from "@/lib/community/evidence";
import { percentileText } from "./format";

export interface PickerPlayer {
  id: number;
  nameKo: string | null;
  nameEn: string;
  clubName: string | null;
}

export function EvidencePicker({
  players,
  attached,
  onAttach,
  max,
  onClose,
}: {
  players: PickerPlayer[];
  /** 이미 붙인 카드 "playerId:metricKey" */
  attached: Set<string>;
  onAttach: (s: EvidenceSnapshot) => void;
  max: number;
  onClose?: () => void;
}) {
  const uid = useId();
  const [q, setQ] = useState("");
  const [player, setPlayer] = useState<PickerPlayer | null>(null);
  const [options, setOptions] = useState<EvidenceOption[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return players
      .filter(
        (p) =>
          (p.nameKo ?? "").toLowerCase().includes(s) ||
          p.nameEn.toLowerCase().includes(s),
      )
      .slice(0, 8);
  }, [q, players]);

  function choose(p: PickerPlayer) {
    setPlayer(p);
    setOptions(null);
    setMsg(null);
    start(async () => {
      const res = await evidenceOptionsAction(p.id);
      if (res.ok) {
        setOptions(res.data);
        if (!res.data.length)
          setMsg(
            "이 선수는 이번 시즌 기록이 없어 근거 카드를 만들 수 없습니다.",
          );
      } else setMsg(res.message);
    });
  }

  function attach(o: EvidenceOption) {
    if (!player) return;
    if (attached.size >= max) {
      setMsg(`근거 카드는 ${max}개까지 붙일 수 있습니다.`);
      return;
    }
    start(async () => {
      const res = await evidencePreviewAction({
        playerId: player.id,
        metricKey: o.metricKey,
      });
      if (res.ok) {
        onAttach(res.data);
        setMsg(`${o.label} 카드를 붙였습니다.`);
      } else setMsg(res.message);
    });
  }

  return (
    <div
      className="bg-tile2 p-4"
      role="group"
      aria-labelledby={`${uid}-h`}
      data-testid="evidence-picker"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 id={`${uid}-h`} className="m-0 text-[15px] font-bold">
          근거 카드 고르기
        </h3>
        {onClose ? (
          <button type="button" className="cm-btn sm line" onClick={onClose}>
            닫기
          </button>
        ) : null}
      </div>
      <label htmlFor={`${uid}-q`} className="text-[13px] text-ink-muted">
        선수 이름 (빅6 1군)
      </label>
      <input
        id={`${uid}-q`}
        className="cm-input mt-1"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="예: 외데가르드, Saka"
        autoComplete="off"
      />
      {matches.length ? (
        <ul
          className="m-0 mt-2 flex list-none flex-wrap gap-1.5 p-0"
          aria-label="선수 고르기"
        >
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className={`cm-btn sm ${player?.id === p.id ? "" : "ghost"}`}
                aria-pressed={player?.id === p.id}
                onClick={() => choose(p)}
              >
                {p.nameKo ?? p.nameEn}
                {p.clubName ? (
                  <span className="text-[12px] font-normal opacity-80">
                    {" "}
                    · {p.clubName}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : q.trim() ? (
        <p className="m-0 mt-2 text-[13px] text-ink-muted">
          맞는 선수가 없습니다.
        </p>
      ) : null}

      {player && options ? (
        <ul
          className="cm-rows mt-3"
          aria-label={`${player.nameKo ?? player.nameEn} 지표`}
        >
          {options.map((o) => {
            const key = `${player.id}:${o.metricKey}`;
            const on = attached.has(key);
            const pct = percentileText(o.percentile);
            return (
              <li
                key={o.metricKey}
                className="grid grid-cols-[1fr_auto] items-center gap-2 py-2.5 text-[14px] shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none"
              >
                <span>
                  {o.label} <b className="num">{o.display}</b>{" "}
                  {pct ? <small className="text-ink-muted">{pct}</small> : null}
                  {o.lowSample || o.ratingWithheld ? (
                    <span className="cm-lab w ml-1.5">표본 부족</span>
                  ) : null}
                </span>
                {on ? (
                  <span className="cm-lab ok">붙임</span>
                ) : (
                  <button
                    type="button"
                    className="cm-btn sm ghost"
                    disabled={pending}
                    onClick={() => attach(o)}
                    aria-label={`${o.label} 카드 붙이기`}
                  >
                    붙이기
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {pending && !options ? (
        <p className="m-0 mt-2 text-[13px] text-ink-muted">
          수치를 불러오는 중…
        </p>
      ) : null}
      <p className="m-0 mt-2 min-h-5 text-[13px] text-ink-muted" role="status">
        {msg}
      </p>
      <p className="cm-note mt-2">
        수치는 터치라인 DB에서만 가져옵니다. 직접 숫자를 적어 카드처럼 꾸밀 수는
        없어요.
      </p>
    </div>
  );
}
