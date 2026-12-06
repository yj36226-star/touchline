// 탈퇴 완료 (/me/bye, Phase 9 보충). 탈퇴 서버 액션이 세션 쿠키를 지운 뒤 여기로 보낸다.
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "탈퇴 완료", robots: { index: false } };

export default function ByePage() {
  return (
    <div className="board">
      <section className="card col-span-12 mx-auto w-full max-w-[560px]" aria-labelledby="bye-title">
        <h1 id="bye-title" className="m-0 mb-4 text-[28px] font-bold tracking-[-0.02em]">
          탈퇴가 끝났습니다
        </h1>
        <p className="cm-okbox mb-4" data-testid="withdraw-done">
          메일 주소와 비밀번호는 지웠습니다. 쓰신 글·댓글·평점은 &apos;탈퇴 회원&apos;으로 남습니다.
        </p>
        <p className="m-0 text-[15px] text-ink-muted">
          그동안 함께해 주셔서 고맙습니다. 선수 분석은 로그인 없이 계속 보실 수 있습니다.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/" className="cm-btn">
            홈으로
          </Link>
          <Link href="/board" className="cm-btn ghost">
            게시판
          </Link>
        </div>
      </section>
    </div>
  );
}
