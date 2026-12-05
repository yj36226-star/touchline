// 글쓰기 (/board/write?kind=board|note) — 시안 a-write(태그 토론판), c-write(분석 노트).
// 회원만. 글쓰기 정지 중이면 풀리는 날짜를 알려 준다.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/community/session";
import { PostEditor } from "@/components/community/PostEditor";
import { loadTagOptions } from "@/components/community/data";
import { formatDay, pickParam } from "@/components/community/format";
import { AutoCheckRules, BoardRules, BoardTabs, NoteHow } from "@/components/community/parts";

export const metadata: Metadata = { title: "글쓰기", robots: { index: false } };

async function WriteArea({ searchParams }: { searchParams: PageProps<"/board/write">["searchParams"] }) {
  const sp = await searchParams;
  const kind = pickParam(sp.kind, ["board", "note"] as const, "board");
  const viewer = await getCurrentMember();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/board/write?kind=${kind}`)}`);
  const isNote = kind === "note";
  const tags = viewer.canWrite ? await loadTagOptions() : null;
  return (
    <>
      <section className="card col-span-12 board:col-span-8" aria-labelledby="write-h">
        <BoardTabs active={isNote ? "notes" : "board"} />
        <p className="mt-4 mb-1.5 text-[13px] text-ink-muted">
          <Link href={isNote ? "/board/notes" : "/board"} className="text-ink-muted">
            {isNote ? "분석 노트" : "태그 토론판"}
          </Link>{" "}
          · {isNote ? "노트 쓰기" : "글쓰기"}
        </p>
        <h1 id="write-h" className="m-0 text-[28px] font-bold tracking-[-0.02em]">
          {isNote ? "노트 쓰기" : "글쓰기"}
        </h1>
        {tags ? (
          <PostEditor kind={kind} clubs={tags.clubs} players={tags.players} />
        ) : (
          <p className="cm-warnbox mt-5" role="alert">
            지금은 글쓰기가 멈춘 상태입니다{viewer.suspendedUntil ? ` (${formatDay(viewer.suspendedUntil)}까지)` : ""}. 읽기와 신고는 할 수 있습니다.
          </p>
        )}
      </section>
      <aside className="card col-span-12 board:col-span-4 board:self-start" aria-labelledby="write-aside">
        <h2 id="write-aside" className="m-0 mb-3 text-[16px] font-bold">
          올리기 전에 자동으로 보는 것
        </h2>
        <AutoCheckRules />
        <p className="cm-note mt-4">자동 검사는 경고·임시 가림까지만 하고, 판단은 운영자가 합니다. 잘못 걸렸다면 문의하기로 알려 주세요.</p>
        <h2 className="m-0 mt-6 mb-3 text-[16px] font-bold">{isNote ? "분석 노트는 이렇게 다릅니다" : "이 게시판 규칙"}</h2>
        {isNote ? <NoteHow /> : <BoardRules />}
      </aside>
    </>
  );
}

export default function WritePage(props: PageProps<"/board/write">) {
  return (
    <div className="board">
      <Suspense fallback={<div className="card col-span-12 h-96 animate-pulse" aria-busy="true" />}>
        <WriteArea searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
