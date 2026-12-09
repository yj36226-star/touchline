// 머리 오른쪽 회원 자리 (Phase 9): 로그인 안 했으면 "로그인", 했으면 닉네임(→ 내 정보).
// 쿠키를 읽으므로 SiteHeader 에서 Suspense 로 감싼다. 대체 화면은 "로그인" 링크와 같은 크기.
import Link from "next/link";
import { requestMember } from "@/components/community/data";

const linkClass =
  "inline-flex min-h-11 shrink-0 max-w-[11rem] items-center gap-1.5 truncate whitespace-nowrap px-3 text-[14px] font-bold text-ink no-underline hover:bg-tile2 hover:text-accent";

export function MemberMenuFallback() {
  return (
    <Link href="/login" className={linkClass}>
      로그인
    </Link>
  );
}

export async function MemberMenu() {
  const member = await requestMember();
  if (!member)
    return (
      <>
        <MemberMenuFallback />
        <Link
          href="/signup"
          className="inline-flex min-h-11 items-center whitespace-nowrap bg-accent px-3.5 text-[14px] font-bold text-on-accent no-underline hover:opacity-90"
        >
          회원 가입
        </Link>
      </>
    );
  return (
    <Link href="/me" className={linkClass} data-testid="member-menu">
      <span aria-hidden="true" className="cm-ava !h-7 !w-7 !text-[12px]">
        {Array.from(member.nickname)[0]}
      </span>
      <span className="truncate">{member.nickname}</span>
      <span className="sr-only"> — 내 정보</span>
    </Link>
  );
}
