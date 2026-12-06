// 게시판·운영자 규칙 상수 (Phase 9). 숫자를 바꾸려면 여기 한 곳만 고친다.
// 이 파일은 순수 상수만 둔다: DB·환경 변수·node 전용 모듈 금지 (클라이언트 번들에도 들어갈 수 있다).
// 인터페이스: docs/community-interface.md

/** 가입 때 동의 기록에 남기는 약관·개인정보처리방침 판. 문서를 고치면 올린다 */
export const TERMS_VERSION = "2026-12-06-draft";

export const COMMUNITY_LIMITS = {
  titleMin: 2,
  titleMax: 80,
  boardBodyMax: 5_000,
  noteBodyMax: 10_000,
  commentMax: 1_000,
  ratingCommentMax: 60,
  tagsMax: 5,
  evidencePerPost: 10,
  evidencePerComment: 3,
  officialLinksMax: 3,
  nicknameMin: 2,
  nicknameMax: 12,
  passwordMin: 10,
  passwordMax: 128,
  emailMax: 254,
  reportDetailMax: 200,
  adminReasonMin: 2,
  adminReasonMax: 300,
  adminNoteMax: 1_000,
  pageSizeMax: 50,
} as const;

/** 같은 회원이 이 시간 안에 */
export const SIMILAR_WINDOW_MS = 10 * 60 * 1000;
/** 비슷한 글(댓글은 댓글끼리)을 이미 이만큼 올렸으면 새 글을 받지 않는다 ("10분에 비슷한 글 3개") */
export const SIMILAR_MAX = 3;
/** 비슷함 기준: 공백·기호를 뺀 두 글자 묶음 겹침(자카드) */
export const SIMILARITY_THRESHOLD = 0.8;
/** 비슷함 비교에 쓰는 정규화 글자 길이 */
export const SIMILARITY_KEY_LENGTH = 500;

/** 도배 막기: 10분 안 글·댓글 최대 (비슷하지 않아도) */
export const POST_RATE = { windowMs: 10 * 60 * 1000, max: 5 } as const;
export const COMMENT_RATE = { windowMs: 10 * 60 * 1000, max: 20 } as const;
/** 신고: 하루 최대 */
export const REPORT_DAILY_MAX = 20;

/** 서로 다른 회원의 열린 신고가 이만큼이면 자동으로 가린다 */
export const REPORT_AUTO_HIDE_COUNT = 3;
/** 이 사유는 1건만 와도 즉시 가린다 */
export const REPORT_IMMEDIATE_REASONS = ["personal_info"] as const;

/** 운영자 "지우고 글쓰기 정지" 기간 */
export const SUSPEND_DAYS = 7;

// ── 로그인·세션 ──
export const MEMBER_SESSION = {
  cookie: "tl_session",
  /** 세션 최대 유지 */
  maxAgeMs: 30 * 24 * 60 * 60 * 1000,
  /** 남은 기간이 이보다 짧으면 다시 늘린다 */
  renewWhenLeftMs: 7 * 24 * 60 * 60 * 1000,
} as const;

/** 닉네임은 이 기간에 1번만 바꿀 수 있다 (메인 기본값 2026-12-06). 가입 뒤 첫 변경은 바로 된다 */
export const NICKNAME_CHANGE_DAYS = 30;

export const MEMBER_LOCK = {
  /** 같은 메일로 이 시간 안에 */
  windowMs: 15 * 60 * 1000,
  /** 이만큼 틀리면 */
  maxFailures: 5,
  /** 이 시간 동안 잠근다 (마지막 실패부터) */
  lockMs: 15 * 60 * 1000,
} as const;

export const ADMIN_SESSION = {
  cookie: "tl_admin",
  /** 이 시간 동안 아무것도 안 하면 로그아웃 */
  idleMs: 30 * 60 * 1000,
  /** 로그인 최대 유지 */
  maxAgeMs: 12 * 60 * 60 * 1000,
} as const;

export const ADMIN_LOCK = {
  /** 연달아 이만큼 틀리면 (마지막 성공 이후, 아래 시간 안) */
  maxFailures: 5,
  /** 이 시간 동안 잠근다 (다섯 번째 실패부터) */
  lockMs: 15 * 60 * 1000,
} as const;

/** 운영자 이름 기본값 (환경 변수 ADMIN_NAME 이 없을 때). 처리 기록에 남는다 */
export const DEFAULT_ADMIN_NAME = "운영자";
/** 자동 규칙이 처리 기록에 남기는 이름 */
export const SYSTEM_ACTOR_NAME = "자동 규칙";

// ── 경기 후 평점 (B) ──
/** 킥오프부터 경기 종료로 보는 시간 (전후반 90 + 하프타임 15 + 추가시간 여유). 종료 시각은 FPL 에 없어 추정한다 */
export const MATCH_LENGTH_MIN = 120;
/** 종료 뒤 이만큼 지나 열린다 */
export const RATING_OPEN_AFTER_MIN = 30;
/** 종료 뒤 이만큼 지나 닫힌다 */
export const RATING_CLOSE_AFTER_HOURS = 72;
/** 이 시간 미만 출전 선수는 평점 칸이 없다.
 *  2026-12-06 사용자 결정: 짧게 뛰어도 결정적인 골을 넣을 수 있으니 1분이라도 뛴 선수는 모두 평점을 받는다 (전에는 10분). */
export const RATING_MIN_MINUTES = 1;

// ── 규칙 엔진 ──
/**
 * 이적설로 보이는 낱말. 있으면 경고하고, 공식 링크가 없으면 운영자 확인 전까지 가린다.
 * 소문자로 비교한다. 너무 흔한 낱말("이적")은 넣지 않는다 (확인된 이적 이야기까지 막지 않게).
 */
export const TRANSFER_RUMOR_WORDS = [
  "임박",
  "합의",
  "메디컬",
  "이적설",
  "개인 합의",
  "구두 합의",
  "협상 중",
  "협상중",
  "here we go",
  "medical",
  "done deal",
  "오피셜 임박",
  "영입 근접",
] as const;

/**
 * 공식 출처로 인정하는 도메인 (이 도메인이거나 그 하위 도메인). 구단·리그·대회·협회 공식 사이트만.
 * 기사 사이트는 넣지 않는다 (CLAUDE.md 2장: 이슈는 공식 발표만).
 */
export const OFFICIAL_DOMAINS = [
  "premierleague.com",
  "arsenal.com",
  "chelseafc.com",
  "liverpoolfc.com",
  "manutd.com",
  "mancity.com",
  "tottenhamhotspur.com",
  "thefa.com",
  "englandfootball.com",
  "uefa.com",
  "fifa.com",
  "efl.com",
  "kfa.or.kr",
] as const;

/**
 * 배팅 사이트로 보는 주소. 도메인 안에 이 조각이 있으면 막는다.
 * "bet" 하나만으로는 막지 않는다(alphabet·betis 같은 주소까지 걸려서). 대신 알려진 배팅 상표와 도박 낱말을 쓴다.
 */
export const BETTING_HOST_PATTERNS = [
  "casino",
  "toto",
  "baccarat",
  "bacara",
  "poker",
  "slot",
  "gambl",
  "bet365",
  "1xbet",
  "22bet",
  "188bet",
  "10bet",
  "betway",
  "betfair",
  "betano",
  "betvictor",
  "dafabet",
  "mostbet",
  "sbobet",
  "unibet",
  "skybet",
  "bwin",
  "williamhill",
  "paddypower",
  "ladbrokes",
  "parimatch",
  "melbet",
  "pinnacle",
  "stake.com",
  "fun88",
  "w88",
  "토토",
  "카지노",
] as const;

/** 도박 낱말: 이 낱말과 주소(링크·도메인)가 함께 있으면 막는다 */
export const GAMBLING_WORDS = [
  "토토",
  "카지노",
  "바카라",
  "먹튀",
  "배팅",
  "베팅",
  "슬롯",
  "꽁머니",
  "casino",
  "betting",
] as const;

/** 이적설·루머 자동 가림. 2026-12-06 사용자 결정으로 끔: 게시판에서는 이적설 이야기를 막지 않는다.
 *  (사이트가 직접 쓰는 이슈 모음은 여전히 공식 발표만 다룬다.) 다시 켜려면 true. */
export const RUMOR_HOLD_ENABLED = false;

/** 개인정보 가림 표시 */
export const MASK = "●●●";

/** 처리 기록 action 값 */
export const AUDIT_ACTIONS = [
  "auto_hide_rumor", // 이적설 + 공식 링크 없음 → 가림
  "auto_hide_reports", // 신고 3건 → 가림
  "auto_hide_personal_info", // 개인정보 신고 1건 → 가림
  "auto_hide_rating_comment", // 한 줄 평 규칙 위반 → 한 줄 평만 가림
  "report_keep", // 그대로 두기 (가림 풀기)
  "report_keep_hidden", // 가림 유지
  "delete", // 지우기
  "delete_suspend", // 지우고 7일 글쓰기 정지
  "hide", // 운영자 가림
  "unhide", // 운영자 되살리기
  "notice_pin",
  "notice_unpin",
  "notice_create",
  "contact_view",
  "contact_update",
  "admin_login",
  "admin_login_failed",
  "admin_locked",
  "admin_logout",
  "admin_timeout",
  "member_signup",
  "member_nickname", // 닉네임 바꿈 (이전·새 닉네임은 기록하지 않는다)
  "member_withdraw", // 탈퇴 (회원 행 삭제)
  "crest_takedown", // 엠블럼 먼저 내리기
  "crest_restore",
  "photo_takedown", // 선수 사진 먼저 내리기
  "photo_restore",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
