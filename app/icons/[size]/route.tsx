// PWA 아이콘 PNG (192·512). 이미지 파일 대신 빌드 때 그린다. 구단·리그 로고는 쓰지 않는다.
// 서비스 이름 Touchline 의 T + 흰 석회선 (2026-12-05 사용자 요청: 영어 이름·로고).
import { ImageResponse } from "next/og";

const SIZES = [192, 512] as const;

export function generateStaticParams() {
  return SIZES.map((s) => ({ size: String(s) }));
}

export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size: raw } = await ctx.params;
  const size = SIZES.find((s) => String(s) === raw);
  if (!size) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    (
      <div
        style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0A101D" }}
      >
        {/* 머리 로고(TOUCHLINE + 흰 석회선)를 줄인 표시: 굵은 T 와 그 아래 흰 선 */}
        {/* 굵은 T (글꼴 파일 없이 도형으로) */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", width: size * 0.4, height: size * 0.11, background: "#EEF2F8" }} />
          <div style={{ display: "flex", width: size * 0.13, height: size * 0.38, background: "#EEF2F8" }} />
        </div>
        <div style={{ display: "flex", width: size * 0.5, height: Math.max(3, Math.round(size * 0.035)), marginTop: size * 0.06, background: "#EEF2F8" }} />
      </div>
    ),
    { width: size, height: size },
  );
}
