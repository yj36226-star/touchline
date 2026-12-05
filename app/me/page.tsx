// 내 정보 (/me, Phase 9). 닉네임·상태·로그아웃.
// 닉네임 바꾸기·탈퇴는 서버 함수가 아직 없어(docs/phase9-community-ui-questions.md Q1) 버튼 대신 안내만 둔다.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/community/session";
import { signOutAction } from "@/app/login/actions";
import { formatDay } from "@/components/community/format";

export const metadata: Metadata = { title: "내 정보", robots: { index: false } };

async function MeArea() {
  const member = await getCurrentMember();
  if (!member) redirect("/login?next=/me");
  const suspended = !member.canWrite && member.suspendedUntil;
  return (
    <>
      <dl className="m-0 grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 text-[15px]">
        <dt className="text-ink-muted">닉네임</dt>
        <dd className="m-0 font-bold" data-testid="me-nickname">
          {member.nickname}
        </dd>
        <dt className="text-ink-muted">상태</dt>
        <dd className="m-0">
          {suspended ? (
            <span className="cm-lab w">글쓰기 정지 · {formatDay(member.suspendedUntil!)}까지</span>
          ) : member.canWrite ? (
            <span className="cm-lab ok">글쓰기 가능</span>
          ) : (
            <span className="cm-lab w">글쓰기 제한</span>
          )}
        </dd>
      </dl>
      {suspended ? (
        <p className="cm-warnbox mt-4">
          운영 규칙 위반으로 글쓰기가 잠시 멈췄습니다. 읽기와 신고는 할 수 있습니다. 처리에 이의가 있으면{" "}
          <Link href="/contact?kind=other" className="text-accent underline">
            문의하기
          </Link>
          로 알려 주세요.
        </p>
      ) : null}

      <form action={signOutAction} className="mt-6">
        <button type="submit" className="cm-btn ghost">
          로그아웃
        </button>
      </form>

      <section aria-labelledby="me-later" className="mt-8">
        <h2 id="me-later" className="m-0 mb-2 text-[16px] font-bold">
          닉네임 바꾸기 · 탈퇴
        </h2>
        <p className="cm-note">
          <b>준비 중입니다.</b> 닉네임 바꾸기와 탈퇴는 곧 이 화면에서 할 수 있게 됩니다. 그 전에 탈퇴를 원하시면{" "}
          <Link href="/contact?kind=other" className="text-accent underline">
            문의하기
          </Link>
          로 알려 주세요.
        </p>
      </section>
    </>
  );
}

export default function MePage() {
  return (
    <div className="board">
      <section className="card col-span-12 mx-auto w-full max-w-[560px]" aria-labelledby="me-title">
        <h1 id="me-title" className="m-0 mb-6 text-[28px] font-bold tracking-[-0.02em]">
          내 정보
        </h1>
        <Suspense fallback={<p className="text-ink-muted">불러오는 중…</p>}>
          <MeArea />
        </Suspense>
      </section>
    </div>
  );
}
