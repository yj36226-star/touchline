// 운영자 대시보드 (/admin, 시안 admin/a-dashboard.html). 하루 한 번 훑는 관제 보드:
// 숫자 타일 4개 → 처리할 신고·새 문의 미리 보기 → 데이터 갱신 상태 → API-Football 예산 7일 → 이슈 현황.
// "지금 다시 실행" 버튼은 배포 구조를 정한 뒤 만든다(docs/community-interface.md 3-8).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getAdminDashboard } from "@/lib/community/dashboard";
import { REPORT_REASONS } from "@/lib/community/labels";
import { AdminFrame, requireAdmin } from "@/components/admin/AdminFrame";
import { formatCount, relativeTime } from "@/components/community/format";
import { BOARD_NAME, TARGET_NAME } from "@/components/admin/labels";
import { DataPanels } from "@/components/admin/DataPanels";

export const metadata: Metadata = { title: "대시보드" };

const REASON_LABEL = Object.fromEntries(
  REPORT_REASONS.map((r) => [r.value, r.label]),
) as Record<string, string>;

const diff = (a: number, b: number) => (a - b >= 0 ? `+${a - b}` : `−${b - a}`);

async function Dashboard() {
  const admin = await requireAdmin();
  const now = new Date();
  const res = await getAdminDashboard(prisma, admin, now);
  if (!res.ok) return <p className="cm-warnbox">{res.message}</p>;
  const d = res.data;

  return (
    <AdminFrame admin={admin} tab="dashboard">
      <h1 className="sr-only">운영자 대시보드</h1>
      <div className="board" data-testid="admin-dashboard">
        <section
          className={`card cm-kpi col-span-12 sm:col-span-6 board:col-span-3 ${d.contacts.newCount ? "hot" : ""}`}
        >
          <h2 className="m-0 text-[15px] font-bold">새 문의</h2>
          <p className="num m-0 my-1 text-[clamp(36px,3.4vw,52px)] font-bold">
            {formatCount(d.contacts.newCount)}
          </p>
          <p className="m-0 text-[13px] text-ink-muted">
            확인 안 한 것
            {d.contacts.oldestNewAt
              ? ` · 가장 오래된 것 ${relativeTime(d.contacts.oldestNewAt, now)}`
              : ""}{" "}
            · 확인 중 {d.contacts.reviewingCount}
          </p>
        </section>
        <section
          className={`card cm-kpi col-span-12 sm:col-span-6 board:col-span-3 ${d.reports.openTargets ? "hot" : ""}`}
        >
          <h2 className="m-0 text-[15px] font-bold">처리할 신고</h2>
          <p className="num m-0 my-1 text-[clamp(36px,3.4vw,52px)] font-bold">
            {formatCount(d.reports.openTargets)}
          </p>
          <p className="m-0 text-[13px] text-ink-muted">
            자동으로 가려 둔 것 {d.reports.autoHidden}개 포함
          </p>
        </section>
        <section className="card cm-kpi col-span-12 sm:col-span-6 board:col-span-3">
          <h2 className="m-0 text-[15px] font-bold">오늘 새 글·댓글·평점</h2>
          <p className="num m-0 my-1 text-[clamp(36px,3.4vw,52px)] font-bold">
            {formatCount(d.today.posts)}{" "}
            <small className="text-[18px] text-ink-muted">
              / {formatCount(d.today.comments)} / {formatCount(d.today.ratings)}
            </small>
          </p>
          <p className="m-0 text-[13px] text-ink-muted">
            어제보다 글 {diff(d.today.posts, d.today.yesterday.posts)}, 댓글{" "}
            {diff(d.today.comments, d.today.yesterday.comments)}, 평점{" "}
            {diff(d.today.ratings, d.today.yesterday.ratings)} (한국 시간)
          </p>
        </section>
        <section
          className={`card cm-kpi col-span-12 sm:col-span-6 board:col-span-3 ${d.dataFailures24h ? "warn" : ""}`}
        >
          <h2 className="m-0 text-[15px] font-bold">
            <Link
              href="/admin/data"
              className="text-ink no-underline hover:text-accent"
            >
              데이터 갱신 →
            </Link>
          </h2>
          <p
            className={`num m-0 my-1 text-[clamp(36px,3.4vw,52px)] font-bold ${d.dataFailures24h ? "text-warn-ink" : ""}`}
          >
            {d.dataFailures24h ? `${d.dataFailures24h} 실패` : "정상"}
          </p>
          <p className="m-0 text-[13px] text-ink-muted">
            최근 24시간 호출 실패 수 (네트워크 오류·400 이상)
          </p>
        </section>

        <section
          className="card col-span-12 board:col-span-6"
          aria-labelledby="ad-q"
        >
          <h2
            id="ad-q"
            className="m-0 mb-3 flex items-baseline justify-between gap-2 text-[16px] font-bold"
          >
            <span>
              처리할 신고{" "}
              <span className="text-[13px] font-normal text-ink-muted">
                오래된 순
              </span>
            </span>
            <Link
              href="/admin/reports"
              className="inline-flex min-h-11 items-center text-[14px] font-normal text-accent underline"
            >
              전체 보기
            </Link>
          </h2>
          {d.reports.latest.length ? (
            <div className="overflow-x-auto">
              <table className="cm-table min-w-[480px]">
                <thead>
                  <tr>
                    <th scope="col">대상</th>
                    <th scope="col">사유</th>
                    <th scope="col" className="r">
                      신고
                    </th>
                    <th scope="col">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {d.reports.latest.map((r) => (
                    <tr key={`${r.target.type}-${r.target.id}`}>
                      <td>
                        <Link
                          href={`/admin/reports?sel=${r.target.type}:${r.target.id}`}
                          className="inline-flex min-h-11 items-center text-ink hover:text-accent"
                        >
                          {TARGET_NAME[r.target.type]} ·{" "}
                          {BOARD_NAME[r.target.board]}
                        </Link>
                        <br />
                        <small className="text-ink-muted">
                          {r.target.excerpt.slice(0, 40)}
                        </small>
                      </td>
                      <td>
                        {r.reasons
                          .map((x) => REASON_LABEL[x.reason] ?? x.reason)
                          .join(", ")}
                      </td>
                      <td className="r">{r.total}</td>
                      <td>
                        {r.target.status === "hidden" ? (
                          <span className="cm-st warn">가림</span>
                        ) : (
                          <span className="cm-st">공개 중</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="cm-note">처리할 신고가 없습니다.</p>
          )}
        </section>

        <section
          className="card col-span-12 board:col-span-6"
          aria-labelledby="ad-i"
        >
          <h2
            id="ad-i"
            className="m-0 mb-3 flex items-baseline justify-between gap-2 text-[16px] font-bold"
          >
            <span>새 문의</span>
            <Link
              href="/admin/inbox"
              className="inline-flex min-h-11 items-center text-[14px] font-normal text-accent underline"
            >
              문의 함
            </Link>
          </h2>
          {d.contacts.latest.length ? (
            <div className="overflow-x-auto">
              <table className="cm-table min-w-[420px]">
                <thead>
                  <tr>
                    <th scope="col">종류</th>
                    <th scope="col">제목</th>
                    <th scope="col">받은 때</th>
                  </tr>
                </thead>
                <tbody>
                  {d.contacts.latest.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <span
                          className={`cm-lab ${c.kind === "takedown" ? "w" : c.kind === "correction" ? "q" : ""}`}
                        >
                          {c.kindLabel}
                        </span>
                      </td>
                      <td>
                        <Link
                          href={`/admin/inbox?id=${c.id}`}
                          className="inline-flex min-h-11 items-center text-ink hover:text-accent"
                        >
                          {c.subject ?? "(제목 없음)"}
                        </Link>
                      </td>
                      <td className="num">{relativeTime(c.createdAt, now)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="cm-note">새 문의가 없습니다.</p>
          )}
          <p className="cm-warnbox mt-3">
            엠블럼·사진 삭제 요청은 확인 즉시 먼저 내리고 색상 칩·이니셜
            아바타로 바꿉니다 (운영 원칙).
          </p>
        </section>

        <DataPanels d={d} />

        <section className="card col-span-12" aria-labelledby="ad-c">
          <h2 id="ad-c" className="m-0 mb-3 text-[16px] font-bold">
            이슈(content) 등록 현황{" "}
            <span className="text-[13px] font-normal text-ink-muted">
              content/issues
            </span>
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {[
              { n: d.issues.total, l: "등록" },
              { n: d.issues.ongoing, l: "진행 중" },
              { n: d.issues.closed, l: "종결" },
            ].map((k) => (
              <div
                key={k.l}
                className="flex flex-col gap-0.5 bg-tile2 px-4 py-3.5"
              >
                <b className="num text-[30px]">{k.n}</b>
                <span className="text-[13px] text-ink-muted">{k.l}</span>
              </div>
            ))}
          </div>
          <p className="m-0 mt-2 text-[13px] text-ink-muted">
            이슈는 사람이 content 폴더에 파일로 등록하고, 이 화면은 현황만 보여
            줍니다(여기서 글을 쓰지 않음). 출처 링크 자동 확인은 아직 없습니다.
          </p>
        </section>
      </div>
    </AdminFrame>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-muted">불러오는 중…</p>}>
      <Dashboard />
    </Suspense>
  );
}
