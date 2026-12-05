// 분석 모듈 입력·출력 타입. 분석 모듈은 DB 에 직접 의존하지 않는 순수 함수다.
// 입력 모양은 prisma/schema.prisma 의 FplSeasonStat · PlayerMatchStat 을 따른다.
// DB 행 → 입력 변환은 ./adapters.ts.

export type Position = "GK" | "DEF" | "MID" | "FWD";

/** 리그 전체 선수의 시즌 합계 한 줄 (FplSeasonStat 모양). 백분위 비교군의 단위 */
export interface SeasonStatLine {
  fplId: number;
  position: Position;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  xgi: number;
  yellowCards: number;
  redCards: number;
  cleanSheets: number;
  goalsConceded: number;
  saves: number;
  tackles: number | null;
  recoveries: number | null;
  clearancesBlocksInterceptions: number | null;
  /** FPL 수비 기여: DEF = 태클+CBI, MID·FWD = 태클+CBI+공 따내기 */
  defensiveContribution: number | null;
}

/** 시즌 진행 상황. 최소 출전시간 기준을 정하는 데 쓴다 */
export interface SeasonContext {
  season: string; // 예: "2026/27"
  /** 끝난 라운드 수 */
  gameweeksPlayed: number;
  /** 분석 기준일 (YYYY-MM-DD). 나이 계산에도 쓴다 */
  asOf: string;
}

/** 선수 한 경기 기록 (PlayerMatchStat + Match). null = 소스에 없음 */
export interface MatchLine {
  matchId: number;
  /** 경기일 ISO 문자열 */
  date: string;
  gameweek: number | null;
  /** 상대 구단 약칭 (없으면 null) */
  opponent: string | null;
  home: boolean | null;
  /** 팀 득점 / 실점 (경기 결과) */
  teamScore: number | null;
  opponentScore: number | null;
  minutes: number;
  starts: number | null;
  goals: number;
  assists: number;
  shots: number | null;
  xg: number | null;
  xa: number | null;
  yellowCards: number;
  redCards: number;
  cleanSheet: boolean | null;
  goalsConceded: number | null;
  saves: number | null;
  tackles: number | null;
  recoveries: number | null;
  clearancesBlocksInterceptions: number | null;
  defensiveContribution: number | null;
}

/** 분석 지표 키. 정의는 ./metrics.ts */
export type MetricKey =
  | "goals_p90"
  | "assists_p90"
  | "xg_p90"
  | "xa_p90"
  | "xgi_p90"
  | "finishing_p90"
  | "defcon_p90"
  | "tackles_p90"
  | "recoveries_p90"
  | "cbi_p90"
  | "saves_p90"
  | "save_pct"
  | "clean_sheets_p90"
  | "goals_conceded_p90";

export type MetricGroup = "scoring" | "creation" | "defending" | "goalkeeping";

/** 해석의 확신도. 표본 부족이면 낮춘다 */
export type Confidence = "high" | "medium" | "low";

export type Tone = "positive" | "negative" | "neutral";

/** 해석 문장의 근거 한 줄. "근거 보기" 펼침에 그대로 보여 준다 */
export interface Evidence {
  /** 지표 키 또는 자유 키 (예: "minutes", "age", "transfer_fee") */
  key: string;
  label: string;
  value: number | null;
  /** 화면 표기용 문자열 (예: "0.42", "1,060분", "상위 12%") */
  display: string;
  percentile?: number | null;
  /** 비교군 설명 (예: "MID · 410분 이상 · 113명") */
  context?: string;
}

/** 규칙 기반 한 줄 해석 { 문장, 근거 지표[], 확신도 } (CLAUDE.md 9장) */
export interface Insight {
  /** 템플릿 식별자 (테스트·디버깅용) */
  id: string;
  text: string;
  evidence: Evidence[];
  confidence: Confidence;
  tone: Tone;
  /** 표본 부족으로 문장을 완화했는지 */
  lowSample: boolean;
}

/** 표본 판정 */
export interface SampleInfo {
  minutes: number;
  minMinutes: number;
  /** minutes < minMinutes → true ("표본 부족" 배지) */
  lowSample: boolean;
}

/** 이적 기록 (content/transfers 모양). fee null = 비공개 */
export interface TransferRecord {
  date: string; // YYYY-MM-DD
  fee: number | null;
  currency: string | null;
  type: "PERMANENT" | "LOAN" | "FREE";
  sourceUrl: string;
  sourceName: string;
}

/** 경기력 비교 기준이 되는 사건 (감독 교체·부상 등). DB 에 아직 테이블이 없어 호출자가 넘긴다 */
export interface SplitEvent {
  date: string; // YYYY-MM-DD
  type: "manager_change" | "injury" | "transfer" | "other";
  label: string;
  sourceUrl?: string;
}

/**
 * 지난 시즌 프리미어리그 합계 한 줄 (FPL element-summary 의 history_past → data 의 PlayerSeasonHistory 모양).
 * - 프리미어리그 시즌만 있다. 그 시즌 포지션·구단 정보는 없다 (현재 포지션으로 비교한다).
 * - FPL 이 그 시즌에 집계하지 않은 지표는 0 이 아니라 null:
 *   xG·xA·xGI·선발은 2022/23 부터, 수비 기여는 2024/25 부터, 태클·공 따내기·CBI 는 2025/26 부터.
 */
export interface PastSeasonLine {
  season: string; // 예: "2025/26"
  minutes: number;
  starts: number | null;
  goals: number;
  assists: number;
  xg: number | null;
  xa: number | null;
  xgi: number | null;
  yellowCards: number;
  redCards: number;
  cleanSheets: number;
  goalsConceded: number;
  saves: number;
  tackles: number | null;
  recoveries: number | null;
  clearancesBlocksInterceptions: number | null;
  defensiveContribution: number | null;
}
