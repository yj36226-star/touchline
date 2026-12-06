// 내 정보 (/me, Phase 9). 닉네임·상태·로그아웃 + (보충) 닉네임 바꾸기(30일 1번)·탈퇴(비밀번호 다시 확인)·내가 쓴 글.
// 규칙은 서버 함수(getMyAccount·changeNickname·withdraw·listPosts mine)가 정한다. 메일 주소는 이 화면에 나오지 않는다.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/login/actions";
import { prisma } from "@/lib/db/client";
import { getMyAccount } from "@/lib/community/auth";
import { listPosts } from "@/lib/community/posts";
import { NicknameForm, WithdrawForm } from "@/components/community/AccountForms";
import { Pager, PostRow } from "@/components/community/parts";
import { formatDateTime, formatDay, positiveInt } from "@/components/community/format";
import { requestMember } from "@/components/community/data";

export const metadata: Metadata = { title: "내 정보", robots: { index: false } };

const MY_POSTS_PAGE_SIZE = 10;

async function MeArea({ searchParams }: { searchParams: PageProps<"/me">["searchParams"] }) {
  const sp = await searchParams;
  const member = await requestMember();
  if (!member) redirect("/login?next=/me");
  const now = new Date();
  const account = await getMyAccount(prisma, member, now);
  if (!account.ok) redirect("/login?next=/me");
  const me = account.data;
  const page = positiveInt(sp.page) ?? 1;
  const mine = await listPosts(prisma, { mine: true, viewerId: member.id, sort: "latest", page, pageSize: MY_POSTS_PAGE_SIZE });
  const suspended = !member.canWrite && member.suspendedUntil;

  const nicknameBlocked = suspended
    ? "글쓰기 정지 중에는 닉네임을 바꿀 수 없습니다."
    : me.nextNicknameChangeAt
      ? `닉네임은 30일에 한 번 바꿀 수 있습니다. ${formatDateTime(me.nextNicknameChangeAt)} 이후에 다시 바꿀 수 있습니다.`
      : null;

  return (
    <>
      <dl className="m-0 grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 text-[15px]">
        <dt className="text-ink-muted">닉네임</dt>
        <dd className="m-0 font-bold" data-testid="me-nickname">
          {me.nickname}
        </dd>
        <dt className="text-ink-muted">가입일</dt>
        <dd className="m-0">{formatDay(me.joinedAt)}</dd>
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

      <section aria-labelledby="me-posts" className="mt-8" data-testid="my-posts">
        <h2 id="me-posts" className="m-0 mb-2 text-[16px] font-bold">
          내가 쓴 글 <span className="num text-[13px] font-normal text-ink-muted">{mine.total}개</span>
        </h2>
        {mine.items.length ? (
          <ul className="cm-rows">
            {mine.items.map((p) => (
              <PostRow key={p.id} post={p} now={now} />
            ))}
          </ul>
        ) : (
          <p className="cm-note">
            아직 쓴 글이 없습니다.{" "}
            <Link href="/board/write" className="text-accent underline">
              글쓰기
            </Link>
          </p>
        )}
        <Pager page={mine.page} total={mine.total} pageSize={mine.pageSize} hrefFor={(p) => (p > 1 ? `/me?page=${p}` : "/me")} />
      </section>

      <section aria-labelledby="me-nick" className="mt-8">
        <h2 id="me-nick" className="m-0 mb-2 text-[16px] font-bold">
          닉네임 바꾸기
        </h2>
        <NicknameForm current={me.nickname} blockedNote={nicknameBlocked} />
      </section>

      <section aria-labelledby="me-withdraw" className="mt-8">
        <h2 id="me-withdraw" className="m-0 mb-2 text-[16px] font-bold">
          탈퇴
        </h2>
        <p className="m-0 mb-3 text-[14px] text-ink-muted">글은 &apos;탈퇴 회원&apos;으로 남고 메일·비밀번호는 바로 지워집니다. 비밀번호를 한 번 더 확인합니다.</p>
        <WithdrawForm />
      </section>
    </>
  );
}

export default function MePage(props: PageProps<"/me">) {
  return (
    <div className="board">
      <section className="card col-span-12 mx-auto w-full max-w-[720px]" aria-labelledby="me-title">
        <h1 id="me-title" className="m-0 mb-6 text-[28px] font-bold tracking-[-0.02em]">
          내 정보
        </h1>
        <Suspense fallback={<p className="text-ink-muted">불러오는 중…</p>}>
          <MeArea searchParams={props.searchParams} />
        </Suspense>
      </section>
    </div>
  );
}
