// 글 고치기 (/board/posts/[id]/edit). 글쓴이만. 고치면 규칙 검사를 다시 한다(서버).
// 근거 카드는 이미 붙인 것도 다시 보내면 서버가 그 순간 수치로 다시 고정한다.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getPost } from "@/lib/community/posts";
import { PostEditor } from "@/components/community/PostEditor";
import { loadTagOptions, requestMember } from "@/components/community/data";
import { positiveInt } from "@/components/community/format";
import { AutoCheckRules, BoardTabs } from "@/components/community/parts";

export const metadata: Metadata = { title: "글 고치기", robots: { index: false } };

async function EditArea({ params }: { params: PageProps<"/board/posts/[id]/edit">["params"] }) {
  const postId = positiveInt((await params).id);
  if (!postId) notFound();
  const viewer = await requestMember();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/board/posts/${postId}/edit`)}`);
  const res = await getPost(prisma, postId, viewer);
  if (!res.ok) notFound();
  const post = res.data;
  if (!post.viewer.isAuthor || post.body === null || post.title === null) {
    return (
      <section className="card col-span-12">
        <p className="cm-warnbox">내가 쓴 글만 고칠 수 있습니다.</p>
      </section>
    );
  }
  const tags = await loadTagOptions();
  return (
    <>
      <section className="card col-span-12 board:col-span-8" aria-labelledby="edit-h">
        <BoardTabs active={post.kind === "note" ? "notes" : "board"} />
        <p className="mt-4 mb-1.5 text-[13px] text-ink-muted">
          <Link href={`/board/posts/${post.id}`} className="text-ink-muted">
            {post.title}
          </Link>{" "}
          · 고치기
        </p>
        <h1 id="edit-h" className="m-0 text-[28px] font-bold tracking-[-0.02em]">
          글 고치기
        </h1>
        {viewer.canWrite ? (
          <PostEditor
            kind={post.kind}
            clubs={tags.clubs}
            players={tags.players}
            takenDownCrests={tags.takenDownCrests}
            initial={{
              postId: post.id,
              category: post.category,
              title: post.title,
              body: post.body,
              tags: post.tags.map((t) =>
                t.type === "player" ? { type: "player" as const, id: t.id, name: t.name } : { type: "club" as const, id: t.id, name: t.name, shortName: t.clubShortName ?? "" },
              ),
              evidence: post.evidence,
              officialLinks: post.officialLinks,
            }}
          />
        ) : (
          <p className="cm-warnbox mt-5">지금은 글쓰기가 멈춘 상태라 고칠 수 없습니다.</p>
        )}
      </section>
      <aside className="card col-span-12 board:col-span-4 board:self-start" aria-labelledby="edit-aside">
        <h2 id="edit-aside" className="m-0 mb-3 text-[16px] font-bold">
          올리기 전에 자동으로 보는 것
        </h2>
        <AutoCheckRules />
        <p className="cm-note mt-4">신고나 운영자 처리로 가려진 글은 고쳐도 가림이 유지됩니다. 이적설 경고로 가려진 글은 공식 발표 링크를 붙여 고치면 다시 보입니다.</p>
      </aside>
    </>
  );
}

export default function EditPage(props: PageProps<"/board/posts/[id]/edit">) {
  return (
    <div className="board">
      <Suspense fallback={<div className="card col-span-12 h-96 animate-pulse" aria-busy="true" />}>
        <EditArea params={props.params} />
      </Suspense>
    </div>
  );
}
