// 화면(view)이 받는 데이터의 공통 모양.
// DB 쿼리(lib/db/queries)와 분석 결과(lib/analysis)를 화면에 넘기기 전에 이 모양으로 맞춘다.
// 화면 컴포넌트는 Prisma 타입이나 분석 모듈 내부 구조를 직접 알지 않는다.

/**
 * 분석 결과 자리.
 * - pending: 분석 모듈이 아직 연결되지 않았거나 계산 전 → "분석 준비 중"
 * - empty:   계산은 했지만 데이터가 없어 결과가 없음 → "정보 없음"
 * - ready:   결과 있음
 */
export type Analysis<T> =
  | { status: "pending" }
  | { status: "empty"; reason?: string }
  | { status: "ready"; data: T };

export const PENDING: { status: "pending" } = { status: "pending" };

export function ready<T>(data: T): Analysis<T> {
  return { status: "ready", data };
}

export function empty(reason?: string): { status: "empty"; reason?: string } {
  return reason ? { status: "empty", reason } : { status: "empty" };
}

/** 해석 문장의 확신도. 표본 부족이면 analysis 가 낮춘다 (CLAUDE.md 9장). */
export type Confidence = "high" | "medium" | "low";

/** 해석 문장이 기대는 수치 하나. "근거 보기"에 그대로 나열된다. */
export interface EvidenceItem {
  /** 지표 키 (예: "xg", "goals_minus_xg"). 지표 사전 앵커와 같게 쓴다. */
  metric: string;
  /** 화면 표시용 이름 (예: "기대득점(xG)") */
  label: string;
  /** 표시용으로 이미 포맷된 값 (예: "4.2", "1,149분") */
  value: string;
  /** 비교 기준 설명 (예: "리그 미드필더 450분 이상 132명 중") */
  context?: string;
}

/** 근거가 붙은 해석 문장. 근거 없는 문장은 만들지 않는다 (CLAUDE.md 9장). */
export interface Insight {
  text: string;
  evidence: EvidenceItem[];
  confidence: Confidence;
  /** 표본 부족으로 문장을 완화했으면 true → "표본 부족" 배지 */
  lowSample?: boolean;
}

/** 출처 링크. 이적료·언론 보도·이슈는 반드시 있어야 한다. */
export interface SourceLink {
  url: string;
  name: string;
}

/** 구단 표시용. 엠블럼 이미지는 쓰지 않고 색상 칩 + 텍스트만 (CLAUDE.md 3장). */
export interface ClubChip {
  nameKo: string;
  shortName: string;
  color: string;
  /** 구단 페이지 주소 (빅6만). 없으면 링크 없이 글자만 */
  href?: string | null;
}
