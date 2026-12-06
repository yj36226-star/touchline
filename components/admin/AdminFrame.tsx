// 운영자 화면 머리(로고 · "운영" 배지 · 운영자 이름 · 로그아웃)와 위 탭 (시안 admin/a-*.html).
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { prisma } from "@/lib/db/client";
import type { AdminViewer } from "@/lib/community/adminAuth";
import { listContacts, listOpenReports } from "@/lib/community/admin";
import { getCurrentAdmin } from "@/lib/community/session";
import { adminSignOutAction } from "@/app/admin/actions";
import { formatDateTime } from "@/components/community/format";

/** 운영자 화면 맨 앞: 세션 없으면(또는 30분 쉬어 만료) 로그인으로 */
export async function requireAdmin(): Promise<AdminViewer> {
  await connection();
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export type AdminTab = "dashboard" | "inbox" | "reports" | "data";

export async function AdminFrame({
  admin,
  tab,
  children,
}: {
  admin: AdminViewer;
  tab: AdminTab;
  children: ReactNode;
}) {
  const [contacts, reports] = await Promise.all([
    listContacts(prisma, admin, { status: "received" }),
    listOpenReports(prisma, admin, { pageSize: 1 }),
  ]);
  const newContacts = contacts.ok ? contacts.data.counts.received : 0;
  const openReports = reports.ok ? reports.data.total : 0;
  const tabs: { key: AdminTab; href: string; label: string; count?: number }[] =
    [
      { key: "dashboard", href: "/admin", label: "대시보드" },
      {
        key: "inbox",
        href: "/admin/inbox",
        label: "문의 함",
        count: newContacts,
      },
      {
        key: "reports",
        href: "/admin/reports",
        label: "신고·게시글",
        count: openReports,
      },
      { key: "data", href: "/admin/data", label: "데이터 갱신" },
    ];
  return (
    <>
      <header className="flex min-h-[60px] flex-wrap items-center gap-3 px-2">
        <Link
          href="/admin"
          className="font-logo text-[27px] leading-none font-black tracking-[0.06em] text-ink uppercase no-underline"
        >
          Touchline
        </Link>
        <span className="cm-lab ops" data-testid="ops-badge">
          운영
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-2.5 text-[13px] text-ink-muted">
          <span>
            {admin.name} · 로그인 {formatDateTime(admin.loggedInAt)} · 30분 쉬면
            자동 로그아웃
          </span>
          <form action={adminSignOutAction}>
            <button type="submit" className="cm-btn sm line">
              로그아웃
            </button>
          </form>
        </span>
      </header>
      <nav aria-label="운영 메뉴" className="overflow-x-auto">
        <ul className="m-0 flex list-none gap-0.5 p-0">
          {tabs.map((t) => (
            <li key={t.key}>
              <Link
                href={t.href}
                aria-current={t.key === tab ? "page" : undefined}
                className="inline-flex min-h-11 items-center gap-1.5 bg-card px-4 whitespace-nowrap text-ink-muted no-underline hover:text-ink aria-[current=page]:bg-tile2 aria-[current=page]:font-bold aria-[current=page]:text-ink aria-[current=page]:shadow-[inset_0_-3px_0_var(--color-accent)]"
              >
                {t.label}
                {t.count ? (
                  <span className="num rounded-sm bg-accent px-1.5 text-[12px] font-bold text-on-accent">
                    {t.count}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </>
  );
}
