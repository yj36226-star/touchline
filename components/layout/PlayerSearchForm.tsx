// 선수 검색. JS 없이 GET /players?q= 로 보낸다 (next/form 으로 클라이언트 이동).
import Form from "next/form";

export function PlayerSearchForm({ variant = "page", defaultValue }: { variant?: "header" | "page"; defaultValue?: string }) {
  const header = variant === "header";
  const inputId = header ? "site-search" : "page-search";
  return (
    <Form action="/players" role="search" className={header ? "w-full sm:w-auto sm:flex-[0_1_280px]" : "w-full max-w-[560px]"}>
      <label htmlFor={inputId} className="sr-only">
        선수 이름 검색
      </label>
      <div
        className={`flex h-11 items-center gap-2 rounded-[10px] px-3.5 ${header ? "bg-[#1C2738] text-white" : "border border-line bg-card text-ink"}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={header ? "#B8C0CC" : "#4A5565"} strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          id={inputId}
          name="q"
          type="search"
          defaultValue={defaultValue}
          placeholder="선수 이름 검색 (한글·영문)"
          autoComplete="off"
          maxLength={50}
          className={`h-full w-full min-w-0 border-0 bg-transparent text-[15px] outline-none ${header ? "placeholder:text-[#B8C0CC]" : "placeholder:text-ink-muted"}`}
        />
        <button type="submit" className={`h-9 shrink-0 rounded-md px-3 text-[14px] font-bold ${header ? "bg-white/10 text-white" : "bg-accent text-white"}`}>
          검색
        </button>
      </div>
    </Form>
  );
}
