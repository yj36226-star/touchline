"use client";
// 밤/낮 화면 전환 (2026-12-07 사용자 승인 시안 docs/design/variants/broadcast). 선택은 이 브라우저의 localStorage 에만 둔다(서버로 보내지 않음).
// 첫 그림 전에 맞는 테마를 입히는 일은 layout.tsx 의 짧은 인라인 스크립트가 한다. 여기서는 클릭만 처리하고,
// 어느 글을 보일지는 CSS(html[data-theme])가 정해서 서버·브라우저 글이 어긋나지 않는다.
export const THEME_KEY = "tl-theme";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "day" ? "night" : "day";
    root.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // 저장이 막힌 브라우저(사생활 보호 모드 등): 이번 방문에서만 바뀐다
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="밤·낮 화면 바꾸기"
      className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border-2 border-line bg-card px-3 text-[14px] font-bold text-ink hover:border-accent"
    >
      <span aria-hidden="true" className="theme-to-day">
        ☀<span className="hidden xl:inline"> 낮 화면으로</span>
      </span>
      <span aria-hidden="true" className="theme-to-night">
        ☾<span className="hidden xl:inline"> 밤 화면으로</span>
      </span>
    </button>
  );
}
