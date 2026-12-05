// PWA 아이콘 PNG (192·512). 이미지 파일 대신 빌드 때 그린다. 구단·리그 로고는 쓰지 않는다.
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
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0E1726",
          color: "#FFFFFF",
          fontSize: size * 0.42,
          fontWeight: 700,
          letterSpacing: -size * 0.01,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: size * 0.66, height: size * 0.66, borderRadius: size * 0.33, border: `${Math.round(size * 0.05)}px solid #1D4ED8` }}>
          PL
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
