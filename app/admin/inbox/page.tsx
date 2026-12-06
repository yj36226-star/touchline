// 문의 함 (/admin/inbox, 시안 admin/a-inbox.html). 문의하기 양식(ContactMessage)으로 받은 것.
// 답장 메일은 가린 값(e•••@example.com)만 보인다. 엠블럼·사진 삭제 요청은 "먼저 내리고 나중에 확인":
// 삭제 요청 문의에는 "먼저 내리기" 버튼(DB 내림 표시, 사유 필수)과 지금 내려 둔 목록·되돌리기를 둔다(Phase 9 보충).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getContact, listContacts } from "@/lib/community/admin";
import { CONTACT_STATUS_LABELS, type ContactStatusValue } from "@/lib/community/labels";
import { CONTACT_KINDS } from "@/lib/contact/rules";
import { AdminFrame, requireAdmin } from "@/components/admin/AdminFrame";
import { ContactEditor } from "@/components/admin/ContactEditor";
import { AUDIT_ACTION_LABELS } from "@/components/admin/labels";
import { TextBody } from "@/components/community/parts";
import { formatDateTime, pickParam, positiveInt, relativeTime } from "@/components/community/format";
import { TakedownForm, TakedownList, type TakedownRowView } from "@/components/admin/TakedownForms";
import { listTakedowns } from "@/lib/community/takedown";
import { getLeagueClubData } from "@/lib/db/queries/clubs";
import { listPlayers } from "@/lib/db/queries/players";
import { crestPath } from "@/lib/view-models/crests";
import type { AdminViewer } from "@/lib/community/adminAuth";

export const metadata: Metadata = { title: "문의 함" };

const STATUSES = Object.keys(CONTACT_STATUS_LABELS) as ContactStatusValue[];
const KIND_VALUES = CONTACT_KINDS.map((k) => k.value);

function href(q: { status: ContactStatusValue | "all"; kind: string; id?: number | null }) {
  const p = new URLSearchParams();
  if (q.status !== "received") p.set("status", q.status);
  if (q.kind !== "all") p.set("kind", q.kind);
  if (q.id) p.set("id", String(q.id));
  const s = p.toString();
  return s ? `/admin/inbox?${s}` : "/admin/inbox";
}

async function Inbox({ searchParams }: { searchParams: PageProps<"/admin/inbox">["searchParams"] }) {
  const sp = await searchParams;
  const admin = await requireAdmin();
  const now = new Date();
  const status = pickParam(sp.status, [...STATUSES, "all"] as const, "received");
  const kind = pickParam(sp.kind, [...KIND_VALUES, "all"] as const, "all");
  const id = positiveInt(sp.id);
  const list = await listContacts(prisma, admin, { status: status === "all" ? undefined : status, kind: kind === "all" ? undefined : kind });
  if (!list.ok) return <p className="cm-warnbox">{list.message}</p>;
  const selectedId = id ?? list.data.items[0]?.id ?? null;
  const detail = selectedId ? await getContact(prisma, admin, selectedId) : null;
  const c = detail?.ok ? detail.data : null;

  return (
    <AdminFrame admin={admin} tab="inbox">
      <div className="board">
        <section className="card col-span-12 board:col-span-5 board:self-start" aria-labelledby="ib-l">
          <h1 id="ib-l" className="m-0 mb-3 text-[18px] font-bold">
            문의 함 <span className="text-[13px] font-normal text-ink-muted">문의하기 양식으로 받은 것</span>
          </h1>
          <nav className="cm-seg mb-2" aria-label="상태">
            {STATUSES.map((s) => (
              <Link key={s} href={href({ status: s, kind })} aria-current={status === s ? "true" : undefined}>
                {CONTACT_STATUS_LABELS[s]} <span className="num ml-1">{list.data.counts[s]}</span>
              </Link>
            ))}
            <Link href={href({ status: "all", kind })} aria-current={status === "all" ? "true" : undefined}>
              전체
            </Link>
          </nav>
          <nav className="cm-seg mb-3" aria-label="종류">
            <Link href={href({ status, kind: "all" })} aria-current={kind === "all" ? "true" : undefined}>
              모든 종류
            </Link>
            {CONTACT_KINDS.map((k) => (
              <Link key={k.value} href={href({ status, kind: k.value })} aria-current={kind === k.value ? "true" : undefined}>
                {k.label}
              </Link>
            ))}
          </nav>
          {list.data.items.length ? (
            <ul className="cm-rows" data-testid="inbox-list">
              {list.data.items.map((r) => (
                <li key={r.id} className="shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none">
                  <Link
                    href={href({ status, kind, id: r.id })}
                    aria-current={r.id === selectedId ? "true" : undefined}
                    className="flex min-h-11 flex-col gap-1 px-3 py-3.5 text-ink no-underline hover:bg-tile2 aria-[current]:bg-[#16233f] aria-[current]:shadow-[inset_3px_0_0_var(--color-accent)]"
                  >
                    <span className={`cm-lab self-start ${r.kind === "takedown" ? "w" : r.kind === "correction" ? "q" : ""}`}>{r.kindLabel}</span>
                    <b className="text-[15px]">{r.subject ?? "(제목 없음)"}</b>
                    <small className="text-ink-muted">
                      {relativeTime(r.createdAt, now)} · {r.statusLabel} · 답장 메일 {r.hasReplyEmail ? "있음" : "없음"}
                    </small>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cm-note">이 조건의 문의가 없습니다.</p>
          )}
        </section>

        <section className="card col-span-12 board:col-span-7" aria-labelledby="ib-d">
          {c ? (
            <>
              <p className="m-0 mb-1.5 text-[13px] text-ink-muted">
                문의 #{c.id} · {formatDateTime(c.createdAt)} 받음 · {c.statusLabel}
              </p>
              <h2 id="ib-d" className="m-0 mb-3 text-[20px] font-bold">
                {c.subject ?? "(제목 없음)"}
              </h2>
              <dl className="m-0 mb-4 grid max-w-[560px] grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-[14px]">
                <dt className="text-ink-muted">종류</dt>
                <dd className="m-0">{c.kindLabel}</dd>
                <dt className="text-ink-muted">관련 화면</dt>
                <dd className="m-0 break-all">{c.pageUrl ?? "없음"}</dd>
                <dt className="text-ink-muted">답장 메일</dt>
                <dd className="m-0" data-testid="masked-email">
                  {c.maskedEmail ?? "없음"} {c.maskedEmail ? <small className="text-ink-muted">· 종결하면 지움</small> : null}
                </dd>
              </dl>
              <div className="cm-msg" data-testid="contact-body">
                <TextBody segments={c.bodySegments} />
              </div>
              {c.kind === "takedown" ? <TakedownPanel admin={admin} contactId={c.id} /> : null}
              <ContactEditor key={c.id} id={c.id} status={c.status} note={c.adminNote} hasEmail={c.maskedEmail !== null} />
              {c.history.length ? (
                <>
                  <h3 className="m-0 mt-5 mb-1 text-[14px] font-bold">처리 기록</h3>
                  <ul className="m-0 list-none p-0 text-[13px] text-ink-muted">
                    {c.history.map((h) => (
                      <li key={h.id}>
                        {formatDateTime(h.createdAt)} {h.actorName} · {AUDIT_ACTION_LABELS[h.action] ?? h.action}
                        {h.reason ? ` · ${h.reason}` : ""}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          ) : (
            <p id="ib-d" className="cm-note">
              {detail && !detail.ok ? detail.message : "왼쪽에서 문의를 고르세요."}
            </p>
          )}
        </section>
      </div>
    </AdminFrame>
  );
}

/** 삭제 요청 문의: 엠블럼·선수 사진 먼저 내리기 + 내려 둔 목록(되돌리기) */
async function TakedownPanel({ admin, contactId }: { admin: AdminViewer; contactId: number }) {
  const [league, players, downs] = await Promise.all([getLeagueClubData(), listPlayers(), listTakedowns(prisma, admin)]);
  if (!downs.ok) return <p className="cm-warnbox mt-3">{downs.message}</p>;
  const downCrests = new Set(downs.data.crests.map((c) => c.shortName));
  // 엠블럼 파일이 있고 아직 안 내린 구단만 (리그 20개 구단 — 경기 행에 상대 구단 엠블럼도 나온다)
  const clubs = league.clubs
    .filter((c) => crestPath(c.shortName) !== null && !downCrests.has(c.shortName))
    .map((c) => ({ shortName: c.shortName, nameKo: c.nameKo }))
    .sort((a, b) => a.nameKo.localeCompare(b.nameKo, "ko"));
  // 사진이 보이는 선수만 (내린 사진은 조회 함수가 이미 null)
  const photoPlayers = players
    .filter((p) => p.photo !== null)
    .map((p) => ({ slug: p.slug, name: p.nameKo ?? p.nameEn, clubName: p.currentClub?.nameKo ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const rows: TakedownRowView[] = [
    ...downs.data.crests.map((c) => ({
      kind: "crest" as const,
      key: c.shortName,
      title: c.nameKo,
      detail: c.shortName,
      when: formatDateTime(c.takenDownAt),
      reason: c.reason,
      by: c.by,
    })),
    ...downs.data.photos.map((p) => ({
      kind: "photo" as const,
      key: p.slug,
      title: p.name,
      detail: p.fileName,
      when: formatDateTime(p.takenDownAt),
      reason: p.reason,
      by: p.by,
    })),
  ];
  return (
    <div className="cm-warnbox mt-3" data-testid="takedown-box">
      <b>권리자 삭제 요청 — 먼저 내리고 나중에 확인합니다 (문의 #{contactId}).</b>
      <p className="m-0 mt-1">
        내리면 화면에서 엠블럼은 색상 칩, 선수 사진은 이니셜 아바타로 바로 바뀝니다. 파일은 저장소에 남으니, 확인 뒤 완전히 지우려면 다음 배포 전에 터미널 명령(
        <code className="font-mono">npm run crests:takedown</code>)을 씁니다.
      </p>
      <TakedownForm clubs={clubs} players={photoPlayers} />
      <h3 className="m-0 mt-5 text-[14px] font-bold">지금 내려 둔 것</h3>
      <TakedownList rows={rows} />
    </div>
  );
}

export default function InboxPage(props: PageProps<"/admin/inbox">) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-muted">불러오는 중…</p>}>
      <Inbox searchParams={props.searchParams} />
    </Suspense>
  );
}
