// 게시판·운영자 화면 표시용 순수 함수 (Phase 9). 현재 시각은 인자로 받는다(서버 컴포넌트가 넘긴다).
// 날짜는 한국 시간(Asia/Seoul) 기준. 클라이언트 컴포넌트에서도 쓸 수 있다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");

function kst(date: Date) {
  const k = new Date(date.getTime() + KST_OFFSET_MS);
  return { y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate(), h: k.getUTCHours(), mi: k.getUTCMinutes() };
}

/** "2026.12.05 09:12" */
export function formatDateTime(date: Date): string {
  const p = kst(date);
  return `${p.y}.${pad(p.m)}.${pad(p.d)} ${pad(p.h)}:${pad(p.mi)}`;
}

/** "2026.12.05" */
export function formatDay(date: Date): string {
  const p = kst(date);
  return `${p.y}.${pad(p.m)}.${pad(p.d)}`;
}

/** "12.05 09:12" */
export function formatShortDateTime(date: Date): string {
  const p = kst(date);
  return `${pad(p.m)}.${pad(p.d)} ${pad(p.h)}:${pad(p.mi)}`;
}

/** "방금 전" · "12분 전" · "3시간 전" · "2일 전" · 7일 넘으면 날짜 */
export function relativeTime(date: Date, now: Date): string {
  const diff = now.getTime() - date.getTime();
  if (diff < 60_000) return "방금 전";
  const min = Math.floor(diff / 60_000);
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}일 전`;
  return formatDay(date);
}

/** 남은 시간 "61시간 남음" · "40분 남음" */
export function remainingText(until: Date, now: Date): string {
  const diff = until.getTime() - now.getTime();
  if (diff <= 0) return "마감";
  const min = Math.ceil(diff / 60_000);
  if (min < 60) return `${min}분 남음`;
  return `${Math.floor(min / 60)}시간 남음`;
}

/** 1234 → "1,234" */
export const formatCount = (n: number) => n.toLocaleString("ko-KR");

/** 백분위 → "상위 5%" / "하위 4%" (50 이상이면 상위) */
export function percentileText(p: number | null): string | null {
  if (p === null || !Number.isFinite(p)) return null;
  const r = Math.round(p);
  if (r >= 50) return `상위 ${Math.max(1, 100 - r)}%`;
  return `하위 ${Math.max(1, r)}%`;
}

/** 닉네임 첫 글자 (아바타) */
export function initialOf(name: string | null | undefined): string {
  const first = Array.from((name ?? "").trim())[0];
  return first ? first.toUpperCase() : "?";
}

/** 글 목록 글쓴이 표시 */
export function authorName(author: { nickname: string } | { admin: true } | { withdrawn: true } | null): string {
  if (!author) return "알 수 없음";
  if ("admin" in author) return "운영자";
  if ("withdrawn" in author) return "탈퇴 회원";
  return author.nickname;
}

/** 주소 쿼리의 양의 정수 (아니면 null) */
export function positiveInt(v: string | string[] | undefined | null): number | null {
  const s = Array.isArray(v) ? v[0] : v;
  if (!s || !/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** 주소 쿼리 값이 허용 목록 안이면 그 값, 아니면 기본값 */
export function pickParam<T extends string>(v: string | string[] | undefined, allowed: readonly T[], fallback: T): T {
  const s = Array.isArray(v) ? v[0] : v;
  return allowed.includes(s as T) ? (s as T) : fallback;
}

/** 로그인 뒤 돌아갈 주소: 사이트 안 경로만 (외부 주소·"//"·운영자 화면은 막는다) */
export function safeNextPath(v: unknown): string {
  if (typeof v !== "string" || v.length > 300) return "/board";
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\") || v.startsWith("/admin")) return "/board";
  if (/[\u0000-\u001f]/.test(v)) return "/board";
  return v;
}
