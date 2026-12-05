"use client";
// "근거 모두 펼치기" 버튼 하나로 화면의 근거 펼침(<details data-evidence>)을 한꺼번에 열고 닫는다 (CLAUDE.md 11장, 시안 B).
// 근거가 있는 화면에서만 보인다. 본문이 스트리밍으로 늦게 붙어도 알아채도록 main 을 지켜본다.
// JS 가 없으면 버튼이 나오지 않고, 개별 "근거 보기"는 그대로 동작한다.
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const SELECTOR = "main details[data-evidence]";

export function ExpandAllEvidence() {
  const pathname = usePathname();
  const [has, setHas] = useState(false);
  const [open, setOpen] = useState(false);
  // 화면이 바뀌면 "펼침" 상태를 처음으로 되돌린다 (렌더 중 이전 값과 비교하는 방식, effect 안 setState 를 피함)
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const check = () => setHas(main.querySelector(SELECTOR.replace("main ", "")) !== null);
    check();
    const mo = new MutationObserver(check);
    mo.observe(main, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [pathname]);

  if (!has) return null;
  return (
    <button
      type="button"
      aria-pressed={open}
      onClick={() => {
        const next = !open;
        document.querySelectorAll<HTMLDetailsElement>(SELECTOR).forEach((d) => {
          d.open = next;
        });
        setOpen(next);
      }}
      className="inline-flex min-h-11 shrink-0 items-center rounded-[10px] bg-tile2 px-3.5 text-[14px] font-bold text-ink hover:bg-surface-hover"
    >
      {open ? "근거 모두 접기" : "근거 모두 펼치기"}
    </button>
  );
}
