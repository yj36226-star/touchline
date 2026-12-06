// 게시판·운영자 화면 문구 (Phase 9). 시안(docs/design/variants/board·admin) 문구 그대로.
// 순수 상수: 클라이언트 컴포넌트에서도 써도 된다.

export const REPORT_REASONS = [
  {
    value: "rumor",
    // 2026-12-06: 이적설 이야기는 허용. 사실처럼 꾸민 거짓 정보만 신고 사유로 남긴다 (값 rumor 는 DB 호환 위해 유지)
    label: "찌라시·거짓 소문",
    desc: "근거 없는 사생활 찌라시, 사실처럼 꾸민 거짓 이야기 (이적설 이야기 자체는 괜찮아요)",
  },
  {
    value: "abuse",
    label: "선수·사람 비하",
    desc: "인격·외모·출신을 깎아내림",
  },
  { value: "privacy", label: "사생활 침해", desc: "가족·연애·경기 밖 개인 일" },
  {
    value: "spam",
    label: "광고·배팅·도배",
    desc: "배팅 사이트, 홍보 링크, 같은 글 반복",
  },
  {
    value: "personal_info",
    label: "개인정보 노출",
    desc: "전화번호·주소·실명 등. 접수 즉시 임시로 가림",
  },
  { value: "other", label: "기타", desc: "직접 적기" },
] as const;
export type ReportReasonValue = (typeof REPORT_REASONS)[number]["value"];

export const BOARD_CATEGORIES = [
  { value: "discussion", label: "토론" },
  { value: "question", label: "질문" },
  { value: "column", label: "칼럼" },
] as const;
export type BoardCategoryValue = (typeof BOARD_CATEGORIES)[number]["value"];

export const POST_KIND_LABELS = {
  board: "태그 토론판",
  note: "분석 노트",
} as const;
export const POST_LABELS = { opinion: "의견", analysis: "분석" } as const;

export const HIDDEN_REASONS = [
  "transfer_rumor_unverified",
  "reports_threshold",
  "personal_info_report",
  "admin",
] as const;
export type HiddenReason = (typeof HIDDEN_REASONS)[number];

export const HIDDEN_REASON_LABELS: Record<HiddenReason, string> = {
  transfer_rumor_unverified: "공식 발표 링크 없는 이적설 — 운영자 확인 중",
  reports_threshold: "신고가 쌓여 가려짐 — 운영자 확인 중",
  personal_info_report: "개인정보 노출 신고로 임시 가림",
  admin: "운영자가 가림",
};

export const CONTACT_STATUS_LABELS = {
  received: "새 문의",
  reviewing: "확인 중",
  replied: "답장함",
  done: "종결",
} as const;
export type ContactStatusValue = keyof typeof CONTACT_STATUS_LABELS;

export const REPORT_DECISIONS = [
  { value: "keep", label: "그대로 두기", desc: "가림 풀기" },
  { value: "keep_hidden", label: "가림 유지", desc: "글쓴이에게 사유 알림" },
  { value: "delete", label: "지우기", desc: "" },
  { value: "delete_suspend", label: "지우고 7일 글쓰기 정지", desc: "" },
] as const;
export type ReportDecision = (typeof REPORT_DECISIONS)[number]["value"];

export const EVIDENCE_VERDICT_LABELS = {
  sufficient: "근거 충분",
  insufficient: "근거 부족",
} as const;

/** 팬 평점 옆에 늘 붙이는 문장 */
export const FAN_RATING_NOTE =
  "팬 평점은 팬 투표 평균이며 터치라인 분석이 아닙니다";

export function hiddenReasonLabel(
  reason: string | null | undefined,
): string | null {
  if (!reason) return null;
  return (
    (HIDDEN_REASON_LABELS as Record<string, string>)[reason] ?? "가려진 글"
  );
}
