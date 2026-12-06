// 가입 안내 (2026-12-07 시안 common.html): 로그인 안 한 사람에게만, 가입하면 할 수 있는 일을 한 번 보여 준다.
// 쿠키를 읽으므로 쓰는 쪽에서 Suspense 로 감싼다. 로그인한 회원에게는 아무것도 그리지 않는다.
import Link from "next/link";
import { requestMember } from "@/components/community/data";

const ITEMS = [
  { t: "승부예측 투표", d: "터치라인과 내 예상을 겨루고 적중률을 쌓습니다." },
  {
    t: "경기 후 평점·댓글",
    d: "끝난 경기의 선수 평점을 남기고 토론에 참여합니다.",
  },
  {
    t: "선수 토론 글쓰기",
    d: "선수·구단 태그로 이야기하고 분석 노트를 올립니다.",
  },
];

export async function SignupNudge({ next = "/" }: { next?: string }) {
  const member = await requestMember();
  if (member) return null;
  return (
    <section
      aria-labelledby="signup-nudge-h"
      className="card col-span-12 flex flex-col gap-3"
    >
      <h2 id="signup-nudge-h" className="m-0 text-[16px] font-bold">
        가입하면 이런 걸 할 수 있어요
      </h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-3">
        {ITEMS.map((i) => (
          <li key={i.t} className="rounded-xl bg-tile2 p-3.5">
            <b>{i.t}</b>
            <p className="m-0 mt-1.5 text-[13px] text-ink-muted">{i.d}</p>
          </li>
        ))}
      </ul>
      <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href={`/signup?next=${encodeURIComponent(next)}`}
          className="inline-flex min-h-11 items-center rounded-[10px] bg-accent px-5 font-bold text-on-accent no-underline hover:opacity-90"
        >
          회원 가입
        </Link>
        <span className="text-[13px] text-ink-muted">
          이메일·비밀번호·닉네임 · 만 14세 이상 · 광고 문자 없음
        </span>
      </p>
    </section>
  );
}
