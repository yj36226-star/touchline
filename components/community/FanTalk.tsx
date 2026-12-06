// 선수 페이지 맨 아래 "팬 토론" 칸 (Phase 9). 그 선수를 태그한 공개 글 제목 몇 개 + 게시판 링크.
// 분석 영역과 섞이지 않게 위에 줄을 긋고 "팬 의견"임을 밝힌다. 요청 때 그리므로 Suspense 안에서 쓴다.
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/db/client";
import { listPlayerFanPosts } from "@/lib/community/posts";
import { formatCount, relativeTime } from "./format";

export async function FanTalk({
  playerId,
  playerName,
}: {
  playerId: number;
  playerName: string;
}) {
  await connection();
  const now = new Date();
  const posts = await listPlayerFanPosts(prisma, playerId, 5);
  return (
    <section
      className="col-span-12 mt-4 border-t-2 border-line px-2 pt-5"
      aria-labelledby="fan-talk-h"
      data-testid="fan-talk"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="fan-talk-h" className="m-0 text-[18px] font-bold">
          팬 토론{" "}
          <span className="text-[13px] font-normal text-ink-muted">
            회원 글 · 터치라인 분석이 아닙니다
          </span>
        </h2>
        <span className="flex flex-wrap gap-2">
          <Link href={`/board?player=${playerId}`} className="cm-btn sm line">
            {playerName} 글 모두 보기
          </Link>
          <Link href="/board/write" className="cm-btn sm ghost">
            글쓰기
          </Link>
        </span>
      </div>
      {posts.length ? (
        <ul className="m-0 grid list-none gap-1 p-0">
          {posts.map((p) => (
            <li key={p.id}>
              <Link
                href={`/board/posts/${p.id}`}
                className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 rounded-md px-2 py-1.5 text-ink no-underline hover:bg-tile2"
              >
                <span className={`cm-lab ${p.kind === "note" ? "ok" : "ex"}`}>
                  {p.kind === "note" ? "분석 노트" : "토론"}
                </span>
                <b className="font-medium">{p.title}</b>
                <small className="ml-auto text-ink-muted">
                  댓글 {formatCount(p.commentCount)} ·{" "}
                  {relativeTime(p.createdAt, now)}
                </small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[14px] text-ink-muted">
          아직 이 선수를 태그한 글이 없습니다. 첫 글을 써 보세요.
        </p>
      )}
    </section>
  );
}

export function FanTalkFallback() {
  return (
    <div
      className="col-span-12 mt-4 h-24 border-t-2 border-line"
      aria-hidden="true"
    />
  );
}
