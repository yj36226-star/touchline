// 외부 링크 상수. 실시간 중계는 하지 않고 네이버 스포츠로 연결한다 (CLAUDE.md 1·2장).
// 링크가 살아 있는지는 qa 점검 항목 (주소가 바뀌면 여기만 고친다).
export const NAVER_EPL_SCHEDULE_URL = "https://m.sports.naver.com/wfootball/schedule/index?category=epl";

/** 한국 날짜(YYYY-MM-DD 기준) 하루의 UTC 범위 [from, to) */
export function kstDayRange(now: Date): { fromIso: string; toIso: string; label: string } {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth();
  const d = kst.getUTCDate();
  const from = new Date(Date.UTC(y, m, d) - 9 * 60 * 60 * 1000);
  const to = new Date(from.getTime() + 24 * 60 * 60 * 1000);
  return { fromIso: from.toISOString(), toIso: to.toISOString(), label: `${y}.${String(m + 1).padStart(2, "0")}.${String(d).padStart(2, "0")}` };
}
