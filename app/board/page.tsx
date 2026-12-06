// 게시판 · 태그 토론판 목록 (/board, Phase 9 시안 A). 탭으로 경기 후 평점(B)·분석 노트(C)로 간다.
// 읽기는 누구나, 글쓰기는 회원만. 가려진 글은 "가려진 글 · 사유"만 보인다(서버가 정한다).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { listPosts } from "@/lib/community/posts";
import {
  BoardHead,
  BoardRules,
  CrestImg,
  Pager,
  PostRow,
} from "@/components/community/parts";
import { SignupNudge } from "@/components/community/SignupNudge";
import { loadTagOptions, requestMember } from "@/components/community/data";
import { pickParam, positiveInt } from "@/components/community/format";

export const metadata: Metadata = {
  title: "게시판 · 태그 토론판",
  description:
    "선수·구단을 태그로 묶어 플레이와 기록을 이야기하는 게시판. 비하·배팅 광고는 가립니다.",
};

const SORTS = [
  { value: "latest", label: "최신" },
  { value: "comments", label: "댓글 많은" },
  { value: "likes", label: "공감 많은" },
] as const;
const CATS = [
  { value: "all", label: "전체" },
  { value: "discussion", label: "토론" },
  { value: "question", label: "질문" },
  { value: "column", label: "칼럼" },
] as const;

type Sort = (typeof SORTS)[number]["value"];
type Cat = (typeof CATS)[number]["value"];

function href(q: {
  sort: Sort;
  cat: Cat;
  club: number | null;
  player: number | null;
  page?: number;
}) {
  const p = new URLSearchParams();
  if (q.club) p.set("club", String(q.club));
  if (q.player) p.set("player", String(q.player));
  if (q.sort !== "latest") p.set("sort", q.sort);
  if (q.cat !== "all") p.set("category", q.cat);
  if (q.page && q.page > 1) p.set("page", String(q.page));
  const s = p.toString();
  return s ? `/board?${s}` : "/board";
}

async function BoardList({
  searchParams,
}: {
  searchParams: PageProps<"/board">["searchParams"];
}) {
  const sp = await searchParams;
  const viewer = await requestMember();
  const now = new Date();
  const sort = pickParam(
    sp.sort,
    SORTS.map((s) => s.value),
    "latest",
  );
  const cat = pickParam(
    sp.category,
    CATS.map((c) => c.value),
    "all",
  );
  const club = positiveInt(sp.club);
  const player = positiveInt(sp.player);
  const page = positiveInt(sp.page) ?? 1;
  const [list, tags] = await Promise.all([
    listPosts(prisma, {
      kind: "board",
      sort,
      category: cat === "all" ? undefined : cat,
      clubId: club ?? undefined,
      playerId: player ?? undefined,
      page,
      pageSize: 10,
      viewerId: viewer?.id ?? null,
    }),
    loadTagOptions(),
  ]);
  const q = { sort, cat, club, player };
  const playerName = player ? tags.players.find((p) => p.id === player) : null;

  return (
    <>
      <section
        className="card col-span-12 board:col-span-6 board:col-start-4 board:row-start-2"
        aria-labelledby="board-list"
      >
        <h2 id="board-list" className="sr-only">
          글 목록
        </h2>
        <div className="mb-2 flex flex-wrap justify-between gap-2">
          <nav className="cm-seg" aria-label="정렬">
            {SORTS.map((s) => (
              <Link
                key={s.value}
                href={href({ ...q, sort: s.value })}
                aria-current={sort === s.value ? "true" : undefined}
              >
                {s.label}
              </Link>
            ))}
          </nav>
          <nav className="cm-seg" aria-label="분류">
            {CATS.map((c) => (
              <Link
                key={c.value}
                href={href({ ...q, cat: c.value })}
                aria-current={cat === c.value ? "true" : undefined}
              >
                {c.label}
              </Link>
            ))}
          </nav>
        </div>
        {list.notices.length || list.items.length ? (
          <ul className="cm-rows" data-testid="post-list">
            {list.notices.map((p) => (
              <PostRow key={p.id} post={p} now={now} />
            ))}
            {list.items.map((p) => (
              <PostRow key={p.id} post={p} now={now} />
            ))}
          </ul>
        ) : (
          <p className="cm-note">아직 글이 없습니다. 첫 글을 남겨 주세요.</p>
        )}
        <Pager
          page={list.page}
          total={list.total}
          pageSize={list.pageSize}
          hrefFor={(p) => href({ ...q, page: p })}
        />
      </section>
      <aside
        className="card col-span-12 board:col-span-3 board:col-start-1 board:row-start-2 board:self-start"
        aria-labelledby="board-clubs"
      >
        <h2 id="board-clubs" className="m-0 mb-2 text-[16px] font-bold">
          구단으로 보기
        </h2>
        <ul className="m-0 grid list-none gap-0.5 p-0">
          <li>
            <Link
              href={href({ ...q, club: null, player: null })}
              aria-current={!club && !player ? "true" : undefined}
              className="flex min-h-11 items-center gap-2 px-2 text-ink no-underline hover:bg-tile2 aria-[current]:bg-tile2 aria-[current]:font-bold aria-[current]:text-accent"
            >
              전체
            </Link>
          </li>
          {tags.clubs.map((c) => (
            <li key={c.id}>
              <Link
                href={href({ ...q, club: c.id, player: null })}
                aria-current={club === c.id ? "true" : undefined}
                className="flex min-h-11 items-center gap-2 px-2 text-ink no-underline hover:bg-tile2 aria-[current]:bg-tile2 aria-[current]:font-bold aria-[current]:text-accent"
              >
                <CrestImg shortName={c.shortName} size={18} />
                {c.nameKo}
              </Link>
            </li>
          ))}
        </ul>
        {playerName ? (
          <p className="cm-note mt-4">
            <b>{playerName.nameKo ?? playerName.nameEn}</b> 태그 글만 보는 중 ·{" "}
            <Link
              href={href({ ...q, player: null })}
              className="text-accent underline"
            >
              모두 보기
            </Link>
          </p>
        ) : null}
      </aside>
    </>
  );
}

export default function BoardPage(props: PageProps<"/board">) {
  return (
    <div className="board">
      <BoardHead
        active="board"
        title="태그 토론판"
        desc="선수·구단을 태그로 묶어 이야기하는 자유게시판. 태그한 글은 그 선수 페이지 아래에도 이어집니다."
        action={
          <Link href="/board/write" className="cm-btn">
            글쓰기
          </Link>
        }
      />
      <Suspense
        fallback={
          <div
            className="card col-span-12 h-60 animate-pulse board:col-span-9 board:row-start-2"
            aria-busy="true"
          />
        }
      >
        <BoardList searchParams={props.searchParams} />
      </Suspense>
      <aside
        className="card col-span-12 board:col-span-3 board:col-start-10 board:row-start-2 board:self-start"
        aria-labelledby="board-rules"
      >
        <h2 id="board-rules" className="m-0 mb-3 text-[16px] font-bold">
          이 게시판 규칙
        </h2>
        <BoardRules />
        <p className="cm-note mt-4">
          <b>이적설은 자유롭게</b>
          <br />
          게시판은 팬들의 이야기 공간이라 이적설도 나눌 수 있어요. 터치라인이
          직접 쓰는 이슈 모음은 공식 발표만 다룹니다.
        </p>
      </aside>
      <Suspense fallback={null}>
        <SignupNudge next="/board" />
      </Suspense>
    </div>
  );
}
