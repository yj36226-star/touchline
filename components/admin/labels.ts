// 운영자 화면 문구 (Phase 9).
export const TARGET_NAME = { post: "글", comment: "댓글", rating: "한 줄 평" } as const;
export const BOARD_NAME = { board: "태그 토론판", note: "분석 노트", rating: "경기 후 평점" } as const;
export const POST_STATUS = { public: "공개", hidden: "가림", deleted: "지움" } as const;

/** SourceLog.source → 이름·주기 (CLAUDE.md 4·10장) */
export const SOURCE_LABELS: Record<string, { name: string; cycle: string }> = {
  fpl: { name: "FPL 공개 데이터", cycle: "전체 목록 하루 1회 · 경기 후 2~4시간" },
  wikidata: { name: "위키데이터", cycle: "주 1회" },
  commons: { name: "위키미디어 커먼즈", cycle: "주 1회" },
  "api-football": { name: "API-Football 보충", cycle: "하루 예산 안에서" },
  "football-data": { name: "football-data.org", cycle: "일정·순위 보조" },
};

/** 처리 기록 action → 우리말 */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  auto_hide_rumor: "자동 가림 · 이적설",
  auto_hide_reports: "자동 가림 · 신고 3건",
  auto_hide_personal_info: "자동 가림 · 개인정보 신고",
  auto_hide_rating_comment: "자동 가림 · 한 줄 평",
  report_keep: "신고 처리 · 그대로 두기",
  report_keep_hidden: "신고 처리 · 가림 유지",
  delete: "지우기",
  delete_suspend: "지우고 7일 정지",
  hide: "가리기",
  unhide: "되살리기",
  notice_pin: "공지 고정",
  notice_unpin: "공지 풀기",
  notice_create: "공지 작성",
  contact_view: "문의 열람",
  contact_update: "문의 상태·메모",
  member_signup: "회원 가입",
  admin_login: "운영자 로그인",
  admin_login_failed: "운영자 로그인 실패",
  admin_locked: "운영자 잠금",
  admin_logout: "운영자 로그아웃",
  admin_timeout: "운영자 자동 로그아웃",
  member_nickname: "회원 닉네임 바꿈",
  member_withdraw: "회원 탈퇴",
  crest_takedown: "엠블럼 먼저 내리기",
  crest_restore: "엠블럼 되돌리기",
  photo_takedown: "선수 사진 먼저 내리기",
  photo_restore: "선수 사진 되돌리기",
};
