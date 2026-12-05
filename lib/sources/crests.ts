// 구단 엠블럼 (Phase 4d, 2026-12-05 사용자 결정: 구단 엠블럼 허용, 리그 로고 금지, 무료 출처만).
// 출처 우선순위: ① 위키데이터 P154 → 위키미디어 커먼즈 파일(허용 라이선스만)
//               ② 프리미어리그가 FPL 용으로 공개하는 구단 배지 이미지(bootstrap-static teams 의 code 로 만드는 고정 주소)
// 웹페이지 HTML 을 받아 파싱하지 않는다. 정해진 이미지 주소만 받는다 (CLAUDE.md 3장).
// 받은 이미지는 public/crests/ 에 저장하고 화면은 그 파일만 쓴다 (방문자 접속이 외부로 나가지 않게).

/** 프리미어리그 공개 배지 이미지 주소. code 는 FPL bootstrap-static teams[].code (id 가 아님) */
export const PL_BADGE_BASE = "https://resources.premierleague.com/premierleague/badges";

export function plBadgeUrl(teamCode: number, kind: "svg" | "png"): string {
  if (!Number.isInteger(teamCode) || teamCode <= 0) throw new Error(`잘못된 FPL 구단 code: ${teamCode}`);
  return kind === "svg" ? `${PL_BADGE_BASE}/t${teamCode}.svg` : `${PL_BADGE_BASE}/100/t${teamCode}.png`;
}

export const PL_BADGE_SOURCE_NAME = "프리미어리그 공개 구단 배지 이미지 (FPL)";
export const COMMONS_SOURCE_NAME = "위키미디어 커먼즈 (위키데이터 P154)";

/** 엠블럼 파일 최대 크기. 프리미어리그 SVG 는 10~40KB 정도 */
export const CREST_MAX_BYTES = 512 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** 내용으로 형식을 판별한다 (서버가 알려 주는 content-type 만 믿지 않는다). */
export function sniffImageType(bytes: Uint8Array): "svg" | "png" | null {
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return "png";
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 2048)).replace(/^﻿/, "");
  if (/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return "svg";
  return null;
}

/**
 * SVG 안전 검사. public/ 에서 같은 출처로 서비스되므로 주소를 직접 열면 SVG 안의 스크립트가 우리 사이트 권한으로 돈다.
 * 스크립트·이벤트 속성·외부 참조·외부 문서 삽입이 하나라도 있으면 거부한다 (고쳐 쓰지 않고 PNG 로 대체).
 * 문제가 없으면 null, 있으면 이유.
 */
export function svgSafetyProblem(svg: string): string | null {
  const checks: [RegExp, string][] = [
    [/<script[\s>/]/i, "script 요소"],
    [/<foreignObject[\s>/]/i, "foreignObject 요소"],
    [/<(iframe|embed|object|audio|video|canvas)[\s>/]/i, "외부 문서 요소"],
    [/<!ENTITY/i, "ENTITY 선언"],
    [/\son[a-z]+\s*=/i, "이벤트 속성(on…)"],
    [/javascript:/i, "javascript: 주소"],
    [/@import/i, "@import"],
    [/url\(\s*['"]?(?!#)[^)]/i, "외부 url() 참조"],
  ];
  for (const [re, why] of checks) if (re.test(svg)) return why;
  // href·xlink:href 는 문서 안(#id)이나 이미지 data URI 만 허용
  for (const m of svg.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) {
    const v = m[1].trim();
    if (!(v.startsWith("#") || /^data:image\/(png|jpeg|gif);base64,/i.test(v))) return `외부 href (${v.slice(0, 60)})`;
  }
  return null;
}

/**
 * 엠블럼 모양인지(가로·세로 비가 1.4 이하). 커먼즈 P154 에는 구단 이름 글자가 옆에 붙은 가로형 로고가 올라와 있기도 하다
 * (예: 리버풀 "Logo Liverpool FC (2024).png" 520×199). 작은 칩 자리에 넣으면 알아볼 수 없어 엠블럼으로 쓰지 않는다.
 */
export const CREST_MAX_ASPECT = 1.4;

export function isCrestShape(width: number, height: number): boolean {
  if (!(width > 0 && height > 0)) return false;
  return Math.max(width, height) / Math.min(width, height) <= CREST_MAX_ASPECT;
}

/** 빅4 먼저, 나머지는 약칭 순 (작업 순서·보고 순서) */
export const BIG4_SHORT_NAMES = ["ARS", "CHE", "LIV", "MUN"] as const;

export function crestOrder(a: string, b: string): number {
  const ia = (BIG4_SHORT_NAMES as readonly string[]).indexOf(a);
  const ib = (BIG4_SHORT_NAMES as readonly string[]).indexOf(b);
  if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return a.localeCompare(b);
}
