"use client";
// 글쓰기·고치기 (A 태그 토론판 · C 분석 노트). 시안 board/a-write.html, c-write.html.
// A 글쓰기에도 C 의 "+ 근거 카드"를 선택 기능으로 둔다(추천안, 2026-12-05 결정).
// "올리기 전에 확인" 칸은 서버와 같은 순수 규칙(previewModeration)으로 미리 그린다. 진짜 검사는 서버가 다시 한다.
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import { createPostAction, updatePostAction } from "@/app/board/actions";
import { COMMUNITY_LIMITS as L } from "@/lib/community/config";
import {
  BOARD_CATEGORIES,
  type BoardCategoryValue,
} from "@/lib/community/labels";
import {
  charCount,
  previewModeration,
  type TagRef,
} from "@/lib/community/rules";
import type { EvidenceSnapshot } from "@/lib/community/evidence";
import type { Failure } from "@/lib/community/result";
import { EvidenceCard } from "./EvidenceCard";
import { EvidencePicker, type PickerPlayer } from "./EvidencePicker";
import { ActionError } from "./Interactive";
import { formatCount } from "./format";
import { CrestImgView } from "./client-parts";

export interface TagOptionClub {
  id: number;
  nameKo: string;
  shortName: string;
}
export interface TagOptionPlayer extends PickerPlayer {
  clubId: number | null;
}

type Tag =
  | { type: "player"; id: number; name: string }
  | { type: "club"; id: number; name: string; shortName: string };
type Card = Pick<
  EvidenceSnapshot,
  | "playerId"
  | "metricKey"
  | "playerName"
  | "label"
  | "display"
  | "percentile"
  | "poolMeanDisplay"
  | "poolDescription"
  | "poolSize"
  | "minutes"
  | "lowSample"
  | "ratingWithheld"
  | "asOf"
>;

export interface EditorInitial {
  postId: number;
  category: BoardCategoryValue | null;
  title: string;
  body: string;
  tags: Tag[];
  evidence: Card[];
  officialLinks: string[];
}

const FIELD_ORDER = [
  "category",
  "title",
  "tags",
  "body",
  "evidence",
  "officialLinks",
  "agreeRules",
];

export function PostEditor({
  kind,
  clubs,
  players,
  initial,
  takenDownCrests,
}: {
  kind: "board" | "note";
  clubs: TagOptionClub[];
  players: TagOptionPlayer[];
  initial?: EditorInitial;
  /** 운영자가 먼저 내린 엠블럼의 구단 약칭 (그 구단 태그는 엠블럼 없이) */
  takenDownCrests?: readonly string[];
}) {
  const uid = useId();
  const router = useRouter();
  const [category, setCategory] = useState<BoardCategoryValue | null>(
    initial?.category ?? (kind === "board" ? "discussion" : null),
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [tags, setTags] = useState<Tag[]>(initial?.tags ?? []);
  const [tagQuery, setTagQuery] = useState("");
  const [cards, setCards] = useState<Card[]>(initial?.evidence ?? []);
  const [pickerOpen, setPickerOpen] = useState(kind === "note");
  const [links, setLinks] = useState<string[]>(
    initial?.officialLinks.length ? initial.officialLinks : [""],
  );
  const [agree, setAgree] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const bodyMax = kind === "note" ? L.noteBodyMax : L.boardBodyMax;
  const cleanLinks = links.map((l) => l.trim()).filter(Boolean);
  // 규칙 검사는 가볍다(정규식 몇 개) — 매번 다시 계산해도 된다
  const preview = previewModeration({ title, body, officialLinks: cleanLinks });
  const fieldErrors = failure?.fieldErrors ?? {};
  const clubName = useMemo(
    () => new Map(clubs.map((c) => [c.id, c.nameKo])),
    [clubs],
  );

  const tagMatches = useMemo(() => {
    const s = tagQuery.trim().toLowerCase();
    if (!s) return [] as Tag[];
    const cl: Tag[] = clubs
      .filter(
        (c) =>
          c.nameKo.toLowerCase().includes(s) || c.shortName.toLowerCase() === s,
      )
      .map((c) => ({
        type: "club",
        id: c.id,
        name: c.nameKo,
        shortName: c.shortName,
      }));
    const pl: Tag[] = players
      .filter(
        (p) =>
          (p.nameKo ?? "").toLowerCase().includes(s) ||
          p.nameEn.toLowerCase().includes(s),
      )
      .slice(0, 8)
      .map((p) => ({ type: "player", id: p.id, name: p.nameKo ?? p.nameEn }));
    return [...cl, ...pl]
      .filter((t) => !tags.some((x) => x.type === t.type && x.id === t.id))
      .slice(0, 10);
  }, [tagQuery, clubs, players, tags]);

  function addTag(t: Tag) {
    if (tags.length >= L.tagsMax) return;
    setTags([...tags, t]);
    setTagQuery("");
    document.getElementById(`${uid}-tag`)?.focus();
  }

  function attach(s: EvidenceSnapshot) {
    setCards((cs) =>
      cs.some((c) => c.playerId === s.playerId && c.metricKey === s.metricKey)
        ? cs
        : [...cs, s],
    );
  }

  function focusFirstError(errs: Record<string, string>) {
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first)
      (
        formRef.current?.querySelector(
          `[data-field="${first}"]`,
        ) as HTMLElement | null
      )?.focus();
  }

  function submit() {
    const tagRefs: TagRef[] = tags.map((t) =>
      t.type === "player"
        ? { type: "player", playerId: t.id }
        : { type: "club", clubId: t.id },
    );
    const input = {
      kind,
      ...(kind === "board" ? { category } : {}),
      title,
      body,
      tags: tagRefs,
      evidence: cards.map((c) => ({
        playerId: c.playerId,
        metricKey: c.metricKey,
      })),
      officialLinks: cleanLinks,
      agreeRules: agree as true,
    };
    start(async () => {
      const res = initial
        ? await updatePostAction(initial.postId, input)
        : await createPostAction(input);
      if (res.ok) {
        router.push(`/board/posts/${res.data.postId}`);
        return;
      }
      setFailure(res);
      focusFirstError(res.fieldErrors ?? {});
    });
  }

  const err = (k: string) =>
    fieldErrors[k] ? (
      <p id={`${uid}-${k}-err`} className="cm-err">
        {fieldErrors[k]}
      </p>
    ) : null;

  return (
    <form
      ref={formRef}
      className="mt-5"
      noValidate
      aria-label={kind === "note" ? "노트 쓰기" : "글쓰기"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) submit();
      }}
    >
      {kind === "board" ? (
        <fieldset className="cm-field m-0 border-0 p-0">
          <legend className="mb-1.5 text-[14px] font-bold">
            분류<span className="cm-req">필수</span>
          </legend>
          <div className="cm-seg">
            {BOARD_CATEGORIES.map((c, i) => (
              <label
                key={c.value}
                className="inline-flex min-h-11 cursor-pointer items-center px-3.5 text-[14px] text-ink-muted has-[:checked]:bg-tile2 has-[:checked]:font-bold has-[:checked]:text-ink has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent"
              >
                <input
                  type="radio"
                  name={`${uid}-cat`}
                  className="sr-only"
                  checked={category === c.value}
                  onChange={() => setCategory(c.value)}
                  data-field={i === 0 ? "category" : undefined}
                />
                {c.label}
              </label>
            ))}
          </div>
          <span className="hint">
            이적설 이야기는 토론에 써 주세요. 공식 발표로 확인된 소식은 이슈
            모음에 정리됩니다.
          </span>
          {err("category")}
        </fieldset>
      ) : null}

      <div className="cm-field">
        <label htmlFor={`${uid}-title`}>
          제목<span className="cm-req">필수</span>
        </label>
        <input
          id={`${uid}-title`}
          data-field="title"
          className="cm-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={L.titleMax * 2}
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={`${uid}-title-count${fieldErrors.title ? ` ${uid}-title-err` : ""}`}
        />
        <span id={`${uid}-title-count`} className="cm-count">
          {charCount(title)} / {L.titleMax}자
        </span>
        {err("title")}
      </div>

      <div className="cm-field">
        <label htmlFor={`${uid}-tag`}>
          선수·구단 태그<span className="cm-opt">최대 {L.tagsMax}개</span>
        </label>
        {tags.length ? (
          <ul className="cm-chips" aria-label="붙인 태그">
            {tags.map((t) => (
              <li key={`${t.type}-${t.id}`}>
                <span className="cm-chip">
                  <span className="k">
                    {t.type === "player" ? "선수" : "구단"}
                  </span>
                  {t.type === "club" ? (
                    <CrestImgView
                      shortName={t.shortName}
                      takenDown={takenDownCrests}
                    />
                  ) : null}
                  {t.name}
                  <button
                    type="button"
                    className="-mr-2 inline-flex min-h-11 min-w-9 cursor-pointer items-center justify-center border-0 bg-transparent text-ink-muted hover:text-ink"
                    aria-label={`${t.name} 태그 빼기`}
                    onClick={() =>
                      setTags(
                        tags.filter(
                          (x) => !(x.type === t.type && x.id === t.id),
                        ),
                      )
                    }
                  >
                    ×
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <input
          id={`${uid}-tag`}
          data-field="tags"
          className="cm-input"
          placeholder={
            tags.length >= L.tagsMax
              ? "태그를 다 붙였습니다"
              : "선수·구단 이름을 쳐서 고르기"
          }
          disabled={tags.length >= L.tagsMax}
          value={tagQuery}
          onChange={(e) => setTagQuery(e.target.value)}
          autoComplete="off"
          aria-describedby={`${uid}-tag-hint`}
        />
        {tagMatches.length ? (
          <ul
            className="m-0 flex list-none flex-wrap gap-1.5 p-0"
            aria-label="태그 고르기"
          >
            {tagMatches.map((t) => (
              <li key={`${t.type}-${t.id}`}>
                <button
                  type="button"
                  className="cm-btn sm ghost"
                  onClick={() => addTag(t)}
                >
                  + {t.type === "player" ? "선수" : "구단"} {t.name}
                  {t.type === "player" ? (
                    <span className="text-[12px] font-normal text-ink-muted">
                      {" "}
                      {clubName.get(
                        players.find((p) => p.id === t.id)?.clubId ?? -1,
                      ) ?? ""}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <span id={`${uid}-tag-hint`} className="hint">
          빅6 1군 선수와 구단만 고를 수 있어요. 태그는 선수 페이지의 &quot;팬
          토론&quot; 칸과 이어집니다.
        </span>
        {err("tags")}
      </div>

      <div className="cm-field">
        <label htmlFor={`${uid}-body`}>
          {kind === "note" ? "본문" : "내용"}
          <span className="cm-req">필수</span>
        </label>
        <textarea
          id={`${uid}-body`}
          data-field="body"
          className="cm-input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-invalid={fieldErrors.body ? true : undefined}
          aria-describedby={`${uid}-body-count${fieldErrors.body ? ` ${uid}-body-err` : ""}`}
          placeholder={
            kind === "note"
              ? "주장을 쓰고, 주장마다 아래 근거 카드를 붙여 주세요."
              : "플레이와 기록 이야기를 남겨 주세요."
          }
        />
        <span id={`${uid}-body-count`} className="cm-count">
          {formatCount(charCount(body))} / {formatCount(bodyMax)}자
        </span>
        {err("body")}
      </div>

      <div className="cm-field" data-field="evidence" tabIndex={-1}>
        <span className="fl">
          근거 카드
          <span className="cm-opt">
            {kind === "note"
              ? '선택, 붙이면 "분석"'
              : '선택 — 붙이면 "분석" 라벨'}{" "}
            · 최대 {L.evidencePerPost}개
          </span>
        </span>
        {cards.map((c, i) => (
          <EvidenceCard
            key={`${c.playerId}:${c.metricKey}`}
            card={c}
            index={i}
            fixedNote="올리는 순간의 수치로 고정"
            action={
              <button
                type="button"
                className="cm-btn sm line"
                onClick={() => setCards(cards.filter((x) => x !== c))}
                aria-label={`근거${i + 1} 빼기`}
              >
                빼기
              </button>
            }
          />
        ))}
        {pickerOpen ? (
          <EvidencePicker
            players={players}
            attached={new Set(cards.map((c) => `${c.playerId}:${c.metricKey}`))}
            onAttach={attach}
            max={L.evidencePerPost}
            onClose={kind === "board" ? () => setPickerOpen(false) : undefined}
          />
        ) : (
          <button
            type="button"
            className="cm-btn sm ghost self-start"
            onClick={() => setPickerOpen(true)}
          >
            + 근거 카드
          </button>
        )}
        {err("evidence")}
      </div>

      <div className="cm-field" data-field="officialLinks" tabIndex={-1}>
        <span className="fl">
          공식 출처 링크
          <span className="cm-opt">선택, 최대 {L.officialLinksMax}개</span>
        </span>
        {links.map((l, i) => (
          <div key={i} className="flex gap-2">
            <label htmlFor={`${uid}-link-${i}`} className="sr-only">
              공식 출처 링크 {i + 1}
            </label>
            <input
              id={`${uid}-link-${i}`}
              className="cm-input"
              type="url"
              inputMode="url"
              placeholder="https://www.arsenal.com/..."
              value={l}
              onChange={(e) =>
                setLinks(links.map((x, j) => (j === i ? e.target.value : x)))
              }
            />
            {links.length > 1 ? (
              <button
                type="button"
                className="cm-btn sm line"
                aria-label={`링크 ${i + 1} 빼기`}
                onClick={() => setLinks(links.filter((_, j) => j !== i))}
              >
                빼기
              </button>
            ) : null}
          </div>
        ))}
        {links.length < L.officialLinksMax ? (
          <button
            type="button"
            className="cm-btn sm line self-start"
            onClick={() => setLinks([...links, ""])}
          >
            + 링크 칸 더하기
          </button>
        ) : null}
        <span className="hint">
          구단·리그·대회 공식 사이트만 근거로 인정해요. 기사는 링크만, 본문
          복사는 안 됩니다.
        </span>
        {err("officialLinks")}
      </div>

      {preview.blocked ? (
        <p className="cm-warnbox mb-2" role="status">
          <b>올릴 수 없습니다.</b> {preview.blocked.message}
        </p>
      ) : null}
      {preview.warnings.map((w) => (
        <p
          key={w.kind}
          className="cm-warnbox mb-2"
          role="status"
          data-testid={`warn-${w.kind}`}
        >
          <b>올리기 전에 확인해 주세요.</b>{" "}
          {w.words?.length ? `"${w.words.join('", "')}" — ` : ""}
          {w.message}
        </p>
      ))}
      {kind === "note" || cards.length ? (
        <p className={cards.length ? "cm-okbox mb-2" : "cm-note mb-2"}>
          근거 카드 {cards.length}개 ·{" "}
          {cards.length
            ? '이 글은 "분석"으로 올라갑니다.'
            : '근거가 0개면 "의견" 라벨이 붙어요.'}
        </p>
      ) : null}

      <label className="cm-check mt-2">
        <input
          type="checkbox"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
          data-field="agreeRules"
          aria-invalid={fieldErrors.agreeRules ? true : undefined}
        />
        <span>
          게시판 규칙(인격 비하·찌라시·배팅 광고·개인정보 금지)을 읽었습니다
        </span>
      </label>
      {err("agreeRules")}

      <ActionError failure={failure} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="submit"
          className="cm-btn"
          disabled={pending || Boolean(preview.blocked)}
        >
          {pending ? "올리는 중…" : initial ? "고친 내용 올리기" : "올리기"}
        </button>
        <button
          type="button"
          className="cm-btn ghost"
          onClick={() => router.back()}
        >
          취소
        </button>
      </div>
    </form>
  );
}
