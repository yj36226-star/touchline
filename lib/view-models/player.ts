// 선수 상세 페이지(/players/[slug])가 받는 데이터 모양.
// CLAUDE.md 8장의 10개 섹션 순서를 따른다.
// 분석 결과가 들어갈 자리는 Analysis<T> 로 두어, analysis 에이전트의 모듈이 붙기 전에는
// "분석 준비 중"으로 렌더링된다.
import type { Analysis, ClubChip, EvidenceItem, Insight, SourceLink } from "./common";

export type PositionCode = "GK" | "DEF" | "MID" | "FWD";

// ── 1. 프로필 헤더 ───────────────────────────────────────────

export interface PhotoView {
  imageUrl: string;
  author: string;
  license: string;
  licenseUrl: string | null;
  sourcePageUrl: string;
}

export interface ProfileView {
  slug: string;
  nameKo: string | null;
  nameEn: string;
  /** 이니셜 아바타용 (사진 없을 때) */
  initials: string;
  club: ClubChip | null;
  position: PositionCode;
  positionLabel: string;
  positionDetail: string | null;
  /** 기준일 기준 만 나이. 생년월일 없으면 null */
  age: number | null;
  birthDateText: string | null;
  nationality: string | null;
  footLabel: string | null;
  photo: PhotoView | null;
  /** 한 줄 요약 (analysis 담당) */
  summary: Analysis<Insight>;
}

// ── 2. 가치 영역 3단 ─────────────────────────────────────────

export interface TransferFeeView {
  /** 표시용 금액 (예: "€12M"). 비공개면 null */
  feeText: string | null;
  dateText: string;
  typeLabel: string;
  fromClub: string | null;
  toClub: string | null;
  source: SourceLink;
}

export interface EstimatedValueView {
  /** 범위 표시 (예: "€30–38M"). 항상 "추정치" 배지와 함께 나온다 */
  rangeText: string;
  asOfText: string;
  calcVersion: string;
  /** 사용자 승인 전 공식이면 true → "시안" 배지 (CLAUDE.md 9장) */
  isDraft: boolean;
  /** 계산 방법 문서 링크 */
  methodUrl: string;
  inputsSummary: string;
}

export interface PressValuationView {
  amountText: string;
  asOfText: string;
  source: SourceLink;
}

export interface ValueSectionView {
  /** 최근 이적료. 기록이 없으면 null → "정보 없음" */
  latestTransfer: TransferFeeView | null;
  estimate: Analysis<EstimatedValueView>;
  /** 언론 보도. 없으면 null → "정보 없음" */
  press: PressValuationView | null;
}

// ── 3. 핵심 지표 카드 4개 ─────────────────────────────────────

export interface PercentileView {
  /** 0~100. 높을수록 좋은 방향으로 맞춘 값 */
  percentile: number;
  /** 예: "리그 미드필더 상위 18%" */
  label: string;
  /** 비교군 설명 (예: "같은 포지션 · 시즌 450분 이상 132명") */
  cohort: string;
}

export interface KeyMetricView {
  key: string;
  label: string;
  /** 용어 툴팁 키 (지표 사전 앵커). 없으면 툴팁 없음 */
  termKey?: string;
  /** 실제 기록 값 (포맷 완료). 데이터 없으면 null → "정보 없음" */
  valueText: string | null;
  /** 보조 설명 (예: "13경기 · 1,149분") */
  detail?: string;
  percentile: Analysis<PercentileView>;
  insight: Analysis<Insight>;
}

export interface SampleView {
  season: string | null;
  minutes: number | null;
  /** 표본 부족 여부. 기준은 analysis config. 판단 전이면 null */
  insufficient: boolean | null;
  /** 예: "시즌 450분 미만" */
  thresholdLabel?: string;
}

// ── 4. 커리어 타임라인 ───────────────────────────────────────

export type CareerEventKind = "join" | "loan" | "transfer" | "debut" | "injury" | "manager";

export interface CareerEventView {
  kind: CareerEventKind;
  kindLabel: string;
  /** 차트 x축 배치용 (소수 연도, 예: 2023.5) */
  year: number;
  dateText: string;
  title: string;
  detail?: string;
  source?: SourceLink;
}

export interface ValuePointView {
  year: number;
  /** 백만 유로 */
  valueM: number;
}

export interface CareerView {
  events: CareerEventView[];
  /** 추정가치 선 (analysis 담당) */
  valueLine: Analysis<ValuePointView[]>;
  /** x축 끝 (데이터 기준일의 소수 연도). 현재 소속을 지금까지 이어 보이게 한다 */
  untilYear: number | null;
  /** 이력 데이터 출처 설명 */
  sourceNote: string;
}

// ── 5. 포지션 맞춤 레이더 ────────────────────────────────────

export interface RadarAxisView {
  key: string;
  label: string;
  /** 0~100 백분위 */
  player: number;
  /** 0~100 비교군 평균 */
  cohort: number;
}

export interface RadarView {
  title: string;
  playerLabel: string;
  cohortLabel: string;
  axes: RadarAxisView[];
  strengths: Insight[];
  weaknesses: Insight[];
}

// ── 6. 스카우팅 리포트 ───────────────────────────────────────

export interface ScoutingReportView {
  strengths: Insight[];
  weaknesses: Insight[];
  overall: Insight;
}

// ── 7. 가성비 지표 ───────────────────────────────────────────

export interface ValueMetricsView {
  pointsPerMillion: { valueText: string; context?: string; evidence: EvidenceItem[] } | null;
  estimateVsFee: { valueText: string; context?: string; evidence: EvidenceItem[] } | null;
  verdict: Insight | null;
}

// ── 8. 이슈·논란 아카이브 ────────────────────────────────────

export interface IssueView {
  dateText: string;
  title: string;
  summary: string;
  status: "ongoing" | "closed";
  statusLabel: string;
  outcome: string | null;
  source: SourceLink;
}

// ── 9. 최근 5경기 ────────────────────────────────────────────

export interface RecentMatchView {
  dateText: string;
  /** 상대 구단 (현재 소속 기준으로 판단 못 하면 "홈 vs 원정" 형식) */
  opponent: string;
  venueLabel: string | null;
  /** 예: "승 2–1". 경기 전이면 null */
  resultText: string | null;
  resultKind: "W" | "D" | "L" | null;
  minutes: number;
  goals: number;
  assists: number;
  shots: number | null;
  xgText: string | null;
  comment: Analysis<Insight>;
}

// ── 전체 ────────────────────────────────────────────────────

export interface PlayerDetailView {
  profile: ProfileView;
  value: ValueSectionView;
  sample: SampleView;
  keyMetrics: KeyMetricView[];
  career: CareerView;
  radar: Analysis<RadarView>;
  scouting: Analysis<ScoutingReportView>;
  valueMetrics: Analysis<ValueMetricsView>;
  issues: IssueView[];
  recentMatches: RecentMatchView[];
  /** 데이터 기준 시각 표시 (예: "2026.12.05 FPL 기준") */
  dataAsOfText: string | null;
}

/** 목록·검색·홈 카드용 짧은 모양 */
export interface PlayerSummaryView {
  slug: string;
  nameKo: string | null;
  nameEn: string;
  initials: string;
  club: ClubChip | null;
  positionLabel: string;
  photoUrl: string | null;
}
