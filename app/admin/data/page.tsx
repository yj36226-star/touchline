// 운영자 "데이터 갱신" 탭 (/admin/data): 출처별 갱신 상태와 API 예산만 따로 본다.
import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getAdminDashboard } from "@/lib/community/dashboard";
import { AdminFrame, requireAdmin } from "@/components/admin/AdminFrame";
import { DataPanels } from "@/components/admin/DataPanels";

export const metadata: Metadata = { title: "데이터 갱신" };

async function DataStatus() {
  const admin = await requireAdmin();
  const res = await getAdminDashboard(prisma, admin, new Date());
  if (!res.ok) return <p className="cm-warnbox">{res.message}</p>;
  return (
    <AdminFrame admin={admin} tab="data">
      <h1 className="sr-only">데이터 갱신 상태</h1>
      <div className="board" data-testid="admin-data">
        <DataPanels d={res.data} />
      </div>
    </AdminFrame>
  );
}

export default function AdminDataPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-muted">불러오는 중…</p>}>
      <DataStatus />
    </Suspense>
  );
}
