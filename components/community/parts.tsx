// 게시판 공통 화면 조각 (Phase 9, 시안 docs/design/variants/board/*.html). 상호작용 없음 — 서버 화면 전용
// (엠블럼이 DB 의 "먼저 내린" 목록을 읽는다). 클라이언트 컴포넌트는 client-parts.tsx 를 쓴다.
// 본문은 HTML 로 그리지 않는다: lib/community/render.ts 의 글자·링크 조각만 React 텍스트·<a> 로 그린다.
import Link from "next/link";
import type { ReactNode } from "react";
import { BOARD_CATEGORIES, POST_LABELS } from "@/lib/community/labels";
import type { PostListItem, TagView } from "@/lib/community/posts";
import { listTakenDownCrestShortNames } from "@/lib/db/queries/clubs";
import { CrestImgView } from "./client-parts";
import { authorName, formatCount, relativeTime } from "./format";

export { TextBody } from "./client-parts";

// ── 탭: 토론판 / 경기 후 평점 / 분석 노트 ──

export type BoardTab = "board" | "ratings" | "notes";
const TABS: { key: BoardTab; href: string; label: string }[] = [
  { key: "board", href: "/board", label: "토론판" },
  { key: "ratings", href: "/board/ratings", label: "경기 후 평점" },
  { key: "notes", href: "/board/notes", label: "분석 노트" },
];

export function BoardTabs({ active }: { active: BoardTab }) {
  return (
    <nav aria-label="게시판 종류" className="-mx-1 overflow-x-auto px-1">
      <ul className="cm-seg m-0 list-none flex-nowrap">
        {TABS.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={t.key === active ? "page" : undefined}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** 게시판 맨 위 머리 타일: 탭 + 제목 + 설명 + 오른쪽 버튼 */
export function BoardHead({
  active,
  title,
  desc,
  action,
}: {
  active: BoardTab;
  title: string;
  desc: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card col-span-12 flex flex-col gap-4">
      <BoardTabs active={active} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[clamp(26px,2.4vw,34px)] font-bold tracking-[-0.03em]">
            {title}
          </h1>
          <p className="mt-1.5 mb-0 text-[14px] text-ink-muted">{desc}</p>
        </div>
        {action}
      </div>
    </section>
  );
}

// ── 본문 ──

// ── 라벨·태그 ──

const CATEGORY_LABEL = Object.fromEntries(
  BOARD_CATEGORIES.map((c) => [c.value, c.label]),
) as Record<string, string>;

export function PostLabels({
  post,
}: {
  post: Pick<
    PostListItem,
    "kind" | "category" | "label" | "isNotice" | "answered" | "evidenceCount"
  >;
}) {
  return (
    <p className="m-0 mb-1.5 flex flex-wrap gap-1.5">
      {post.isNotice ? <span className="cm-lab q">공지</span> : null}
      {post.kind === "board" && post.category ? (
        <span
          className={`cm-lab ${post.category === "question" ? "q" : post.category === "column" ? "ok" : ""}`}
        >
          {CATEGORY_LABEL[post.category]}
        </span>
      ) : null}
      {post.answered ? <span className="cm-lab ok">답변 채택됨</span> : null}
      {!post.isNotice && (post.kind === "note" || post.evidenceCount > 0) ? (
        <span className={`cm-lab ${post.label === "analysis" ? "ok" : "ex"}`}>
          {POST_LABELS[post.label]}
        </span>
      ) : null}
      {post.evidenceCount > 0 || post.kind === "note" ? (
        <span className="cm-lab ex">근거 {post.evidenceCount}개</span>
      ) : null}
    </p>
  );
}

/**
 * 구단 엠블럼 (서버 전용). 운영자가 DB 에서 "먼저 내린" 엠블럼은 그리지 않는다(색상 칩·텍스트만 남음).
 * 내린 목록은 'use cache'(태그 clubs) 조회 → 내리기·되돌리기 서버 액션이 updateTag("clubs") 로 바로 반영.
 * 클라이언트 화면(글쓰기)은 CrestImgView 에 내린 목록을 넘겨 쓴다.
 */
export async function CrestImg({
  shortName,
  size = 16,
}: {
  shortName: string | null;
  size?: number;
}) {
  return (
    <CrestImgView
      shortName={shortName}
      size={size}
      takenDown={await listTakenDownCrestShortNames()}
    />
  );
}

/** 선수 태그 → 선수 페이지, 구단 태그 → 토론판 구단 걸러 보기 */
export function tagHref(t: TagView): string {
  if (t.type === "player")
    return t.slug ? `/players/${t.slug}` : `/board?player=${t.id}`;
  return `/board?club=${t.id}`;
}

export function TagChips({
  tags,
  className = "",
}: {
  tags: TagView[];
  className?: string;
}) {
  if (!tags.length) return null;
  return (
    <ul className={`cm-chips ${className}`} aria-label="태그">
      {tags.map((t) => (
        <li key={`${t.type}-${t.id}`}>
          <Link className="cm-chip" href={tagHref(t)}>
            <span className="k">{t.type === "player" ? "선수" : "구단"}</span>
            {t.type === "club" ? (
              <CrestImg shortName={t.clubShortName} />
            ) : null}
            {t.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ── 목록 줄 ──

export function PostRow({ post, now }: { post: PostListItem; now: Date }) {
  const href = `/board/posts/${post.id}`;
  if (post.hidden && post.title === null) {
    return (
      <li className="cm-row gone" data-testid="post-row-hidden">
        <div>
          <h3>
            가려진 글입니다{" "}
            <span className="cm-lab w">{post.hidden.reasonLabel}</span>
          </h3>
          <p className="by">
            글쓴이에게는 사유가 안내됩니다 · {relativeTime(post.createdAt, now)}
          </p>
        </div>
        <div className="side" />
      </li>
    );
  }
  const judge = post.kind === "note";
  return (
    <li className={`cm-row ${judge ? "note-card" : ""}`}>
      <div className="min-w-0">
        <PostLabels post={post} />
        <h3>
          <Link href={href}>{post.title}</Link>
          {post.hidden ? (
            <>
              {" "}
              <span className="cm-lab w">
                가려짐 · {post.hidden.reasonLabel}
              </span>
            </>
          ) : null}
        </h3>
        <TagChips tags={post.tags} className="mt-2" />
        <p className="by">
          {authorName(post.author)} ·{" "}
          <time dateTime={post.createdAt.toISOString()}>
            {relativeTime(post.createdAt, now)}
          </time>
          {post.isNotice ? " · 고정" : null}
        </p>
      </div>
      {judge ? (
        <div className="cm-judge">
          {post.judgment && post.judgment.ratio !== null ? (
            <>
              <b>{post.judgment.ratio}%</b> 근거 충분
              <div className="bar" aria-hidden="true">
                <span style={{ width: `${post.judgment.ratio}%` }} />
              </div>
              독자{" "}
              {formatCount(
                post.judgment.sufficient + post.judgment.insufficient,
              )}
              명 판정 · 댓글 {formatCount(post.commentCount)}
            </>
          ) : post.evidenceCount === 0 ? (
            <>근거가 없어 판정 없음</>
          ) : (
            <>아직 판정 없음 · 댓글 {formatCount(post.commentCount)}</>
          )}
        </div>
      ) : (
        <div className="side">
          <span>
            <b>{formatCount(post.commentCount)}</b>댓글
          </span>
          <span>
            <b>{formatCount(post.likeCount)}</b>공감
          </span>
        </div>
      )}
    </li>
  );
}

// ── 쪽 넘기기 ──

export function Pager({
  page,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  total: number;
  pageSize: number;
  hrefFor: (p: number) => string;
}) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last <= 1) return null;
  const from = Math.max(1, Math.min(page - 2, last - 4));
  const pages = Array.from({ length: Math.min(5, last) }, (_, i) => from + i);
  return (
    <nav className="cm-pager" aria-label="쪽">
      {page > 1 ? <Link href={hrefFor(1)}>처음</Link> : null}
      {page > 1 ? <Link href={hrefFor(page - 1)}>이전</Link> : null}
      {pages.map((p) => (
        <Link
          key={p}
          href={hrefFor(p)}
          aria-current={p === page ? "page" : undefined}
        >
          {p}
        </Link>
      ))}
      {page < last ? <Link href={hrefFor(page + 1)}>다음</Link> : null}
      {page < last ? <Link href={hrefFor(last)}>마지막</Link> : null}
    </nav>
  );
}

// ── 규칙 상자 (시안 문구 그대로) ──

export function BoardRules() {
  return (
    <ul className="cm-rules">
      <li>
        <span className="o">○</span>
        <span>
          <b>플레이·기록 이야기</b> — 경기 안에서 보인 것과 숫자로 말해요
        </span>
      </li>
      <li>
        <span className="o">○</span>
        <span>
          <b>선수·구단 태그</b> — 태그를 달면 선수 페이지 아래 &quot;팬
          토론&quot;에 함께 보입니다
        </span>
      </li>
      <li>
        <span className="o">○</span>
        <span>
          <b>이적설 이야기</b> — 자유롭게 나눠도 됩니다. 공식 발표로 확인된
          소식은{" "}
          <Link href="/issues" className="text-accent underline">
            이슈 모음
          </Link>
          에 정리돼요
        </span>
      </li>
      <li>
        <span className="x">×</span>
        <span>
          <b>인격 비하·찌라시</b> — 선수 인격 비하, 근거 없는 사생활 찌라시·소문
          퍼뜨리기 금지
        </span>
      </li>
      <li>
        <span className="x">×</span>
        <span>
          <b>배팅·광고·도배</b> — 배팅 사이트 링크는 자동으로 막힙니다
        </span>
      </li>
      <li>
        <span className="x">×</span>
        <span>
          <b>개인정보</b> — 전화번호·메일 모양 글자는 자동으로 가려집니다
        </span>
      </li>
    </ul>
  );
}

export function AutoCheckRules() {
  return (
    <ul className="cm-rules">
      <li>
        <span className="x">!</span>
        <span>
          <b>배팅·홍보 링크</b> — 배팅 사이트 주소는 올릴 수 없음
        </span>
      </li>
      <li>
        <span className="x">!</span>
        <span>
          <b>개인정보</b> — 전화번호·메일 모양 글자는 ●●● 로 가림
        </span>
      </li>
      <li>
        <span className="x">!</span>
        <span>
          <b>같은 글 반복</b> — 10분 안에 비슷한 글 3개면 잠시 멈춤
        </span>
      </li>
    </ul>
  );
}

export function RatingRules() {
  return (
    <ul className="cm-rules">
      <li>
        <span className="o">○</span>
        <span>
          <b>경기 종료 후에만 열려요</b> — 종료 30분 뒤 열리고 72시간 뒤
          닫힙니다
        </span>
      </li>
      <li>
        <span className="o">○</span>
        <span>
          <b>한 사람 한 번</b> — 경기마다 선수별로 1번만. 닫히기 전까지 고칠 수
          있음
        </span>
      </li>
      <li>
        <span className="o">○</span>
        <span>
          <b>뛴 선수 모두</b> — 교체로 몇 분만 뛰어도 평점을 줄 수 있어요
        </span>
      </li>
      <li>
        <span className="x">×</span>
        <span>
          <b>경기 밖 이야기</b> — 인격·외모·사생활 한 줄 평은 가려집니다
        </span>
      </li>
    </ul>
  );
}

export function NoteHow() {
  return (
    <ul className="cm-rules">
      <li>
        <span className="o">1</span>
        <span>
          <b>근거 카드</b> — 터치라인 수치를 글 안에 카드로 붙여요. 쓴 날의
          수치가 그대로 고정됩니다
        </span>
      </li>
      <li>
        <span className="o">2</span>
        <span>
          <b>외부 근거</b> — 구단·리그 공식 발표 링크만 근거로 인정. 기사 본문
          복사는 안 됨
        </span>
      </li>
      <li>
        <span className="o">3</span>
        <span>
          <b>독자 판정</b> — &quot;근거 충분 / 부족&quot; 두 버튼. 많이 받은
          글이 위로
        </span>
      </li>
      <li>
        <span className="o">4</span>
        <span>
          <b>근거 없는 글</b> — 막지 않고 &quot;의견&quot; 라벨로 나눠 보여요
        </span>
      </li>
    </ul>
  );
}
