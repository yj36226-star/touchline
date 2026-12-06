// 분석 노트 목록 (/board/notes, 시안 C). 근거 카드가 붙은 글은 "분석", 없으면 "의견". 독자 판정 "근거 충분"이 많은 글이 위로.
// "분석만 보기 / 의견만 보기" 걸러 보기는 서버 listPosts 의 label 로 한다(화면에서 다시 거르지 않음).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db/client";
import { listPosts } from "@/lib/community/posts";
import {
  BoardHead,
  NoteHow,
  Pager,
  PostRow,
} from "@/components/community/parts";
import { pickParam, positiveInt } from "@/components/community/format";
import { requestMember } from "@/components/community/data";

export const metadata: Metadata = {
  title: "게시판 · 분석 노트",
  description:
    "주장마다 터치라인 수치를 근거 카드로 붙이는 글. 읽은 사람이 근거가 충분한지 판정합니다.",
};

const SORTS = [
  { value: "evidence", label: "근거 충분 많은" },
  { value: "latest", label: "최신" },
  { value: "comments", label: "토론 활발" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

const LABEL_FILTERS = [
  { value: "all", label: "모두" },
  { value: "analysis", label: "분석만 보기" },
  { value: "opinion", label: "의견만 보기" },
] as const;
type LabelFilter = (typeof LABEL_FILTERS)[number]["value"];

const href = (sort: Sort, label: LabelFilter, page = 1) => {
  const p = new URLSearchParams();
  if (sort !== "evidence") p.set("sort", sort);
  if (label !== "all") p.set("label", label);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/board/notes?${s}` : "/board/notes";
};

async function NoteList({
  searchParams,
}: {
  searchParams: PageProps<"/board/notes">["searchParams"];
}) {
  const sp = await searchParams;
  const viewer = await requestMember();
  const now = new Date();
  const sort = pickParam(
    sp.sort,
    SORTS.map((s) => s.value),
    "evidence",
  );
  const label = pickParam(
    sp.label,
    LABEL_FILTERS.map((l) => l.value),
    "all",
  );
  const page = positiveInt(sp.page) ?? 1;
  const list = await listPosts(prisma, {
    kind: "note",
    sort,
    label: label === "all" ? undefined : label,
    page,
    pageSize: 10,
    viewerId: viewer?.id ?? null,
  });
  return (
    <section
      className="card col-span-12 board:col-span-8"
      aria-labelledby="notes-list"
    >
      <h2 id="notes-list" className="sr-only">
        노트 목록
      </h2>
      <nav className="cm-seg mb-1" aria-label="정렬">
        {SORTS.map((s) => (
          <Link
            key={s.value}
            href={href(s.value, label)}
            aria-current={sort === s.value ? "true" : undefined}
          >
            {s.label}
          </Link>
        ))}
      </nav>
      <nav
        className="cm-seg mb-1"
        aria-label="라벨 걸러 보기"
        data-testid="note-label-filter"
      >
        {LABEL_FILTERS.map((l) => (
          <Link
            key={l.value}
            href={href(sort, l.value)}
            aria-current={label === l.value ? "true" : undefined}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      {list.notices.length || list.items.length ? (
        <ul className="cm-rows" data-testid="post-list">
          {list.notices.map((p) => (
            <PostRow key={p.id} post={p} now={now} />
          ))}
          {list.items.map((p) => (
            <PostRow key={p.id} post={p} now={now} />
          ))}
        </ul>
      ) : null}
      {list.items.length ? null : (
        <p className="cm-note mt-3">
          {label === "analysis"
            ? "근거 카드가 붙은 분석 노트가 아직 없습니다."
            : label === "opinion"
              ? "근거 카드 없는 의견 노트가 없습니다."
              : "아직 노트가 없습니다. 근거 카드를 붙여 첫 노트를 남겨 주세요."}
        </p>
      )}
      <Pager
        page={list.page}
        total={list.total}
        pageSize={list.pageSize}
        hrefFor={(p) => href(sort, label, p)}
      />
    </section>
  );
}

export default function NotesPage(props: PageProps<"/board/notes">) {
  return (
    <div className="board">
      <BoardHead
        active="notes"
        title="분석 노트"
        desc='주장마다 터치라인 수치나 공식 출처를 "근거 카드"로 붙이는 글. 읽은 사람이 근거가 충분한지 판정합니다.'
        action={
          <Link href="/board/write?kind=note" className="cm-btn">
            노트 쓰기
          </Link>
        }
      />
      <Suspense
        fallback={
          <div
            className="card col-span-12 h-60 animate-pulse board:col-span-8"
            aria-busy="true"
          />
        }
      >
        <NoteList searchParams={props.searchParams} />
      </Suspense>
      <aside
        className="card col-span-12 board:col-span-4 board:self-start"
        aria-labelledby="notes-how"
      >
        <h2 id="notes-how" className="m-0 mb-3 text-[16px] font-bold">
          분석 노트는 이렇게 다릅니다
        </h2>
        <NoteHow />
        <h2 className="m-0 mt-6 mb-3 text-[16px] font-bold">금지</h2>
        <ul className="cm-rules">
          <li>
            <span className="x">×</span>
            <span>선수 인격 비하, 찌라시·근거 없는 소문 퍼뜨리기</span>
          </li>
          <li>
            <span className="x">×</span>
            <span>배팅·광고 링크, 도배, 개인정보</span>
          </li>
        </ul>
        <p className="cm-note mt-4">
          근거 카드의 수치는 터치라인 분석 규칙(같은 포지션·최소 출전시간)을
          그대로 따릅니다. 표본 부족이면 카드에도 &quot;표본 부족&quot;이
          붙습니다.
        </p>
      </aside>
    </div>
  );
}
