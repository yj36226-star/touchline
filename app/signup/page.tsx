// 회원 가입 (/signup, Phase 9). 만 14세 이상 확인 + 이용약관·개인정보처리방침 동의(셋 다 필수, 동의 시각·판 기록은 서버).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/community/session";
import { SignUpForm } from "@/components/community/AuthForms";
import { safeNextPath } from "@/components/community/format";

export const metadata: Metadata = {
  title: "회원 가입",
  description: "게시판 글쓰기·경기 후 평점·신고를 하려면 가입이 필요합니다. 화면에는 닉네임만 보입니다.",
  robots: { index: false },
};

async function SignUpArea({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : "/board");
  if (await getCurrentMember()) redirect(next);
  return <SignUpForm next={next} />;
}

export default function SignUpPage(props: PageProps<"/signup">) {
  return (
    <div className="board">
      <section className="card col-span-12 mx-auto w-full max-w-[560px]" aria-labelledby="signup-title">
        <h1 id="signup-title" className="m-0 text-[28px] font-bold tracking-[-0.02em]">
          회원 가입
        </h1>
        <p className="mt-1.5 mb-6 text-[14px] text-ink-muted">
          다른 회원에게는 닉네임만 보입니다. 메일 주소는 로그인에만 씁니다.
        </p>
        <Suspense fallback={<p className="text-ink-muted">불러오는 중…</p>}>
          <SignUpArea searchParams={props.searchParams} />
        </Suspense>
        <p className="mt-6 mb-0 text-[14px] text-ink-muted">
          이미 회원이신가요?{" "}
          <Link href="/login" className="font-bold text-accent underline">
            로그인
          </Link>
        </p>
      </section>
    </div>
  );
}
