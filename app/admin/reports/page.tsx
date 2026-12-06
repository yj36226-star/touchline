// 신고·게시글 관리 (/admin/reports, 시안 admin/a-reports.html).
// 보기 3개: 처리할 신고(대상별로 묶음, 오래된 순) · 게시글(가리기·되살리기·공지) · 처리 기록.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { listAdminPosts, listAuditLog, listOpenReports } from "@/lib/community/admin";
import { REPORT_REASONS } from "@/lib/community/labels";
import { AdminFrame, requireAdmin } from "@/components/admin/AdminFrame";
import { NoticeForm, PostsManager, ReportResolver } from "@/components/admin/ModerationForms";
import { AUDIT_ACTION_LABELS, BOARD_NAME, TARGET_NAME } from "@/components/admin/labels";
import { Pager } from "@/components/community/parts";
import { formatDay, formatShortDateTime, pickParam, positiveInt, relativeTime } from "@/components/community/format";

export const metadata: Metadata = { title: "신고·게시글" };

const REASON_LABEL = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label])) as Record<string, string>;

function viewHref(view: string, extra: Record<string, string | number> = {}) {
  const p = new URLSearchParams();
  if (view !== "reports") p.set("view", view);
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  const s = p.toString();
  return s ? `/admin/reports?${s}` : "/admin/reports";
}

async function Reports({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  const sp = await searchParams;
  const admin = await requireAdmin();
  const now = new Date();
  const view = pickParam(sp.view, ["reports", "posts", "log"] as const, "reports");
  const page = positiveInt(sp.page) ?? 1;

  let body: React.ReactNode = null;
  if (view === "reports") {
    const res = await listOpenReports(prisma, admin, { page, pageSize: 20 });
    if (!res.ok) return <p className="cm-warnbox">{res.message}</p>;
    const sel = typeof sp.sel === "string" ? sp.sel : null;
    const selected = res.data.items.find((r) => `${r.target.type}:${r.target.id}` === sel) ?? res.data.items[0] ?? null;
    body = (
      <>
        <section className="card col-span-12 board:col-span-6 board:self-start" aria-labelledby="rp-l">
          <h2 id="rp-l" className="m-0 mb-3 text-[16px] font-bold">
            처리할 신고 <span className="text-[13px] font-normal text-ink-muted">{res.data.total}건 · 오래된 순 · 같은 대상은 묶음</span>
          </h2>
          {res.data.items.length ? (
            <ul className="cm-rows" data-testid="report-list">
              {res.data.items.map((r) => {
                const key = `${r.target.type}:${r.target.id}`;
                const cur = selected && key === `${selected.target.type}:${selected.target.id}`;
                return (
                  <li key={key} className="shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none">
                    <Link
                      href={viewHref("reports", { sel: key, ...(page > 1 ? { page } : {}) })}
                      aria-current={cur ? "true" : undefined}
                      className="flex min-h-11 flex-col gap-1 px-3 py-3 text-ink no-underline hover:bg-tile2 aria-[current]:bg-[#16233f] aria-[current]:shadow-[inset_3px_0_0_var(--color-accent)]"
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="cm-lab ex">
                          {TARGET_NAME[r.target.type]} · {BOARD_NAME[r.target.board]}
                        </span>
                        {r.target.status === "hidden" ? <span className="cm-st warn">가림</span> : <span className="cm-st">공개 중</span>}
                        <b className="num ml-auto text-[13px]">신고 {r.total}</b>
                      </span>
                      <b className="text-[15px] font-medium">{r.target.excerpt.slice(0, 60)}</b>
                      <small className="text-ink-muted">
                        {r.reasons.map((x) => `${REASON_LABEL[x.reason] ?? x.reason} ${x.count}`).join(" · ")} · 첫 신고 {relativeTime(r.firstReportedAt, now)}
                      </small>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="cm-note">처리할 신고가 없습니다.</p>
          )}
          <Pager page={page} total={res.data.total} pageSize={20} hrefFor={(p) => viewHref("reports", p > 1 ? { page: p } : {})} />
        </section>
        <section className="card col-span-12 board:col-span-6" aria-labelledby="rp-d">
          {selected ? (
            <>
              <h2 id="rp-d" className="m-0 mb-2 text-[16px] font-bold">
                {TARGET_NAME[selected.target.type]} #{selected.target.id} 처리
              </h2>
              <div className="cm-msg" data-testid="report-target">
                {selected.target.excerpt}
              </div>
              <dl className="m-0 mt-3 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-[14px]">
                <dt className="text-ink-muted">상태</dt>
                <dd className="m-0">
                  {selected.target.status === "hidden" ? `가림${selected.target.hiddenReasonLabel ? ` · ${selected.target.hiddenReasonLabel}` : ""}` : selected.target.status === "deleted" ? "지움" : "공개 중"}
                </dd>
                <dt className="text-ink-muted">신고 사유</dt>
                <dd className="m-0">{selected.reasons.map((x) => `${REASON_LABEL[x.reason] ?? x.reason} ${x.count}건`).join(", ")}</dd>
                <dt className="text-ink-muted">쓴 사람</dt>
                <dd className="m-0">
                  {selected.author
                    ? `${selected.author.nickname} · 가입 ${formatDay(selected.author.joinedAt)} · 이전에 가려진 글 ${selected.author.priorHidden}개${selected.author.suspended ? " · 지금 글쓰기 정지" : ""}`
                    : "운영자 또는 탈퇴 회원"}
                </dd>
                {selected.target.postId ? (
                  <>
                    <dt className="text-ink-muted">원문</dt>
                    <dd className="m-0">
                      <a href={`/board/posts/${selected.target.postId}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-accent underline">
                        글 #{selected.target.postId} 열기 (새 창)
                      </a>
                    </dd>
                  </>
                ) : null}
              </dl>
              <ReportResolver key={`${selected.target.type}:${selected.target.id}`} targetType={selected.target.type} targetId={selected.target.id} />
              <p className="m-0 mt-3 text-[13px] text-ink-muted">신고한 사람은 운영자에게도 보이지 않습니다. 처리하면 이 대상의 열린 신고가 모두 닫힙니다.</p>
            </>
          ) : (
            <p id="rp-d" className="cm-note">
              처리할 신고가 없습니다.
            </p>
          )}
        </section>
      </>
    );
  } else if (view === "posts") {
    const status = pickParam(sp.status, ["all", "public", "hidden", "deleted"] as const, "all");
    const q = typeof sp.q === "string" ? sp.q.slice(0, 50) : "";
    const res = await listAdminPosts(prisma, admin, { q: q || undefined, status: status === "all" ? undefined : status, page });
    if (!res.ok) return <p className="cm-warnbox">{res.message}</p>;
    body = (
      <>
        <section className="card col-span-12 board:col-span-8" aria-labelledby="rp-p">
          <h2 id="rp-p" className="m-0 mb-3 text-[16px] font-bold">
            게시글 <span className="text-[13px] font-normal text-ink-muted">{res.data.total}개</span>
          </h2>
          <form method="get" action="/admin/reports" className="mb-3 flex flex-wrap items-end gap-2" role="search">
            <input type="hidden" name="view" value="posts" />
            <div className="cm-field !mb-0 min-w-56 flex-1">
              <label htmlFor="ap-q">제목·본문·닉네임 찾기</label>
              <input id="ap-q" name="q" defaultValue={q} className="cm-input" maxLength={50} />
            </div>
            <div className="cm-field !mb-0">
              <label htmlFor="ap-s">상태</label>
              <select id="ap-s" name="status" defaultValue={status} className="cm-input">
                <option value="all">모두</option>
                <option value="public">공개</option>
                <option value="hidden">가림</option>
                <option value="deleted">지움</option>
              </select>
            </div>
            <button type="submit" className="cm-btn line">
              찾기
            </button>
          </form>
          {res.data.items.length ? (
            <PostsManager
              posts={res.data.items.map((p) => ({
                id: p.id,
                kind: p.kind,
                title: p.title,
                isNotice: p.isNotice,
                status: p.status,
                hiddenReasonLabel: p.hiddenReasonLabel,
                author: p.author,
                openReports: p.openReports,
                when: formatShortDateTime(p.createdAt),
              }))}
            />
          ) : (
            <p className="cm-note">글이 없습니다.</p>
          )}
          <Pager page={page} total={res.data.total} pageSize={30} hrefFor={(p) => viewHref("posts", { ...(q ? { q } : {}), ...(status !== "all" ? { status } : {}), ...(p > 1 ? { page: p } : {}) })} />
        </section>
        <aside className="card col-span-12 board:col-span-4 board:self-start" aria-labelledby="rp-n">
          <h2 id="rp-n" className="m-0 mb-3 text-[16px] font-bold">
            공지 쓰기
          </h2>
          <NoticeForm />
        </aside>
      </>
    );
  } else {
    const res = await listAuditLog(prisma, admin, { page });
    if (!res.ok) return <p className="cm-warnbox">{res.message}</p>;
    body = (
      <section className="card col-span-12" aria-labelledby="rp-g">
        <h2 id="rp-g" className="m-0 mb-3 text-[16px] font-bold">
          처리 기록 <span className="text-[13px] font-normal text-ink-muted">누가·언제·무엇을·왜 (최신 순, 50개씩)</span>
        </h2>
        {res.data.length ? (
          <div className="overflow-x-auto">
            <table className="cm-table min-w-[640px]" data-testid="audit-log">
              <thead>
                <tr>
                  <th scope="col">때</th>
                  <th scope="col">누가</th>
                  <th scope="col">무엇을</th>
                  <th scope="col">대상</th>
                  <th scope="col">사유</th>
                </tr>
              </thead>
              <tbody>
                {res.data.map((a) => (
                  <tr key={a.id}>
                    <td className="num">{formatShortDateTime(a.createdAt)}</td>
                    <td>
                      {a.actorType === "system" ? "자동" : a.actorType === "admin" ? `운영 · ${a.actorName}` : a.actorName}
                    </td>
                    <td>{AUDIT_ACTION_LABELS[a.action] ?? a.action}</td>
                    <td>{a.targetType ? `${TARGET_NAME[a.targetType as keyof typeof TARGET_NAME] ?? a.targetType} #${a.targetId}` : "—"}</td>
                    <td className="max-w-[36ch] whitespace-normal">{a.reason ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="cm-note">기록이 없습니다.</p>
        )}
        <nav className="cm-pager" aria-label="쪽">
          {page > 1 ? <Link href={viewHref("log", page > 2 ? { page: page - 1 } : {})}>이전</Link> : null}
          {res.data.length === 50 ? <Link href={viewHref("log", { page: page + 1 })}>다음</Link> : null}
        </nav>
      </section>
    );
  }

  return (
    <AdminFrame admin={admin} tab="reports">
      <h1 className="sr-only">신고·게시글 관리</h1>
      <nav className="cm-seg" aria-label="보기">
        <Link href={viewHref("reports")} aria-current={view === "reports" ? "true" : undefined}>
          처리할 신고
        </Link>
        <Link href={viewHref("posts")} aria-current={view === "posts" ? "true" : undefined}>
          게시글
        </Link>
        <Link href={viewHref("log")} aria-current={view === "log" ? "true" : undefined}>
          처리 기록
        </Link>
      </nav>
      <div className="board">{body}</div>
    </AdminFrame>
  );
}

export default function AdminReportsPage(props: PageProps<"/admin/reports">) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-muted">불러오는 중…</p>}>
      <Reports searchParams={props.searchParams} />
    </Suspense>
  );
}
