"use client";
// 엠블럼·선수 사진 "먼저 내리기"·되돌리기 (Phase 9 보충, docs/community-interface.md 3-9). 문의 함의 삭제 요청 문의에서 쓴다.
// 권리자 삭제 요청은 먼저 내리고 나중에 확인한다. 사유는 꼭 받고, 처리 기록(누가·언제·왜)은 서버가 남긴다.
// 내리면 엠블럼 → 색상 칩, 선수 사진 → 이니셜 아바타. 파일 자체는 저장소에 남는다(완전히 지우는 건 다음 배포 때 터미널 명령).
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  restoreCrestAction,
  restorePhotoAction,
  takeDownCrestAction,
  takeDownPhotoAction,
} from "@/app/admin/actions";
import { COMMUNITY_LIMITS as L } from "@/lib/community/config";
import type { Failure } from "@/lib/community/result";

export interface TakedownClubOption {
  shortName: string;
  nameKo: string;
}
export interface TakedownPlayerOption {
  slug: string;
  name: string;
  clubName: string | null;
}
export interface TakedownRowView {
  kind: "crest" | "photo";
  /** 엠블럼은 구단 약칭, 사진은 선수 slug */
  key: string;
  title: string;
  detail: string;
  when: string;
  reason: string;
  by: string;
}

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

const fail = (message: string): Failure => ({
  ok: false,
  code: "VALIDATION",
  message,
});

export function TakedownForm({
  clubs,
  players,
}: {
  clubs: TakedownClubOption[];
  players: TakedownPlayerOption[];
}) {
  const uid = useId();
  const router = useRouter();
  const [kind, setKind] = useState<"crest" | "photo">("crest");
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="mt-3"
      aria-label="먼저 내리기"
      data-testid="takedown-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!target) {
          setOk(null);
          setFailure(
            fail(
              kind === "crest"
                ? "내릴 구단을 골라 주세요."
                : "사진을 내릴 선수를 골라 주세요.",
            ),
          );
          return;
        }
        start(async () => {
          const res =
            kind === "crest"
              ? await takeDownCrestAction({ clubSlug: target, reason })
              : await takeDownPhotoAction({ playerSlug: target, reason });
          if (!res.ok) {
            setOk(null);
            setFailure(res);
            return;
          }
          setFailure(null);
          const already = res.data.alreadyTakenDown;
          setOk(
            already
              ? "이미 내려 둔 것입니다. 바뀐 것은 없습니다."
              : `${kind === "crest" ? "엠블럼을 내렸습니다 → 색상 칩으로 바뀝니다" : "선수 사진을 내렸습니다 → 이니셜 아바타로 바뀝니다"}. 처리 기록에 남겼습니다. 문의 상태를 "확인 중"으로 두고 메모에 대상을 적어 주세요.`,
          );
          setTarget("");
          setReason("");
          router.refresh();
        });
      }}
    >
      <fieldset className="m-0 mb-3 border-0 p-0">
        <legend className="mb-1.5 text-[14px] font-bold">
          무엇을 내리나요
        </legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["crest", "구단 엠블럼"],
              ["photo", "선수 사진"],
            ] as const
          ).map(([v, label]) => (
            <label
              key={v}
              className="cm-btn ghost sm has-[:checked]:shadow-[inset_0_0_0_2px_var(--color-accent)]"
            >
              <input
                type="radio"
                name={`${uid}-kind`}
                value={v}
                checked={kind === v}
                onChange={() => {
                  setKind(v);
                  setTarget("");
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="cm-field">
        <label htmlFor={`${uid}-target`}>
          {kind === "crest" ? "구단" : "선수"}
        </label>
        <select
          id={`${uid}-target`}
          className="cm-input"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          data-testid="takedown-target"
        >
          <option value="">
            {kind === "crest" ? "구단 고르기" : "선수 고르기"}
          </option>
          {kind === "crest"
            ? clubs.map((c) => (
                <option key={c.shortName} value={c.shortName}>
                  {c.nameKo} ({c.shortName})
                </option>
              ))
            : players.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                  {p.clubName ? ` · ${p.clubName}` : ""}
                </option>
              ))}
        </select>
        {kind === "photo" && players.length === 0 ? (
          <span className="hint">내릴 수 있는 선수 사진이 없습니다.</span>
        ) : null}
      </div>
      <div className="cm-field">
        <label htmlFor={`${uid}-reason`}>
          처리 사유{" "}
          <span className="cm-opt">
            필수 · {L.adminReasonMin}~{L.adminReasonMax}자 · 처리 기록에 남음
          </span>
        </label>
        <textarea
          id={`${uid}-reason`}
          className="cm-input !min-h-20"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="예: 문의 #12 권리자 삭제 요청 — 확인 전 먼저 내림"
          aria-required="true"
        />
      </div>
      <button type="submit" className="cm-btn warnb" disabled={pending}>
        {pending ? "내리는 중…" : "먼저 내리기"}
      </button>
      <Msg failure={failure} ok={ok} />
    </form>
  );
}

function RestoreRow({ row }: { row: TakedownRowView }) {
  const uid = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, start] = useTransition();
  return (
    <li
      className="py-2.5 shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none"
      data-testid="takedown-row"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="cm-lab w">
          {row.kind === "crest" ? "엠블럼" : "선수 사진"}
        </span>
        <b>{row.title}</b>
        <small className="text-ink-muted">{row.detail}</small>
      </div>
      <p className="m-0 mt-1 text-[13px] text-ink-muted">
        {row.when} · {row.by} · {row.reason}
      </p>
      {open ? (
        <form
          className="mt-2"
          aria-label={`${row.title} 되돌리기`}
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res =
                row.kind === "crest"
                  ? await restoreCrestAction({ clubSlug: row.key, reason })
                  : await restorePhotoAction({ playerSlug: row.key, reason });
              if (!res.ok) {
                setFailure(res);
                return;
              }
              setFailure(null);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <div className="cm-field">
            <label htmlFor={`${uid}-r`}>
              되돌리는 사유 <span className="cm-opt">필수</span>
            </label>
            <input
              id={`${uid}-r`}
              className="cm-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-required="true"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="cm-btn sm" disabled={pending}>
              {pending ? "되돌리는 중…" : "되돌리기 확정"}
            </button>
            <button
              type="button"
              className="cm-btn ghost sm"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              그만두기
            </button>
          </div>
          <Msg failure={failure} ok={null} />
        </form>
      ) : (
        <button
          type="button"
          className="cm-btn line sm mt-2"
          onClick={() => setOpen(true)}
        >
          되돌리기
        </button>
      )}
    </li>
  );
}

export function TakedownList({ rows }: { rows: TakedownRowView[] }) {
  if (!rows.length)
    return <p className="cm-note mt-2">지금 내려 둔 엠블럼·사진이 없습니다.</p>;
  return (
    <ul className="m-0 mt-2 list-none p-0" data-testid="takedown-list">
      {rows.map((r) => (
        <RestoreRow key={`${r.kind}-${r.key}`} row={r} />
      ))}
    </ul>
  );
}
