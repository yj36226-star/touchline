"use client";
// 지금 보는 비교 주소를 클립보드에 복사 (커뮤니티 공유용, 2026-12-07 선수비교 시안).
import { useState } from "react";

export function CopyLinkButton() {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setState("done");
    } catch {
      setState("fail");
    }
    window.setTimeout(() => setState("idle"), 2500);
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 items-center rounded-[10px] bg-accent px-4 text-[15px] font-bold text-on-accent hover:bg-accent-hover"
    >
      {state === "done"
        ? "복사했습니다"
        : state === "fail"
          ? "복사하지 못했습니다. 주소창을 복사해 주세요"
          : "이 비교 링크 복사"}
    </button>
  );
}
