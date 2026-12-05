// 지표 정의 한곳 모음. 라벨·방향·계산식·지표 사전 연결을 여기서만 정한다.
import type { MatchLine, MetricGroup, MetricKey, PastSeasonLine, SeasonStatLine } from "./types";

/** 합계 계산에 필요한 공통 모양 (시즌 합계 또는 경기 묶음 합계) */
export interface StatTotals {
  minutes: number;
  goals: number;
  assists: number;
  xg: number | null;
  xa: number | null;
  tackles: number | null;
  recoveries: number | null;
  clearancesBlocksInterceptions: number | null;
  defensiveContribution: number | null;
  saves: number | null;
  cleanSheets: number | null;
  goalsConceded: number | null;
}

export interface MetricDef {
  key: MetricKey;
  /** 화면 라벨 (한국어) */
  label: string;
  /** 짧은 라벨 (방사형 그래프 축) */
  shortLabel: string;
  group: MetricGroup;
  /** true = 높을수록 좋음 */
  higherIsBetter: boolean;
  /** 팀 수비력 영향이 큰 지표 (해석에 단서를 단다) */
  teamDependent: boolean;
  /** 지표 사전 slug (content/glossary/terms.json) */
  glossarySlug: string;
  /** 소수점 자리 */
  decimals: number;
  /** 표기 단위 (예: "%"). 없으면 빈 문자열 */
  unit?: string;
  /** "per90" = 합계를 90분당으로 환산 / "ratio" = 비율 지표(환산 없음) */
  kind: "per90" | "ratio";
  /** 합계에서 값 계산. per90 이면 분자(환산 전), ratio 면 최종값. 데이터 없으면 null */
  compute: (t: StatTotals) => number | null;
}

const p90Defs: MetricDef[] = [
  {
    key: "goals_p90",
    label: "90분당 득점",
    shortLabel: "득점",
    group: "scoring",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "per-90",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.goals,
  },
  {
    key: "assists_p90",
    label: "90분당 도움",
    shortLabel: "도움",
    group: "creation",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "per-90",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.assists,
  },
  {
    key: "xg_p90",
    label: "90분당 xG(기대득점)",
    shortLabel: "xG",
    group: "scoring",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "xg",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.xg,
  },
  {
    key: "xa_p90",
    label: "90분당 xA(기대도움)",
    shortLabel: "xA",
    group: "creation",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "xa",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.xa,
  },
  {
    key: "xgi_p90",
    label: "90분당 xGI(기대 공격포인트)",
    shortLabel: "xGI",
    group: "creation",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "xgi",
    decimals: 2,
    kind: "per90",
    compute: (t) => (t.xg === null || t.xa === null ? null : t.xg + t.xa),
  },
  {
    key: "finishing_p90",
    label: "90분당 득점 − xG(결정력)",
    shortLabel: "결정력",
    group: "scoring",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "goals-minus-xg",
    decimals: 2,
    kind: "per90",
    compute: (t) => (t.xg === null ? null : t.goals - t.xg),
  },
  {
    key: "defcon_p90",
    label: "90분당 수비 기여",
    shortLabel: "수비 기여",
    group: "defending",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "defensive-contribution",
    decimals: 1,
    kind: "per90",
    compute: (t) => t.defensiveContribution,
  },
  {
    key: "tackles_p90",
    label: "90분당 태클",
    shortLabel: "태클",
    group: "defending",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "tackles",
    decimals: 1,
    kind: "per90",
    compute: (t) => t.tackles,
  },
  {
    key: "recoveries_p90",
    label: "90분당 공 따내기",
    shortLabel: "공 따내기",
    group: "defending",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "recoveries",
    decimals: 1,
    kind: "per90",
    compute: (t) => t.recoveries,
  },
  {
    key: "cbi_p90",
    label: "90분당 걷어내기·막기·가로채기",
    shortLabel: "CBI",
    group: "defending",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "cbi",
    decimals: 1,
    kind: "per90",
    compute: (t) => t.clearancesBlocksInterceptions,
  },
  {
    key: "saves_p90",
    label: "90분당 선방",
    shortLabel: "선방",
    group: "goalkeeping",
    higherIsBetter: true,
    teamDependent: true,
    glossarySlug: "saves",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.saves,
  },
  {
    key: "clean_sheets_p90",
    label: "90분당 무실점 경기",
    shortLabel: "무실점",
    group: "goalkeeping",
    higherIsBetter: true,
    teamDependent: true,
    glossarySlug: "clean-sheet",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.cleanSheets,
  },
  {
    key: "goals_conceded_p90",
    label: "90분당 실점",
    shortLabel: "적은 실점",
    group: "goalkeeping",
    higherIsBetter: false,
    teamDependent: true,
    glossarySlug: "goals-conceded",
    decimals: 2,
    kind: "per90",
    compute: (t) => t.goalsConceded,
  },
  {
    key: "save_pct",
    label: "선방률",
    shortLabel: "선방률",
    group: "goalkeeping",
    higherIsBetter: true,
    teamDependent: false,
    glossarySlug: "save-percentage",
    decimals: 1,
    unit: "%",
    kind: "ratio",
    // 선방 ÷ (선방 + 실점) × 100. 막아야 할 슈팅이 없으면 null
    compute: (t) => {
      if (t.saves === null || t.goalsConceded === null) return null;
      const faced = t.saves + t.goalsConceded;
      return faced > 0 ? (t.saves / faced) * 100 : null;
    },
  },
];

export const METRICS: Record<MetricKey, MetricDef> = Object.fromEntries(p90Defs.map((d) => [d.key, d])) as Record<
  MetricKey,
  MetricDef
>;

export function metricDef(key: MetricKey): MetricDef {
  return METRICS[key];
}

/** 90분당 환산. 출전 0분이면 null */
export function per90(value: number | null, minutes: number): number | null {
  if (value === null || !Number.isFinite(value) || !(minutes > 0)) return null;
  return (value / minutes) * 90;
}

/** 지표 값 (per90 지표는 90분당 환산, ratio 지표는 그대로). 출전 0분이면 null */
export function metricValue(key: MetricKey, totals: StatTotals): number | null {
  const def = METRICS[key];
  if (!(totals.minutes > 0)) return null;
  const v = def.compute(totals);
  if (def.kind === "ratio") return v !== null && Number.isFinite(v) ? v : null;
  return per90(v, totals.minutes);
}

/** 시즌 합계 → 지표 계산용 합계. 지난 시즌 줄(PastSeasonLine)은 xG 등이 null 일 수 있다 */
export function seasonTotals(s: SeasonStatLine | PastSeasonLine): StatTotals {
  return {
    minutes: s.minutes,
    goals: s.goals,
    assists: s.assists,
    xg: s.xg,
    xa: s.xa,
    tackles: s.tackles,
    recoveries: s.recoveries,
    clearancesBlocksInterceptions: s.clearancesBlocksInterceptions,
    defensiveContribution: s.defensiveContribution,
    saves: s.saves,
    cleanSheets: s.cleanSheets,
    goalsConceded: s.goalsConceded,
  };
}

/** 한 경기라도 값이 없으면(null) 그 지표 합계는 null 로 둔다 (부분 합계를 실제처럼 보이지 않게) */
function sumNullable(lines: MatchLine[], pick: (m: MatchLine) => number | null): number | null {
  let total = 0;
  for (const m of lines) {
    const v = pick(m);
    if (v === null) return null;
    total += v;
  }
  return total;
}

export function matchTotals(lines: MatchLine[]): StatTotals {
  return {
    minutes: lines.reduce((a, m) => a + m.minutes, 0),
    goals: lines.reduce((a, m) => a + m.goals, 0),
    assists: lines.reduce((a, m) => a + m.assists, 0),
    xg: sumNullable(lines, (m) => m.xg),
    xa: sumNullable(lines, (m) => m.xa),
    tackles: sumNullable(lines, (m) => m.tackles),
    recoveries: sumNullable(lines, (m) => m.recoveries),
    clearancesBlocksInterceptions: sumNullable(lines, (m) => m.clearancesBlocksInterceptions),
    defensiveContribution: sumNullable(lines, (m) => m.defensiveContribution),
    saves: sumNullable(lines, (m) => m.saves),
    cleanSheets: sumNullable(lines, (m) => (m.cleanSheet === null ? null : m.cleanSheet ? 1 : 0)),
    goalsConceded: sumNullable(lines, (m) => m.goalsConceded),
  };
}

// ---------------------------------------------------------------------------
// 표기 도우미
// ---------------------------------------------------------------------------

export function formatNumber(value: number | null, decimals = 2): string {
  if (value === null || !Number.isFinite(value)) return "정보 없음";
  const fixed = value.toFixed(decimals);
  // -0.00 방지
  return Number(fixed) === 0 ? (0).toFixed(decimals) : fixed;
}

/** 지표 값 표기 (단위 포함). 값 없으면 "정보 없음" */
export function formatMetric(key: MetricKey, value: number | null): string {
  const def = METRICS[key];
  const s = formatNumber(value, def.decimals);
  return value === null || !Number.isFinite(value) ? s : s + (def.unit ?? "");
}

export function formatSigned(value: number, decimals = 1): string {
  const s = formatNumber(Math.abs(value), decimals);
  if (Number(s) === 0) return s;
  return value > 0 ? `+${s}` : `−${s}`;
}

export function formatMinutes(minutes: number): string {
  return `${minutes.toLocaleString("ko-KR")}분`;
}

/** 백분위 → "상위 N%" / "하위 N%" 표기. 50 이상이면 상위로 읽는다 */
export function formatPercentile(p: number | null): string {
  if (p === null) return "비교 불가";
  if (p >= 50) return `상위 ${Math.max(1, 100 - p)}%`;
  return `하위 ${Math.max(1, p)}%`;
}

/** 개발·검증용 유로 표기. 화면 금액은 원으로만 보여 준다 (money.ts formatKrw·formatKrwRange) */
export function formatEurM(valueEur: number): string {
  const m = valueEur / 1_000_000;
  const rounded = Math.round(m * 10) / 10;
  return `€${rounded.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}M`;
}

/**
 * 받침에 맞는 조사 붙이기. 괄호 풀이가 붙은 라벨은 괄호 앞 글자 기준
 * (예: "90분당 xGI(기대 공격포인트)" → "xGI" 의 "I" → 영문은 읽는 소리로 판단).
 */
export function josa(word: string, pair: "은/는" | "이/가" | "을/를" | "과/와" | "으로/로" | "이다/다"): string {
  const base = word.replace(/\([^)]*\)\s*$/, "").trim();
  const last = base.charAt(base.length - 1);
  const [withBatchim, without] = pair.split("/");
  let hasBatchim: boolean;
  let rieul = false;
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    hasBatchim = jong !== 0;
    rieul = jong === 8;
  } else if (/[0-9]/.test(last)) {
    // 0 영, 1 일, 3 삼, 6 육, 7 칠, 8 팔 → 받침 / 2 이, 4 사, 5 오, 9 구 → 없음
    hasBatchim = "013678".includes(last);
    rieul = "178".includes(last);
  } else {
    // 영문 약어: 끝 글자 읽는 소리 기준 (L·M·N·R 받침, 나머지 없음)
    hasBatchim = /[LMNRlmnr]$/.test(last);
    rieul = /[LRlr]$/.test(last);
  }
  if (pair === "으로/로" && rieul) return word + without;
  return word + (hasBatchim ? withBatchim : without);
}
