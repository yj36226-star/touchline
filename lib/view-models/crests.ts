// 구단 엠블럼 찾기 (2026-12-05 사용자 결정: 구단 엠블럼 허용, 리그 로고 금지).
// content/crests/crests.json(data 담당 기록)을 빌드 때 읽어 약칭 → 저장소 안 이미지 경로로 찾는다.
// enabled 가 false(삭제 요청 등으로 내림)이거나 기록이 없으면 null → 화면은 색상 칩으로 대체한다.
import crests from "@/content/crests/crests.json";

interface CrestEntry {
  shortName: string;
  enabled: boolean;
  file: string;
}

const MAP = new Map<string, string>(
  (crests as { entries: CrestEntry[] }).entries
    .filter((e) => e.enabled && typeof e.file === "string" && e.file.startsWith("/crests/"))
    .map((e) => [e.shortName, e.file]),
);

/** 약칭(ARS 등)으로 엠블럼 이미지 경로를 찾는다. 없으면 null */
export function crestPath(shortName: string): string | null {
  return MAP.get(shortName) ?? null;
}
