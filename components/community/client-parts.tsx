// 게시판 화면 조각 중 클라이언트 컴포넌트에서도 쓰는 것 (DB 를 읽지 않는다). 서버 화면은 parts.tsx 를 쓴다.
// 본문은 HTML 로 그리지 않는다: lib/community/render.ts 의 글자·링크 조각만 React 텍스트·<a> 로 그린다.
import { LINK_REL, type TextSegment } from "@/lib/community/render";
import { crestPath } from "@/lib/view-models/crests";

export function TextBody({ segments }: { segments: TextSegment[] }) {
  return (
    <>
      {segments.map((s, i) => {
        if (s.type === "break") return <br key={i} />;
        if (s.type === "link")
          return (
            <a key={i} href={s.href} rel={LINK_REL} target="_blank">
              {s.text}
              <span className="sr-only"> (새 탭에서 열림)</span>
            </a>
          );
        return <span key={i}>{s.text}</span>;
      })}
    </>
  );
}

/** 구단 엠블럼. takenDown = 운영자가 먼저 내린 구단 약칭 목록 (그 구단은 그리지 않음) */
export function CrestImgView({
  shortName,
  size = 16,
  takenDown,
}: {
  shortName: string | null;
  size?: number;
  takenDown?: readonly string[];
}) {
  const src = shortName ? crestPath(shortName, takenDown) : null;
  if (!src) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[3px] bg-crest-plate p-[2px]"
      style={{ width: size + 4, height: size + 4 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 저장소 안 작은 SVG */}
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
