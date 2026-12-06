"use client";
// 문의 처리: 상태(새 문의·확인 중·답장함·종결) + 운영자끼리 보는 메모. 종결하면 서버가 답장 메일을 지운다.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateContactAction } from "@/app/admin/actions";
import { COMMUNITY_LIMITS } from "@/lib/community/config";
import {
  CONTACT_STATUS_LABELS,
  type ContactStatusValue,
} from "@/lib/community/labels";

export function ContactEditor({
  id,
  status,
  note,
  hasEmail,
}: {
  id: number;
  status: ContactStatusValue;
  note: string | null;
  hasEmail: boolean;
}) {
  const router = useRouter();
  const [st, setSt] = useState<ContactStatusValue>(status);
  const [memo, setMemo] = useState(note ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-4"
      aria-label="문의 처리"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateContactAction({
            id,
            status: st,
            adminNote: memo,
          });
          if (res.ok) {
            setMsg({
              ok: true,
              text:
                st === "done"
                  ? "종결했습니다. 답장 메일은 지웠습니다."
                  : "저장했습니다.",
            });
            router.refresh();
          } else setMsg({ ok: false, text: res.message });
        });
      }}
    >
      <div className="cm-field">
        <label htmlFor={`memo-${id}`}>
          처리 메모{" "}
          <span className="cm-opt">
            운영자끼리만 보임 ·{" "}
            {COMMUNITY_LIMITS.adminNoteMax.toLocaleString("ko-KR")}자
          </span>
        </label>
        <textarea
          id={`memo-${id}`}
          className="cm-input !min-h-24"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="cm-field !mb-0">
          <label htmlFor={`st-${id}`}>상태</label>
          <select
            id={`st-${id}`}
            className="cm-input"
            value={st}
            onChange={(e) => setSt(e.target.value as ContactStatusValue)}
          >
            {(Object.keys(CONTACT_STATUS_LABELS) as ContactStatusValue[]).map(
              (k) => (
                <option key={k} value={k}>
                  {CONTACT_STATUS_LABELS[k]}
                </option>
              ),
            )}
          </select>
        </div>
        <button type="submit" className="cm-btn" disabled={pending}>
          {pending ? "저장하는 중…" : "저장"}
        </button>
      </div>
      {st === "done" && hasEmail ? (
        <p className="cm-warnbox mt-2">
          종결로 저장하면 답장 메일 주소를 지웁니다(답장에만 쓰고 처리 후
          지운다는 약속).
        </p>
      ) : null}
      {msg ? (
        <p
          className={`${msg.ok ? "cm-okbox" : "cm-warnbox"} mt-2`}
          role="status"
        >
          {msg.text}
        </p>
      ) : null}
    </form>
  );
}
