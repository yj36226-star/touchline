// 회원 로그인 (/login, Phase 9). 메일 + 비밀번호. 소셜 로그인은 키가 있을 때만 버튼이 나온다(지금은 없음).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/community/session";
import { enabledSocialProviders } from "@/lib/community/social";
import { LoginForm } from "@/components/community/AuthForms";
import { safeNextPath } from "@/components/community/format";

export const metadata: Metadata = {
  title: "로그인",
  description: "게시판 글쓰기·평점·신고는 회원만 할 수 있습니다. 읽기는 누구나.",
  robots: { index: false },
};

async function LoginArea({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : "/board");
  if (await getCurrentMember()) redirect(next);
  const social = enabledSocialProviders();
  return (
    <>
      <LoginForm next={next} />
      {social.length ? (
        <ul className="mt-4 flex list-none flex-col gap-2 p-0">
          {social.map((s) => (
            <li key={s.id} className="cm-note">
              {s.label} 로그인은 준비 중입니다.
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-6 mb-0 text-[14px] text-ink-muted">
        아직 회원이 아니신가요?{" "}
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-bold text-accent underline">
          회원 가입
        </Link>
      </p>
      <p className="mt-2 mb-0 text-[13px] text-ink-muted">
        비밀번호를 잊으셨다면{" "}
        <Link href="/contact?kind=other" className="text-accent underline">
          문의하기
        </Link>
        로 알려 주세요. (메일로 비밀번호 찾기는 아직 없습니다)
      </p>
    </>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="board">
      <section className="card col-span-12 mx-auto w-full max-w-[480px]" aria-labelledby="login-title">
        <h1 id="login-title" className="m-0 text-[28px] font-bold tracking-[-0.02em]">
          로그인
        </h1>
        <p className="mt-1.5 mb-6 text-[14px] text-ink-muted">게시판 읽기는 누구나, 글쓰기·평점·신고는 회원만 할 수 있습니다.</p>
        <Suspense fallback={<p className="text-ink-muted">불러오는 중…</p>}>
          <LoginArea searchParams={props.searchParams} />
        </Suspense>
      </section>
    </div>
  );
}
