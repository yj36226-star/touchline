// 분석 기준 상수 (CLAUDE.md 9장). 화면에 기준을 표기할 때도 여기 값을 그대로 쓴다.
// 기준값을 바꾸면 docs/analysis-criteria.md 의 이유도 함께 고친다.
import type { MetricKey, Position } from "./types";

/** 프리미어리그 한 시즌 라운드 수 */
export const SEASON_GAMEWEEKS = 38;
export const MINUTES_PER_MATCH = 90;

/**
 * 비교군 최소 출전시간 = 지금까지 치른 라운드에서 뛸 수 있었던 시간 × 이 비율.
 * 시즌 중반에는 고정값(예: 450분)이 너무 빡빡하거나(초반) 너무 느슨하다(후반).
 * 35%면 "치른 경기의 3분의 1 이상을 뛴 선수"가 비교군이다.
 */
export const MIN_MINUTES_RATIO = 0.35;
/** 시즌 초반 하한: 최소 3경기 풀타임 분량 */
export const MIN_MINUTES_FLOOR = 270;
/** 시즌 후반 상한: CLAUDE.md 9장 예시(450분)의 두 배를 넘기지 않는 선에서 시즌 전체 기준 */
export const MIN_MINUTES_CAP = 1200;

/** 치른 라운드 수에 맞춘 최소 출전시간 (비교군 기준이자 "표본 부족" 기준) */
export function minMinutesForPool(gameweeksPlayed: number): number {
  const gw = Math.max(0, Math.min(SEASON_GAMEWEEKS, Math.floor(gameweeksPlayed)));
  const scaled = Math.round(gw * MINUTES_PER_MATCH * MIN_MINUTES_RATIO);
  return Math.min(MIN_MINUTES_CAP, Math.max(MIN_MINUTES_FLOOR, scaled));
}

/**
 * 평가 보류 기준 = 표본 기준(minMinutesForPool)의 이 비율, 최소 RATING_MIN_MINUTES_FLOOR 분.
 * 이 미만이면 90분당 수치가 몇 번의 장면에 크게 흔들리므로(예: 12분 1골 → 90분당 7.5골)
 * 백분위·강점·약점·한 줄 평가를 아예 내지 않는다. 기준~표본 기준 사이는 "표본 부족"으로 완화해서 말한다.
 */
export const RATING_MIN_RATIO = 0.5;
export const RATING_MIN_MINUTES_FLOOR = 180;

/** 치른 라운드 수에 맞춘 평가 보류 기준 (이 미만이면 백분위·평가 문장을 내지 않는다) */
export function ratingMinMinutes(gameweeksPlayed: number): number {
  return Math.max(RATING_MIN_MINUTES_FLOOR, Math.round(minMinutesForPool(gameweeksPlayed) * RATING_MIN_RATIO));
}

/** 비교군 인원이 이보다 적으면 백분위를 내지 않는다 ("비교군 부족") */
export const MIN_POOL_SIZE = 10;

/** 백분위 해석 구간 (같은 포지션 안에서 몇 %의 선수보다 나은가) */
export const PERCENTILE_BANDS = {
  elite: 90, // 상위 10%
  high: 70,
  low: 30,
  poor: 10, // 하위 10%
} as const;

/** 스카우팅 리포트: 강점은 이 백분위 이상, 약점은 이 백분위 이하에서만 고른다 */
export const STRENGTH_MIN_PERCENTILE = 65;
export const WEAKNESS_MAX_PERCENTILE = 35;
export const REPORT_STRENGTH_COUNT = 3;
export const REPORT_WEAKNESS_COUNT = 2;
/** 같은 묶음(득점·창출·수비·골키퍼) 지표가 강점·약점을 독차지하지 않게 묶음당 최대 개수 */
export const REPORT_MAX_PER_GROUP = 2;

/** 결정력: 득점 − xG 가 이 값 이상 벌어지면 해석한다 (CLAUDE.md 9장 예시: −1 미만이면 약점) */
export const FINISHING_GAP = 1.0;
/** 결정력 해석은 xG 가 이 이상 쌓였을 때만 (기회 자체가 적으면 의미 없음) */
export const FINISHING_MIN_XG = 1.5;
/** 도움 − xA 차이 해석 기준 */
export const CREATION_GAP = 1.0;
export const CREATION_MIN_XA = 1.5;

/** 최근 경기력 창 크기 (출전한 경기 기준) */
export const FORM_WINDOW = 5;
/** 최근 경기력·사건 전후 비교에서 구간별 최소 출전시간. 미만이면 "표본 부족" */
export const SPLIT_MIN_MINUTES = 270;
/** 최근 vs 시즌 90분당 차이가 이 비율(시즌 값 대비) 이상이면 "상승/하락"으로 본다 */
export const FORM_CHANGE_RATIO = 0.3;
/** 시즌 값이 0 근처일 때 비율 대신 쓰는 절대 차이 기준 (90분당) */
export const FORM_CHANGE_ABS = 0.15;

/** 포지션별 핵심 지표 카드 4개 (CLAUDE.md 8장 3번) */
export const KEY_METRICS: Record<Position, MetricKey[]> = {
  FWD: ["goals_p90", "xg_p90", "xgi_p90", "finishing_p90"],
  MID: ["xgi_p90", "xa_p90", "goals_p90", "defcon_p90"],
  DEF: ["defcon_p90", "cbi_p90", "xgi_p90", "clean_sheets_p90"],
  GK: ["save_pct", "clean_sheets_p90", "goals_conceded_p90", "recoveries_p90"],
};

/** 포지션 맞춤 방사형 그래프 축 (CLAUDE.md 8장 5번) */
export const RADAR_METRICS: Record<Position, MetricKey[]> = {
  FWD: ["goals_p90", "xg_p90", "assists_p90", "xa_p90", "finishing_p90", "recoveries_p90"],
  MID: ["goals_p90", "xg_p90", "assists_p90", "xa_p90", "defcon_p90", "recoveries_p90"],
  DEF: ["defcon_p90", "tackles_p90", "cbi_p90", "recoveries_p90", "xgi_p90", "clean_sheets_p90"],
  GK: ["save_pct", "clean_sheets_p90", "goals_conceded_p90", "recoveries_p90"],
};

/** 스카우팅 리포트 후보 지표 (방사형 그래프 축 + 카드 지표 합집합) */
export function reportMetrics(position: Position): MetricKey[] {
  return [...new Set([...KEY_METRICS[position], ...RADAR_METRICS[position]])];
}

// ---------------------------------------------------------------------------
// 추정가치 v0 (docs/valuation.md). 사용자 승인 전까지 "시안" 상태.
// ---------------------------------------------------------------------------

/** "draft" = 시안 (사용자 미승인). 승인되면 "approved" 로 바꾼다. */
export const VALUATION_STATUS: "draft" | "approved" = "draft";
export const VALUATION_VERSION = "v0.1";

/** 포지션 기본값 (€M, 성과·나이·출전 보정 전). 보정 계수 1.0 기준 "평범한 주전" 수준 */
export const VALUATION_POSITION_BASE_EUR_M: Record<Position, number> = {
  GK: 15,
  DEF: 30,
  MID: 40,
  FWD: 45,
};

/** 성과 계수 = PERF_MIN + PERF_SPAN × (핵심 지표 백분위 평균 / 100)^PERF_EXP */
export const VALUATION_PERF = { min: 0.4, span: 1.8, exp: 1.5 } as const;

/** 출전 계수 = TIME_MIN + (1 − TIME_MIN) × min(1, 출전 비율 / TIME_FULL_SHARE) */
export const VALUATION_TIME = { min: 0.5, fullShare: 0.8 } as const;

/** 나이 계수 (만 나이 상한, 계수). 위에서부터 처음 맞는 구간을 쓴다 */
export const VALUATION_AGE_TABLE: ReadonlyArray<readonly [maxAge: number, factor: number]> = [
  [21, 1.35],
  [23, 1.25],
  [26, 1.1],
  [28, 1.0],
  [30, 0.8],
  [32, 0.6],
  [Infinity, 0.4],
];

/** 계약 잔여 계수 (남은 연수 하한, 계수). 정보 없으면 1.0 + 범위 확대 */
export const VALUATION_CONTRACT_TABLE: ReadonlyArray<readonly [minYears: number, factor: number]> = [
  [3, 1.0],
  [2, 0.9],
  [1, 0.75],
  [0, 0.55],
];

/** 최근 이적료 반영 비율 (이적 후 경과 연수 상한, 이적료 가중치). 그 이상 지나면 반영 안 함 */
export const VALUATION_FEE_ANCHOR: ReadonlyArray<readonly [maxYears: number, weight: number]> = [
  [2, 0.5],
  [4, 0.3],
];

/**
 * 지난 시즌 혼합 (v0.1, 2026-12-05 사용자 결정: 지난 시즌 기록도 섞는다).
 * - 바로 앞 시즌 1개만 쓴다 (예: 2026/27 → 2025/26). 그 이전 시즌은 쓰지 않는다.
 * - 지난 시즌 출전이 minMinutes 미만이면 쓰지 않는다 (10경기 풀타임 분량).
 * - 비중 = (minuteWeight × 지난 시즌 출전) ÷ (minuteWeight × 지난 시즌 출전 + 이번 시즌 출전), 최대 maxWeight.
 *   지난 시즌 1분은 이번 시즌 1분의 절반만큼 믿는다 → 시즌이 진행될수록 지난 시즌 비중이 줄어든다.
 * - 이번 시즌이 평가 보류(출전 극소)면 지난 시즌만 쓴다 (비중 100%).
 * - 핵심 지표 4개 중 minMetrics 개 이상의 백분위가 나와야 쓴다 (옛 시즌은 xG·수비 기여가 없을 수 있다).
 */
export const VALUATION_PAST = { minMinutes: 900, minuteWeight: 0.5, maxWeight: 0.8, minMetrics: 2 } as const;

/** 범위 폭 (중앙값 대비 ±) */
export const VALUATION_SPREAD = {
  base: 0.15,
  /** 이번 시즌 표본 부족 + 지난 시즌 반영 없음 */
  lowSample: 0.15,
  /** 이번 시즌 표본 부족이지만 지난 시즌으로 보완 */
  lowSampleWithPast: 0.05,
  noPastSeason: 0.05,
  noContract: 0.1,
  noAge: 0.1,
  noFeeAnchor: 0.05,
  max: 0.5,
} as const;

/** 범위 반올림 단위 (€M) */
export const VALUATION_ROUND_EUR_M = 0.5;

// ---------------------------------------------------------------------------
// 통화 환산 (2026-12-05 사용자 결정: 화면의 모든 금액은 한화(원)로 보여 준다).
// 계산 내부는 EUR(€M)로 하고, 화면으로 나가는 금액만 원으로 바꾼다 (lib/analysis/money.ts).
// 환율은 유럽중앙은행(ECB) 일일 기준환율(eurofxref-daily.xml) 고정값. 자동 갱신하지 않는다(나중에 data 몫).
// 바꿀 때는 기준일·docs/valuation.md·content/glossary/terms.json 예시도 함께 고친다.
// ---------------------------------------------------------------------------

/** 환율 출처 이름 (화면 표기용) */
export const FX_SOURCE_NAME = "유럽중앙은행(ECB) 기준환율";
export const FX_SOURCE_SHORT = "ECB 기준환율";
export const FX_SOURCE_URL = "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html";
/** 환율 기준일 (ECB 발표일) */
export const FX_AS_OF = "2026-12-04";
/** 1 EUR = 1425.57 KRW (ECB 2026-12-04) */
export const KRW_PER_EUR = 1425.57;
/** 1 EUR = 0.83413 GBP (ECB 2026-12-04) */
export const GBP_PER_EUR = 0.83413;

/** 통화 → EUR 환산 비율 (이적료 앵커·가성비 계산용). 1 GBP = 1/0.83413 EUR */
export const FX_TO_EUR: Record<string, number> = {
  EUR: 1,
  GBP: 1 / GBP_PER_EUR,
};

/** 화면의 원화 금액 옆에 붙이는 환산 표기. 예: "환산 · ECB 기준환율 2026-12-04" */
export const FX_NOTE = `환산 · ${FX_SOURCE_SHORT} ${FX_AS_OF}`;

/**
 * 원화 금액 반올림 (억 원 단위로 표기).
 * - 100억 원 미만: 1억 원 단위
 * - 100억 원 이상: 10억 원 단위 (상대 오차 5% 이하)
 * - 0.5억 원 미만: "1억 원 미만"
 */
export const KRW_EOK = 100_000_000;
export const KRW_ROUND_FINE_BELOW_EOK = 100;
export const KRW_ROUND_FINE_EOK = 1;
export const KRW_ROUND_COARSE_EOK = 10;

/**
 * 가성비 지표 단위: "100억 원당 공격포인트".
 * 빅4 이적료는 대체로 수백억~2천억 원이라 100억 원당으로 나누면 값이 0.x~10 사이로 읽기 좋다.
 */
export const VALUE_KRW_UNIT = 10_000_000_000;
export const VALUE_KRW_UNIT_LABEL = "100억 원";
export const VALUE_METRIC_LABEL = `${VALUE_KRW_UNIT_LABEL}당 공격포인트`;

/** 최근 경기력·사건 전후 비교에 쓰는 포지션별 지표 (첫 지표가 대표) */
export const FORM_METRICS: Record<Position, MetricKey[]> = {
  FWD: ["xgi_p90", "goals_p90", "assists_p90", "xg_p90", "xa_p90"],
  MID: ["xgi_p90", "goals_p90", "assists_p90", "xg_p90", "xa_p90", "defcon_p90"],
  DEF: ["defcon_p90", "xgi_p90", "clean_sheets_p90"],
  GK: ["save_pct", "goals_conceded_p90", "clean_sheets_p90"],
};

/** 경기별 한 줄 평: FPL 수비 기여 가산점 기준 (DEF 10회, MID·FWD 12회) */
export const DEFCON_MATCH_THRESHOLD: Record<Position, number | null> = {
  GK: null,
  DEF: 10,
  MID: 12,
  FWD: 12,
};
/** 경기별 한 줄 평: 득점 없이 이 xG 이상이면 "기회를 놓쳤다"고 적는다 */
export const MATCH_MISSED_XG = 0.5;
/** 경기별 한 줄 평: 골키퍼 선방 언급 기준 */
export const MATCH_GK_SAVES = 3;
/** 무실점은 60분 이상 뛰었을 때만 선수 기록으로 본다 (FPL 기준) */
export const CLEAN_SHEET_MIN_MINUTES = 60;
