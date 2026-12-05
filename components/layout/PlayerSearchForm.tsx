// 선수 검색. JS 없이 GET /players?q= 로 보낸다 (next/form 으로 클라이언트 이동).
// 모양 (시안 B): header = 머리 검색(타일색 입력 + 겹친 타일색 버튼),
// page = 타일 안 검색(바탕색 입력 + 파랑 버튼), hero = 홈 첫 타일의 큰 검색.
import Form from "next/form";

type Variant = "header" | "page" | "hero";

const BOX: Record<Variant, string> = {
  header: "h-11",
  page: "h-12 max-w-[560px]",
  hero: "h-14 max-w-[640px] sm:h-16",
};
const INPUT: Record<Variant, string> = {
  header: "bg-card px-3.5 text-[15px]",
  page: "bg-bg px-4 text-[16px]",
  hero: "bg-bg px-4 text-[17px] font-medium sm:px-5 sm:text-[20px]",
};
const BUTTON: Record<Variant, string> = {
  header: "bg-tile2 px-4 text-[15px] text-ink hover:bg-surface-hover",
  page: "bg-accent px-5 text-[15px] text-on-accent hover:bg-accent-hover",
  hero: "bg-accent px-5 text-[17px] text-on-accent hover:bg-accent-hover sm:px-7 sm:text-[18px]",
};

export function PlayerSearchForm({ variant = "page", defaultValue }: { variant?: Variant; defaultValue?: string }) {
  const inputId = variant === "header" ? "site-search" : variant === "hero" ? "hero-search" : "page-search";
  return (
    <Form action="/players" role="search" className="w-full">
      <label htmlFor={inputId} className="sr-only">
        선수 이름 검색
      </label>
      <div className={`flex w-full overflow-hidden rounded-[10px] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent focus-within:outline-solid ${BOX[variant]}`}>
        <input
          id={inputId}
          name="q"
          type="search"
          defaultValue={defaultValue}
          placeholder="선수 이름 (한글·영문)"
          autoComplete="off"
          maxLength={50}
          className={`h-full w-full min-w-0 border-0 text-ink outline-none focus-visible:outline-none ${INPUT[variant]}`}
        />
        <button type="submit" className={`h-full shrink-0 whitespace-nowrap font-bold ${BUTTON[variant]}`}>
          검색
        </button>
      </div>
    </Form>
  );
}
