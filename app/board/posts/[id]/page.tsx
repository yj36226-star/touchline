// 글 보기 (/board/posts/[id]) — A 태그 토론판(시안 a-view), C 분석 노트(시안 c-view).
// 본문은 글자·링크 조각으로만 그린다(HTML 로 그리지 않음). 가려진 글은 사유만, 글쓴이 본인에게는 원문과 사유.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { getPost, listComments, listPosts } from "@/lib/community/posts";
import { listEvidenceOptions } from "@/lib/community/evidence";
import { getCurrentMember } from "@/lib/community/session";
import { BOARD_CATEGORIES, POST_KIND_LABELS } from "@/lib/community/labels";
import { LINK_REL } from "@/lib/community/render";
import { Comments } from "@/components/community/Comments";
import { EvidenceCard } from "@/components/community/EvidenceCard";
import { JudgeBox, LikeButton, ReportButton } from "@/components/community/Interactive";
import { loadTagOptions, withWhen } from "@/components/community/data";
import { authorName, formatDateTime, initialOf, percentileText, pickParam, positiveInt } from "@/components/community/format";
import { BoardTabs, TagChips, TextBody } from "@/components/community/parts";

export const metadata: Metadata = { title: "게시판 글" };

const CATEGORY_LABEL = Object.fromEntries(BOARD_CATEGORIES.map((c) => [c.value, c.label])) as Record<string, string>;

async function TaggedPlayer({ playerId, name, slug }: { playerId: number; name: string; slug: string | null }) {
  const options = (await listEvidenceOptions(prisma, playerId)).filter((o) => o.percentile !== null).slice(0, 3);
  return (
    <div className="mb-5">
      <h3 className="m-0 text-[16px] font-bold">
        {slug ? (
          <Link href={`/players/${slug}`} className="text-ink hover:text-accent">
            {name}
          </Link>
        ) : (
          name
        )}
      </h3>
      {options.length ? (
        <dl className="m-0 mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-[14px]">
          {options.map((o) => (
            <div key={o.metricKey} className="contents">
              <dt className="text-ink-muted">{o.label}</dt>
              <dd className="m-0 text-right">
                <b className="num">{o.display}</b> <small className="text-ink-muted">{percentileText(o.percentile)}</small>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="m-0 mt-1 text-[13px] text-ink-muted">이번 시즌 비교 기록 없음</p>
      )}
      {slug ? (
        <Link href={`/players/${slug}`} className="mt-2 inline-flex min-h-11 items-center text-[14px] text-accent underline">
          선수 페이지에서 근거 보기
        </Link>
      ) : null}
    </div>
  );
}

async function PostArea({ params, searchParams }: { params: PageProps<"/board/posts/[id]">["params"]; searchParams: PageProps<"/board/posts/[id]">["searchParams"] }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const postId = positiveInt(id);
  if (!postId) notFound();
  const viewer = await getCurrentMember();
  const res = await getPost(prisma, postId, viewer);
  if (!res.ok) notFound();
  const post = res.data;
  const now = new Date();
  const sort = pickParam(sp.sort, ["latest", "likes"] as const, "latest");
  const isNote = post.kind === "note";
  const listHref = isNote ? "/board/notes" : "/board";
  const canSeeBody = post.body !== null;

  if (!canSeeBody) {
    return (
      <article className="card col-span-12" aria-labelledby="post-h">
        <BoardTabs active={isNote ? "notes" : "board"} />
        <p className="mt-4 mb-1.5 text-[13px] text-ink-muted">
          <Link href={listHref} className="text-ink-muted">
            {POST_KIND_LABELS[post.kind]}
          </Link>
        </p>
        <h1 id="post-h" className="m-0 text-[24px] font-bold">
          가려진 글입니다
        </h1>
        <p className="cm-gone mt-3" data-testid="post-hidden">
          {post.hidden?.reasonLabel ?? "가려진 글"}. 운영자가 확인한 뒤 되돌리거나 지웁니다.
        </p>
      </article>
    );
  }

  const [comments, tagOpts, related] = await Promise.all([
    listComments(prisma, post.id, { sort, viewerId: viewer?.id ?? null }),
    loadTagOptions(),
    (() => {
      const firstPlayer = post.tags.find((t) => t.type === "player");
      return firstPlayer ? listPosts(prisma, { kind: post.kind, playerId: firstPlayer.id, pageSize: 5 }) : null;
    })(),
  ]);
  const taggedPlayers = post.tags.filter((t) => t.type === "player").slice(0, 2);
  const relatedPosts = (related?.items ?? []).filter((p) => p.id !== post.id && p.title).slice(0, 4);
  const canWrite = Boolean(viewer?.canWrite);

  return (
    <>
      <article className="card col-span-12 board:col-span-8" aria-labelledby="post-h">
        <BoardTabs active={isNote ? "notes" : "board"} />
        <p className="mt-4 mb-1.5 text-[13px] text-ink-muted">
          <Link href={listHref} className="text-ink-muted">
            {POST_KIND_LABELS[post.kind]}
          </Link>
          {post.category ? ` · ${CATEGORY_LABEL[post.category]}` : isNote ? ` · ${post.label === "analysis" ? "분석" : "의견"}` : ""}
          {post.isNotice ? " · 공지" : ""}
        </p>
        {post.hidden ? (
          <p className="cm-warnbox mb-4" role="status" data-testid="post-hidden-author">
            <b>이 글은 가려져 있습니다 — {post.hidden.reasonLabel}.</b> 운영자가 확인하기 전까지 다른 사람에게는 보이지 않습니다.
            {post.viewer.isAuthor ? " 공식 발표 링크를 붙이거나 문제 문장을 지워 고칠 수 있습니다." : ""}
          </p>
        ) : null}
        <h1 id="post-h" className="m-0 text-[clamp(24px,2.3vw,32px)] leading-[1.3] font-bold tracking-[-0.02em]">
          {post.title}
        </h1>
        <div className="my-4 flex items-center gap-2.5 text-[14px] text-ink-muted">
          <span className="cm-ava" aria-hidden="true">
            {initialOf(authorName(post.author))}
          </span>
          <span>
            <b className="text-ink">{authorName(post.author)}</b> · <time dateTime={post.createdAt.toISOString()}>{formatDateTime(post.createdAt)}</time>
            {post.updatedAt.getTime() - post.createdAt.getTime() > 60_000 ? ` · 고침 ${formatDateTime(post.updatedAt)}` : ""}
          </span>
        </div>
        <TagChips tags={post.tags} className="mb-5" />
        {post.evidence.length ? (
          <p className="m-0 mb-3">
            <span className="cm-lab ex">
              근거 {post.evidence.length}개 · 수치는 {formatDateTime(post.evidence[0].asOf).slice(0, 10)} 스냅숏
            </span>
          </p>
        ) : null}
        <div className="cm-post" data-testid="post-body">
          <TextBody segments={post.bodySegments} />
        </div>
        {post.evidence.map((c, i) => (
          <EvidenceCard key={c.id} card={c} index={i} />
        ))}
        {post.officialLinks.length ? (
          <div className="mt-4">
            <h2 className="m-0 mb-1 text-[14px] font-bold">공식 출처 링크</h2>
            <ul className="m-0 list-none p-0">
              {post.officialLinks.map((l) => (
                <li key={l}>
                  <a href={l} rel={LINK_REL} target="_blank" className="inline-flex min-h-11 items-center break-all text-[14px] text-accent underline">
                    {l}
                    <span className="sr-only"> (새 탭에서 열림)</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {isNote && post.evidence.length ? (
          <JudgeBox postId={post.id} judged={post.viewer.judged} summary={post.judgment} isAuthor={post.viewer.isAuthor} />
        ) : isNote ? (
          <p className="cm-note mt-5">근거 카드가 없는 노트라 &quot;의견&quot;으로 표시하고 근거 판정을 받지 않습니다.</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-start gap-2">
          <LikeButton targetType="post" targetId={post.id} liked={post.viewer.liked} count={post.likeCount} />
          {post.viewer.isAuthor && canWrite ? (
            <Link href={`/board/posts/${post.id}/edit`} className="cm-btn sm line">
              고치기
            </Link>
          ) : null}
          {viewer && !post.viewer.isAuthor && !post.isNotice ? <ReportButton targetType="post" targetId={post.id} /> : null}
        </div>

        <Comments
          postId={post.id}
          comments={withWhen(comments, now)}
          total={post.commentCount}
          sort={sort}
          loggedIn={Boolean(viewer)}
          canWrite={canWrite}
          canAccept={post.viewer.isAuthor && post.category === "question" && post.acceptedCommentId === null && canWrite}
          kind={post.kind}
          players={tagOpts.players}
        />
      </article>

      <aside className="card col-span-12 board:col-span-4 board:self-start" aria-labelledby="post-aside">
        {isNote ? (
          <>
            <h2 id="post-aside" className="m-0 mb-3 text-[16px] font-bold">
              이 노트의 근거 {post.evidence.length}개
            </h2>
            {post.evidence.length ? (
              <ol className="cm-rules list-none">
                {post.evidence.map((c, i) => (
                  <li key={c.id}>
                    <span className="o num">{i + 1}</span>
                    <span>
                      <a href={`#evidence-${i + 1}`} className="text-ink">
                        <b>
                          {c.label} {c.display}
                        </b>
                      </a>{" "}
                      · {c.playerName} · 터치라인{c.lowSample || c.ratingWithheld ? " · 표본 부족" : ""}
                    </span>
                  </li>
                ))}
                {post.officialLinks.map((l, i) => (
                  <li key={l}>
                    <span className="o num">{post.evidence.length + i + 1}</span>
                    <span>
                      <b>공식 출처</b> · {(() => {
                        try {
                          return new URL(l).hostname;
                        } catch {
                          return l;
                        }
                      })()}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="cm-note">근거 카드가 없습니다.</p>
            )}
            <p className="cm-note mt-4">근거 카드는 쓴 날 수치로 고정돼요. 지금 수치와 달라졌다면 카드 아래 &quot;지금 수치 보기&quot;로 비교할 수 있습니다.</p>
          </>
        ) : (
          <>
            <h2 id="post-aside" className="m-0 mb-3 text-[16px] font-bold">
              이 글에 태그된 선수 <span className="text-[13px] font-normal text-ink-muted">터치라인 기록</span>
            </h2>
            {taggedPlayers.length ? (
              taggedPlayers.map((t) => (
                <Suspense key={t.id} fallback={<p className="text-ink-muted">기록 불러오는 중…</p>}>
                  <TaggedPlayer playerId={t.id} name={t.name} slug={t.slug} />
                </Suspense>
              ))
            ) : (
              <p className="cm-note">태그된 선수가 없습니다.</p>
            )}
          </>
        )}
        {relatedPosts.length ? (
          <>
            <h2 className="m-0 mt-6 mb-2 text-[16px] font-bold">같은 태그의 다른 글</h2>
            <ul className="cm-rows">
              {relatedPosts.map((p) => (
                <li key={p.id} className="py-1 shadow-[inset_0_1px_0_var(--color-line)] first:shadow-none">
                  <Link href={`/board/posts/${p.id}`} className="inline-flex min-h-11 items-center text-[14px] text-ink hover:text-accent">
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="cm-note mt-4">태그된 선수 페이지 아래 &quot;팬 토론&quot; 칸에도 이 글 제목이 보입니다. 분석 영역과는 줄로 나눠 섞이지 않게 둡니다.</p>
      </aside>
    </>
  );
}

export default function PostPage(props: PageProps<"/board/posts/[id]">) {
  return (
    <div className="board">
      <Suspense fallback={<div className="card col-span-12 h-80 animate-pulse" aria-busy="true" />}>
        <PostArea params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
