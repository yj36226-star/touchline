// 위키미디어 커먼즈 사진 주소 (순수 함수).
// 사진은 next/image 최적화 서버를 거치지 않고 브라우저가 커먼즈 썸네일을 바로 받는다(next.config images.unoptimized).
// 최적화 서버가 여러 페이지의 원본을 한꺼번에 받으러 가면 upload.wikimedia.org 가 429 를 돌려줬다.
// 커먼즈가 미리 만들어 두는 표준 폭 썸네일만 요청해 커먼즈 CDN 캐시를 타게 한다.

/** 커먼즈 사진 호스트 (CLAUDE.md 2장 사진 규칙: 커먼즈 파일만) */
const COMMONS_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);

/**
 * 커먼즈 표준 썸네일 폭 (위키미디어가 미리 만들어 캐시하는 단계).
 * 이 밖의 폭은 요청 때마다 새로 만들어야 해 느리고 요청 제한에 걸리기 쉽다.
 */
export const COMMONS_THUMB_WIDTHS = [120, 250, 330, 500] as const;
export type CommonsThumbWidth = (typeof COMMONS_THUMB_WIDTHS)[number];

/**
 * 커먼즈 원본이 넓은 경기장 사진이라 표준 썸네일(500px)로는 선수가 너무 작게 나오는 경우,
 * 원본(CC0 등 자유 라이선스)에서 선수 부분만 크게 잘라 /public/players 에 둔 파일로 바꿔 쓴다.
 * DB(Photo)에는 커먼즈 주소·촬영자·라이선스를 그대로 두고, 화면에 줄 주소만 바꾼다. 키는 커먼즈 파일명(주소에 들어 있는 그대로).
 */
const CROPPED_LOCAL: Record<string, string> = {
  "Florian_Wirtz_04012026_%284%29.jpg": "/players/florian-wirtz.jpg",
};
const THUMB_PATH = /^(\/wikipedia\/commons\/thumb\/.+\/)(\d+)px-([^/]+)$/;

/**
 * 화면에 쓸 사진 주소. 커먼즈 주소가 아니면 null (→ 이니셜 아바타).
 * - 썸네일 주소(…/thumb/…/500px-파일)는 요청 폭이 더 작을 때만 그 폭으로 바꾼다(원본보다 크게 요청하지 않는다).
 * - 원본 주소(썸네일이 아닌 것)는 DB 에 저장할 때 이미 작은 원본이라 그대로 쓴다.
 */
export function commonsImageSrc(
  url: string | null | undefined,
  width: CommonsThumbWidth,
): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (
    u.protocol !== "https:" ||
    !COMMONS_HOSTS.has(u.hostname) ||
    !u.pathname.startsWith("/wikipedia/commons/")
  )
    return null;
  const m = THUMB_PATH.exec(u.pathname);
  const local =
    CROPPED_LOCAL[m ? m[3] : u.pathname.slice(u.pathname.lastIndexOf("/") + 1)];
  if (local) return local;
  if (m) {
    const current = Number(m[2]);
    if (width < current) u.pathname = `${m[1]}${width}px-${m[3]}`;
  }
  u.search = "";
  u.hash = "";
  return u.toString();
}
