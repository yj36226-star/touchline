"use client";
// 선수 비교의 선수 고르기: 이름(한글·영문)·구단으로 바로 찾는 검색 칸 (2026-12-06 사용자 요청).
// 칸을 비우고 누르면 최근 고른 선수를 먼저 보여 준다(이 브라우저에만 저장).
// 고르면 바로 비교 화면을 다시 불러온다(첫 번째 선수를 바꾸면 두 번째 목록이 같은 포지션으로 좁혀지므로).
import {
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type {
  CompareOption,
  CompareOptionGroup,
} from "@/lib/view-models/compare";
import { normalizeQuery } from "@/lib/view-models/search";
import {
  parseRecentPlayers,
  playersSnapshot,
  rememberPlayer,
  serverSnapshot,
  subscribe,
} from "./compareHistory";

type Item = CompareOption & { club: string };

const MAX_RESULTS = 30;

export function PlayerSearchSelect({
  id,
  name,
  label,
  mark,
  groups,
  value,
  note,
}: {
  id: string;
  name: string;
  label: string;
  mark: ReactNode;
  groups: CompareOptionGroup[];
  value: string | null;
  note?: string | null;
}) {
  const items = useMemo<Item[]>(
    () =>
      groups.flatMap((g) => g.options.map((o) => ({ ...o, club: g.label }))),
    [groups],
  );
  const selectedItem = items.find((i) => i.slug === value) ?? null;
  const [query, setQuery] = useState(selectedItem?.name ?? "");
  const [slug, setSlug] = useState(selectedItem?.slug ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const recentRaw = useSyncExternalStore(
    subscribe,
    playersSnapshot,
    serverSnapshot,
  );

  const typed =
    query.trim() !== "" &&
    query !== (items.find((i) => i.slug === slug)?.name ?? "");
  const { results, showingRecent } = useMemo(() => {
    if (typed) {
      const q = normalizeQuery(query.slice(0, 50));
      const hit = items.filter((i) =>
        [i.name, i.nameEn, i.slug, i.club].some((f) =>
          normalizeQuery(f).includes(q),
        ),
      );
      return { results: hit.slice(0, MAX_RESULTS), showingRecent: false };
    }
    const recent = parseRecentPlayers(recentRaw)
      .map((s) => items.find((i) => i.slug === s))
      .filter((i): i is Item => !!i);
    return recent.length
      ? { results: recent, showingRecent: true }
      : { results: items.slice(0, MAX_RESULTS), showingRecent: false };
  }, [typed, query, items, recentRaw]);

  function choose(item: Item) {
    setSlug(item.slug);
    setQuery(item.name);
    setOpen(false);
    rememberPlayer(item.slug);
    const input = hiddenRef.current;
    if (input) {
      input.value = item.slug;
      input.form?.requestSubmit();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (open && results[active]) {
        e.preventDefault();
        choose(results[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const activeId =
    open && results[active] ? `${listId}-${results[active].slug}` : undefined;

  return (
    <div className="relative flex min-w-0 flex-1 basis-[240px] flex-col gap-1.5">
      <label
        htmlFor={id}
        className="flex items-center gap-2 text-[14px] font-bold"
      >
        {mark}
        {label}
      </label>
      <input type="hidden" name={name} value={slug} ref={hiddenRef} readOnly />
      <input
        id={id}
        type="search"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-describedby={note ? `${id}-note` : undefined}
        placeholder="선수 이름(한글·영문)이나 구단"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          if (e.target.value === "") setSlug("");
        }}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="h-11 w-full min-w-0 rounded-[10px] border border-line bg-card px-3 text-[15px] text-ink placeholder:text-ink-muted"
      />
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} 후보`}
          className="absolute top-full right-0 left-0 z-20 mt-1 max-h-[320px] overflow-y-auto rounded-[10px] border border-line bg-tile2 p-1 shadow-lg"
        >
          {showingRecent ? (
            <li
              role="presentation"
              className="px-3 pt-2 pb-1 text-[12px] font-bold text-ink-muted"
            >
              최근 고른 선수
            </li>
          ) : null}
          {results.length === 0 ? (
            <li
              role="presentation"
              className="px-3 py-3 text-[14px] text-ink-muted"
            >
              찾는 선수가 없습니다
            </li>
          ) : (
            results.map((r, i) => (
              <li
                key={r.slug}
                id={`${listId}-${r.slug}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(r)}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-[15px] ${i === active ? "bg-surface-hover text-ink" : "text-ink"}`}
              >
                <span className="truncate font-bold">{r.name}</span>
                <span className="shrink-0 text-[13px] text-ink-muted">
                  {r.club} · {r.positionLabel}
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
      {note ? (
        <p id={`${id}-note`} className="m-0 text-[12px] text-ink-muted">
          {note}
        </p>
      ) : null}
    </div>
  );
}
